import logging
import os
import json
import re
import subprocess
from datetime import datetime
from typing import Dict, Any, List
from sqlalchemy.orm import Session
from app.database import models
from app.api.v1.endpoints.pipelines import _EXPORT_FIELDS, _EXPORT_VERSION

logger = logging.getLogger(__name__)

GITOPS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "gitops_pipelines"))

_TRACKED_FILE = ".dequa_tracked_pipelines.json"
_INTERNAL_REPO_FILES = {_TRACKED_FILE, ".git", ".mock_git_log"}


def _safe_repo_path(repo_path: str, untrusted_name: str) -> str:
    """Resolve a repository filename only when it is a safe, single component."""
    name = str(untrusted_name)
    if (
        not name
        or name in (".", "..")
        or os.path.basename(name) != name
        or "/" in name
        or "\\" in name
        or "\x00" in name
        or (name not in _INTERNAL_REPO_FILES and not re.match(r"^[A-Za-z0-9][A-Za-z0-9._ -]*$", name))
    ):
        raise ValueError("invalid repository filename")
    root = os.path.realpath(repo_path)
    resolved = os.path.realpath(os.path.join(root, name))
    if os.path.commonpath((root, resolved)) != root:
        raise ValueError("repository filename escapes its root")
    return resolved


def _pipeline_file_path(repo_path: str, pipeline_name: str) -> str:
    name = str(pipeline_name)
    if ".." in name or name in (".", ".."):
        raise ValueError("invalid pipeline name")
    filename = f"{name}.json"
    return _safe_repo_path(repo_path, filename)


def get_repo_path(tenant_id: int, environment_id: int) -> str:
    try:
        tenant_part = f"tenant_{int(tenant_id)}"
        environment_part = f"env_{int(environment_id)}"
    except (TypeError, ValueError) as exc:
        raise ValueError("invalid tenant or environment id") from exc
    path = _safe_repo_path(GITOPS_DIR, tenant_part)
    path = _safe_repo_path(path, environment_part)
    os.makedirs(path, exist_ok=True)
    return path


def run_git_command(repo_dir: str, args: List[str]) -> Dict[str, Any]:
    """Run a git command in the target directory.

    Returns {"output": str, "simulated": bool}. `simulated` is only True when the
    `git` executable itself is missing from this host. Any other git failure
    (auth error, merge conflict, no such remote, "nothing to commit", etc.)
    raises RuntimeError with the real stderr — it is never silently reported
    as a success.
    """
    try:
        # Auto-init on first use if this directory isn't a git repo yet.
        if args[0] != "init" and not os.path.exists(_safe_repo_path(repo_dir, ".git")):
            subprocess.run(["git", "init"], cwd=repo_dir, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True)
            subprocess.run(["git", "config", "user.name", "Dequa Agent"], cwd=repo_dir, check=True)
            subprocess.run(["git", "config", "user.email", "agent@dequa.com"], cwd=repo_dir, check=True)

        res = subprocess.run(["git"] + args, cwd=repo_dir, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, check=True)
        return {"output": res.stdout.strip(), "simulated": False}
    except FileNotFoundError:
        return {"output": _simulate_git_command(repo_dir, args), "simulated": True}
    except subprocess.CalledProcessError as e:
        stderr = (e.stderr or "").strip() or (e.stdout or "").strip() or str(e)
        raise RuntimeError(f"git {' '.join(args)} failed: {stderr}")


