"""
E14 Phase 1: Real external ticket creation for incidents (Jira / Azure DevOps).

When a tenant configures a TicketIntegration, incidents can be filed as real
tickets. The returned ticket key is stored on Incident.jira_ticket_id (generic
external key) together with Incident.ticket_provider and Incident.ticket_url.

Simulation mode: if the base_url is not a real http(s) endpoint (e.g. "mock"
or empty credentials in demo environments), a simulated key is returned so the
demo flow keeps working without live trackers — same convention as AlertService.
"""
from datetime import datetime
from typing import Optional, Tuple

import requests
from requests.auth import HTTPBasicAuth

from app.database import models

JIRA_PRIORITY_MAP = {"critical": "Highest", "warning": "High", "info": "Medium"}
ADO_PRIORITY_MAP = {"critical": "1", "warning": "2", "info": "3"}
SN_IMPACT_MAP = {"critical": "1", "warning": "2", "info": "3"}  # 1 = highest impact/urgency

PROVIDERS = ("jira", "azure_devops", "servicenow")

# Local incident status -> remote state hints (used in descriptions; status
# transitions themselves are Phase 2 via webhooks).
STATUS_LABELS = {"open": "Open", "investigating": "Investigating", "resolved": "Resolved", "false_positive": "False Positive"}

# ── E14 Phase 2: bidirectional sync ─────────────────────────────────────────
# Marker embedded in outbound comments so inbound webhooks can recognize and
# skip our own echoes (loop prevention).
COMMENT_MARKER_FMT = "[dequa-sync:{incident_id}]"

LOCAL_STATUSES = {"open", "investigating", "resolved", "false_positive"}

# Remote status name (lowercased) -> local incident status
DEFAULT_REMOTE_TO_LOCAL = {
    "jira": {
        "open": "open", "to do": "open", "backlog": "open", "reopened": "open",
        "in progress": "investigating", "in review": "investigating", "in testing": "investigating",
        "done": "resolved", "resolved": "resolved", "closed": "resolved",
        "cancelled": "false_positive", "won't do": "false_positive", "rejected": "false_positive",
    },
    "azure_devops": {
        "new": "open", "approved": "open", "to do": "open",
        "active": "investigating", "committed": "investigating",
        "resolved": "resolved", "closed": "resolved", "done": "resolved",
        "removed": "false_positive", "rejected": "false_positive",
    },
    "servicenow": {
        "new": "open",
        "in progress": "investigating", "active": "investigating", "work in progress": "investigating",
        "resolved": "resolved", "closed": "resolved", "closed complete": "resolved",
        "canceled": "false_positive", "cancelled": "false_positive", "closed incomplete": "false_positive",
    },
}


def get_active_integration(db, tenant_id: int, require_auto_create: bool = False) -> Optional[models.TicketIntegration]:
    """Return the tenant's active ticket integration (most recent wins)."""
    query = db.query(models.TicketIntegration).filter(
        models.TicketIntegration.tenant_id == tenant_id,
        models.TicketIntegration.is_active == True,
    )
    if require_auto_create:
        query = query.filter(models.TicketIntegration.auto_create == True)
    return query.order_by(models.TicketIntegration.updated_at.desc()).first()


def get_integration_for_incident(db, incident: models.Incident) -> Optional[models.TicketIntegration]:
    """Active integration matching the incident's linked tracker (falls back to any active one)."""
    integration = None
    if incident.ticket_provider:
        integration = db.query(models.TicketIntegration).filter(
            models.TicketIntegration.tenant_id == incident.tenant_id,
            models.TicketIntegration.is_active == True,
            models.TicketIntegration.provider == incident.ticket_provider,
        ).first()
    return integration or get_active_integration(db, incident.tenant_id)


def _is_simulated(integration: models.TicketIntegration) -> bool:
    url = (integration.base_url or "").strip()
    if not url.startswith("http"):
        return True
    if integration.provider == "jira":
        return not (integration.email and integration.api_token)
    if integration.provider == "servicenow":
        # Basic auth: email field doubles as the ServiceNow username
        return not (integration.email and integration.api_token)
    # azure_devops: PAT auth
    return not integration.api_token


