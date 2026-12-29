# One command per release, for either app. Every check runs first; nothing is stamped, built or
# uploaded until all of them pass, and -DryRun stops after the checks with the full plan printed.
#
#   .\scripts\release.ps1 -Version 4.0.0-beta.2 -DryRun                          # Nuzka 4, from main
#   .\scripts\release.ps1 -Version 4.0.0-beta.2                                  # uploads a DRAFT
#   .\scripts\release.ps1 -Version 4.0.0-beta.2 -Publish                         # after the install check
#   .\scripts\release.ps1 -App Nuzka3 -Root ..\nuzka3 -Version 3.4.2 -DryRun    # Nuzka 3, from a nuzka-3 worktree
#
# Nuzka 3 is built from a worktree of the nuzka-3 branch (git worktree add ..\nuzka3 nuzka-3), with that
# branch's own pack.ps1, tests and Updates.cs; this script is the same for both.
#
# What it does, in order: checks (below), stamps the version into the csproj and backend\package.json (and
# stops, so the stamp is committed and pushed first), runs the backend tests, packs with the checkout's own
# pack.ps1, uploads to that app's own release repo as a DRAFT (no installed copy and no visitor sees it), and
# uploads the Setup and Portable files under the app's name. Then the user installs that Setup from Explorer,
# and -Publish makes the draft live (beta = pre-release), puts GitHub's "Latest" where it belongs, and prints
# the notices.json step. It never touches notices.json: a notice goes up by hand.

[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$Version,
    [ValidateSet('Nuzka4', 'Nuzka3')][string]$App = 'Nuzka4',
    # The checkout to build from. Default: the one this script is in.
    [string]$Root,
    # Velopack channel. Optional: worked out from the version; given, it must agree.
    [string]$Channel,
    [switch]$DryRun,
    # The version is already packed in the output folder but its upload never finished: upload it as it is
    # (vpk cannot pack the same version twice). A half-made draft of it is deleted and uploaded again.
    [switch]$UploadOnly,
    # The draft is uploaded and the user's install check passed: make it live.
    [switch]$Publish
)

$ErrorActionPreference = 'Stop'

# Nuzka 3's repo never moves: every 3.x build has it written in (Updates.cs).
$nuzka3Repo = 'https://github.com/LazyAF-zZzZ/nuzka'
$apps = @{
    Nuzka4 = @{ Name = 'Nuzka 4'; Branch = 'main'; PackId = 'Nuzka4'; Out = 'releases-4'; Stable = 'nuzka4-win'; Beta = 'nuzka4-beta'
        Friendly = 'Nuzka4'; Major = 4; Notice = '"minVersion": "4.0.0-beta.1"' }
    Nuzka3 = @{ Name = 'Nuzka'; Branch = 'nuzka-3'; PackId = 'RovOverlayTool3'; Out = 'releases'; Stable = 'win'; Beta = 'beta'
        Friendly = 'Nuzka'; Major = 3; Notice = '"maxVersion": "3.99.99"' }
}
$id = $apps[$App]

