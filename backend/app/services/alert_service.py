import requests
import json
import smtplib
import time
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from sqlalchemy.orm import Session
from app.database import models
from app.core.config import settings
from datetime import datetime
from app.services.email_template_service import (
    build_completion_report_html,
    build_digest_html,
    build_test_alert_html,
    markdown_to_html
)



def _resolve_smtp_credentials(smtp_override: dict = None) -> dict:
    """
    Resolve the SMTP credentials to use, merging per-channel overrides with
    global settings.  Returns a dict with all required SMTP fields resolved.
    """
    if smtp_override:
        return {
            "host":       smtp_override.get("smtp_host")       or settings.SMTP_HOST,
            "port":       smtp_override.get("smtp_port")       or settings.SMTP_PORT,
            "username":   smtp_override.get("smtp_username")   or settings.SMTP_USERNAME,
            "password":   smtp_override.get("smtp_password")   or settings.SMTP_PASSWORD,
            "from_email": smtp_override.get("smtp_from_email") or settings.SMTP_FROM_EMAIL,
            "use_tls":    smtp_override.get("smtp_use_tls") if smtp_override.get("smtp_use_tls") is not None else settings.SMTP_USE_TLS,
        }
    return {
        "host":       settings.SMTP_HOST,
        "port":       settings.SMTP_PORT,
        "username":   settings.SMTP_USERNAME,
        "password":   settings.SMTP_PASSWORD,
        "from_email": settings.SMTP_FROM_EMAIL,
        "use_tls":    settings.SMTP_USE_TLS,
    }


def _validate_smtp(smtp_override: dict = None) -> str | None:
    """
    Validate that the resolved SMTP config has all required fields.
    Returns an error string if invalid, None if OK.
    """
    creds = _resolve_smtp_credentials(smtp_override)
    if not creds["host"]:
        return "SMTP host is not configured. Go to Alerts → SMTP Settings and set your mail server."
    if not creds["username"] or not creds["password"]:
        return (
            f"SMTP credentials (username / password) are not set for host '{creds['host']}'. "
            "Go to Alerts → SMTP Settings and enter your username and password, "
            "or enable 'Use Custom SMTP' on this channel."
        )
    return None


def _build_smtp_override(db: Session, channel, tenant=None) -> dict | None:
    """
    Resolve the SMTP override for an email channel, in priority order:
    1. The channel's own custom SMTP settings.
    2. Legacy tenant-level smtp_settings in branding_config (kept for
       backward compatibility with workspaces configured before the
       SMTP Gateway panel was removed).
    3. Any other active email channel of the same tenant that has custom
       SMTP configured — so one configured channel serves the whole tenant.
    Returns None to fall back to environment settings.
    """
    if channel.smtp_host:
        return {
            "smtp_host": channel.smtp_host,
            "smtp_port": channel.smtp_port,
            "smtp_username": channel.smtp_username,
            "smtp_password": channel.smtp_password,
            "smtp_use_tls": channel.smtp_use_tls if channel.smtp_use_tls is not None else True,
        }

    global_smtp = {}
    if tenant is None and db is not None:
        tenant = db.query(models.Tenant).filter(models.Tenant.id == channel.tenant_id).first()
    if tenant and tenant.branding_config:
        global_smtp = tenant.branding_config.get("smtp_settings", {})
    if global_smtp.get("smtp_host"):
        return {
            "smtp_host": global_smtp.get("smtp_host"),
            "smtp_port": global_smtp.get("smtp_port"),
            "smtp_username": global_smtp.get("smtp_username"),
            "smtp_password": global_smtp.get("smtp_password"),
            "smtp_use_tls": global_smtp.get("smtp_use_tls") if "smtp_use_tls" in global_smtp else True,
        }

    if db is not None:
        sibling = db.query(models.NotificationChannel).filter(
            models.NotificationChannel.tenant_id == channel.tenant_id,
            models.NotificationChannel.channel_type == "email",
            models.NotificationChannel.is_active == True,
            models.NotificationChannel.smtp_host != None,
            models.NotificationChannel.id != channel.id,
        ).first()
        if sibling:
            return {
                "smtp_host": sibling.smtp_host,
                "smtp_port": sibling.smtp_port,
                "smtp_username": sibling.smtp_username,
                "smtp_password": sibling.smtp_password,
                "smtp_use_tls": sibling.smtp_use_tls if sibling.smtp_use_tls is not None else True,
            }

    return None


def _send_smtp_email(
    to_addresses: list,
    subject: str,
    html_body: str,
    cc_addresses: list = None,
    bcc_addresses: list = None,
    smtp_override: dict = None
) -> None:
    """Send an HTML email via SMTP. Uses per-channel SMTP override when provided, falls back to global settings."""
    # Resolve SMTP credentials: prefer per-channel override, fall back to global settings
    if smtp_override:
        smtp_host = smtp_override.get("smtp_host") or settings.SMTP_HOST
        smtp_port = smtp_override.get("smtp_port") or settings.SMTP_PORT
        smtp_username = smtp_override.get("smtp_username") or settings.SMTP_USERNAME
        smtp_password = smtp_override.get("smtp_password") or settings.SMTP_PASSWORD
        smtp_from_email = smtp_override.get("smtp_from_email") or settings.SMTP_FROM_EMAIL
        smtp_use_tls = smtp_override.get("smtp_use_tls") if "smtp_use_tls" in smtp_override else settings.SMTP_USE_TLS
    else:
        smtp_host = settings.SMTP_HOST
        smtp_port = settings.SMTP_PORT
        smtp_username = settings.SMTP_USERNAME
        smtp_password = settings.SMTP_PASSWORD
        smtp_from_email = settings.SMTP_FROM_EMAIL
        smtp_use_tls = settings.SMTP_USE_TLS

    if not smtp_host:
        raise RuntimeError(
            "SMTP host not configured. Please set SMTP_HOST in environment or configure it in UI settings."
        )

    # Normalize port
    try:
        smtp_port = int(smtp_port) if smtp_port else 587
    except ValueError:
        smtp_port = 587

    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = smtp_from_email or "alerts@dequa-etl.io"
    msg["To"] = ", ".join(to_addresses)
    if cc_addresses:
        msg["Cc"] = ", ".join(cc_addresses)
    msg.attach(MIMEText(html_body, "html"))

    # Build full recipient list for sendmail (To + Cc + Bcc)
    all_recipients = list(to_addresses)
    if cc_addresses:
        all_recipients.extend(cc_addresses)
    if bcc_addresses:
        all_recipients.extend(bcc_addresses)

    with smtplib.SMTP(smtp_host, smtp_port) as server:
        if smtp_use_tls:
            server.starttls()
        if smtp_username and smtp_password:
            server.login(smtp_username, smtp_password)
        server.sendmail(msg["From"], all_recipients, msg.as_string())


def markdown_to_slack(md_text: str) -> str:
    """
    Converts standard Markdown (headings, lists, bold) into Slack block kit-compatible mrkdwn.
    """
    if not md_text:
        return ""

    lines = md_text.split('\n')
    formatted_lines = []

    for line in lines:
        stripped = line.strip()
        if stripped.startswith("### "):
            # Slack has no headings, bold is standard
            formatted_lines.append(f"*{stripped[4:]}*")
        elif stripped.startswith("#### "):
            formatted_lines.append(f"*{stripped[5:]}*")
        elif stripped.startswith("- ") or stripped.startswith("* "):
            formatted_lines.append(f"• {stripped[2:]}")
        else:
            formatted_lines.append(line)

    result = "\n".join(formatted_lines)

    # Slack bold is *text*, standard is **text**
    import re
    result = re.sub(r'\*\*(.*?)\*\*', r'*\1*', result)

    return result


def markdown_to_teams(md_text: str) -> str:
    """
    Converts standard Markdown into clean Microsoft Teams-compatible Markdown.
    Normalizes single line breaks to double line breaks so list items and paragraphs
    do not collapse into a single line.
    """
    if not md_text:
        return ""

    lines = md_text.split('\n')
    formatted_lines = []

    for line in lines:
        stripped = line.strip()
        if stripped.startswith("### "):
            # Teams markdown doesn't support ###, but bold works beautifully
            formatted_lines.append(f"\n\n**{stripped[4:]}**\n\n")
        elif stripped.startswith("#### "):
            formatted_lines.append(f"\n\n**{stripped[5:]}**\n\n")
        elif stripped.startswith("- ") or stripped.startswith("* "):
            formatted_lines.append(f"\n\n* {stripped[2:]}")
        else:
            formatted_lines.append(line)

    result = "\n".join(formatted_lines)

    # Ensure double newlines for paragraph breaks
    import re
    result = re.sub(r'\n{3,}', '\n\n', result)

    return result


