<#
.SYNOPSIS
    Aegis ETL SaaS Deployment Script for Windows PowerShell.
.DESCRIPTION
    Automates the process of committing/pushing to GitHub and building/pushing production
    images to Docker Hub. Supports dry-run execution.
.PARAMETER DockerRepo
    The Docker Hub repository prefix/namespace. Example: "username/aegis-etl".
.PARAMETER Tag
    The image version tag to apply. Defaults to the short git commit SHA.
.PARAMETER DryRun
    If specified, shows the commands that would be executed without running them.
.PARAMETER Force
    If specified, allows pushing docker images even if the git status is dirty.
.PARAMETER NoGit
    If specified, bypasses all Git-related checkout, commit, and push steps.
.PARAMETER NoDocker
    If specified, bypasses all Docker login, build, and push steps.
.EXAMPLE
    .\scripts\deploy.ps1 -DockerRepo "username/aegis-etl" -DryRun
#>

param (
    [Parameter(Mandatory=$false)]
    [string]$DockerRepo = "mohanrajvelu/aegis-etl",

    [Parameter(Mandatory=$false)]
    [string]$Tag = "",

    [Parameter(Mandatory=$false)]
    [string]$CommitMessage = "",

    [Parameter(Mandatory=$false)]
    [switch]$DryRun,

    [Parameter(Mandatory=$false)]
    [switch]$Force,

    [Parameter(Mandatory=$false)]
    [switch]$NoGit,

    [Parameter(Mandatory=$false)]
    [switch]$NoDocker
)

$ErrorActionPreference = "Stop"

# Helper for colorful logging
function Write-Header ($text) {
    Write-Host "`n=== $text ===" -ForegroundColor Cyan
}

function Write-Info ($text) {
    Write-Host "   $text" -ForegroundColor White
}

function Write-Success ($text) {
    Write-Host "✅ $text" -ForegroundColor Green
}

function Write-WarningLocal ($text) {
    Write-Host "⚠️  $text" -ForegroundColor Yellow
}

function Write-ErrorLocal ($text) {
    Write-Host "❌ $text" -ForegroundColor Red
}

Write-Header "Aegis ETL SaaS Deployment Script"

# Determine path
$RootDirectory = Resolve-Path "$PSScriptRoot\.." | Select-Object -ExpandProperty Path
Write-Info "Working Directory: $RootDirectory"