# --- SemVer order (semver.org 11). Windows PowerShell 5.1 has no [semver]. -----------------
function Compare-SemVer([string]$a, [string]$b) {
    $pa = $a -split '\+' | Select-Object -First 1
    $pb = $b -split '\+' | Select-Object -First 1
    $ca, $prea = $pa -split '-', 2
    $cb, $preb = $pb -split '-', 2
    $na = $ca -split '\.' | ForEach-Object { [int]$_ }
    $nb = $cb -split '\.' | ForEach-Object { [int]$_ }
    for ($i = 0; $i -lt 3; $i++) { if ($na[$i] -ne $nb[$i]) { return [Math]::Sign($na[$i] - $nb[$i]) } }
    if (-not $prea -and -not $preb) { return 0 }
    if (-not $prea) { return 1 }
    if (-not $preb) { return -1 }
    $xa = $prea -split '\.'
    $xb = $preb -split '\.'
    for ($i = 0; $i -lt [Math]::Min($xa.Count, $xb.Count); $i++) {
        $da = $xa[$i] -match '^\d+$'
        $db = $xb[$i] -match '^\d+$'
        if ($da -and $db) { $c = [Math]::Sign([long]$xa[$i] - [long]$xb[$i]) }
        elseif ($da) { $c = -1 }
        elseif ($db) { $c = 1 }
        else { $c = [Math]::Sign([string]::CompareOrdinal($xa[$i], $xb[$i])) }
        if ($c -ne 0) { return $c }
    }
    return [Math]::Sign($xa.Count - $xb.Count)
}
# Self-check, every run: a wrong order here would let a stale package through.
$order = '3.99.99', '4.0.0-beta.1', '4.0.0-beta.2', '4.0.0-beta.10', '4.0.0-rc.1', '4.0.0', '4.0.1', '4.10.0'
for ($i = 0; $i -lt $order.Count - 1; $i++) {
    if ((Compare-SemVer $order[$i] $order[$i + 1]) -ne -1 -or (Compare-SemVer $order[$i + 1] $order[$i]) -ne 1) {
        throw "Compare-SemVer is broken at $($order[$i]) < $($order[$i + 1])"
    }
}
if ((Compare-SemVer '4.0.0+x' '4.0.0') -ne 0) { throw 'Compare-SemVer is broken on build metadata' }

# --- Checks: all of them run, and every failure is listed --------------------------------
$failures = New-Object System.Collections.Generic.List[string]
$warnings = New-Object System.Collections.Generic.List[string]
function Fail([string]$m) { $failures.Add($m); Write-Host "  FAIL $m" -ForegroundColor Red }
function Warn([string]$m) { $warnings.Add($m); Write-Host "  warn $m" -ForegroundColor Yellow }
function Ok([string]$m) { Write-Host "  ok   $m" -ForegroundColor Green }
# A native command whose failure is an answer, not an error. Windows PowerShell 5.1 turns its stderr into a
# terminating error under 'Stop', so the preference is relaxed around it; $LASTEXITCODE still tells.
function Quiet([scriptblock]$command) {
    $saved = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try { & $command 2>$null } finally { $ErrorActionPreference = $saved }
}

if (-not $Root) { $Root = Split-Path -Parent $PSScriptRoot }
$Root = (Resolve-Path $Root).Path
Write-Host "$($id.Name) $Version from $Root$(if ($DryRun) { ' (dry run)' })" -ForegroundColor Cyan

# Version: three-part SemVer (Velopack and the notices both need it), and this app's major.
$isBeta = $false
if ($Version -notmatch '^(\d+)\.(\d+)\.(\d+)(-[0-9A-Za-z]+(\.[0-9A-Za-z]+)*)?$') {
    Fail "version '$Version' is not three-part SemVer (4.0.0 or 4.0.0-beta.2)"
}
elseif ([int]$Matches[1] -ne $id.Major) {
    Fail "version $Version is not a $($id.Name) version (major $($id.Major))"
}
else {
    $isBeta = [bool]$Matches[4]
    Ok "version $Version ($(if ($isBeta) { 'pre-release' } else { 'stable' }))"
}

# Channel guard. A beta on the stable channel would reach every stable user; Nuzka 4 on 'win' or 'beta'
# would share Nuzka 3's update files.
$vpkChannel = if ($isBeta) { $id.Beta } else { $id.Stable }
if ($Channel -and $Channel -ne $vpkChannel) {
    if ($App -eq 'Nuzka4' -and $Channel -in 'win', 'beta') { Fail "channel '$Channel' is Nuzka 3's; Nuzka 4 uses nuzka4-win / nuzka4-beta" }
    elseif ($App -eq 'Nuzka3' -and $Channel -like 'nuzka4-*') { Fail "channel '$Channel' is Nuzka 4's; Nuzka 3 uses win / beta" }
    else { Fail "channel '$Channel' does not fit version $Version (it goes to '$vpkChannel')" }
}