def build_description(incident: models.Incident) -> str:
    pipeline_name = incident.pipeline.name if incident.pipeline else f"Pipeline #{incident.pipeline_id}"
    lines = [
        f"Auto-filed by Dequa ETL from incident INC-{incident.id}.",
        "",
        f"Pipeline: {pipeline_name}",
        f"Severity: {(incident.severity or 'critical').upper()}",
        f"Status: {STATUS_LABELS.get(incident.status, incident.status)}",
    ]
    if incident.job_id:
        lines.append(f"Job run: #{incident.job_id}")
    lines += ["", "== Description ==", incident.description or ""]
    return "\n".join(lines)


def build_summary(incident: models.Incident) -> str:
    return f"[Dequa INC-{incident.id}] {incident.title}"


def _create_jira_ticket(integration: models.TicketIntegration, incident: models.Incident) -> Tuple[str, str]:
    payload = {
        "fields": {
            "project": {"key": integration.project_key},
            "summary": build_summary(incident),
            "description": build_description(incident),
            "issuetype": {"name": integration.issue_type or "Bug"},
            "priority": {"name": JIRA_PRIORITY_MAP.get((incident.severity or "").lower(), "High")},
            "labels": ["dequa-etl", f"dequa-inc-{incident.id}"],
        }
    }
    res = requests.post(
        f"{integration.base_url.rstrip('/')}/rest/api/2/issue",
        json=payload,
        headers={"Accept": "application/json", "Content-Type": "application/json"},
        auth=HTTPBasicAuth(integration.email, integration.api_token),
        timeout=10,
    )
    if not 200 <= res.status_code < 300:
        raise RuntimeError(f"Jira API error {res.status_code}: {res.text[:300]}")
    key = res.json().get("key")
    if not key:
        raise RuntimeError(f"Jira API returned no issue key: {res.text[:300]}")
    return key, f"{integration.base_url.rstrip('/')}/browse/{key}"


def _create_ado_ticket(integration: models.TicketIntegration, incident: models.Incident) -> Tuple[str, str]:
    base = integration.base_url.rstrip("/")
    work_item_type = integration.issue_type or "Bug"
    url = f"{base}/{integration.project_key}/_apis/wit/workitems/${work_item_type}?api-version=7.0"
    body = [
        {"op": "add", "path": "/fields/System.Title", "value": build_summary(incident)},
        {"op": "add", "path": "/fields/System.Description", "value": build_description(incident).replace("\n", "<br>")},
        {"op": "add", "path": "/fields/Microsoft.VSTS.Common.Priority", "value": ADO_PRIORITY_MAP.get((incident.severity or "").lower(), "2")},
        {"op": "add", "path": "/fields/System.Tags", "value": f"Dequa ETL;dequa-inc-{incident.id}"},
    ]
    res = requests.post(
        url,
        json=body,
        headers={"Content-Type": "application/json-patch+json", "Accept": "application/json"},
        auth=HTTPBasicAuth("", integration.api_token),
        timeout=10,
    )
    if not 200 <= res.status_code < 300:
        raise RuntimeError(f"Azure DevOps API error {res.status_code}: {res.text[:300]}")
    data = res.json()
    work_item_id = data.get("id")
    if not work_item_id:
        raise RuntimeError(f"Azure DevOps API returned no work item id: {res.text[:300]}")
    key = f"{integration.project_key}-{work_item_id}"
    return key, f"{base}/{integration.project_key}/_workitems/edit/{work_item_id}"


