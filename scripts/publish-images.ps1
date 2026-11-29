<#
.SYNOPSIS
  Build, test, check and publish the SHARVAGYA.AI Docker images from this PC.

.DESCRIPTION
  Free alternative to the GitHub Actions workflow: everything runs locally with
  Docker. Steps:
    1. Requires a clean git working tree (so the image matches a commit).
    2. Builds the backend and frontend images (docker compose build --pull).
    3. Runs the backend tests inside the freshly built backend image.
    4. Checks both images for .env files and API-key / private-key patterns.
    5. Tags them latest, yyyy.MM.dd and sha-<commit> and pushes to Docker Hub.
    6. Confirms Docker Hub serves the same image that was built.

  Needs Docker Desktop running and `docker login` done as the image owner.
  The frontend build reads NEXT_PUBLIC_GOOGLE_CLIENT_ID from .env.

.PARAMETER DryRun
  Do everything except tagging and pushing.

.PARAMETER Namespace
  Docker Hub user or organisation that owns the images.

.EXAMPLE
  .\scripts\publish-images.ps1 -DryRun
  .\scripts\publish-images.ps1
#>
[CmdletBinding()]
param(
    [switch]$DryRun,
    [string]$Namespace = 'shashwatmishra062'
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $repoRoot

function Write-Step([string]$text) { Write-Host "`n==> $text" -ForegroundColor Cyan }
function Stop-Publish([string]$text) { Write-Host "ERROR: $text" -ForegroundColor Red; exit 1 }
function Invoke-Native {
    param([string]$File, [string[]]$Arguments)
    & $File @Arguments
    if ($LASTEXITCODE -ne 0) { Stop-Publish "$File $($Arguments -join ' ') failed (exit $LASTEXITCODE)" }
}

# Local images built by docker-compose.yml, and their Docker Hub names.
$images = @(
    @{ Local = 'sharvagya-backend:local'; Remote = "$Namespace/sharvagya-backend" },
    @{ Local = 'sharvagyaai-frontend:latest'; Remote = "$Namespace/sharvagya-frontend" }
)

Write-Step 'Checking git and Docker'
$dirty = git status --porcelain
if ($dirty) {
    if (-not $DryRun) { Stop-Publish 'Uncommitted changes found. Commit or stash them first so the image matches a commit.' }
    Write-Host 'Note: uncommitted changes present (allowed for a dry run only).' -ForegroundColor Yellow
}
$sha = (git rev-parse --short HEAD).Trim()
$branch = (git rev-parse --abbrev-ref HEAD).Trim()
if ($branch -ne 'master') { Write-Host "Note: publishing from branch '$branch', not master." -ForegroundColor Yellow }
docker info --format '{{.ServerVersion}}' | Out-Null
if ($LASTEXITCODE -ne 0) { Stop-Publish 'Docker is not running. Start Docker Desktop first.' }
$date = Get-Date -Format 'yyyy.MM.dd'
$tags = @('latest', $date, "sha-$sha")
Write-Host "Commit $sha on $branch; tags: $($tags -join ', ')"

Write-Step 'Building images'
Invoke-Native docker @('compose', 'build', '--pull', 'backend', 'frontend')

Write-Step 'Running backend tests in the built image'
$testsDir = (Join-Path $repoRoot 'backend\tests')
Invoke-Native docker @('run', '--rm', '-u', '0', '-v', "${testsDir}:/app/tests:ro", '--entrypoint', 'sh',
    'sharvagya-backend:local', '-c',
    'pip install -q --root-user-action=ignore pytest >/dev/null && cd /app && python -m pytest tests -q -p no:cacheprovider')

Write-Step 'Checking images for secrets'
$pattern = 'gsk_[A-Za-z0-9]{20,}|sk-or-v1-[a-f0-9]{20,}|sk-[A-Za-z0-9]{20,}|nvapi-[A-Za-z0-9_-]{20,}|dckr_pat_[A-Za-z0-9_-]{10,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY'
# The check runs as a small shell script mounted into each image. It is
# written to a temp file (LF line endings) because Windows PowerShell 5.1
# mangles double quotes in arguments passed to native programs.
$scanLines = @(
    'set -u',
    'envs=$(find / -xdev \( -name .env -o -name ".env.*" \) ! -name .env.example 2>/dev/null | grep -v /node_modules/ || true)',
    'keys=$(find /app -path /app/node_modules -prune -o -type f -print 2>/dev/null | xargs grep -lsE "$PAT" 2>/dev/null || true)',
    'if [ -n "$envs$keys" ]; then printf "%s\n%s\n" "$envs" "$keys"; exit 3; fi',
    'echo clean'
)
$scanDir = Join-Path ([IO.Path]::GetTempPath()) ('sharvagya-scan-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $scanDir | Out-Null
[IO.File]::WriteAllText((Join-Path $scanDir 'scan.sh'), (($scanLines -join "`n") + "`n"))
try {
    foreach ($image in $images) {
        Write-Host -NoNewline "$($image.Local): "
        & docker run --rm -e "PAT=$pattern" -v "${scanDir}:/scan:ro" --entrypoint sh $image.Local /scan/scan.sh
        if ($LASTEXITCODE -ne 0) { Stop-Publish "$($image.Local) contains an env file or a key-like value (listed above), or the check could not run. Nothing was pushed." }
    }
}
finally {
    Remove-Item -Recurse -Force $scanDir -ErrorAction SilentlyContinue
}

if ($DryRun) {
    Write-Step 'Dry run finished: build, tests and secret check passed. Nothing was pushed.'
    exit 0
}

Write-Step 'Tagging and pushing to Docker Hub'
foreach ($image in $images) {
    foreach ($tag in $tags) {
        Invoke-Native docker @('tag', $image.Local, "$($image.Remote):$tag")
        Invoke-Native docker @('push', '--quiet', "$($image.Remote):$tag")
    }
}

Write-Step 'Verifying Docker Hub'
foreach ($image in $images) {
    $localId = (docker image inspect $image.Local --format '{{.Id}}').Trim()
    $remote = "$($image.Remote):sha-$sha"
    $digests = docker image inspect $remote --format '{{range .RepoDigests}}{{println .}}{{end}}'
    $digest = $digests | Where-Object { $_ -like "$($image.Remote)@*" } | Select-Object -First 1
    if (-not $digest) { Stop-Publish "Docker Hub did not return a digest for $remote" }
    Write-Host "$remote -> $digest (local id $($localId.Substring(7, 12)))"
}

Write-Step "Published commit $sha. Set SHARVAGYA_VERSION=sha-$sha on the server to run exactly this build."