def _simulate_git_command(repo_dir: str, args: List[str]) -> str:
    """Fallback used ONLY when the git binary is not installed on this host at all.
    Every message here is explicit that nothing real happened."""
    mock_log_file = _safe_repo_path(repo_dir, ".mock_git_log")
    if args[0] == "init":
        with open(mock_log_file, "a") as f:
            f.write(f"[{datetime.utcnow().isoformat()}] SIMULATED init — git is not installed on this server\n")
        return "Initialized empty Git repository (SIMULATED — git is not installed on this server)"
    elif args[0] == "status":
        return "SIMULATED status — git is not installed on this server; no real comparison was performed"
    elif args[0] == "add":
        return ""
    elif args[0] == "remote":
        return ""
    elif args[0] == "commit":
        msg = args[args.index("-m") + 1] if "-m" in args else "Commit"
        author = "agent@dequa.com"
        for arg in args:
            if "--author" in arg:
                author = arg.split("=")[1]
        with open(mock_log_file, "a") as f:
            f.write(f"[{datetime.utcnow().isoformat()}] SIMULATED commit (git not installed) by {author}: {msg}\n")
        return f"[SIMULATED — git is not installed, nothing was really committed] {msg}\n Author: {author}"
    elif args[0] == "push":
        remote = args[2] if len(args) > 2 else "origin"
        with open(mock_log_file, "a") as f:
            f.write(f"[{datetime.utcnow().isoformat()}] SIMULATED push (git not installed) to remote: {remote}\n")
        return f"NOT actually pushed to {remote} — git is not installed on this server (SIMULATED)"
    elif args[0] == "pull":
        remote = args[2] if len(args) > 2 else "origin"
        with open(mock_log_file, "a") as f:
            f.write(f"[{datetime.utcnow().isoformat()}] SIMULATED pull (git not installed) from remote: {remote}\n")
        return f"NOT actually pulled from {remote} — git is not installed on this server (SIMULATED)"
    return f"SIMULATED git command (git not installed): {' '.join(args)}"


def _ensure_remote(repo_path: str, remote_url: str) -> None:
    """Point the repo's 'origin' remote at remote_url, adding or updating it as needed.
    No-op (best effort) when git isn't installed — push/pull will hit the
    simulated fallback in that case anyway."""
    if not remote_url:
        return
    try:
        run_git_command(repo_path, ["remote", "add", "origin", remote_url])
    except RuntimeError:
        # origin likely already exists — point it at the requested URL instead
        run_git_command(repo_path, ["remote", "set-url", "origin", remote_url])


def _read_tracked_names(repo_path: str) -> set:
    """Names of pipelines that were part of the last successful commit — i.e. known
    to have actually been written to git before, as opposed to pipelines that only
    exist in the DB and have never been committed yet."""
    path = _safe_repo_path(repo_path, _TRACKED_FILE)
    if not os.path.exists(path):
        return set()
    try:
        with open(path, "r") as f:
            return set(json.load(f))
    except Exception:
        return set()


def _write_tracked_names(repo_path: str, names) -> None:
    path = _safe_repo_path(repo_path, _TRACKED_FILE)
    with open(path, "w") as f:
        json.dump(sorted(names), f)


def serialize_pipeline(pipeline: models.Pipeline) -> Dict[str, Any]:
    payload = {"dequa_export_version": _EXPORT_VERSION}
    for field in _EXPORT_FIELDS:
        val = getattr(pipeline, field)
        # Handle formats
        if field in ["key_columns", "compare_columns", "validation_rules", "format_config"] and isinstance(val, str):
            try:
                val = json.loads(val)
            except Exception as exc:
                logger.warning("Git operation skipped: %s", exc)
        payload[field] = val
    return payload