def _create_servicenow_ticket(integration: models.TicketIntegration, incident: models.Incident) -> Tuple[str, str]:
    from urllib.parse import quote
    base = integration.base_url.rstrip("/")
    severity = (incident.severity or "").lower()
    payload = {
        "short_description": build_summary(incident),
        "description": build_description(incident),
        "impact": SN_IMPACT_MAP.get(severity, "2"),
        "urgency": SN_IMPACT_MAP.get(severity, "2"),
        "comments": f"Filed by Dequa ETL for incident INC-{incident.id}.",
    }
    res = requests.post(
        f"{base}/api/now/table/incident",
        json=payload,
        headers={"Accept": "application/json", "Content-Type": "application/json"},
        auth=HTTPBasicAuth(integration.email, integration.api_token),
        timeout=10,
    )
    if not 200 <= res.status_code < 300:
        raise RuntimeError(f"ServiceNow API error {res.status_code}: {res.text[:300]}")
    result = (res.json() or {}).get("result") or {}
    number = result.get("number")
    if not number:
        raise RuntimeError(f"ServiceNow API returned no incident number: {res.text[:300]}")
    url = f"{base}/nav_to.do?uri=incident.do%3Fsysparm_query%3Dnumber%3D{quote(number)}"
    return number, url


def create_external_ticket(db, incident: models.Incident, integration: Optional[models.TicketIntegration] = None) -> dict:
    """
    File a real ticket for the incident and link it back.
    Returns {"key": ..., "url": ..., "provider": ..., "simulated": bool}.
    Raises RuntimeError on API failure — callers are expected to try/except.
    """
    if integration is None:
        integration = get_active_integration(db, incident.tenant_id)
    if integration is None:
        raise RuntimeError("No active ticket integration configured for this tenant.")

    simulated = _is_simulated(integration)
    if simulated:
        count = db.query(models.Incident).count() or 0
        if integration.provider == "jira":
            key, url = f"{integration.project_key}-{100 + count}", None
        elif integration.provider == "servicenow":
            key, url = f"INC{1000 + count}", None
        else:
            key, url = f"{integration.project_key}-{1000 + count}", None
    elif integration.provider == "jira":
        key, url = _create_jira_ticket(integration, incident)
    elif integration.provider == "azure_devops":
        key, url = _create_ado_ticket(integration, incident)
    elif integration.provider == "servicenow":
        key, url = _create_servicenow_ticket(integration, incident)
    else:
        raise RuntimeError(f"Unsupported ticket provider: {integration.provider}")

    incident.jira_ticket_id = key
    incident.ticket_provider = integration.provider
    if url:
        incident.ticket_url = url

    db.add(models.IncidentActivity(
        incident_id=incident.id,
        tenant_id=incident.tenant_id,
        actor_email="system",
        action="synced",
        detail=f"Filed {integration.provider} ticket {key} via '{integration.name}'"
               + (" (simulated)" if simulated else ""),
    ))
    return {"key": key, "url": url, "provider": integration.provider, "simulated": simulated}


def test_integration(integration: models.TicketIntegration) -> dict:
    """Verify credentials/project access without creating anything."""
    if _is_simulated(integration):
        return {"success": True, "simulated": True, "message": "Simulated mode — no real connection attempted."}

    try:
        if integration.provider == "jira":
            base = integration.base_url.rstrip("/")
            auth = HTTPBasicAuth(integration.email, integration.api_token)
            me = requests.get(f"{base}/rest/api/2/myself", auth=auth, timeout=8)
            if me.status_code == 401:
                return {"success": False, "message": "Authentication failed — check email/API token."}
            if me.status_code != 200:
                return {"success": False, "message": f"Jira API error {me.status_code}: {me.text[:200]}"}
            proj = requests.get(f"{base}/rest/api/2/project/{integration.project_key}", auth=auth, timeout=8)
            if proj.status_code != 200:
                return {"success": False, "message": f"Project '{integration.project_key}' not accessible ({proj.status_code})."}
            display = me.json().get("displayName", integration.email)
            return {"success": True, "message": f"Connected to Jira as {display}; project '{integration.project_key}' reachable."}

        if integration.provider == "azure_devops":
            base = integration.base_url.rstrip("/")
            auth = HTTPBasicAuth("", integration.api_token)
            res = requests.get(
                f"{base}/_apis/projects/{integration.project_key}?api-version=7.0",
                auth=auth, timeout=8,
            )
            if res.status_code == 401:
                return {"success": False, "message": "Authentication failed — check the Personal Access Token."}
            if res.status_code != 200:
                return {"success": False, "message": f"Project '{integration.project_key}' not accessible ({res.status_code})."}
            return {"success": True, "message": f"Connected to Azure DevOps; project '{integration.project_key}' reachable."}

        if integration.provider == "servicenow":
            base = integration.base_url.rstrip("/")
            auth = HTTPBasicAuth(integration.email, integration.api_token)
            res = requests.get(
                f"{base}/api/now/table/incident",
                params={"sysparm_limit": 1, "sysparm_fields": "sys_id,number"},
                auth=auth, timeout=8,
            )
            if res.status_code == 401:
                return {"success": False, "message": "Authentication failed — check username/password."}
            if res.status_code != 200:
                return {"success": False, "message": f"ServiceNow API error {res.status_code}: {res.text[:200]}"}
            user = requests.get(f"{base}/api/now/table/sys_user", params={"sysparm_query": f"user_name={integration.email}", "sysparm_fields": "name", "sysparm_limit": 1}, auth=auth, timeout=8)
            who = integration.email
            if user.status_code == 200:
                rows = (user.json() or {}).get("result") or []
                if rows and rows[0].get("name"):
                    who = rows[0]["name"]
            return {"success": True, "message": f"Connected to ServiceNow as {who}; incident table reachable."}

        return {"success": False, "message": f"Unsupported provider: {integration.provider}"}
    except requests.RequestException as exc:
        return {"success": False, "message": f"Connection error: {exc}"}


