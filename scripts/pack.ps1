# Builds an installable Nuzka and, optionally, publishes it as the update
# feed users receive.
#
#   .\scripts\pack.ps1 -Version 4.0.0-beta.1 -Channel beta
#   .\scripts\pack.ps1 -Version 4.0.0-beta.1 -Channel beta -Publish   # uploads to Nuzka 4's release repo
#
# This builds Nuzka 4 (pack id Nuzka4, Nuzka4.exe, its own release repo). Nuzka 3 (RovOverlayTool3) is
# built from the nuzka-3 branch, never from here.
#
# What ends up in the bundle: the WPF app (self-contained, so no .NET to install), the
# Node backend with only its production packages, and node.exe itself. Nothing on the
# machine that runs this script is required on the machine that installs it.
#
# Everything is staged into a fresh folder rather than packed from the repo, because the
# repo's backend/node_modules carries development packages, and public/images holds
# whatever teams the builder happened to upload while testing. Those are the builder's
# own data and must never be shipped: see EXCLUDED below and the guard in
# backend/tests/media.test.ts.

[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$Version,
    [ValidateSet('stable', 'beta')][string]$Channel = 'stable',
    [switch]$Publish,
    # Read from UpdateService.RepoUrl, the one place Nuzka 4's release repo is named.
    [string]$RepoUrl
)

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$stage = Join-Path $root 'publish'
$app = Join-Path $stage 'app'
# Its own folder: vpk builds deltas from whatever packages sit in the output folder, and releases\
# holds Nuzka 3's.
$releases = Join-Path $root 'releases-4'
if (-not $RepoUrl) {
    $updates = Get-Content (Join-Path $root 'desktop\RovOverlay.Desktop\Services\Updates.cs') -Raw
    if ($updates -notmatch 'RepoUrl = "([^"]+)"') { throw 'RepoUrl not found in Updates.cs' }
    $RepoUrl = $Matches[1]
}
$dotnet = 'C:\Program Files\dotnet\dotnet.exe'
$vpk = Join-Path $env:USERPROFILE '.dotnet\tools\vpk.exe'
$nodeExe = (Get-Command node).Source

# Never Nuzka 3's 'win' and 'beta' (UpdateService.StableChannel / BetaChannel), so the apps' feeds never cross.
$vpkChannel = if ($Channel -eq 'beta') { 'nuzka4-beta' } else { 'nuzka4-win' }
$friendlyTag = if ($Channel -eq 'beta') { 'beta' } else { 'win' }

# Images the operator uploaded. They live in the same folders as the app's own art, so
# they are removed by name after the copy rather than filtered during it.
$uploadDirs = @('team-logos', 'skins', 'fonts', 'layout-images')

# The HTML operator pages v2 shipped. Every one has a native screen now, so shipping them
# would hand users a second way to drive the app that nobody maintains.
#
# The overlays OBS loads are NOT here and must never be: overlay, overlay-1440, result,
# overlay-prev, overlay-standings, overlay-matchup, overlay-team-drafts, overlay-team-card, overlay-teams,
# overlay-analytics, overlay-scene, overlay-vs, overlay-lower-third, overlay-scoreboard.
#
# Two more pages stay on purpose, because nothing replaced them:
#   sfx-test.html  a sound check, a troubleshooting tool rather than an operator screen.
#   guide.html     the manual. The native Guide screen has a button that opens it in a
#                  browser, which is how it gets read on a second monitor while the app
#                  itself is showing the control panel.
# Guarded by backend/tests/packaging.test.ts.
$operatorPages = @(
    'home.html', 'control.html', 'teams.html', 'team.html', 'tournament.html',
    'tournament-drafts.html', 'bracket.html', 'analytics.html', 'design.html',
    'hotkeys.html'
)

Write-Host "Nuzka 4 $Version ($Channel) -> $RepoUrl" -ForegroundColor Cyan

# --- 1. A clean stage -------------------------------------------------------------
if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
New-Item -ItemType Directory -Path $app -Force | Out-Null