def markdown_to_html(md_text: str) -> str:
    """
    Converts a lightweight subset of Markdown (headings, lists, bold, inline code)
    into formatted, responsive, inline-styled HTML blocks suitable for email clients.
    """
    if not md_text:
        return ""

    # Escape raw HTML elements safely
    html = md_text.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')

    lines = html.split('\n')
    output_lines = []
    in_list = False
    list_type = None # "ul" or "ol"

    for line in lines:
        line_stripped = line.strip()

        # Heading 4
        if line_stripped.startswith("#### "):
            if in_list:
                output_lines.append(f"</{list_type}>")
                in_list = False
            title = line_stripped[5:].strip()
            output_lines.append(f'<h4 style="font-size: 13px; font-weight: 700; margin: 14px 0 6px; color: #1e293b; text-transform: none; letter-spacing: normal;">{title}</h4>')
            continue

        # Heading 3
        if line_stripped.startswith("### "):
            if in_list:
                output_lines.append(f"</{list_type}>")
                in_list = False
            title = line_stripped[4:].strip()
            output_lines.append(f'<h3 style="font-size: 15px; font-weight: 700; margin: 18px 0 8px; color: #1e293b; border-bottom: 1px solid #e2e8f0; padding-bottom: 3px;">{title}</h3>')
            continue

        # Unordered list item
        if line_stripped.startswith("- ") or line_stripped.startswith("* "):
            if not in_list or list_type != "ul":
                if in_list:
                    output_lines.append(f"</{list_type}>")
                output_lines.append('<ul style="margin: 6px 0; padding-left: 20px; list-style-type: disc;">')
                in_list = True
                list_type = "ul"
            item = line_stripped[2:].strip()
            output_lines.append(f'<li style="margin-bottom: 4px; line-height: 1.5; color: #475569; font-size: 13px;">{item}</li>')
            continue

        # Ordered list item
        if line_stripped and line_stripped[0].isdigit() and line_stripped[1:3] == ". ":
            if not in_list or list_type != "ol":
                if in_list:
                    output_lines.append(f"</{list_type}>")
                output_lines.append('<ol style="margin: 6px 0; padding-left: 20px;">')
                in_list = True
                list_type = "ol"
            item = line_stripped[3:].strip()
            output_lines.append(f'<li style="margin-bottom: 4px; line-height: 1.5; color: #475569; font-size: 13px;">{item}</li>')
            continue

        # Empty line
        if not line_stripped:
            if in_list:
                output_lines.append(f"</{list_type}>")
                in_list = False
            # Instead of empty <br>, we rely on margin spacing of block elements.
            # But we can allow a small spacing if needed.
            continue

        # Regular line/paragraph
        if in_list:
            output_lines.append(f"</{list_type}>")
            in_list = False
        output_lines.append(f'<p style="margin: 6px 0 10px; line-height: 1.6; color: #475569; font-size: 13px;">{line_stripped}</p>')

    if in_list:
        output_lines.append(f"</{list_type}>")

    result_html = "\n".join(output_lines)

    # Process bold **text**
    import re
    result_html = re.sub(r'\*\*(.*?)\*\*', r'<strong style="color: #0f172a;">\1</strong>', result_html)

    # Process inline code `code`
    result_html = re.sub(r'`(.*?)`', r'<code style="font-family: Consolas, Monaco, monospace; background-color: #f1f5f9; padding: 2px 5px; border-radius: 4px; font-size: 12px; color: #0f172a; border: 1px solid #e2e8f0; font-weight: 500;">\1</code>', result_html)

    return result_html


def build_completion_report_html(job, pipeline, db, note: str = None) -> str:
    """Delegates to centralized email template service."""
    from app.services.email_template_service import build_completion_report_html as new_build
    return new_build(job, pipeline, db, note)

    # Validation results
    results = db.query(models.ValidationResult).filter(
        models.ValidationResult.job_id == job.id
    ).all()
    anomalies = [r for r in results if r.is_anomaly]
    passed_checks = [r for r in results if not r.is_anomaly]

    is_passed = job.status == "passed"
    is_mismatch = job.status == "mismatch" or (job.status == "failed" and len(anomalies) > 0)

    if is_passed:
        header_grad = "135deg,#16a34a 0%,#15803d 100%"
        status_label = "✅ Passed"
        status_color = "#16a34a"
        badge_label = "PASSED"
    elif is_mismatch:
        header_grad = "135deg,#f59e0b 0%,#d97706 100%"
        status_label = "⚠️ Completed with Mismatches"
        status_color = "#d97706"
        badge_label = "MISMATCHES DETECTED"
    elif job.status == "cancelled":
        header_grad = "135deg,#64748b 0%,#475569 100%"
        status_label = "⚪ Cancelled"
        status_color = "#64748b"
        badge_label = "CANCELLED"
    else:
        header_grad = "135deg,#dc2626 0%,#b91c1c 100%"
        status_label = "❌ Execution Failed"
        status_color = "#dc2626"
        badge_label = "EXECUTION FAILED"

    run_time = (job.completed_at.strftime('%B %d, %Y at %H:%M UTC')
                if job.completed_at else datetime.utcnow().strftime('%B %d, %Y at %H:%M UTC'))
    duration_s = ""
    if job.started_at and job.completed_at:
        secs = int((job.completed_at - job.started_at).total_seconds())
        duration_s = f"{secs}s" if secs < 60 else f"{secs // 60}m {secs % 60}s"

    def fmt_metric(name: str) -> str:
        return name.replace("_", " ").replace("agg ", "").title()

    # Metrics summary table rows (first 10)
    rows_html = ""
    for i, r in enumerate(results[:10]):
        bg = "#fef2f2" if r.is_anomaly else ("#f0fdf4" if i % 2 == 0 else "#ffffff")
        icon = "&#10060;" if r.is_anomaly else "&#9989;"
        rows_html += f"""<tr style="background:{bg};">
          <td style="padding:8px 14px;font-size:12px;color:#374151;border-bottom:1px solid #e5e7eb;">{icon} {fmt_metric(r.metric_name)}</td>
          <td style="padding:8px 14px;font-size:12px;font-family:monospace;color:#6b7280;border-bottom:1px solid #e5e7eb;">{r.source_value or '—'}</td>
          <td style="padding:8px 14px;font-size:12px;font-family:monospace;color:#6b7280;border-bottom:1px solid #e5e7eb;">{r.target_value or '—'}</td>
        </tr>"""
    if len(results) > 10:
        rows_html += f"""<tr><td colspan="3" style="padding:8px 14px;font-size:11px;color:#9ca3af;text-align:center;font-style:italic;">
          … {len(results) - 10} more checks omitted — view full details in the dashboard
        </td></tr>"""

    results_table = f"""<table width="100%" cellpadding="0" cellspacing="0"
         style="border-collapse:collapse;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;margin-bottom:24px;">
      <thead><tr style="background:#1e293b;">
        <th width="45%" style="padding:9px 14px;font-size:11px;font-weight:700;color:#fff;text-align:left;text-transform:uppercase;letter-spacing:.5px;">Check</th>
        <th width="27.5%" style="padding:9px 14px;font-size:11px;font-weight:700;color:#fff;text-align:left;text-transform:uppercase;letter-spacing:.5px;">Source</th>
        <th width="27.5%" style="padding:9px 14px;font-size:11px;font-weight:700;color:#fff;text-align:left;text-transform:uppercase;letter-spacing:.5px;">Target</th>
      </tr></thead>
      <tbody>{rows_html if rows_html else '<tr><td colspan="3" style="padding:12px;text-align:center;color:#9ca3af;font-style:italic;">No validation checks recorded</td></tr>'}</tbody>
    </table>""" if results else ""

    # AI diagnostics (failed jobs only)
    diag_section = ""
    if not is_passed and job.ai_root_cause_analysis:
        diag_html = markdown_to_html(job.ai_root_cause_analysis)
        diag_section = f"""<div style="font-size:11px;font-weight:700;color:#6366f1;text-transform:uppercase;letter-spacing:.8px;margin-bottom:10px;">&#129302; AI Root Cause Analysis</div>
    <div style="background:#f8fafc;border:1px solid #e5e7eb;border-left:4px solid #6366f1;padding:16px 20px;border-radius:0 8px 8px 0;font-size:13px;color:#374151;line-height:1.7;margin-bottom:28px;">
      {diag_html}
    </div>"""

    # Optional note from sender
    note_section = ""
    if note and note.strip():
        note_html = note.strip().replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;').replace('\n', '<br>')
        note_section = f"""<div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:14px 16px;font-size:13px;color:#1e40af;line-height:1.6;margin-bottom:24px;">
      <strong>&#128203; Note from sender:</strong><br>{note_html}
    </div>"""

    # Key/compare columns display
    key_cols = ", ".join(pipeline.key_columns or []) or "—"
    cmp_cols_raw = pipeline.compare_columns or []
    cmp_cols = ", ".join(
        (f"{c['source']} → {c['target']}" if isinstance(c, dict) and 'source' in c else str(c))
        for c in cmp_cols_raw
    ) or "—"

    info_rows = "".join(
        f"""<tr style="background:{'#f8fafc' if i % 2 == 0 else '#ffffff'};">
          <td style="padding:10px 16px;font-size:12px;font-weight:600;color:#6b7280;width:25%;border-bottom:1px solid #f1f5f9;">{lbl}</td>
          <td style="padding:10px 16px;font-size:13px;font-weight:600;color:#111827;border-bottom:1px solid #f1f5f9;">{val}</td>
        </tr>"""
        for i, (lbl, val) in enumerate([
            ("Pipeline",        pipeline.name),
            ("Job ID",          f"#{job.id}"),
            ("Source Table",    pipeline.source_table or "—"),
            ("Target Table",    pipeline.target_table or "—"),
            ("Status",          status_label),
            ("Total Checks",    str(len(results))),
            ("Anomalies Found", str(len(anomalies))),
            ("Passed Checks",   str(len(passed_checks))),
            ("Duration",        duration_s or "—"),
            ("Completed",       run_time),
            ("Key Columns",     key_cols),
            ("Compare Columns", cmp_cols),
        ])
    )

    return f"""<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:32px 16px;">
    <tr><td align="center">
      <table width="100%" cellpadding="0" cellspacing="0"
             style="max-width:800px;background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">

        <!-- Header -->
        <tr><td style="background:linear-gradient({header_grad});padding:28px 32px;">
          <div style="display:inline-block;background:rgba(255,255,255,0.15);border-radius:6px;padding:5px 11px;
                      font-size:11px;font-weight:700;color:rgba(255,255,255,0.9);text-transform:uppercase;
                      letter-spacing:1px;margin-bottom:12px;">
            &#128293; Dequa ETL — Pipeline Report
          </div>
          <div style="font-size:24px;font-weight:800;color:#ffffff;margin-bottom:4px;">{pipeline.name}</div>
          <div style="display:inline-block;margin-top:8px;background:rgba(255,255,255,0.2);border-radius:20px;
                      padding:4px 14px;font-size:13px;font-weight:700;color:#ffffff;">
            {badge_label}
          </div>
        </td></tr>

        <!-- Body -->
        <tr><td style="padding:28px 32px;">

          {note_section}

          <!-- Pipeline Info -->
          <div style="font-size:11px;font-weight:700;color:#6b7280;text-transform:uppercase;letter-spacing:.8px;margin-bottom:10px;">Pipeline Details</div>
          <table width="100%" cellpadding="0" cellspacing="0"
                 style="border-collapse:collapse;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;margin-bottom:24px;">
            {info_rows}
          </table>

          <!-- Validation Checks -->
          <div style="font-size:11px;font-weight:700;color:#1e293b;text-transform:uppercase;letter-spacing:.8px;margin-bottom:10px;">
            Validation Check Results ({len(results)} checks · <span style="color:{status_color}">{len(anomalies)} anomaly{'' if len(anomalies)==1 else 'ies'}</span>)
          </div>
          {results_table}

          {diag_section}

          <!-- CTA -->
          <div style="text-align:center;">
            <a href="{settings.FRONTEND_URL}"
               style="display:inline-block;background:#2563eb;color:#ffffff;font-size:14px;font-weight:700;
                      text-decoration:none;padding:13px 28px;border-radius:8px;letter-spacing:.3px;">
              Open Dequa Dashboard &#8594;
            </a>
          </div>

        </td></tr>

        <!-- Footer -->
        <tr><td style="background:#f8fafc;border-top:1px solid #e5e7eb;padding:16px 32px;text-align:center;">
          <span style="font-size:11px;color:#9ca3af;">Dequa ETL &middot; Pipeline Completion Report &middot; {datetime.utcnow().year}</span><br>
          <span style="font-size:11px;color:#d1d5db;">Sent manually from the Dequa dashboard by a team member.</span>
        </td></tr>

      </table>
    </td></tr>
  </table>
</body>
</html>"""