# ── E14 Phase 2: status mapping ─────────────────────────────────────────────

def _mapping(integration: models.TicketIntegration, direction: str) -> dict:
    custom = (integration.status_mapping or {}).get(direction)
    if isinstance(custom, dict) and custom:
        return {str(k).lower(): v for k, v in custom.items()}
    # Defaults only exist for the inbound direction; outbound derives its inverse.
    if direction == "remote_to_local":
        return DEFAULT_REMOTE_TO_LOCAL.get(integration.provider, {})
    return {}


def map_remote_status(integration: models.TicketIntegration, remote_status: str):
    """Remote tracker status name -> local incident status (or None if unknown)."""
    if not remote_status:
        return None
    return _mapping(integration, "remote_to_local").get(str(remote_status).strip().lower())


def map_local_status(integration: models.TicketIntegration, local_status: str):
    """Local incident status -> preferred remote tracker status name (or None)."""
    reverse = _mapping(integration, "local_to_remote")
    if not reverse:
        # Derive the inverse of the default remote_to_local map (first match wins).
        for remote, local in _mapping(integration, "remote_to_local").items():
            if local == local_status:
                return remote.title()
        return None
    return reverse.get(local_status)


def _find_incident_by_key(db, integration: models.TicketIntegration, ticket_key: str):
    return db.query(models.Incident).filter(
        models.Incident.tenant_id == integration.tenant_id,
        models.Incident.jira_ticket_id == ticket_key,
    ).first()


def _log_activity(db, incident: models.Incident, action: str, detail: str):
    db.add(models.IncidentActivity(
        incident_id=incident.id,
        tenant_id=incident.tenant_id,
        actor_email="system",
        action=action,
        detail=detail[:500],
    ))


# ── E14 Phase 2: outbound comment / status push ────────────────────────────

def _sn_find_incident_sys_id(integration: models.TicketIntegration, number: str) -> Optional[str]:
    """Resolve a ServiceNow incident number to its sys_id."""
    res = requests.get(
        f"{integration.base_url.rstrip('/')}/api/now/table/incident",
        params={"sysparm_query": f"number={number}", "sysparm_fields": "sys_id", "sysparm_limit": 1},
        auth=HTTPBasicAuth(integration.email, integration.api_token),
        timeout=10,
    )
    if res.status_code != 200:
        return None
    results = (res.json() or {}).get("result") or []
    return results[0].get("sys_id") if results else None