# --- 2. The desktop app -----------------------------------------------------------
Write-Host '  building the app…'
& $dotnet publish (Join-Path $root 'desktop\RovOverlay.Desktop\RovOverlay.Desktop.csproj') `
    -c Release -r win-x64 --self-contained true `
    -p:Version=$Version -p:PublishSingleFile=false `
    -o $app | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'dotnet publish failed' }

# --- 3. The backend ---------------------------------------------------------------
# TypeScript is compiled from the repo, then only the output is copied.
Write-Host '  building the backend…'
Push-Location (Join-Path $root 'backend')
try {
    & npm run build | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'npm run build failed' }
}
finally { Pop-Location }

$backend = Join-Path $app 'backend'
New-Item -ItemType Directory -Path $backend -Force | Out-Null
foreach ($item in @('build', 'public', 'server.js', 'package.json', 'package-lock.json')) {
    Copy-Item (Join-Path $root "backend\$item") -Destination $backend -Recurse -Force
}

# The operator's own uploads, stripped after the copy. An installer that shipped these
# would hand every user the logos of whichever teams the builder was testing with.
foreach ($dir in $uploadDirs) {
    $path = Join-Path $backend "public\images\$dir"
    if (Test-Path $path) {
        Get-ChildItem $path -File | Where-Object { $_.Name -ne 'README.md' } | Remove-Item -Force
    }
}

# Sounds: only Nuzka's own three files ship, in sounds-builtin. The old user folder
# public\images\sounds never ships (the builder's own files or README would land in
# every install); the backend copies anything a user still keeps there into their
# %APPDATA% sounds folder at start.
$oldSounds = Join-Path $backend 'public\images\sounds'
if (Test-Path $oldSounds) { Remove-Item $oldSounds -Recurse -Force }
$builtinSounds = Join-Path $backend 'public\sounds-builtin'
$shippedSounds = @('pick.mp3', 'ban.mp3', 'timer-warning.mp3')
Get-ChildItem $builtinSounds -File | Where-Object { $shippedSounds -notcontains $_.Name } | Remove-Item -Force
foreach ($sound in $shippedSounds) {
    if (-not (Test-Path (Join-Path $builtinSounds $sound))) { throw "missing shipped sound $sound" }
}

# The guide the native Guide screen reads (GuideViewModel: backend\docs\USER_GUIDE.md).
New-Item -ItemType Directory -Path (Join-Path $backend 'docs') -Force | Out-Null
Copy-Item (Join-Path $root 'backend\docs\USER_GUIDE.md') -Destination (Join-Path $backend 'docs') -Force

# The replaced operator pages. Their routes stay and answer with a line saying where the
# screen went, so an old bookmark explains itself instead of failing.
foreach ($page in $operatorPages) {
    $path = Join-Path $backend "public\$page"
    if (Test-Path $path) { Remove-Item $path -Force }
}

# Production packages only: a clean install from the lockfile, not a copy of the repo's
# node_modules, which still carries v2's Electron packages.
Write-Host '  installing production packages…'
Push-Location $backend
try {
    & npm ci --omit=dev --no-audit --no-fund | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'npm ci failed' }
    # The bundle's backend reports this build's version: overlays reload in OBS when it changes after an update,
    # and betas never bumped the repo's package.json (3.4.0-beta.1 to beta.4 all said 3.3.1).
    & npm pkg set "version=$Version" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'npm pkg set version failed' }
}
finally { Pop-Location }
Remove-Item (Join-Path $backend 'package-lock.json') -Force

# --- 4. Node itself ---------------------------------------------------------------
# The backend is what serves the overlays to OBS, so the user cannot be asked to install
# Node first. BackendHost looks here before it looks at PATH.
Write-Host "  bundling node ($nodeExe)…"
New-Item -ItemType Directory -Path (Join-Path $backend 'runtime') -Force | Out-Null
Copy-Item $nodeExe -Destination (Join-Path $backend 'runtime\node.exe') -Force

# --- 5. Pack ----------------------------------------------------------------------
# Release notes appear in the installer and on the Releases page. A version without a
# notes file still packs; it just ships without them.
$notesArgs = @()
$notesFile = Join-Path $root "docs\release-notes\$Version.md"
if (Test-Path $notesFile) {
    $notesArgs = @('--releaseNotes', $notesFile)
    Write-Host "  notes: docs\release-notes\$Version.md"
}
else {
    Write-Host "  no release notes at docs\release-notes\$Version.md" -ForegroundColor Yellow
}

Write-Host '  packing…'
& $vpk pack `
    --packId Nuzka4 `
    --packVersion $Version `
    --packDir $app `
    --packTitle 'Nuzka 4' `
    --packAuthors 'LazyAF' `
    --mainExe Nuzka4.exe `
    --icon (Join-Path $root 'backend\public\images\app-icon.ico') `
    --instLicense (Join-Path $root 'LICENSE.md') `
    --channel $vpkChannel `
    --outputDir $releases @notesArgs
if ($LASTEXITCODE -ne 0) { throw 'vpk pack failed' }

# Velopack names the installer after the pack id and channel (Nuzka4-nuzka4-win-Setup.exe). The download
# people see is a copy under a plain name, Nuzka4-win-Setup.exe or Nuzka4-beta-Setup.exe.
$friendly = @{
    "Nuzka4-$vpkChannel-Setup.exe" = "Nuzka4-$friendlyTag-Setup.exe"
    "Nuzka4-$vpkChannel-Portable.zip" = "Nuzka4-$friendlyTag-Portable.zip"
}
$friendlyFiles = @()
foreach ($name in $friendly.Keys) {
    $from = Join-Path $releases $name
    if (Test-Path $from) {
        $to = Join-Path $releases $friendly[$name]
        if ($name -like "*Setup.exe") { & (Join-Path $PSScriptRoot "build-setup.ps1") -VelopackSetup $from -Output $to -Version $Version | Out-Null }
        else { Copy-Item $from $to -Force }
        $friendlyFiles += $to
    }
}

Write-Host "  done: $releases" -ForegroundColor Green

# --- 6. Publish -------------------------------------------------------------------
# Uploading is the moment users start receiving this build, so it is never automatic.
if ($Publish) {
    Write-Host '  uploading to GitHub Releases…'
    # vpk needs a token; the gh CLI on this machine is already logged in, so use its token unless one is set.
    # (3.2.2's first publish stopped here after packing, and a repack of the same version is refused.)
    # A beta must go up as a pre-release. Otherwise GitHub makes it the repo's Latest release and the stable
    # channel, which only reads non-pre-releases, would look for its update files in a beta release.
    $preFlag = if ($Channel -eq 'beta') { 'true' } else { 'false' }
    $token = $env:GITHUB_TOKEN
    if (-not $token) { $token = (& gh auth token) }
    if (-not $token) { throw 'no GitHub token: set GITHUB_TOKEN or run gh auth login' }
    & $vpk upload github `
        --repoUrl $RepoUrl `
        --channel $vpkChannel `
        --outputDir $releases `
        --tag "v$Version" `
        --releaseName "Nuzka 4 $Version" `
        --publish true `
        --pre $preFlag `
        --token $token
    if ($LASTEXITCODE -ne 0) { throw 'vpk upload failed' }
    # vpk uploads only the files it made; add the Nuzka-named copies to the same release.
    if ($friendlyFiles.Count -gt 0) {
        & gh release upload "v$Version" @friendlyFiles --repo ($RepoUrl -replace '^https://github.com/', '') --clobber
        if ($LASTEXITCODE -ne 0) { throw 'uploading the Nuzka-named installer failed' }
        # The old-named Setup.exe / Portable.zip are the same bytes under the pack id's name; the user asked
        # for them off the release page (2026-09-30). The .nupkg files and releases.<channel>.json must stay:
        # installed copies download the update by those exact names.
        foreach ($name in $friendly.Keys) {
            & gh release delete-asset "v$Version" $name --repo ($RepoUrl -replace '^https://github.com/', '') -y | Out-Null
        }
    }
    Write-Host '  published.' -ForegroundColor Green
}
else {
    Write-Host "  not published. Add -Publish when this build is meant to reach users." -ForegroundColor Yellow
}
