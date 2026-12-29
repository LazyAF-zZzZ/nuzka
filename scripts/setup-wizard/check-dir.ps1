# Self-check for the wizard's install-folder rule (Wizard.cs ResolveDir), on throwaway folders in %TEMP%.
# Compiles the wizard (build-setup.ps1 -PreviewOnly), loads it and calls ResolveDir; installs nothing.
#   .\scripts\setup-wizard\check-dir.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
& (Join-Path $root 'scripts\build-setup.ps1') -PreviewOnly -Version 0.0.0 | Out-Null
$asm = [Reflection.Assembly]::Load([IO.File]::ReadAllBytes((Join-Path $root 'publish\setup-wizard\NuzkaSetupWizard.exe')))
$resolve = $asm.GetType('NuzkaSetup.WizardWindow').GetMethod('ResolveDir', [Reflection.BindingFlags]'NonPublic,Static')

$t = Join-Path $env:TEMP ("nuzka-check-dir-" + [guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory "$t\empty", "$t\games", "$t\ours\current", "$t\other", "$t\games2\Nuzka4", "$t\default" | Out-Null
'x' | Set-Content "$t\games\save.dat"; 'x' | Set-Content "$t\ours\current\Nuzka4.exe"; 'x' | Set-Content "$t\other\Update.exe"
'x' | Set-Content "$t\games2\keep.txt"; 'x' | Set-Content "$t\games2\Nuzka4\keep.txt"; 'x' | Set-Content "$t\default\leftover.txt"

$failed = 0
function Check($dir, $wantDir, $wantProblem) {
    $a = [object[]]@($dir, "$t\default", 'Nuzka4', 'Nuzka4.exe', 'Nuzka 4', $null)
    $got = $resolve.Invoke($null, $a)
    $ok = ($got -eq $wantDir) -and ([bool]$a[5] -eq $wantProblem)
    if (-not $ok) { $script:failed++ }
    Write-Host ("  {0} {1} -> {2}{3}" -f $(if ($ok) { 'ok  ' } else { 'FAIL' }), $dir, $got, $(if ($a[5]) { "  ($($a[5]))" }))
}
try {
    Check "$t\empty" "$t\empty" $false            # empty: as is
    Check "$t\new" "$t\new" $false                # missing: as is
    Check "$t\empty\" "$t\empty" $false           # trailing \ trimmed
    Check "$t\games" "$t\games\Nuzka4" $false     # someone's files: a Nuzka4 folder inside
    Check "$t\ours" "$t\ours" $false              # our earlier install: over it
    Check "$t\other" "$t\other" $true             # another Velopack app: refused
    Check "$t\games2" "$t\games2\Nuzka4" $true    # Nuzka4 inside is not empty either: refused
    Check "$t\default" "$t\default" $false        # the default folder: always as is
    $drive = [IO.Path]::GetPathRoot($t)
    Check $drive (Join-Path $drive 'Nuzka4') $false  # a drive root: never as is, never "D:\"
}
finally { Remove-Item $t -Recurse -Force }
if ($failed) { Write-Host "$failed check(s) failed" -ForegroundColor Red; exit 1 }
Write-Host 'ResolveDir: all checks passed' -ForegroundColor Green