def add_remote_comment(db, incident: models.Incident, integration: models.TicketIntegration, author_email: str, body: str) -> bool:
    """Mirror a local incident comment to the remote ticket. Best-effort; returns success."""
    key = incident.jira_ticket_id
    if not key or integration.provider not in PROVIDERS or _is_simulated(integration):
        return False
    text = f"{body}\n\n_{COMMENT_MARKER_FMT.format(incident_id=incident.id)} from {author_email}_"
    base = integration.base_url.rstrip("/")
    try:
        if integration.provider == "jira":
            res = requests.post(
                f"{base}/rest/api/2/issue/{key}/comment",
                json={"body": text},
                auth=HTTPBasicAuth(integration.email, integration.api_token),
                timeout=10,
            )
        elif integration.provider == "servicenow":
            sys_id = _sn_find_incident_sys_id(integration, key)
            if not sys_id:
                print(f"[TicketSync] Comment mirror to {key} failed: incident number not found in ServiceNow")
                return False
            res = requests.patch(
                f"{base}/api/now/table/incident/{sys_id}",
                json={"comments": text},
                auth=HTTPBasicAuth(integration.email, integration.api_token),
                timeout=10,
            )
        else:
            work_item_id = key.rsplit("-", 1)[-1]
            res = requests.post(
                f"{base}/{integration.project_key}/_apis/wit/workitems/{work_item_id}/comments?api-version=7.0-preview.3",
                json={"text": text},
                auth=HTTPBasicAuth("", integration.api_token),
                timeout=10,
            )
        ok = 200 <= res.status_code < 300
        if not ok:
            print(f"[TicketSync] Comment mirror to {key} failed ({res.status_code}): {res.text[:200]}")
        return ok
    except requests.RequestException as exc:
        print(f"[TicketSync] Comment mirror to {key} error: {exc}")
        return False


def transition_remote_status(db, incident: models.Incident, integration: models.TicketIntegration, new_local_status: str) -> bool:
    """
    Move the remote ticket to the state matching the new local incident status.
    Jira requires resolving a transition id first; ADO patches System.State;
    ServiceNow patches the state field with display values.
    Best-effort; returns success.
    """
    key = incident.jira_ticket_id
    target = map_local_status(integration, new_local_status)
    if not key or not target or integration.provider not in PROVIDERS or _is_simulated(integration):
        return False
    base = integration.base_url.rstrip("/")
    try:
        if integration.provider == "jira":
            auth = HTTPBasicAuth(integration.email, integration.api_token)
            res = requests.get(f"{base}/rest/api/2/issue/{key}/transitions", auth=auth, timeout=10)
            if res.status_code != 200:
                print(f"[TicketSync] Transitions fetch for {key} failed ({res.status_code})")
                return False
            transition_id = next(
                (t["id"] for t in res.json().get("transitions", [])
                 if t.get("to", {}).get("name", "").strip().lower() == target.strip().lower()),
                None,
            )
            if transition_id is None:
                print(f"[TicketSync] No Jira transition to '{target}' available for {key}")
                return False
            res = requests.post(
                f"{base}/rest/api/2/issue/{key}/transitions",
                json={"transition": {"id": transition_id}},
                auth=auth, timeout=10,
            )
        elif integration.provider == "servicenow":
            sys_id = _sn_find_incident_sys_id(integration, key)
            if not sys_id:
                print(f"[TicketSync] Status push to {key} failed: incident number not found in ServiceNow")
                return False
            res = requests.patch(
                f"{base}/api/now/table/incident/{sys_id}?sysparm_input_display_value=true",
                json={"state": target},
                auth=HTTPBasicAuth(integration.email, integration.api_token),
                timeout=10,
            )
        else:
            work_item_id = key.rsplit("-", 1)[-1]
            res = requests.patch(
                f"{base}/{integration.project_key}/_apis/wit/workitems/{work_item_id}?api-version=7.0",
                json=[{"op": "add", "path": "/fields/System.State", "value": target}],
                headers={"Content-Type": "application/json-patch+json"},
                auth=HTTPBasicAuth("", integration.api_token),
                timeout=10,
            )
        ok = 200 <= res.status_code < 300
        if not ok:
            print(f"[TicketSync] Status push to {key} failed ({res.status_code}): {res.text[:200]}")
        return ok
    except requests.RequestException as exc:
        print(f"[TicketSync] Status push to {key} error: {exc}")
        return False


# ── E14 Phase 3: assignee sync ──────────────────────────────────────────────