# ── 1. Check Git Status ──
if (-not $NoGit) {
    Write-Header "Step 1: Git Status & Sync"
    
    # Check if in a git repo
    $isGitRepo = $false
    try {
        $gitCheck = git -C $RootDirectory rev-parse --is-inside-work-tree 2>$null
        if ($gitCheck -eq "true") { $isGitRepo = $true }
    } catch {}

    if (-not $isGitRepo) {
        Write-WarningLocal "Not a Git repository. Skipping Git operations."
        $NoGit = $true
    } else {
        # Fetch current git branch name
        $Branch = git -C $RootDirectory rev-parse --abbrev-ref HEAD
        Write-Info "Active Branch: $Branch"

        # Check for dirty working tree
        $gitStatus = git -C $RootDirectory status --porcelain
        if ($gitStatus) {
            Write-WarningLocal "Working directory has uncommitted changes:"
            $gitStatus | ForEach-Object { Write-Info $_ }

            if ($Force) {
                Write-WarningLocal "Bypassing automatic commit check due to -Force flag (only already committed changes will be pushed)."
            } else {
                if ([string]::IsNullOrEmpty($CommitMessage)) {
                    $CommitMessage = "deploy: automatic deployment commit"
                }
                
                if ($DryRun) {
                    Write-Info "[DRY-RUN] Would run: git add -A"
                    Write-Info "[DRY-RUN] Would run: git commit -m `"$CommitMessage`""
                } else {
                    Write-Info "Staging and committing changes..."
                    git -C $RootDirectory add -A
                    git -C $RootDirectory commit -m "$CommitMessage"
                    Write-Success "Committed changes successfully: $CommitMessage"
                }
            }
        }

        # Determine default tag if not specified
        if ([string]::IsNullOrEmpty($Tag)) {
            $Tag = git -C $RootDirectory rev-parse --short HEAD
            Write-Info "No tag specified. Defaulting to short commit SHA: $Tag"
        }

        # Git push operation
        if ($DryRun) {
            Write-Info "[DRY-RUN] Would run: git push origin $Branch"
        } else {
            Write-Info "Pushing latest commits to GitHub (origin $Branch)..."
            git -C $RootDirectory push origin $Branch
            Write-Success "Pushed successfully to GitHub branch $Branch"
        }
    }
}

if ([string]::IsNullOrEmpty($Tag)) {
    $Tag = "latest"
    Write-Info "No Git repo and no tag specified. Defaulting to: $Tag"
}

# ── 2. Docker Hub Authentication & Build & Push ──
if (-not $NoDocker) {
    Write-Header "Step 2: Docker Hub Image Build & Push"
    Write-Info "Docker Repository: $DockerRepo"
    Write-Info "Image Tags: $Tag and latest"

    # Docker Hub login check
    $dockerConfig = "$env:USERPROFILE\.docker\config.json"
    $isLoggedIn = $false
    if (Test-Path $dockerConfig) {
        $configContent = Get-Content $dockerConfig -Raw | ConvertFrom-Json
        if ($configContent.auths) {
            $isLoggedIn = $true
        }
    }

    if (-not $isLoggedIn) {
        Write-WarningLocal "Docker doesn't seem to have saved credentials. Attempting docker login..."
        if ($DryRun) {
            Write-Info "[DRY-RUN] Would run: docker login"
        } else {
            docker login
        }
    } else {
        Write-Info "Already logged in to Docker Hub."
    }

    # Define build targets and docker files
    $Builds = @(
        @{
            Name = "fastapi-backend-unified"
            Context = $RootDirectory
            DockerFile = "$RootDirectory\backend\Dockerfile"
            Target = "production"
            RepoSuffix = "backend-unified"
        },
        @{
            Name = "backend-standalone"
            Context = $RootDirectory
            DockerFile = "$RootDirectory\backend\Dockerfile"
            Target = "builder" # Base setup for standalone running
            RepoSuffix = "backend-standalone"
        },
        @{
            Name = "frontend-standalone"
            Context = "$RootDirectory\frontend"
            DockerFile = "$RootDirectory\frontend\Dockerfile"
            Target = ""
            RepoSuffix = "frontend-standalone"
        }
    )

    foreach ($Build in $Builds) {
        $ImageName = $DockerRepo
        $VersionTag = "$($Build.RepoSuffix)-$Tag"
        $LatestTag = "$($Build.RepoSuffix)-latest"
        Write-Info "Configuring build for: $($Build.Name)"
        Write-Info "  → Image: ${ImageName} (Tags: ${VersionTag}, ${LatestTag})"
        
        $buildCmd = "docker build"
        if ($Build.Target) {
            $buildCmd += " --target $($Build.Target)"
        }
        $buildCmd += " -t ${ImageName}:${VersionTag} -t ${ImageName}:${LatestTag} -f $($Build.DockerFile) $($Build.Context)"

        # Run Build
        if ($DryRun) {
            Write-Info "[DRY-RUN] Would build: $buildCmd"
        } else {
            Write-Info "Building $($Build.Name)..."
            # Split buildCmd arguments manually for proper run execution
            $buildArgs = @()
            if ($Build.Target) {
                $buildArgs += "--target", $Build.Target
            }
            $buildArgs += "-t", "${ImageName}:${VersionTag}", "-t", "${ImageName}:${LatestTag}", "-f", $Build.DockerFile, $Build.Context
            
            & docker build @buildArgs
            Write-Success "Built $($Build.Name) successfully."
        }

        # Run Push
        if ($DryRun) {
            Write-Info "[DRY-RUN] Would push: docker push ${ImageName}:${VersionTag}"
            Write-Info "[DRY-RUN] Would push: docker push ${ImageName}:${LatestTag}"
        } else {
            Write-Info "Pushing tags to Docker Hub..."
            docker push "${ImageName}:${VersionTag}"
            docker push "${ImageName}:${LatestTag}"
            Write-Success "Pushed ${ImageName}:${VersionTag} successfully."
        }
    }
}

Write-Header "Deployment Pipeline Finished!"
if ($DryRun) {
    Write-Success "Dry-run verification completed successfully."
} else {
    Write-Success "All code and Docker images deployed successfully."
}