# Branch: main builds Nuzka 4, nuzka-3 builds Nuzka 3.
$branch = Quiet { git -C $Root rev-parse --abbrev-ref HEAD }
if ($LASTEXITCODE -ne 0) { Fail "$Root is not a git checkout" }
elseif ($branch -ne $id.Branch) {
    $hint = if ($App -eq 'Nuzka3') { ' (git worktree add ..\nuzka3 nuzka-3, then -Root ..\nuzka3)' } else { '' }
    Fail "$Root is on '$branch'; $($id.Name) is built from '$($id.Branch)'$hint"
}
else { Ok "branch $branch" }

# The checkout's own pack.ps1 and Updates.cs must be this app's: pack id, channel names and repo.
$packPath = Join-Path $Root 'scripts\pack.ps1'
$updatesPath = Join-Path $Root 'desktop\RovOverlay.Desktop\Services\Updates.cs'
$repoUrl = $null
if (-not (Test-Path $packPath) -or -not (Test-Path $updatesPath)) { Fail "no scripts\pack.ps1 or Updates.cs in $Root" }
else {
    $pack = Get-Content $packPath -Raw
    $packId = if ($pack -match '--packId (\S+)') { $Matches[1] } else { $null }
    $packChannels = if ($pack -match "\`$vpkChannel = if \(\`$Channel -eq 'beta'\) \{ '([^']+)' \} else \{ '([^']+)' \}") { @($Matches[1], $Matches[2]) } else { @() }
    $packOut = if ($pack -match "\`$releases = Join-Path \`$root '([^']+)'") { $Matches[1] } else { $null }
    if ($packId -ne $id.PackId) { Fail "pack.ps1 in $Root packs '$packId', not $($id.PackId)" } else { Ok "pack id $packId" }
    if ($packOut -ne $id.Out) { Fail "pack.ps1 in $Root writes to '$packOut', not $($id.Out)\" } else { Ok "output folder $($id.Out)\" }
    if ($packChannels.Count -ne 2 -or $packChannels[0] -ne $id.Beta -or $packChannels[1] -ne $id.Stable) {
        Fail "pack.ps1 in $Root uses channels '$($packChannels -join ' / ')', not $($id.Beta) / $($id.Stable)"
    }
    else { Ok "channel $vpkChannel" }

    $updates = Get-Content $updatesPath -Raw
    if ($updates -match 'RepoUrl = "([^"]+)"') { $repoUrl = $Matches[1] }
    if (-not $repoUrl) { Fail 'RepoUrl not found in Updates.cs' }
    elseif ($App -eq 'Nuzka3' -and $repoUrl -ne $nuzka3Repo) { Fail "Nuzka 3 releases go to $nuzka3Repo, but Updates.cs says $repoUrl"; $repoUrl = $null }
    elseif ($App -eq 'Nuzka4' -and $repoUrl.TrimEnd('/') -eq $nuzka3Repo) { Fail "Nuzka 4 must not release into Nuzka 3's repo ($nuzka3Repo): its betas would push 3.x updates out of sight"; $repoUrl = $null }
    else { Ok "repo $repoUrl" }
}
$repo = if ($repoUrl) { $repoUrl -replace '^https://github.com/', '' } else { $null }

# Version stamp in the source, so a build from the repo says what it is.
$csprojPath = Join-Path $Root 'desktop\RovOverlay.Desktop\RovOverlay.Desktop.csproj'
$pkgPath = Join-Path $Root 'backend\package.json'
$csprojVersion = if ((Get-Content $csprojPath -Raw) -match '<Version>([^<]+)</Version>') { $Matches[1] } else { $null }
$pkgVersion = (Get-Content $pkgPath -Raw | ConvertFrom-Json).version
$needsStamp = $csprojVersion -ne $Version -or $pkgVersion -ne $Version
if ($needsStamp -and $Publish) { Fail "source says $csprojVersion (csproj) / $pkgVersion (package.json), not ${Version}: is this the checkout the draft was built from?" }
elseif ($needsStamp) { Warn "source says $csprojVersion (csproj) / $pkgVersion (package.json): $(if ($DryRun) { 'would stamp' } else { 'stamping' }) $Version, then stop for a commit and push" }
else { Ok "source stamped $Version" }

# What goes into the build is committed and pushed.
# Untracked files count: a never-added Foo.cs would be built and shipped. Ignored ones (bin, build) do not show.
$dirty = & git -C $Root status --porcelain -- desktop backend scripts LICENSE.md docs/release-notes
if ($dirty) { Fail "uncommitted changes in what gets built:`n         $($dirty -join "`n         ")" }
else { Ok 'nothing uncommitted in desktop, backend, scripts, release notes' }
Quiet { git -C $Root fetch --quiet origin $id.Branch }
if ($LASTEXITCODE -ne 0) { Fail "origin has no '$($id.Branch)' branch: push it first" }
else {
    Quiet { git -C $Root merge-base --is-ancestor HEAD "origin/$($id.Branch)" }
    if ($LASTEXITCODE -ne 0) { Fail "HEAD is not pushed to origin/$($id.Branch)" } else { Ok "HEAD pushed to origin/$($id.Branch)" }
}

# Release notes: the installer, the Releases page and the app's "What's new" all show them.
$notesFile = Join-Path $Root "docs\release-notes\$Version.md"
if (Test-Path $notesFile) { Ok "notes docs\release-notes\$Version.md" } else { Warn "no docs\release-notes\$Version.md: the update and What's new will have nothing to show" }

# Node: pack.ps1 bundles whatever node.exe is on PATH, and node:sqlite needs 22.13 or later without a flag.
$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) { Fail 'node is not on PATH' }
else {
    $nodeVersion = (& $node.Source --version).TrimStart('v')
    if ((Compare-SemVer $nodeVersion '22.13.0') -lt 0) { Fail "node $nodeVersion ($($node.Source)) is older than 22.13.0" }
    else { Ok "node $nodeVersion ($($node.Source))" }
}

# Tools.
$vpk = Join-Path $env:USERPROFILE '.dotnet\tools\vpk.exe'
if (-not (Test-Path $vpk)) { Fail "vpk not found at $vpk (dotnet tool install -g vpk)" } else { Ok 'vpk' }
$gh = Get-Command gh -ErrorAction SilentlyContinue
if (-not $gh) { Fail 'gh (GitHub CLI) is not on PATH' }
else {
    Quiet { gh auth status } | Out-Null
    if ($LASTEXITCODE -ne 0) { Fail 'gh is not logged in (gh auth login)' } else { Ok 'gh logged in' }
}

if ($UploadOnly -and $Publish) { Fail '-UploadOnly and -Publish do not go together: upload first, install, then -Publish' }

# The release repo exists, and this version is not live on it yet. A draft of it is the upload waiting for the
# install check: -Publish makes it live, -UploadOnly deletes and redoes it (vpk cannot add to a release).
$releasedTags = @()
$draftTags = @()
$isDraft = $false
$repoRead = $false
if ($repo -and $gh) {
    $json = Quiet { gh release list --repo $repo --limit 100 --json tagName,isDraft,isPrerelease }
    if ($LASTEXITCODE -ne 0) { Fail "cannot read releases of $repo (does the repo exist?)" }
    else {
        # Windows PowerShell 5.1 hands a JSON array on as one object: unroll it, or $_.isDraft reads every release.
        $list = @($json | ConvertFrom-Json | ForEach-Object { $_ })
        $releasedTags = @($list | ForEach-Object { $_.tagName })
        $draftTags = @($list | Where-Object { $_.isDraft } | ForEach-Object { $_.tagName })
        $isDraft = $draftTags -contains "v$Version"
        $repoRead = $true
        if ($isDraft) {
            if ($Publish) { Ok "v$Version is a draft on ${repo}: publishing it" }
            elseif ($UploadOnly) { Ok "v$Version is a half-made draft on ${repo}: deleting it and uploading again" }
            else { Fail "v$Version is already a draft on ${repo}: -Publish makes it live after the install check, -UploadOnly redoes the upload" }
        }
        elseif ($releasedTags -contains "v$Version") { Fail "v$Version is already released (live) on $repo" }
        elseif ($Publish) { Fail "-Publish, but $repo has no draft v${Version}: run without -Publish first" }
        else { Ok "$repo has $($releasedTags.Count) releases, none v$Version" }
        # Velopack 1.2.0 (GithubSource.GetReleases) reads only the 10 newest releases, betas and stables together.
        # A stable pushed off that page by betas is invisible: copies still on an older stable never update.
        if ($isBeta) {
            $live = @($list | Where-Object { -not $_.isDraft -and $_.tagName -ne "v$Version" })
            $stables = @($live | Where-Object { -not $_.isPrerelease })
            if ($stables.Count -and -not @($live | Select-Object -First 9 | Where-Object { -not $_.isPrerelease }).Count) {
                Fail "this beta would push $($stables[0].tagName), the newest stable, out of the 10 newest releases Velopack reads; stable copies would stop seeing it. Delete old beta releases on $repo first, or release a stable"
            }
        }
    }
}

# Output folder: vpk builds the delta from the newest package of this channel in it, so that package must
# be one users have. A rehearsal build left there (newer, or never uploaded) is refused.
$out = Join-Path $Root $id.Out
$index = Join-Path $out "releases.$vpkChannel.json"
$packed = @()
if (Test-Path $index) {
    $packed = @((Get-Content $index -Raw | ConvertFrom-Json).Assets | Where-Object { $_.Type -eq 'Full' } | ForEach-Object { $_.Version })
}
$newer = @($packed | Where-Object { (Compare-SemVer $_ $Version) -gt 0 })
$older = @($packed | Where-Object { (Compare-SemVer $_ $Version) -lt 0 })
$newestOlder = $null
foreach ($v in $older) { if (-not $newestOlder -or (Compare-SemVer $v $newestOlder) -gt 0) { $newestOlder = $v } }
if ($newer) { Fail "$($id.Out)\ holds $($newer -join ', '), newer than $Version (a rehearsal build? move it out)" }
if ($packed -contains $Version) {
    if ($UploadOnly) { Ok "$Version already packed in $($id.Out)\: uploading it as it is" }
    elseif ($Publish) { Ok "$Version packed in $($id.Out)\" }
    else { Fail "$Version is already packed in $($id.Out)\ and vpk cannot pack it again: -UploadOnly uploads it as it is, or move it out to rebuild" }
}
elseif ($UploadOnly) { Fail "-UploadOnly, but $Version is not packed in $($id.Out)\" }
if ($newestOlder) {
    if (-not $repo) { }
    elseif (-not $repoRead) { Fail "$($id.Out)\ holds $newestOlder; cannot tell whether it was uploaded, since $repo cannot be read" }
    elseif ($releasedTags -notcontains "v$newestOlder") {
        Fail "$($id.Out)\ holds $newestOlder, which was never uploaded to $repo; the delta would be built on it (move it out)"
    }
    elseif ($draftTags -contains "v$newestOlder") {
        Fail "$($id.Out)\ holds $newestOlder, still a draft on $repo (no user has it); the delta would be built on it: -Publish it, or delete the draft and move it out"
    }
    elseif (-not $newer) { Ok "$($id.Out)\ newest on $vpkChannel is $newestOlder (released): delta from it" }
}
elseif (-not $newer -and -not ($packed -contains $Version)) { Ok "$($id.Out)\ has nothing on $vpkChannel yet: full package only, no delta" }

# --- The plan -----------------------------------------------------------------------------
$friendlyTag = if ($isBeta) { 'beta' } else { 'win' }
$friendly = @{
    "$($id.PackId)-$vpkChannel-Setup.exe" = "$($id.Friendly)-$friendlyTag-Setup.exe"
    "$($id.PackId)-$vpkChannel-Portable.zip" = "$($id.Friendly)-$friendlyTag-Portable.zip"
}
Write-Host ''
Write-Host 'Plan:' -ForegroundColor Cyan
$latestPlan = "Latest on $repo $(if ($isBeta) { 'stays where it was (the pre-release never takes it)' } else { "becomes v$Version" })"
if ($Publish) {
    Write-Host "  1. gh release edit v$Version --draft=false$(if ($isBeta) { ' --prerelease' })  (the draft goes live: installed copies get it)"
    Write-Host "  2. $latestPlan"
    Write-Host "  3. print the notices.json entry ($($id.Notice)); nothing is pushed"
}
else {
    if ($needsStamp) { Write-Host "  1. stamp $Version into the csproj and backend\package.json, then STOP: commit, push, run again" }
    Write-Host "  2. npm test in $Root\backend"
    if ($UploadOnly) { Write-Host "  3. (skip packing: $Version is already in $out)$(if ($isDraft) { "; delete the half-made draft v$Version" })" }
    else { Write-Host "  3. $packPath -Version $Version -Channel $(if ($isBeta) { 'beta' } else { 'stable' })  ->  $out" }
    Write-Host "  4. vpk upload github --repoUrl $repoUrl --channel $vpkChannel --tag v$Version --releaseName `"$($id.Name) $Version`" --publish false --pre $($isBeta.ToString().ToLower())  (a DRAFT: nobody sees it)"
    Write-Host "  5. gh release upload v$Version $(($friendly.Values | Sort-Object) -join ' ')  (then delete $(($friendly.Keys | Sort-Object) -join ', '))"
    Write-Host "  6. STOP: you install $(Join-Path $out $friendly["$($id.PackId)-$vpkChannel-Setup.exe"]) from Explorer and check it"
    Write-Host "  7. then the same command with -Publish: the draft goes live, $latestPlan"
}

if ($failures.Count) {
    Write-Host ''
    Write-Host "Refused: $($failures.Count) check(s) failed." -ForegroundColor Red
    exit 1
}
if ($DryRun) {
    Write-Host ''
    Write-Host 'Dry run: every check passed; nothing was stamped, built or uploaded.' -ForegroundColor Green
    exit 0
}

# --- Do it --------------------------------------------------------------------------------
if ($Publish) {
    $latestBefore = Quiet { gh release view --repo $repo --json tagName -q .tagName }
    if ($LASTEXITCODE -ne 0) { $latestBefore = $null }
    # A pre-release never takes Latest; a stable does, even over a higher-numbered one.
    $edit = if ($isBeta) { @('--prerelease', '--latest=false') } else { @('--latest') }
    & gh release edit "v$Version" --repo $repo --draft=false @edit
    if ($LASTEXITCODE -ne 0) { throw "publishing v$Version failed: it is still a draft (run -Publish again)" }

    # GitHub has one Latest per repo, and the landing page links it. Checked again, not trusted.
    $info = & gh release view "v$Version" --repo $repo --json isPrerelease,isDraft | ConvertFrom-Json
    if ($info.isDraft) { throw "v$Version is still a draft after publishing" }
    if ($isBeta -and -not $info.isPrerelease) { & gh release edit "v$Version" --repo $repo --prerelease }
    $latestNow = Quiet { gh release view --repo $repo --json tagName -q .tagName }
    $wanted = if ($isBeta) { $latestBefore } else { "v$Version" }
    if ($wanted -and $latestNow -ne $wanted) {
        & gh release edit $wanted --repo $repo --latest
        Write-Host "  Latest put back on $wanted (was $latestNow)" -ForegroundColor Yellow
    }

    Write-Host ''
    Write-Host "Published $($id.Name) ${Version}: $repoUrl/releases/tag/v$Version (installed copies on $vpkChannel get it now)" -ForegroundColor Green
    Write-Host ''
    Write-Host 'If users should hear about it, add an entry like this to notices.json on main'
    Write-Host "(it stays out of the other app by $($id.Notice); expires is a real date, YYYY-MM-DD, or leave it out):"
    Write-Host @"
  {
    "id": "update-$($Version -replace '\.', '-')",
    "level": "info",
    "title": { "th": "...", "en": "$($id.Name) $Version is ready" },
    "body": { "th": "...", "en": "..." },
    "url": "$repoUrl/releases/tag/v$Version",
    $($id.Notice),$(if ($App -eq 'Nuzka4' -and $isBeta) { "`n    `"channel`": `"beta`"," })
    "expires": "$((Get-Date).AddDays(30).ToString('yyyy-MM-dd'))"
  }
"@
    exit 0
}

if ($needsStamp) {
    $csproj = Get-Content $csprojPath -Raw
    [IO.File]::WriteAllText($csprojPath, ($csproj -replace '<Version>[^<]+</Version>', "<Version>$Version</Version>"))
    # package.json and package-lock.json together.
    Push-Location (Join-Path $Root 'backend')
    try { & npm version $Version --no-git-tag-version --allow-same-version | Out-Null; if ($LASTEXITCODE -ne 0) { throw 'npm version failed' } }
    finally { Pop-Location }
    Write-Host ''
    Write-Host "Stamped $Version into $csprojPath and backend\package.json (+ lock)." -ForegroundColor Yellow
    Write-Host "Commit and push them (with docs\release-notes\$Version.md), then run the same command again." -ForegroundColor Yellow
    exit 2
}

Push-Location (Join-Path $Root 'backend')
try {
    if (-not (Test-Path 'node_modules')) { & npm ci --no-audit --no-fund; if ($LASTEXITCODE -ne 0) { throw 'npm ci failed' } }
    & npm test
    if ($LASTEXITCODE -ne 0) { throw 'backend tests failed: nothing was packed' }
}
finally { Pop-Location }

if (-not $UploadOnly) {
    & $packPath -Version $Version -Channel $(if ($isBeta) { 'beta' } else { 'stable' })
    if ($LASTEXITCODE -and $LASTEXITCODE -ne 0) { throw 'pack.ps1 failed' }
}

# A half-made draft: vpk refuses to add a file the release already has, so it goes and the upload starts over.
# Only a draft: nobody can have downloaded from it.
if ($isDraft) {
    & gh release delete "v$Version" --repo $repo --yes
    if ($LASTEXITCODE -ne 0) { throw "deleting the half-made draft v$Version failed" }
}

$token = $env:GITHUB_TOKEN
if (-not $token) { $token = (& gh auth token) }
# A draft has no tag yet: GitHub makes it on publish, at this commit rather than wherever main is by then.
$commit = (& git -C $Root rev-parse HEAD)
& $vpk upload github --repoUrl $repoUrl --channel $vpkChannel --outputDir $out --tag "v$Version" `
    --releaseName "$($id.Name) $Version" --publish false --pre $($isBeta.ToString().ToLower()) `
    --targetCommitish $commit --token $token
if ($LASTEXITCODE -ne 0) { throw "vpk upload failed. Nothing to repack: run again with -UploadOnly" }

# vpk uploads only the files it made. The download people see is the app-named copy pack.ps1 made; the
# pack-id-named ones go, but the .nupkg files and releases.<channel>.json stay (installed copies fetch them).
$files = @($friendly.Values | ForEach-Object { Join-Path $out $_ } | Where-Object { Test-Path $_ })
if ($files.Count) {
    & gh release upload "v$Version" @files --repo $repo --clobber
    if ($LASTEXITCODE -ne 0) { throw 'uploading the app-named Setup failed: run again with -UploadOnly' }
    foreach ($name in $friendly.Keys) { Quiet { gh release delete-asset "v$Version" $name --repo $repo -y } | Out-Null }
}

$setup = Join-Path $out $friendly["$($id.PackId)-$vpkChannel-Setup.exe"]
Write-Host ''
Write-Host "Uploaded $($id.Name) $Version as a DRAFT on ${repo}: no installed copy and no visitor sees it yet." -ForegroundColor Green
Write-Host ''
Write-Host 'Next, by hand:' -ForegroundColor Cyan
Write-Host "  1. Install $setup from Explorer (the same file as the draft's) and check that it opens and works."
Write-Host "  2. If it does, make it live:  .\scripts\release.ps1 -Version $Version$(if ($App -ne 'Nuzka4') { " -App $App -Root $Root" }) -Publish"
Write-Host "     If it does not, delete the draft on GitHub, move $Version out of $($id.Out)\, fix, and release the next version."
