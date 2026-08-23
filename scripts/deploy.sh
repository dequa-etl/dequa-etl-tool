#!/bin/bash
# =============================================================================
# Dequa ETL SaaS Deployment Script for Unix / macOS / WSL
# =============================================================================
set -e

# Initialize default parameters
DOCKER_REPO="mohanrajvelu/dequa-etl"
TAG=""
COMMIT_MESSAGE=""
DRY_RUN=false
FORCE=false
NO_GIT=false
NO_DOCKER=false

# Helper colors for formatting
CYAN='\033[0;36m'
WHITE='\033[0;37m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

log_header() { echo -e "\n${CYAN}=== $1 ===${NC}"; }
log_info() { echo -e "   ${WHITE}$1${NC}"; }
log_success() { echo -e "✅ ${GREEN}$1${NC}"; }
log_warning() { echo -e "⚠️  ${YELLOW}$1${NC}"; }
log_error() { echo -e "❌ ${RED}$1${NC}"; }

# Parse arguments
while [[ $# -gt 0 ]]; do
  case $1 in
    --repo)
      DOCKER_REPO="$2"
      shift 2
      ;;
    --tag)
      TAG="$2"
      shift 2
      ;;
    --message|-m)
      COMMIT_MESSAGE="$2"
      shift 2
      ;;
    --dry-run)
      DRY_RUN=true
      shift
      ;;
    --force)
      FORCE=true
      shift
      ;;
    --no-git)
      NO_GIT=true
      shift
      ;;
    --no-docker)
      NO_DOCKER=true
      shift
      ;;
    *)
      log_error "Unknown option: $1"
      exit 1
      ;;
  esac
done

log_header "Dequa ETL SaaS Deployment Script"

# Resolve root directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(dirname "$SCRIPT_DIR")"
log_info "Working Directory: $ROOT_DIR"

# ── 1. Check Git Status ──
if [ "$NO_GIT" = false ]; then
  log_header "Step 1: Git Status & Sync"
  
  if ! git -C "$ROOT_DIR" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    log_warning "Not a Git repository. Skipping Git operations."
    NO_GIT=true
  else
    BRANCH=$(git -C "$ROOT_DIR" rev-parse --abbrev-ref HEAD)
    log_info "Active Branch: $BRANCH"

    # Check for dirty tree
    GIT_STATUS=$(git -C "$ROOT_DIR" status --porcelain)
    if [ -n "$GIT_STATUS" ]; then
      log_warning "Working directory has uncommitted changes:"
      echo "$GIT_STATUS" | while read -r line; do log_info "$line"; done

      if [ "$FORCE" = true ]; then
        log_warning "Bypassing automatic commit check due to --force flag (only already committed changes will be pushed)."
      else
        if [ -z "$COMMIT_MESSAGE" ]; then
          COMMIT_MESSAGE="deploy: automatic deployment commit"
        fi
        
        if [ "$DRY_RUN" = true ]; then
          log_info "[DRY-RUN] Would run: git add -A"
          log_info "[DRY-RUN] Would run: git commit -m \"$COMMIT_MESSAGE\""
        else
          log_info "Staging and committing changes..."
          git -C "$ROOT_DIR" add -A
          git -C "$ROOT_DIR" commit -m "$COMMIT_MESSAGE"
          log_success "Committed changes successfully: $COMMIT_MESSAGE"
        fi
      fi
    fi

    # Determine default tag
    if [ -z "$TAG" ]; then
      TAG=$(git -C "$ROOT_DIR" rev-parse --short HEAD)
      log_info "No tag specified. Defaulting to short commit SHA: $TAG"
    fi

    # Git push
    if [ "$DRY_RUN" = true ]; then
      log_info "[DRY-RUN] Would run: git push origin $BRANCH"
    else
      log_info "Pushing latest commits to GitHub (origin $BRANCH)..."
      git -C "$ROOT_DIR" push origin "$BRANCH"
      log_success "Pushed successfully to GitHub branch $BRANCH"
    fi
  fi
