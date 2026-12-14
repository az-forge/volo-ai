# Installs Volo AI on Windows (x86_64):
#
#   irm https://github.com/az-forge/volo-ai/releases/latest/download/install.ps1 | iex
#
# Downloads the latest release installer, checks its sha256, and runs it
# silently. Running it again updates the install in place.
#
# Keep this file ASCII without a byte-order mark: it runs through `irm | iex`,
# where Windows PowerShell 5.1 can misread UTF-8 and turn a mark or a
# non-ASCII character into stray text.
$ErrorActionPreference = "Stop"

$releases = if ($env:VOLO_AI_RELEASES_URL) { $env:VOLO_AI_RELEASES_URL } else {
    "https://github.com/az-forge/volo-ai/releases/latest/download"
}
$target = "windows-x64"

function Fail($message) {
    Write-Error "volo-ai: $message"
    exit 1
}

Write-Host "Checking the latest release ..."

# The release names its installers in latest.json so the installer never
# guesses a version number.
$manifestUrl = "$releases/latest.json"
try {
    $manifest = Invoke-RestMethod -Uri $manifestUrl -UseBasicParsing
} catch {
    Fail "cannot read $manifestUrl"
}
$url = $manifest.targets.$target.url
$sha = $manifest.targets.$target.sha256
if (-not $url) { Fail "the release has no $target build" }

$temp = Join-Path $env:TEMP "volo-ai-install-$([guid]::NewGuid().ToString('N'))"
New-Item -ItemType Directory -Force $temp | Out-Null
try {
    $installer = Join-Path $temp "volo-ai-installer.exe"
    Write-Host "Downloading Volo AI $($manifest.version) for $target ..."
    # curl.exe renders a live percentage bar; it is built into modern Windows
    # and matched as an Application so the PowerShell `curl` alias cannot shadow it.
    $curl = Get-Command "curl.exe" -CommandType Application -ErrorAction SilentlyContinue
    if ($curl) {
        & $curl.Source -fSL --progress-bar -o $installer -- $url
        if ($LASTEXITCODE -ne 0 -or -not (Test-Path $installer)) { Fail "download failed" }
    } else {
        $savedProgress = $ProgressPreference
        $ProgressPreference = "Continue"
        try {
            Invoke-WebRequest -Uri $url -OutFile $installer -UseBasicParsing
        } finally {
            $ProgressPreference = $savedProgress
        }
    }
    Write-Host "Verifying the download ..."
    $actual = (Get-FileHash $installer -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($actual -ne $sha) { Fail "sha256 mismatch: expected $sha, got $actual" }

    if (Get-Process -Name "volo-ai-desktop" -ErrorAction SilentlyContinue) {
        Fail "quit Volo AI before installing the update"
    }
    Write-Host "Installing Volo AI $($manifest.version) ..."
    $process = Start-Process -FilePath $installer -ArgumentList "/S" -Wait -PassThru
    if ($process.ExitCode -ne 0) { Fail "installer exited with code $($process.ExitCode)" }

    Write-Host ""
    Write-Host "  Volo AI $($manifest.version) installed successfully!" -ForegroundColor Green
    Write-Host ""
    Write-Host "  Launch Volo AI from the Start menu." -ForegroundColor Gray
    Write-Host ""
} finally {
    Remove-Item -Recurse -Force $temp -ErrorAction SilentlyContinue
}