def get_gitops_status(db: Session, tenant_id: int, environment_id: int) -> Dict[str, Any]:
    repo_path = get_repo_path(tenant_id, environment_id)

    # 1. Fetch active pipelines from database
    db_pipelines = db.query(models.Pipeline).filter(
        models.Pipeline.tenant_id == tenant_id,
        models.Pipeline.environment_id == environment_id,
        models.Pipeline.is_deleted == False
    ).all()

    db_map = {f"{p.name}.json": p for p in db_pipelines}

    # 2. Fetch JSON configurations on disk
    disk_files = [f for f in os.listdir(repo_path) if f.endswith(".json")] if os.path.exists(repo_path) else []

    modified = []
    untracked = []
    deleted = []
    identical = []

    # Compare
    for filename, p in db_map.items():
        file_path = _safe_repo_path(repo_path, filename)
        serialized = serialize_pipeline(p)

        if filename not in disk_files:
            untracked.append({
                "name": p.name,
                "file": filename,
                "description": p.description or ""
            })
        else:
            try:
                with open(file_path, "r") as f:
                    disk_content = json.load(f)

                # Check semantic difference
                differs = False
                for field in _EXPORT_FIELDS:
                    if serialized.get(field) != disk_content.get(field):
                        differs = True
                        break

                if differs:
                    modified.append({
                        "name": p.name,
                        "file": filename,
                        "description": p.description or ""
                    })
                else:
                    identical.append({
                        "name": p.name,
                        "file": filename
                    })
            except Exception:
                modified.append({
                    "name": p.name,
                    "file": filename,
                    "description": p.description or ""
                })

    for filename in disk_files:
        if filename not in db_map:
            try:
                with open(_safe_repo_path(repo_path, filename), "r") as f:
                    disk_content = json.load(f)
                deleted.append({
                    "name": disk_content.get("name", filename.replace(".json", "")),
                    "file": filename
                })
            except Exception:
                deleted.append({
                    "name": filename.replace(".json", ""),
                    "file": filename
                })

    # Run git status in directory
    git_status_result = run_git_command(repo_path, ["status"])

    # Check commit logs (mock or real)
    mock_log_file = _safe_repo_path(repo_path, ".mock_git_log")
    commit_history = []
    if os.path.exists(mock_log_file):
        with open(mock_log_file, "r") as f:
            commit_history = [line.strip() for line in f.readlines() if "commit" in line.lower()][-5:]
            commit_history.reverse()

    return {
        "status": "success",
        "untracked": untracked,
        "modified": modified,
        "deleted": deleted,
        "identical_count": len(identical),
        "git_status_raw": git_status_result["output"],
        "recent_commits": commit_history,
        "simulated": git_status_result["simulated"],
    }


def commit_gitops_changes(db: Session, tenant_id: int, environment_id: int, message: str, user_email: str) -> Dict[str, Any]:
    repo_path = get_repo_path(tenant_id, environment_id)

    # 1. Fetch active pipelines from database
    db_pipelines = db.query(models.Pipeline).filter(
        models.Pipeline.tenant_id == tenant_id,
        models.Pipeline.environment_id == environment_id,
        models.Pipeline.is_deleted == False
    ).all()

    pipeline_names = {p.name for p in db_pipelines}
    db_names = {f"{p.name}.json" for p in db_pipelines}

    # Write all DB pipelines to disk
    for p in db_pipelines:
        file_path = _pipeline_file_path(repo_path, p.name)
        serialized = serialize_pipeline(p)
        with open(file_path, "w") as f:
            json.dump(serialized, f, indent=2)

    # Remove files not in DB anymore
    disk_files = [f for f in os.listdir(repo_path) if f.endswith(".json")] if os.path.exists(repo_path) else []
    removed_count = 0
    for filename in disk_files:
        if filename not in db_names:
            os.remove(_safe_repo_path(repo_path, filename))
            removed_count += 1

    # Run Git add & commit
    run_git_command(repo_path, ["add", "."])
    commit_result = run_git_command(repo_path, ["commit", "-m", message, f"--author={user_email} <{user_email}>"])

    # Record which pipeline names are now known to be committed, so a later
    # `pull` can tell "removed upstream" apart from "never committed yet".
    _write_tracked_names(repo_path, pipeline_names)

    return {
        "status": "success",
        "committed_count": len(db_pipelines),
        "removed_count": removed_count,
        "git_output": commit_result["output"],
        "simulated": commit_result["simulated"],
    }