fi

if [ -z "$TAG" ]; then
  TAG="latest"
  log_info "No Git repo and no tag specified. Defaulting to: $TAG"
fi

# ── 2. Docker Hub Build & Push ──
if [ "$NO_DOCKER" = false ]; then
  log_header "Step 2: Docker Hub Image Build & Push"
  log_info "Docker Repository: $DOCKER_REPO"
  log_info "Image Tags: $TAG and latest"

  # Docker Login Check
  DOCKER_CONFIG_FILE="$HOME/.docker/config.json"
  IS_LOGGED_IN=false
  if [ -f "$DOCKER_CONFIG_FILE" ]; then
    if grep -q "auths" "$DOCKER_CONFIG_FILE"; then
      IS_LOGGED_IN=true
    fi
  fi

  if [ "$IS_LOGGED_IN" = false ]; then
    log_warning "Docker credentials not detected. Running docker login..."
    if [ "$DRY_RUN" = true ]; then
      log_info "[DRY-RUN] Would run: docker login"
    else
      docker login
    fi
  else
    log_info "Already logged in to Docker Hub."
  fi

  # Configurations for builds
  BUILDS=(
    "fastapi-backend-unified:$ROOT_DIR:$ROOT_DIR/backend/Dockerfile:production:backend-unified"
    "backend-standalone:$ROOT_DIR:$ROOT_DIR/backend/Dockerfile:builder:backend-standalone"
    "frontend-standalone:$ROOT_DIR/frontend:$ROOT_DIR/frontend/Dockerfile::frontend-standalone"
  )

  for build in "${BUILDS[@]}"; do
    IFS=":" read -r name context dockerfile target repo_suffix <<< "$build"
    IMAGE_NAME="$DOCKER_REPO"
    VERSION_TAG="${repo_suffix}-${TAG}"
    LATEST_TAG="${repo_suffix}-latest"
    
    log_info "Configuring build for: $name"
    log_info "  → Image: $IMAGE_NAME (Tags: $VERSION_TAG, $LATEST_TAG)"

    # Build command assembly
    BUILD_CMD="docker build"
    if [ -n "$target" ]; then
      BUILD_CMD="$BUILD_CMD --target $target"
    fi
    BUILD_CMD="$BUILD_CMD -t ${IMAGE_NAME}:${VERSION_TAG} -t ${IMAGE_NAME}:${LATEST_TAG} -f $dockerfile $context"

    if [ "$DRY_RUN" = true ]; then
      log_info "[DRY-RUN] Would build: $BUILD_CMD"
    else
      log_info "Building $name..."
      if [ -n "$target" ]; then
        docker build --target "$target" -t "${IMAGE_NAME}:${VERSION_TAG}" -t "${IMAGE_NAME}:${LATEST_TAG}" -f "$dockerfile" "$context"
      else
        docker build -t "${IMAGE_NAME}:${VERSION_TAG}" -t "${IMAGE_NAME}:${LATEST_TAG}" -f "$dockerfile" "$context"
      fi
      log_success "Built $name successfully."
    fi

    # Push commands
    if [ "$DRY_RUN" = true ]; then
      log_info "[DRY-RUN] Would push: docker push ${IMAGE_NAME}:${VERSION_TAG}"
      log_info "[DRY-RUN] Would push: docker push ${IMAGE_NAME}:${LATEST_TAG}"
    else
      log_info "Pushing tags to Docker Hub..."
      docker push "${IMAGE_NAME}:${VERSION_TAG}"
      docker push "${IMAGE_NAME}:${LATEST_TAG}"
      log_success "Pushed ${IMAGE_NAME}:${VERSION_TAG} successfully."
    fi
  done
fi

log_header "Deployment Pipeline Finished!"
if [ "$DRY_RUN" = true ]; then
  log_success "Dry-run verification completed successfully."
else
  log_success "All code and Docker images deployed successfully."
fi