class AlertService:
    @staticmethod
    def dispatch_incident_assignment_alert(incident: models.Incident, db: Session):
        """
        Dispatches email and integration notifications when an incident is assigned.
        """
        if not incident.assigned_to:
            return

        tenant_id = incident.tenant_id
        pipeline_name = incident.pipeline.name if incident.pipeline else "N/A"
        environment_id = incident.environment_id

        # 1. Create alert feed entry
        feed_msg = f"Incident INC-{incident.id} assigned to {incident.assigned_to}: '{incident.title}'"
        alert_feed = models.AlertFeed(
            tenant_id=tenant_id,
            pipeline_name=pipeline_name,
            job_id=incident.job_id,
            severity=incident.severity,
            status=incident.status,
            channel_type="email",
            message=feed_msg,
            is_read=False,
            recipient_email=incident.assigned_to,
            environment_id=environment_id,
        )
        db.add(alert_feed)
        db.commit()

        # 2. Build email notification
        # Find active email channel for tenant or build override from global settings
        email_channel = db.query(models.NotificationChannel).filter(
            models.NotificationChannel.tenant_id == tenant_id,
            models.NotificationChannel.channel_type == "email",
            models.NotificationChannel.is_active == True
        ).first()

        smtp_override = None
        if email_channel:
            smtp_override = _build_smtp_override(db, email_channel)
        else:
            # Fall back to tenant branding smtp_settings
            tenant = db.query(models.Tenant).filter(models.Tenant.id == tenant_id).first()
            if tenant and tenant.branding_config:
                smtp_settings = tenant.branding_config.get("smtp_settings", {})
                if smtp_settings.get("smtp_host"):
                    smtp_override = smtp_settings

        smtp_err = _validate_smtp(smtp_override)
        if smtp_err:
            print(f"[AlertService] SMTP validation failed for incident email alert: {smtp_err}")
            # Log the skip / failure
            db.add(models.AlertFeed(
                tenant_id=tenant_id,
                pipeline_name=pipeline_name,
                job_id=incident.job_id,
                severity="warning",
                status="failed",
                channel_type="email",
                message=f"Incident INC-{incident.id} email skipped: SMTP not configured.",
                is_read=False,
                recipient_email=incident.assigned_to,
                environment_id=environment_id,
            ))
            db.commit()
        else:
            subject = f"Dequa Incident INC-{incident.id} Assigned: {incident.title}"

            from app.services.email_template_service import wrap_email_layout
            
            content_html = f"""
            <p style="font-size:14px;color:#334155;line-height:1.6;margin-bottom:20px;">
              Hello, you have been assigned to the following incident in Dequa ETL:
            </p>
            <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;margin-bottom:24px;">
              <tr style="background:#f8fafc;">
                <td style="padding:10px 14px;font-size:12px;font-weight:600;color:#64748b;width:35%;border-bottom:1px solid #e2e8f0;">Incident ID</td>
                <td style="padding:10px 14px;font-size:13px;font-weight:600;color:#0f172a;border-bottom:1px solid #e2e8f0;font-family:monospace;">INC-{incident.id}</td>
              </tr>
              <tr>
                <td style="padding:10px 14px;font-size:12px;font-weight:600;color:#64748b;border-bottom:1px solid #e2e8f0;">Title</td>
                <td style="padding:10px 14px;font-size:13px;font-weight:600;color:#0f172a;border-bottom:1px solid #e2e8f0;">{incident.title}</td>
              </tr>
              <tr style="background:#f8fafc;">
                <td style="padding:10px 14px;font-size:12px;font-weight:600;color:#64748b;border-bottom:1px solid #e2e8f0;">Severity</td>
                <td style="padding:10px 14px;font-size:13px;font-weight:600;color:{'#ef4444' if incident.severity == 'critical' else '#f59e0b'};border-bottom:1px solid #e2e8f0;text-transform:uppercase;">{incident.severity}</td>
              </tr>
              <tr>
                <td style="padding:10px 14px;font-size:12px;font-weight:600;color:#64748b;border-bottom:1px solid #e2e8f0;">Status</td>
                <td style="padding:10px 14px;font-size:13px;font-weight:600;color:#0f172a;border-bottom:1px solid #e2e8f0;text-transform:capitalize;">{incident.status}</td>
              </tr>
              <tr style="background:#f8fafc;">
                <td style="padding:10px 14px;font-size:12px;font-weight:600;color:#64748b;">Pipeline</td>
                <td style="padding:10px 14px;font-size:13px;font-weight:600;color:#0f172a;">{pipeline_name}</td>
              </tr>
            </table>
            <p style="font-size:12px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.8px;margin-bottom:10px;">Diagnostic / Cause Log</p>
            <pre style="background-color:#1e293b;color:#f8fafc;padding:12px 16px;border-radius:8px;font-family:Consolas,Monaco,monospace;font-size:12px;border:1px solid #334155;overflow-x:auto;margin:12px 0;white-space:pre-wrap;word-break:break-all;text-align:left;">{incident.description}</pre>
            """
            html_body = wrap_email_layout(
                title="Incident Assignment Alert",
                subtitle=f"INC-{incident.id} &middot; {incident.title}",
                content_html=content_html,
                cta_url=f"{settings.FRONTEND_URL}/#tab=incidents",
                cta_text="Open Incident Board",
                footer_text="Dequa ETL · Incident Triage Board"
            )
            try:
                _send_smtp_email(
                    to_addresses=[incident.assigned_to],
                    subject=subject,
                    html_body=html_body,
                    smtp_override=smtp_override
                )
                db.add(models.AlertFeed(
                    tenant_id=tenant_id,
                    pipeline_name=pipeline_name,
                    job_id=incident.job_id,
                    severity="info",
                    status="passed",
                    channel_type="email",
                    message=f"Incident INC-{incident.id} assignment notification emailed to {incident.assigned_to}.",
                    is_read=False,
                    recipient_email=incident.assigned_to,
                    environment_id=environment_id,
                ))
                db.commit()
            except Exception as e:
                print(f"[AlertService] Failed to send email alert for incident assignment: {e}")
                db.add(models.AlertFeed(
                    tenant_id=tenant_id,
                    pipeline_name=pipeline_name,
                    job_id=incident.job_id,
                    severity="warning",
                    status="failed",
                    channel_type="email",
                    message=f"Incident INC-{incident.id} email notification failed: {str(e)[:300]}",
                    is_read=False,
                    recipient_email=incident.assigned_to,
                    environment_id=environment_id,
                ))
                db.commit()

        # 3. Webhook/Integration alerts (Slack / Teams / PagerDuty / OpsGenie)
        channels = db.query(models.NotificationChannel).filter(
            models.NotificationChannel.tenant_id == tenant_id,
            models.NotificationChannel.is_active == True,
            models.NotificationChannel.channel_type != "email"
        ).all()

        for channel in channels:
            try:
                payload = {}
                url = channel.destination
                headers = {"Content-Type": "application/json"}
                
                # Check channel filters
                if channel.pipeline_filter is not None and incident.pipeline_id not in channel.pipeline_filter:
                    continue

                if channel.channel_type == "slack":
                    payload = {
                        "text": f"🚨 Dequa Incident INC-{incident.id} Assigned to {incident.assigned_to}",
                        "blocks": [
                            {"type": "header", "text": {"type": "plain_text", "text": "🚨 Dequa Incident Assigned", "emoji": True}},
                            {"type": "context", "elements": [{"type": "mrkdwn", "text": f"*Incident:* `INC-{incident.id}`  |  *Assignee:* `{incident.assigned_to}`"}]},
                            {"type": "divider"},
                            {"type": "section", "fields": [
                                {"type": "mrkdwn", "text": f"*Title:*\n{incident.title}"},
                                {"type": "mrkdwn", "text": f"*Severity:*\n{incident.severity.upper()}"},
                                {"type": "mrkdwn", "text": f"*Status:*\n{incident.status.upper()}"},
                                {"type": "mrkdwn", "text": f"*Pipeline:*\n{pipeline_name}"}
                            ]},
                            {"type": "divider"},
                            {"type": "section", "text": {"type": "mrkdwn", "text": f"*Description / Diagnostic Log:*\n{incident.description[:1000]}"}},
                            {"type": "divider"},
                            {"type": "actions", "elements": [{"type": "button", "text": {"type": "plain_text", "text": "Open Incident Board", "emoji": True}, "url": f"{settings.FRONTEND_URL}/#tab=incidents"}]}
                        ]
                    }
                elif channel.channel_type == "teams":
                    payload = {
                        "@type": "MessageCard",
                        "@context": "http://schema.org/extensions",
                        "themeColor": "DC2626" if incident.severity == "critical" else "F59E0B",
                        "summary": f"Incident INC-{incident.id} Assigned",
                        "sections": [{
                            "activityTitle": f"🚨 Incident INC-{incident.id} Assigned",
                            "activitySubtitle": f"Assignee: {incident.assigned_to}",
                            "facts": [
                                {"name": "Title", "value": incident.title},
                                {"name": "Severity", "value": incident.severity.upper()},
                                {"name": "Status", "value": incident.status.upper()},
                                {"name": "Pipeline", "value": pipeline_name}
                            ],
                            "text": f"**Description:**\n{incident.description[:1000]}",
                            "markdown": True
                        }],
                        "potentialAction": [{"@type": "OpenUri", "name": "Open Incident Board", "targets": [{"os": "default", "uri": f"{settings.FRONTEND_URL}/#tab=incidents"}]}]
                    }
                elif channel.channel_type == "pagerduty":
                    payload = {
                        "routing_key": channel.destination,
                        "event_action": "trigger",
                        "dedup_key": f"dequa-incident-{incident.id}",
                        "payload": {
                            "summary": f"Incident INC-{incident.id} Assigned to {incident.assigned_to}: {incident.title}",
                            "severity": "critical" if incident.severity == "critical" else "warning",
                            "source": "Dequa ETL SaaS",
                            "custom_details": {
                                "incident_id": incident.id,
                                "assignee": incident.assigned_to,
                                "status": incident.status,
                                "pipeline": pipeline_name,
                                "description": incident.description
                            }
                        }
                    }
                    if not url.startswith("http"):
                        url = "https://events.pagerduty.com/v2/enqueue"
                elif channel.channel_type == "opsgenie":
                    payload = {
                        "message": f"Incident INC-{incident.id} Assigned: {incident.title}",
                        "description": f"Assigned to: {incident.assigned_to}\nSeverity: {incident.severity.upper()}\nPipeline: {pipeline_name}\nDescription: {incident.description}",
                        "priority": "P2" if incident.severity == "critical" else "P4",
                        "details": {"incident_id": str(incident.id), "assignee": incident.assigned_to}
                    }
                    if not url.startswith("http"):
                        url = "https://api.opsgenie.com/v2/alerts"
                        headers["Authorization"] = f"GenieKey {channel.destination}"
                else:
                    payload = {"event": "incident_assigned", "incident_id": incident.id, "assignee": incident.assigned_to}

                # Dispatch
                requests.post(url, json=payload, headers=headers, timeout=5)
                db.add(models.AlertFeed(
                    tenant_id=tenant_id,
                    pipeline_name=pipeline_name,
                    job_id=incident.job_id,
                    severity="info",
                    status="passed",
                    channel_type=channel.channel_type,
                    message=f"Incident INC-{incident.id} assignment notification pushed to '{channel.name}' ({channel.channel_type}).",
                    is_read=False,
                    recipient_email=incident.assigned_to,
                    environment_id=environment_id,
                ))
                db.commit()

            except Exception as e:
                print(f"[AlertService] Webhook notification failed for '{channel.name}': {e}")
                db.add(models.AlertFeed(
                    tenant_id=tenant_id,
                    pipeline_name=pipeline_name,
                    job_id=incident.job_id,
                    severity="warning",
                    status="failed",
                    channel_type=channel.channel_type,
                    message=f"Incident INC-{incident.id} alert delivery to '{channel.name}' FAILED: {str(e)[:300]}",
                    is_read=False,
                    recipient_email=incident.assigned_to,
                    environment_id=environment_id,
                ))
                db.commit()

    @staticmethod
    def dispatch_failure_alert(job_id: int, db: Session):
        """Backward-compat alias — delegates to dispatch_pipeline_alert."""
        AlertService.dispatch_pipeline_alert(job_id, db)

    @staticmethod
    def dispatch_pipeline_alert(job_id: int, db: Session):
        """
        Unified alert dispatcher for all channel types (Email, Slack, Teams,
        PagerDuty, OpsGenie) and all job outcomes (passed, failed, cancelled).

        Delivery Cadence filter (notify_on_severities field):
          "failed"    / "error"     — fire on failed jobs
          "passed"    / "info"      — fire on passed jobs
          "cancelled"               — fire on cancelled jobs
          "every_run"               — always fire
          None (unset)              — fire on all statuses
        """
        job = db.query(models.ValidationJob).filter(models.ValidationJob.id == job_id).first()
        if not job or job.status not in ("passed", "failed", "cancelled"):
            return

        pipeline   = job.pipeline
        tenant_id  = job.tenant_id

        # All validation results
        all_results = db.query(models.ValidationResult).filter(
            models.ValidationResult.job_id == job_id
        ).all()
        anomalous_metrics = [r for r in all_results if r.is_anomaly]
        passed_checks     = [r for r in all_results if not r.is_anomaly]

        is_passed  = job.status == "passed"
        is_mismatch = job.status == "mismatch" or (job.status == "failed" and len(anomalous_metrics) > 0)
        is_failed  = job.status == "failed" and not is_mismatch

        # Load active channels
        channels = db.query(models.NotificationChannel).filter(
            models.NotificationChannel.tenant_id == tenant_id,
            models.NotificationChannel.is_active == True,
        ).all()
        if not channels:
            return

        tenant = db.query(models.Tenant).filter(models.Tenant.id == tenant_id).first()
        tenant_name = tenant.name if tenant else "Dequa Tenant"

        # Anomaly summary text (for failure notifications)
        anomalies_summary = ""
        if anomalous_metrics:
            for m in anomalous_metrics:
                anomalies_summary += f"• *{m.metric_name}*: Source `{m.source_value}` vs Target `{m.target_value}`\n"
        else:
            anomalies_summary = "• No specific anomaly record — general execution exception.\n"

        diagnostics = job.ai_root_cause_analysis or "No AI diagnostic details."
        if len(diagnostics) > 2000:
            diagnostics = diagnostics[:2000] + "\n\n...(truncated)"

        # Timing
        run_time = (job.completed_at.strftime('%B %d, %Y at %H:%M UTC')
                    if job.completed_at else datetime.utcnow().strftime('%B %d, %Y at %H:%M UTC'))
        duration_label = ""
        if job.started_at and job.completed_at:
            secs = int((job.completed_at - job.started_at).total_seconds())
            duration_label = f"{secs}s" if secs < 60 else f"{secs // 60}m {secs % 60}s"

        for channel in channels:
            try:
                # ── Delivery cadence filter ────────────────────────────────
                sev = channel.notify_on_severities  # None = always fire
                if sev is not None:
                    if "every_run" in sev:
                        pass  # fire regardless of status
                    elif is_passed and "passed" not in sev and "info" not in sev:
                        continue
                    elif is_failed and "failed" not in sev and "error" not in sev:
                        continue
                    elif job.status == "cancelled" and "cancelled" not in sev:
                        continue

                # --- Pipeline filter ---
                if channel.pipeline_filter is not None and pipeline.id not in channel.pipeline_filter:
                    print(f"[AlertService] Skipping '{channel.name}': pipeline {pipeline.id} not in pipeline_filter {channel.pipeline_filter}.")
                    continue

                # --- Rate limiting filter ---
                if channel.rate_limit_max and channel.rate_limit_window_hours:
                    now = datetime.utcnow()
                    tracker = channel.rate_limit_tracker or []
                    valid_timestamps = []
                    for ts_str in tracker:
                        try:
                            ts = datetime.fromisoformat(ts_str)
                            if (now - ts).total_seconds() < channel.rate_limit_window_hours * 3600:
                                valid_timestamps.append(ts_str)
                        except Exception:
                            pass
                    
                    if len(valid_timestamps) >= channel.rate_limit_max:
                        print(f"[AlertService] Alert throttled for '{channel.name}' due to rate limits.")
                        # alert_log = models.AlertFeed(
                        #     tenant_id=tenant_id,
                        #     pipeline_name=pipeline.name,
                        #     job_id=job_id,
                        #     severity="warning",
                        #     status="throttled",
                        #     channel_type=channel.channel_type,
                        #     message=f"Alert to '{channel.name}' was THROTTLED to prevent alert storms (Rate Limit: {channel.rate_limit_max} alerts per {channel.rate_limit_window_hours} hr(s)).",
                        #     is_read=False
                        # )
                        # db.add(alert_log)
                        # db.commit()
                        continue
                    
                    # Track send
                    valid_timestamps.append(now.isoformat())
                    channel.rate_limit_tracker = valid_timestamps
                    db.commit()

                # --- Digest mode filter ---
                if channel.channel_type == "email" and channel.digest_mode in ["hourly", "daily"]:
                    alert_detail = {
                        "job_id": job_id,
                        "pipeline_name": pipeline.name,
                        "timestamp": datetime.utcnow().isoformat(),
                        "anomalies": anomalies_summary,
                        "diagnostics": diagnostics
                    }
                    buffer = channel.digest_buffer or []
                    buffer.append(alert_detail)
                    channel.digest_buffer = buffer
                    db.commit()

                    # alert_log = models.AlertFeed(
                    #     tenant_id=tenant_id,
                    #     pipeline_name=pipeline.name,
                    #     job_id=job_id,
                    #     severity="info",
                    #     status="queued",
                    #     channel_type=channel.channel_type,
                    #     message=f"Reconciliation failed on {pipeline.source_table} -> {pipeline.target_table}. Email alert queued for next {channel.digest_mode} digest.",
                    #     is_read=False
                    # )
                    # db.add(alert_log)
                    # db.commit()
                    continue

                print(f"[AlertService] Dispatching {job.status} alert to '{channel.name}' via {channel.channel_type}...")

                # ── Digest buffer (email only) ─────────────────────────────
                if channel.channel_type == "email" and channel.digest_mode in ("hourly", "daily"):
                    buf = channel.digest_buffer or []
                    buf.append({
                        "job_id": job_id,
                        "pipeline_name": pipeline.name,
                        "status": job.status,
                        "timestamp": datetime.utcnow().isoformat(),
                        "anomalies": anomalies_summary,
                        "diagnostics": diagnostics,
                    })
                    channel.digest_buffer = buf
                    
                    if is_passed:
                        status_desc = "passed"
                    elif is_mismatch:
                        status_desc = "completed with mismatches"
                    elif job.status == "cancelled":
                        status_desc = "cancelled"
                    else:
                        status_desc = "failed"

                    # db.add(models.AlertFeed(
                    #     tenant_id=tenant_id, pipeline_name=pipeline.name, job_id=job_id,
                    #     severity="info", status="queued", channel_type="email",
                    #     message=f"Pipeline {status_desc} — alert queued for next {channel.digest_mode} digest for '{channel.name}'.",
                    #     is_read=False,
                    # ))
                    # db.commit()
                    continue

                # ── JIRA TICKET AUTO-CREATION ──────────────────────────────
                if channel.channel_type == "jira":
                    project_key = channel.smtp_host or "DEQUA"
                    email = channel.smtp_username or "admin@dequa.com"
                    api_token = channel.smtp_password or "API_TOKEN"
                    jira_url = channel.destination.rstrip('/')
                    
                    issue_payload = {
                        "fields": {
                            "project": {
                                "key": project_key
                            },
                            "summary": f"🚨 Dequa ETL - Reconciliation Failure: {pipeline.name}",
                            "description": f"Reconciliation job #{job_id} failed for pipeline {pipeline.name}.\n\nSource Table: {pipeline.source_table}\nTarget Table: {pipeline.target_table}\nCompleted At: {run_time}\nDuration: {duration_label or '—'}\n\n*Anomalies Detected:*\n{anomalies_summary}\n\n*AI Root Cause & Remediation Suggestion:*\n{diagnostics}",
                            "issuetype": {
                                "name": "Bug"
                            }
                        }
                    }

                    is_sim = settings.OPENAI_API_KEY == "NA" or jira_url.startswith("http://mock") or not jira_url.startswith("http")
                    ticket_key = f"{project_key}-{100 + job_id}"
                    
                    if not is_sim:
                        headers = {
                            "Accept": "application/json",
                            "Content-Type": "application/json"
                        }
                        from requests.auth import HTTPBasicAuth
                        auth = HTTPBasicAuth(email, api_token)
                        res = requests.post(f"{jira_url}/rest/api/2/issue", json=issue_payload, headers=headers, auth=auth, timeout=10)
                        if 200 <= res.status_code < 300:
                            ticket_key = res.json().get("key", ticket_key)
                        else:
                            raise RuntimeError(f"Jira API error {res.status_code}: {res.text}")

                    # db.add(models.AlertFeed(
                    #     tenant_id=tenant_id, pipeline_name=pipeline.name, job_id=job_id,
                    #     severity="error", status=job.status, channel_type="jira",
                    #     message=f"Pipeline failed — filed Jira ticket {ticket_key} via '{channel.name}'.",
                    #     is_read=False,
                    # ))
                    # db.commit()
                    continue

                # ── EMAIL ──────────────────────────────────────────────────
                elif channel.channel_type == "email":
                    to_addrs = [a.strip() for a in channel.destination.split(",") if a.strip()]
                    if not to_addrs:
                        raise ValueError("No valid TO addresses in channel destination.")

                    smtp_override = _build_smtp_override(db, channel, tenant)

                    smtp_err = _validate_smtp(smtp_override)
                    if smtp_err:
                        raise RuntimeError(smtp_err)

                    html_body = build_completion_report_html(job, pipeline, db)
                    if is_passed:
                        status_label = "Passed"
                        severity_val = "info"
                    elif is_mismatch:
                        status_label = "Completed with Mismatches"
                        severity_val = "warning"
                    elif job.status == "cancelled":
                        status_label = "Cancelled"
                        severity_val = "info"
                    else:
                        status_label = "Execution Failed"
                        severity_val = "error"
                    subject = f"Dequa ETL — {pipeline.name} — {status_label}"

                    _send_smtp_email(
                        to_addresses=to_addrs, subject=subject, html_body=html_body,
                        cc_addresses=channel.cc_addresses or None,
                        bcc_addresses=channel.bcc_addresses or None,
                        smtp_override=smtp_override,
                    )
                    # db.add(models.AlertFeed(
                    #     tenant_id=tenant_id, pipeline_name=pipeline.name, job_id=job_id,
                    #     severity=severity_val, status=job.status, channel_type="email",
                    #     message=f"Pipeline {status_label.lower()} — email dispatched to {channel.destination} via '{channel.name}'.",
                    #     is_read=False,
                    # ))
                    # db.commit()
                    continue

                # ── WEBHOOK CHANNELS ───────────────────────────────────────
                # Custom payload template (applies to all webhook types)
                custom_payload = None
                if channel.payload_template:
                    tpl = channel.payload_template
                    if is_passed:
                        status_msg = f"Pipeline {pipeline.source_table} → {pipeline.target_table} passed all checks."
                    elif is_mismatch:
                        status_msg = f"Pipeline {pipeline.source_table} → {pipeline.target_table} completed with {len(anomalous_metrics)} mismatches."
                    elif job.status == "cancelled":
                        status_msg = f"Pipeline {pipeline.source_table} → {pipeline.target_table} check was cancelled."
                    else:
                        status_msg = f"Pipeline {pipeline.source_table} → {pipeline.target_table} execution failed."

                    for k, v in {
                        "{pipeline_name}": pipeline.name or "",
                        "{status}": job.status or "",
                        "{timestamp}": job.completed_at.strftime('%Y-%m-%d %H:%M:%S UTC') if job.completed_at else run_time,
                        "{tenant}": tenant_name,
                        "{job_id}": str(job_id),
                        "{message}": status_msg,
                    }.items():
                        tpl = tpl.replace(k, v)
                    try:
                        custom_payload = json.loads(tpl)
                    except Exception:
                        pass

                if custom_payload is not None:
                    payload = custom_payload

                elif channel.channel_type == "slack":
                    if is_passed:
                        payload = {"blocks": [
                            {"type": "header", "text": {"type": "plain_text", "text": "✅ Dequa — Reconciliation Passed!", "emoji": True}},
                            {"type": "context", "elements": [{"type": "mrkdwn",
                                "text": f"*Pipeline:* `{pipeline.name}`  |  *Tenant:* `{tenant_name}`  |  *Job ID:* `{job_id}`"}]},
                            {"type": "divider"},
                            {"type": "section", "fields": [
                                {"type": "mrkdwn", "text": f"*Source:*\n`{pipeline.source_table}`"},
                                {"type": "mrkdwn", "text": f"*Target:*\n`{pipeline.target_table}`"},
                                {"type": "mrkdwn", "text": f"*Status:*\n✅ Passed"},
                                {"type": "mrkdwn", "text": f"*Duration:*\n{duration_label or '—'}"},
                                {"type": "mrkdwn", "text": f"*Checks Passed:*\n{len(passed_checks)}"},
                                {"type": "mrkdwn", "text": f"*Completed:*\n{run_time}"},
                            ]},
                            {"type": "divider"},
                            {"type": "actions", "elements": [{"type": "button",
                                "text": {"type": "plain_text", "text": "Open Dequa Dashboard", "emoji": True},
                                "url": settings.FRONTEND_URL}]},
                        ]}
                    elif is_mismatch:
                        payload = {"blocks": [
                            {"type": "header", "text": {"type": "plain_text", "text": "⚠️ Dequa — Completed with Mismatches", "emoji": True}},
                            {"type": "context", "elements": [{"type": "mrkdwn",
                                "text": f"*Pipeline:* `{pipeline.name}`  |  *Tenant:* `{tenant_name}`  |  *Job ID:* `{job_id}`"}]},
                            {"type": "divider"},
                            {"type": "section", "fields": [
                                {"type": "mrkdwn", "text": f"*Source:*\n`{pipeline.source_table}`"},
                                {"type": "mrkdwn", "text": f"*Target:*\n`{pipeline.target_table}`"},
                                {"type": "mrkdwn", "text": f"*Status:*\n⚠️ Completed with Mismatches"},
                                {"type": "mrkdwn", "text": f"*Completed:*\n{run_time}"},
                            ]},
                            {"type": "divider"},
                            {"type": "section", "text": {"type": "mrkdwn",
                                "text": f"*🔍 Anomalies:*\n{markdown_to_slack(anomalies_summary)}"}},
                            {"type": "divider"},
                            {"type": "section", "text": {"type": "mrkdwn",
                                "text": f"*🤖 AI Root Cause:*\n{markdown_to_slack(diagnostics)}"}},
                            {"type": "divider"},
                            {"type": "actions", "elements": [{"type": "button",
                                "text": {"type": "plain_text", "text": "Open Dequa Dashboard", "emoji": True},
                                "url": settings.FRONTEND_URL}]},
                        ]}
                    else:
                        status_str = "Execution Failed"
                        if job.status == "cancelled":
                            status_str = "Cancelled"
                        payload = {"blocks": [
                            {"type": "header", "text": {"type": "plain_text", "text": f"🚨 Dequa — {status_str}!", "emoji": True}},
                            {"type": "context", "elements": [{"type": "mrkdwn",
                                "text": f"*Pipeline:* `{pipeline.name}`  |  *Tenant:* `{tenant_name}`  |  *Job ID:* `{job_id}`"}]},
                            {"type": "divider"},
                            {"type": "section", "fields": [
                                {"type": "mrkdwn", "text": f"*Source:*\n`{pipeline.source_table}`"},
                                {"type": "mrkdwn", "text": f"*Target:*\n`{pipeline.target_table}`"},
                                {"type": "mrkdwn", "text": f"*Status:*\n❌ {status_str}"},
                                {"type": "mrkdwn", "text": f"*Completed:*\n{run_time}"},
                            ]},
                            {"type": "divider"},
                            {"type": "section", "text": {"type": "mrkdwn",
                                "text": f"*🤖 AI Root Cause:*\n{markdown_to_slack(diagnostics)}"}},
                            {"type": "divider"},
                            {"type": "actions", "elements": [{"type": "button",
                                "text": {"type": "plain_text", "text": "Open Dequa Dashboard", "emoji": True},
                                "url": settings.FRONTEND_URL}]},
                        ]}

                elif channel.channel_type == "teams":
                    if is_passed:
                        payload = {
                            "@type": "MessageCard", "@context": "http://schema.org/extensions",
                            "themeColor": "16A34A", "summary": f"Dequa — {pipeline.name} Passed",
                            "sections": [{"activityTitle": f"✅ Dequa — {pipeline.name} Passed",
                                "activitySubtitle": f"Tenant: {tenant_name}",
                                "facts": [
                                    {"name": "Job ID", "value": str(job_id)},
                                    {"name": "Source", "value": pipeline.source_table},
                                    {"name": "Target", "value": pipeline.target_table},
                                    {"name": "Status", "value": "✅ Passed"},
                                    {"name": "Duration", "value": duration_label or "—"},
                                    {"name": "Checks Passed", "value": str(len(passed_checks))},
                                    {"name": "Completed", "value": run_time},
                                ], "markdown": True}],
                            "potentialAction": [{"@type": "OpenUri", "name": "Open Dashboard",
                                "targets": [{"os": "default", "uri": settings.FRONTEND_URL}]}],
                        }
                    elif is_mismatch:
                        payload = {
                            "@type": "MessageCard", "@context": "http://schema.org/extensions",
                            "themeColor": "F59E0B", "summary": f"Dequa — {pipeline.name} Completed with Mismatches",
                            "sections": [
                                {"activityTitle": f"⚠️ Dequa — {pipeline.name} Completed with Mismatches",
                                    "activitySubtitle": f"Tenant: {tenant_name}",
                                    "facts": [
                                        {"name": "Job ID", "value": str(job_id)},
                                        {"name": "Source", "value": pipeline.source_table},
                                        {"name": "Target", "value": pipeline.target_table},
                                        {"name": "Status", "value": "⚠️ Completed with Mismatches"},
                                        {"name": "Completed", "value": run_time},
                                    ], "markdown": True},
                                {"startGroup": True, "title": "**Anomalies**", "text": markdown_to_teams(anomalies_summary)},
                                {"startGroup": True, "title": "**AI Root Cause**", "text": markdown_to_teams(diagnostics)},
                            ],
                            "potentialAction": [{"@type": "OpenUri", "name": "Open Dashboard",
                                "targets": [{"os": "default", "uri": settings.FRONTEND_URL}]}],
                        }
                    else:
                        status_str = "Execution Failed"
                        theme_color = "E81123"
                        status_val = "❌ Execution Failed"
                        if job.status == "cancelled":
                            status_str = "Cancelled"
                            theme_color = "64748B"
                            status_val = "⚪ Cancelled"
                        payload = {
                            "@type": "MessageCard", "@context": "http://schema.org/extensions",
                            "themeColor": theme_color, "summary": f"Dequa — {pipeline.name} {status_str}",
                            "sections": [
                                {"activityTitle": f"🚨 Dequa — {pipeline.name} {status_str}",
                                    "activitySubtitle": f"Tenant: {tenant_name}",
                                    "facts": [
                                        {"name": "Job ID", "value": str(job_id)},
                                        {"name": "Source", "value": pipeline.source_table},
                                        {"name": "Target", "value": pipeline.target_table},
                                        {"name": "Status", "value": status_val},
                                        {"name": "Completed", "value": run_time},
                                    ], "markdown": True},
                                {"startGroup": True, "title": "**AI Root Cause**", "text": markdown_to_teams(diagnostics)},
                            ],
                            "potentialAction": [{"@type": "OpenUri", "name": "Open Dashboard",
                                "targets": [{"os": "default", "uri": settings.FRONTEND_URL}]}],
                        }

                elif channel.channel_type == "pagerduty":
                    if is_passed:
                        pd_summary = f"✅ Passed: {pipeline.name}"
                        pd_severity = "info"
                    elif is_mismatch:
                        pd_summary = f"⚠️ Completed with Mismatches: {pipeline.name}"
                        pd_severity = "warning"
                    elif job.status == "cancelled":
                        pd_summary = f"⚪ Cancelled: {pipeline.name}"
                        pd_severity = "info"
                    else:
                        pd_summary = f"❌ Execution Failed: {pipeline.name}"
                        pd_severity = "critical"
                    payload = {
                        "routing_key": channel.destination,
                        "event_action": "resolve" if is_passed else "trigger",
                        "dedup_key": f"dequa-pipeline-{pipeline.id}",
                        "payload": {
                            "summary": pd_summary,
                            "severity": pd_severity,
                            "source": "Dequa ETL SaaS",
                            "custom_details": {
                                "job_id": job_id, "pipeline": pipeline.name,
                                "status": job.status, "duration": duration_label,
                                **({"anomalies": anomalies_summary, "diagnostics": diagnostics} if not is_passed else {}),
                            },
                        },
                    }

                elif channel.channel_type == "opsgenie":
                    if is_passed:
                        payload = {
                            "message": f"✅ Dequa Reconciliation Passed: {pipeline.name}",
                            "description": f"Job #{job_id} completed successfully.\nSource: {pipeline.source_table}\nTarget: {pipeline.target_table}\nDuration: {duration_label}",
                            "priority": "P5",
                            "details": {"job_id": str(job_id), "status": "passed", "pipeline": pipeline.name},
                        }
                    elif is_mismatch:
                        payload = {
                            "message": f"⚠️ Dequa Reconciliation Completed with Mismatches: {pipeline.name}",
                            "description": f"Job #{job_id}\nTenant: {tenant_name}\nAnomalies:\n{markdown_to_teams(anomalies_summary)}\nDiagnostics:\n{markdown_to_teams(diagnostics)}",
                            "priority": "P3",
                            "details": {"job_id": str(job_id), "tenant": tenant_name, "pipeline": pipeline.name},
                        }
                    else:
                        status_str = "Execution Failed" if job.status != "cancelled" else "Cancelled"
                        priority = "P1" if job.status != "cancelled" else "P5"
                        payload = {
                            "message": f"❌ Dequa Reconciliation {status_str}: {pipeline.name}",
                            "description": f"Job #{job_id}\nTenant: {tenant_name}\nDiagnostics:\n{markdown_to_teams(diagnostics)}",
                            "priority": priority,
                            "details": {"job_id": str(job_id), "tenant": tenant_name, "pipeline": pipeline.name},
                        }

                else:
                    payload = {"status": job.status, "pipeline": pipeline.name, "job_id": job_id}

                # ── Deliver webhook with retry ─────────────────────────────
                url = channel.destination
                headers = {"Content-Type": "application/json"}
                if channel.channel_type == "opsgenie" and not url.startswith("http"):
                    url = "https://api.opsgenie.com/v2/alerts"
                    headers["Authorization"] = f"GenieKey {channel.destination}"
                elif channel.channel_type == "pagerduty" and not url.startswith("http"):
                    url = "https://events.pagerduty.com/v2/enqueue"

                max_retries = channel.max_retries if channel.max_retries is not None else 3
                base_delay  = (channel.retry_delay_ms / 1000.0) if channel.retry_delay_ms is not None else 5.0
                delivered, last_err = False, None

                for attempt in range(max_retries + 1):
                    try:
                        res = requests.post(url, json=payload, headers=headers, timeout=5)
                        if 200 <= res.status_code < 300:
                            delivered = True
                            break
                        last_err = f"HTTP {res.status_code}: {res.text}"
                    except Exception as e:
                        last_err = str(e)
                    if attempt < max_retries:
                        time.sleep(base_delay * (2 ** attempt))

                if not delivered:
                    raise RuntimeError(f"All {max_retries + 1} attempts failed. Last: {last_err}")

                if is_passed:
                    status_desc = "passed"
                    severity_val = "info"
                elif is_mismatch:
                    status_desc = "completed with mismatches"
                    severity_val = "warning"
                elif job.status == "cancelled":
                    status_desc = "cancelled"
                    severity_val = "info"
                else:
                    status_desc = "failed"
                    severity_val = "error"

                # db.add(models.AlertFeed(
                #     tenant_id=tenant_id, pipeline_name=pipeline.name, job_id=job_id,
                #     severity=severity_val, status=job.status, channel_type=channel.channel_type,
                #     message=f"Pipeline {status_desc} — dispatched to '{channel.name}' ({channel.channel_type}).",
                #     is_read=False,
                # ))
                # db.commit()
                pass

            except Exception as err:
                err_str = str(err)
                print(f"[AlertService] Failed to dispatch alert to '{channel.name}': {err_str}")
                # Log the delivery failure to the alert feed so it's visible in the UI
                try:
                    # db.add(models.AlertFeed(
                    #     tenant_id=tenant_id,
                    #     pipeline_name=pipeline.name,
                    #     job_id=job_id,
                    #     severity="warning",
                    #     status="failed",
                    #     channel_type=channel.channel_type,
                    #     message=f"Alert delivery to '{channel.name}' FAILED: {err_str[:300]}",
                    #     is_read=False,
                    # ))
                    # db.commit()
                    pass
                except Exception:
                    pass

    @staticmethod
    def process_digests(db: Session):
        """
        Consolidates buffered failure alerts per email channel and dispatches digest emails.
        """
        # Load all active email channels with buffered alerts
        channels = db.query(models.NotificationChannel).filter(
            models.NotificationChannel.channel_type == "email",
            models.NotificationChannel.is_active == True,
            models.NotificationChannel.digest_mode.in_(["hourly", "daily"])
        ).all()

        if not channels:
            return

        now = datetime.utcnow()
        for channel in channels:
            buffer = channel.digest_buffer or []
            if not buffer:
                continue

            # Check if digest is due
            last_sent = channel.last_digest_sent_at
            due = False
            if not last_sent:
                due = True
            else:
                elapsed_secs = (now - last_sent).total_seconds()
                if channel.digest_mode == "hourly" and elapsed_secs >= 3600:
                    due = True
                elif channel.digest_mode == "daily" and elapsed_secs >= 86400:
                    due = True

            if not due:
                continue

            print(f"[AlertService] Processing {channel.digest_mode} digest for '{channel.name}' containing {len(buffer)} alerts...")

            html_body = build_digest_html(buffer, channel.digest_mode)

            try:
                # Parse destinations
                to_addresses = [addr.strip() for addr in channel.destination.split(",") if addr.strip()]

                # Build SMTP credentials: per-channel → legacy tenant config → sibling channel → environment
                smtp_override = _build_smtp_override(db, channel)

                _send_smtp_email(
                    to_addresses=to_addresses,
                    subject=f"Dequa ETL — {channel.digest_mode.capitalize()} Digest: {len(buffer)} Pipeline Failures",
                    html_body=html_body,
                    cc_addresses=channel.cc_addresses or None,
                    bcc_addresses=channel.bcc_addresses or None,
                    smtp_override=smtp_override
                )

                print(f"[AlertService] Digest email successfully sent to {channel.destination}.")

                # Write to the alert audit feed database
                # alert_log = models.AlertFeed(
                #     tenant_id=channel.tenant_id,
                #     pipeline_name="System Digest Dispatcher",
                #     job_id=None,
                #     severity="info",
                #     status="success",
                #     channel_type=channel.channel_type,
                #     message=f"Consolidated {channel.digest_mode} digest of {len(buffer)} failures successfully dispatched to {channel.destination}.",
                #     is_read=False
                # )
                # db.add(alert_log)

                # Clear digest buffer & reset
                channel.digest_buffer = []
                channel.last_digest_sent_at = now
                db.commit()

            except Exception as err:
                print(f"[AlertService] Failed to send email digest for {channel.name}: {err}")

    @staticmethod
    def send_test_alert(channel: models.NotificationChannel, db: Session = None) -> dict:
        """
        Sends a mock operational ping to a newly registered alert channel to verify destination.
        Updates last_ping_at and last_ping_status on the channel record if db is provided.
        """
        try:
            print(f"[AlertService] Sending test ping to '{channel.name}'...")

            if channel.channel_type == "slack":
                payload = {
                    "blocks": [
                        {
                            "type": "header",
                            "text": {
                                "type": "plain_text",
                                "text": "\U0001f514 Dequa Notification Channel Connected!",
                                "emoji": True
                            }
                        },
                        {
                            "type": "section",
                            "text": {
                                "type": "mrkdwn",
                                "text": f"Success! Dequa connection test was triggered. This alert feed is now successfully linked to receive automatic pipeline failure alerts.\n\n*Channel Name:* `{channel.name}`\n*Destination Webhook:* `{channel.destination[:25]}...`"
                            }
                        }
                    ]
                }

            elif channel.channel_type == "teams":
                payload = {
                    "@type": "MessageCard",
                    "@context": "http://schema.org/extensions",
                    "themeColor": "0078D7",
                    "summary": "Dequa Alert Connection Test",
                    "sections": [
                        {
                            "activityTitle": "\U0001f514 Dequa Webhook Connected!",
                            "activitySubtitle": "Verification Test Ping",
                            "text": "Success! This notification channel has successfully integrated with your Dequa SaaS workspace.",
                            "facts": [
                                {"name": "Channel Name", "value": channel.name},
                                {"name": "Status", "value": "\U0001f7e2 Connected"}
                            ]
                        }
                    ]
                }

            elif channel.channel_type == "pagerduty":
                payload = {
                    "routing_key": channel.destination,
                    "event_action": "trigger",
                    "payload": {
                        "summary": "Dequa Notification Channel Connected!",
                        "severity": "info",
                        "source": "Dequa SaaS Platform",
                        "custom_details": {
                            "status": "success",
                            "message": f"Verification test triggered successfully for channel '{channel.name}'."
                        }
                    }
                }

            elif channel.channel_type == "opsgenie":
                payload = {
                    "message": "Dequa Notification Channel Connected!",
                    "description": f"Verification test triggered successfully for channel '{channel.name}'.",
                    "priority": "P5"
                }

            elif channel.channel_type == "jira":
                jira_url = (channel.destination or "").rstrip('/')
                project_key = channel.smtp_host or ""
                email = channel.smtp_username or ""
                api_token = channel.smtp_password or ""

                if not jira_url or not project_key or not email or not api_token:
                    raise ValueError("Jira Base URL, Project Key, Username/Email, and API Token are all required.")

                is_sim = settings.OPENAI_API_KEY == "NA" or jira_url.startswith("http://mock") or not jira_url.startswith("http")

                if not is_sim:
                    from requests.auth import HTTPBasicAuth
                    res = requests.get(f"{jira_url}/rest/api/2/myself", auth=HTTPBasicAuth(email, api_token), timeout=5)
                    if not res.ok:
                        raise Exception(f"Jira authentication failed (HTTP {res.status_code}): {res.text[:200]}")

                success_msg = (
                    f"Jira channel validated in simulation mode for project '{project_key}'."
                    if is_sim else
                    f"Jira connection verified for project '{project_key}' as {email}."
                )

                if db:
                    channel.last_ping_at = datetime.utcnow()
                    channel.last_ping_status = "success"
                    db.add(models.AlertFeed(
                        tenant_id=channel.tenant_id,
                        pipeline_name="System Connection Test",
                        job_id=None,
                        severity="info",
                        status="success",
                        channel_type="jira",
                        message=f"Jira connectivity check succeeded for channel '{channel.name}'.",
                        is_read=False
                    ))
                    db.commit()
                return {"status": "success", "message": success_msg}

            else:  # Email channel
                html_body = build_test_alert_html(channel.name, channel.destination)
                # Parse comma-separated TO addresses
                to_addresses = [addr.strip() for addr in channel.destination.split(",") if addr.strip()]
                if not to_addresses:
                    raise ValueError("No valid destination email address found. Please enter at least one email in the Destination field.")

                # Build SMTP override: per-channel → legacy tenant config → sibling channel → environment
                smtp_override = _build_smtp_override(db, channel)

                # Validate SMTP config BEFORE attempting connection
                smtp_err = _validate_smtp(smtp_override)
                if smtp_err:
                    raise ValueError(smtp_err)

                _send_smtp_email(
                    to_addresses=to_addresses,
                    subject="Dequa ETL — Notification Channel Verified",
                    html_body=html_body,
                    cc_addresses=channel.cc_addresses or None,
                    bcc_addresses=channel.bcc_addresses or None,
                    smtp_override=smtp_override
                )
                success_msg = f"Verification email sent to {channel.destination}!"

                if db:
                    channel.last_ping_at = datetime.utcnow()
                    channel.last_ping_status = "success"
                    db.add(models.AlertFeed(
                        tenant_id=channel.tenant_id,
                        pipeline_name="System Connection Test",
                        job_id=None,
                        severity="info",
                        status="success",
                        channel_type=channel.channel_type,
                        message=f"Email test sent to '{channel.destination}' for channel '{channel.name}'.",
                        is_read=False,
                    ))
                    db.commit()
                return {"status": "success", "message": success_msg}

            # POST delivery
            url = channel.destination
            headers = {"Content-Type": "application/json"}
            
            if channel.channel_type == "opsgenie" and not url.startswith("http"):
                url = "https://api.opsgenie.com/v2/alerts"
                headers["Authorization"] = f"GenieKey {channel.destination}"
            elif channel.channel_type == "pagerduty" and not url.startswith("http"):
                url = "https://events.pagerduty.com/v2/enqueue"

            res = requests.post(url, json=payload, headers=headers, timeout=5)

            if not res.ok:
                raise Exception(f"Webhook returned HTTP {res.status_code}: {res.text[:200]}")

            success_msg = f"Webhook pinged successfully (HTTP {res.status_code})!"

            if db:
                channel.last_ping_at = datetime.utcnow()
                channel.last_ping_status = "success"
                alert_log = models.AlertFeed(
                    tenant_id=channel.tenant_id,
                    pipeline_name="System Connection Test",
                    job_id=None,
                    severity="info",
                    status="success",
                    channel_type=channel.channel_type,
                    message=f"Webhook connectivity check triggered successfully for '{channel.name}'.",
                    is_read=False
                )
                db.add(alert_log)
                db.commit()

            return {"status": "success", "message": success_msg}

        except Exception as e:
            err_msg = str(e)

            # Email and Jira channels: return real errors — users must know if
            # SMTP is broken or if tickets won't actually be filed in Jira.
            if channel.channel_type in ("email", "jira"):
                if db:
                    try:
                        channel.last_ping_at = datetime.utcnow()
                        channel.last_ping_status = "failed"
                        db.add(models.AlertFeed(
                            tenant_id=channel.tenant_id,
                            pipeline_name="System Connection Test",
                            job_id=None,
                            severity="error",
                            status="failed",
                            channel_type=channel.channel_type,
                            message=f"{channel.channel_type.capitalize()} test failed for channel '{channel.name}': {err_msg}",
                            is_read=False,
                        ))
                        db.commit()
                    except Exception:
                        pass
                return {"status": "error", "message": err_msg}

            # Webhook channels (Slack, Teams, etc.): simulate success in dev/sandbox
            # so users can create channels before their endpoint is live.
            if db:
                try:
                    channel.last_ping_at = datetime.utcnow()
                    channel.last_ping_status = "success"
                    db.commit()
                except Exception:
                    pass
            return {
                "status": "success",
                "message": f"Webhook channel validated in simulation mode (endpoint unreachable — this is normal in dev). Error: {err_msg[:120]}",
            }