def push_gitops_changes(tenant_id: int, environment_id: int, remote_url: str) -> Dict[str, Any]:
    repo_path = get_repo_path(tenant_id, environment_id)
    _ensure_remote(repo_path, remote_url)
    push_result = run_git_command(repo_path, ["push", "origin", "main"])
    return {
        "status": "success",
        "remote_url": remote_url,
        "git_output": push_result["output"],
        "simulated": push_result["simulated"],
    }


def pull_gitops_changes(db: Session, tenant_id: int, environment_id: int, remote_url: str, user_email: str, owner_user_id: int) -> Dict[str, Any]:
    repo_path = get_repo_path(tenant_id, environment_id)
    _ensure_remote(repo_path, remote_url)
    pull_result = run_git_command(repo_path, ["pull", "origin", "main"])

    # Sync filesystem changes back into DB (upsert)
    disk_files = [f for f in os.listdir(repo_path) if f.endswith(".json")] if os.path.exists(repo_path) else []
    synced_count = 0
    created_count = 0

    disk_pipeline_names = set()

    for filename in disk_files:
        file_path = _safe_repo_path(repo_path, filename)
        try:
            with open(file_path, "r") as f:
                cfg = json.load(f)

            if cfg.get("dequa_export_version") != _EXPORT_VERSION:
                continue

            name = cfg.get("name")
            if not name:
                continue

            disk_pipeline_names.add(name)

            # Check if pipeline exists in DB
            db_p = db.query(models.Pipeline).filter(
                models.Pipeline.name == name,
                models.Pipeline.tenant_id == tenant_id,
                models.Pipeline.environment_id == environment_id
            ).first()

            # Helper logic to extract or default schema lists/JSON fields
            def parse_json_field(val):
                if isinstance(val, (dict, list)):
                    return val
                if isinstance(val, str):
                    try:
                        return json.loads(val)
                    except Exception:
                        return val
                return val

            # Setup update fields dict
            fields_to_update = {f: cfg.get(f) for f in _EXPORT_FIELDS}
            fields_to_update["key_columns"] = parse_json_field(fields_to_update.get("key_columns", []))
            fields_to_update["compare_columns"] = parse_json_field(fields_to_update.get("compare_columns", []))
            fields_to_update["validation_rules"] = parse_json_field(fields_to_update.get("validation_rules", []))
            fields_to_update["format_config"] = parse_json_field(fields_to_update.get("format_config", {}))

            if db_p:
                # Update existing
                for key, value in fields_to_update.items():
                    setattr(db_p, key, value)
                db_p.is_deleted = False
                db_p.updated_at = datetime.utcnow()
                synced_count += 1
            else:
                # Create new
                db_p = models.Pipeline(
                    **fields_to_update,
                    tenant_id=tenant_id,
                    environment_id=environment_id,
                    created_by=user_email,
                    owner_user_id=owner_user_id,
                )
                db.add(db_p)
                created_count += 1
        except Exception as e:
            print(f"Failed to sync pipeline {filename}: {e}")

    # Mark pipelines in DB as deleted ONLY if they were previously known to be
    # committed (tracked) and are now missing from the pulled files — a pipeline
    # that was simply never committed yet must never be treated as "deleted upstream".
    tracked_names = _read_tracked_names(repo_path)
    db_pipelines = db.query(models.Pipeline).filter(
        models.Pipeline.tenant_id == tenant_id,
        models.Pipeline.environment_id == environment_id,
        models.Pipeline.is_deleted == False
    ).all()

    deleted_count = 0
    for p in db_pipelines:
        if p.name not in disk_pipeline_names and p.name in tracked_names:
            p.is_deleted = True
            deleted_count += 1

    db.commit()

    # The pulled state is now the new baseline for future deletion detection.
    _write_tracked_names(repo_path, disk_pipeline_names)

    return {
        "status": "success",
        "synced_count": synced_count,
        "created_count": created_count,
        "deleted_count": deleted_count,
        "git_output": pull_result["output"],
        "simulated": pull_result["simulated"],
    }