def assign_remote_user(db, incident: models.Incident, integration: models.TicketIntegration, assignee_email: str) -> bool:
    """
    Set the assignee on the remote ticket from a local user email. Best-effort.
    Jira cloud needs an accountId — resolved via the assignable-user search.
    """
    key = incident.jira_ticket_id
    if not key or not assignee_email or integration.provider not in PROVIDERS or _is_simulated(integration):
        return False
    base = integration.base_url.rstrip("/")
    try:
        if integration.provider == "jira":
            auth = HTTPBasicAuth(integration.email, integration.api_token)
            account_id = None
            res = requests.get(
                f"{base}/rest/api/2/user/assignable/search",
                params={"issueKey": key, "query": assignee_email},
                auth=auth, timeout=10,
            )
            if res.status_code == 200:
                candidates = res.json() or []
                for cand in candidates:
                    cand_email = (cand.get("emailAddress") or "").lower()
                    if cand_email == assignee_email.lower() or assignee_email.lower() in (cand.get("displayName") or "").lower():
                        account_id = cand.get("accountId")
                        break
                account_id = account_id or (candidates[0].get("accountId") if candidates else None)
            payload = {"accountId": account_id} if account_id else {"name": assignee_email}
            res = requests.put(
                f"{base}/rest/api/2/issue/{key}/assignee",
                json=payload, auth=auth, timeout=10,
            )
        elif integration.provider == "servicenow":
            res = requests.get(
                f"{base}/api/now/table/sys_user",
                params={"sysparm_query": f"email={assignee_email}", "sysparm_fields": "sys_id", "sysparm_limit": 1},
                auth=HTTPBasicAuth(integration.email, integration.api_token),
                timeout=10,
            )
            users = ((res.json() or {}).get("result") or []) if res.status_code == 200 else []
            if not users:
                print(f"[TicketSync] Assignee push to {key} skipped: no ServiceNow user with email {assignee_email}")
                return False
            sys_id = _sn_find_incident_sys_id(integration, key)
            if not sys_id:
                return False
            res = requests.patch(
                f"{base}/api/now/table/incident/{sys_id}",
                json={"assigned_to": users[0].get("sys_id")},
                auth=HTTPBasicAuth(integration.email, integration.api_token),
                timeout=10,
            )
        else:
            work_item_id = key.rsplit("-", 1)[-1]
            res = requests.patch(
                f"{base}/{integration.project_key}/_apis/wit/workitems/{work_item_id}?api-version=7.0",
                json=[{"op": "add", "path": "/fields/System.AssignedTo", "value": assignee_email}],
                headers={"Content-Type": "application/json-patch+json"},
                auth=HTTPBasicAuth("", integration.api_token),
                timeout=10,
            )
        ok = 200 <= res.status_code < 300
        if not ok:
            print(f"[TicketSync] Assignee push to {key} failed ({res.status_code}): {res.text[:200]}")
        return ok
    except requests.RequestException as exc:
        print(f"[TicketSync] Assignee push to {key} error: {exc}")
        return False


# ── E14 Phase 2: inbound webhook handling ───────────────────────────────────

def _extract_comment_text(payload: dict, provider: str):
    """Pull (author, body) out of provider-specific comment payloads."""
    if provider == "jira":
        comment = payload.get("comment") or {}
        author = ((comment.get("author") or {}).get("displayName")
                  or (comment.get("author") or {}).get("emailAddress") or "external")
        return author, comment.get("body") or ""
    resource = payload.get("resource") or {}
    fields = resource.get("fields") or {}
    author = "external"
    body = ""
    comment = resource.get("comment")
    if isinstance(comment, dict):
        body = comment.get("text") or comment.get("body") or ""
        author = (((comment.get("createdBy") or {}).get("displayName")) or author)
    if not body:
        history = fields.get("System.History") or {}
        body = history.get("newValue") or ""
    if not body:
        comments = resource.get("comments")
        if isinstance(comments, list) and comments:
            last = comments[-1]
            body = last.get("text") or ""
            author = ((last.get("createdBy") or {}).get("displayName")) or author
    return author, body


def _extract_assignee(payload: dict, provider: str) -> Optional[str]:
    """Pull the new assignee (display name or email) out of a webhook payload, if any."""
    if provider == "jira":
        for item in ((payload.get("changelog") or {}).get("items") or []):
            if item.get("field") == "assignee":
                return item.get("toString") or None
        return None
    resource = payload.get("resource") or {}
    fields = resource.get("fields") or {}
    assigned = fields.get("System.AssignedTo")
    if isinstance(assigned, dict):
        return assigned.get("newValue") or None
    if isinstance(assigned, str):
        return assigned or None
    # ServiceNow-style payloads
    for container in (payload, payload.get("result"), payload.get("current")):
        if isinstance(container, dict):
            val = container.get("assigned_to")
            if isinstance(val, dict):
                val = val.get("display_value") or val.get("value")
            if isinstance(val, str) and val:
                return val
    return None


def _sn_extract(payload: dict, *paths) -> Optional[str]:
    """Defensively fetch ServiceNow values from common payload shapes."""
    containers = [payload]
    for key in ("result", "current", "record"):
        obj = payload.get(key)
        if isinstance(obj, dict):
            containers.append(obj)
    for container in containers:
        for path in paths:
            val = container
            found = True
            for part in path.split("."):
                if not isinstance(val, dict) or part not in val:
                    found = False
                    break
                val = val[part]
            if found and isinstance(val, str) and val.strip():
                return val.strip()
    return None


def handle_webhook(db, integration: models.TicketIntegration, payload: dict) -> dict:
    """
    Apply an inbound Jira webhook / ADO service hook / ServiceNow webhook payload
    to linked incidents. Inbound changes are applied locally only — never echoed
    back outbound. Returns a summary of actions taken.
    """
    actions: list = []
    provider = integration.provider
    incident = None

    if provider == "jira":
        event = payload.get("webhookEvent", "")
        issue = payload.get("issue") or {}
        ticket_key = issue.get("key")
        if not ticket_key:
            return {"status": "ignored", "reason": "no issue key"}
        incident = _find_incident_by_key(db, integration, ticket_key)
        if not incident:
            return {"status": "ignored", "reason": f"no incident linked to {ticket_key}"}

        if event == "comment_created":
            author, body = _extract_comment_text(payload, provider)
            if body and COMMENT_MARKER_FMT.format(incident_id=incident.id) not in body and "[dequa-sync:" not in body:
                db.add(models.IncidentComment(
                    incident_id=incident.id,
                    tenant_id=integration.tenant_id,
                    author_email=f"{author} (via Jira)",
                    body=body,
                    mentions=[],
                ))
                _log_activity(db, incident, "commented", f"Comment mirrored from Jira ({author})")
                actions.append("comment_added")
            else:
                actions.append("comment_skipped_own_echo")

        elif event in ("jira:issue_updated", "jira:issue_created"):
            remote_status = ((issue.get("fields") or {}).get("status") or {}).get("name")
            mapped = map_remote_status(integration, remote_status)
            if mapped and mapped != incident.status:
                old = incident.status
                incident.status = mapped
                _log_activity(db, incident, "status_changed",
                              f"Status {old} → {mapped} (synced from Jira '{remote_status}')")
                actions.append(f"status:{old}->{mapped}")
            elif remote_status:
                actions.append(f"status_unmapped:'{remote_status}'")

        elif event == "jira:issue_deleted":
            _log_activity(db, incident, "synced", f"Remote Jira ticket {ticket_key} was deleted externally.")
            actions.append("remote_deleted_logged")

        assignee = _extract_assignee(payload, provider)
        if assignee and integration.sync_assignee and assignee != incident.assigned_to:
            old = incident.assigned_to
            incident.assigned_to = assignee
            _log_activity(db, incident, "assignee_changed",
                          f"Assignee {old or '—'} → {assignee} (synced from Jira)")
            actions.append(f"assignee:{old or 'unassigned'}->{assignee}")

    elif provider == "azure_devops":
        event = payload.get("eventType", "")
        resource = payload.get("resource") or {}
        work_item_id = resource.get("workItemId") or resource.get("id")
        if not work_item_id:
            return {"status": "ignored", "reason": "no work item id"}
        ticket_key = f"{integration.project_key}-{work_item_id}"
        incident = _find_incident_by_key(db, integration, ticket_key)
        if not incident:
            return {"status": "ignored", "reason": f"no incident linked to {ticket_key}"}

        if event == "workitem.commented":
            author, body = _extract_comment_text(payload, provider)
            if body and "[dequa-sync:" not in body:
                db.add(models.IncidentComment(
                    incident_id=incident.id,
                    tenant_id=integration.tenant_id,
                    author_email=f"{author} (via Azure DevOps)",
                    body=body,
                    mentions=[],
                ))
                _log_activity(db, incident, "commented", f"Comment mirrored from Azure DevOps ({author})")
                actions.append("comment_added")
            else:
                actions.append("comment_skipped_own_echo")

        elif event in ("workitem.updated", "workitem.created"):
            state = ((resource.get("fields") or {}).get("System.State") or {}).get("newValue")
            mapped = map_remote_status(integration, state)
            if mapped and mapped != incident.status:
                old = incident.status
                incident.status = mapped
                _log_activity(db, incident, "status_changed",
                              f"Status {old} → {mapped} (synced from Azure DevOps '{state}')")
                actions.append(f"status:{old}->{mapped}")
            elif state:
                actions.append(f"status_unmapped:'{state}'")

        elif event == "workitem.deleted":
            _log_activity(db, incident, "synced", f"Remote ADO work item {ticket_key} was deleted externally.")
            actions.append("remote_deleted_logged")

        assignee = _extract_assignee(payload, provider)
        if assignee and integration.sync_assignee and assignee != incident.assigned_to:
            old = incident.assigned_to
            incident.assigned_to = assignee
            _log_activity(db, incident, "assignee_changed",
                          f"Assignee {old or '—'} → {assignee} (synced from Azure DevOps)")
            actions.append(f"assignee:{old or 'unassigned'}->{assignee}")

    else:  # servicenow — no native webhooks; Business Rules / Flow Designer POST flexible JSON
        ticket_key = _sn_extract(payload, "number", "number.display_value", "number.value",
                                 "result.number", "current.number", "incident.number")
        if not ticket_key:
            return {"status": "ignored", "reason": "no incident number"}
        incident = _find_incident_by_key(db, integration, ticket_key)
        if not incident:
            return {"status": "ignored", "reason": f"no incident linked to {ticket_key}"}

        comment_body = _sn_extract(payload, "comments", "comments.text", "comments.display_value",
                                   "work_notes", "current.comments", "result.comments.text")
        if comment_body and "[dequa-sync:" not in comment_body:
            author = _sn_extract(payload, "comments.author", "opened_by.display_value", "sys_updated_by") or "external"
            db.add(models.IncidentComment(
                incident_id=incident.id,
                tenant_id=integration.tenant_id,
                author_email=f"{author} (via ServiceNow)",
                body=comment_body,
                mentions=[],
            ))
            _log_activity(db, incident, "commented", f"Comment mirrored from ServiceNow ({author})")
            actions.append("comment_added")

        state = _sn_extract(payload, "state.display_value", "state", "incident_state.display_value",
                            "incident_state", "result.state.display_value", "current.state.display_value")
        mapped = map_remote_status(integration, state)
        if mapped and mapped != incident.status:
            old = incident.status
            incident.status = mapped
            _log_activity(db, incident, "status_changed",
                          f"Status {old} → {mapped} (synced from ServiceNow '{state}')")
            actions.append(f"status:{old}->{mapped}")
        elif state:
            actions.append(f"status_unmapped:'{state}'")

        assignee = _extract_assignee(payload, provider)
        if assignee and integration.sync_assignee and assignee != incident.assigned_to:
            old = incident.assigned_to
            incident.assigned_to = assignee
            _log_activity(db, incident, "assignee_changed",
                          f"Assignee {old or '—'} → {assignee} (synced from ServiceNow)")
            actions.append(f"assignee:{old or 'unassigned'}->{assignee}")

    if actions and incident is not None:
        incident.updated_at = datetime.utcnow()
        db.commit()
    return {"status": "success", "incident_id": incident.id if incident else None, "actions": actions}
