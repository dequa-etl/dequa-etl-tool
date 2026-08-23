import logging
from datetime import datetime
from sqlalchemy.orm import Session
from app.database import models
from app.core.config import settings

logger = logging.getLogger(__name__)


def wrap_email_layout(
    title: str,
    subtitle: str,
    content_html: str,
    cta_url: str = None,
    cta_text: str = None,
    footer_text: str = None
) -> str:
    """
    Wraps content in a unified, professional HTML email template.
    Uses slate-indigo headers, clean sans-serif typography, rounded borders,
    and drop-shadow card layouts, with all decorative emojis removed.
    """
    current_year = datetime.utcnow().year
    
    # Subtitle HTML block
    subtitle_html = ""
    if subtitle:
        subtitle_html = f'<div style="font-size:13px;color:#a5b4fc;margin-top:6px;font-weight:500;">{subtitle}</div>'

    # CTA Button HTML block
    cta_html = ""
    if cta_url and cta_text:
        cta_html = f"""
        <div style="text-align:center;margin-top:32px;">
          <a href="{cta_url}"
             style="display:inline-block;background-color:#4f46e5;color:#ffffff;font-size:14px;font-weight:700;
                    text-decoration:none;padding:12px 28px;border-radius:6px;letter-spacing:0.3px;
                    box-shadow:0 2px 4px rgba(79,70,229,0.2);">
            {cta_text}
          </a>
        </div>
        """

    # Footer Text
    if not footer_text:
        footer_text = "Dequa ETL · Automated Data Quality Assurance Platform"

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>{title}</title>
</head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8fafc;padding:32px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:720px;background-color:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 4px 20px rgba(15,23,42,0.06);border:1px solid #e2e8f0;">
          
          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#0f172a 0%,#1e293b 100%);padding:28px 36px;border-bottom:3px solid #4f46e5;">
              <div style="font-size:10px;font-weight:750;color:#818cf8;text-transform:uppercase;letter-spacing:1.5px;margin-bottom:8px;">
                Dequa ETL System
              </div>
              <h1 style="font-size:22px;font-weight:800;color:#ffffff;margin:0;line-height:1.2;">
                {title}
              </h1>
              {subtitle_html}
            </td>
          </tr>
          
          <!-- Content Body -->
          <tr>
            <td style="padding:36px;background-color:#ffffff;color:#334155;font-size:14px;line-height:1.6;">
              {content_html}
              {cta_html}
            </td>
          </tr>
          
          <!-- Footer -->
          <tr>
            <td style="background-color:#f1f5f9;border-top:1px solid #e2e8f0;padding:20px 36px;text-align:center;">
              <span style="font-size:11px;color:#64748b;display:block;margin-bottom:4px;">{footer_text}</span>
              <span style="font-size:11px;color:#94a3b8;">&copy; {current_year} Dequa ETL. All rights reserved.</span>
            </td>
          </tr>
          
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def markdown_to_html(md_text: str) -> str:
    """
    Converts a lightweight subset of Markdown (headings, lists, bold, inline code, fenced code blocks)
    into formatted, responsive, inline-styled HTML blocks suitable for email clients.
    """
    if not md_text:
        return ""

    import re

    # Helper to apply bold and inline code styles to normal text blocks
    def apply_inline_styles(text: str) -> str:
        text = re.sub(r'\*\*(.*?)\*\*', r'<strong style="color:#0f172a;">\1</strong>', text)
        text = re.sub(r'`(.*?)`', r'<code style="font-family:Consolas,Monaco,monospace;background-color:#f1f5f9;padding:2px 5px;border-radius:4px;font-size:12px;color:#0f172a;border:1px solid #e2e8f0;">\1</code>', text)
        return text

    # Escape HTML safely
    html = md_text.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')

    lines = html.split('\n')
    output_lines = []
    in_list = False
    list_type = None
    
    in_code_block = False
    code_block_lines = []

    for line in lines:
        line_stripped = line.strip()

        # Handle fenced code block toggling
        if line_stripped.startswith("```"):
            if not in_code_block:
                in_code_block = True
                if in_list:
                    output_lines.append(f"</{list_type}>")
                    in_list = False
                code_block_lines = []
            else:
                in_code_block = False
                code_content = "\n".join(code_block_lines)
                output_lines.append(
                    f'<pre style="font-family:Consolas,Monaco,monospace;background-color:#1e293b;color:#f8fafc;padding:12px 16px;border-radius:8px;font-size:12px;border:1px solid #334155;overflow-x:auto;margin:12px 0;white-space:pre-wrap;word-break:break-all;text-align:left;"><code>{code_content}</code></pre>'
                )
            continue

        if in_code_block:
            code_block_lines.append(line)
            continue

        if line_stripped.startswith("#### "):
            if in_list:
                output_lines.append(f"</{list_type}>")
                in_list = False
            title = line_stripped[5:].strip()
            output_lines.append(f'<h4 style="font-size: 13px; font-weight: 700; margin: 14px 0 6px; color: #1e293b;">{apply_inline_styles(title)}</h4>')
            continue

        if line_stripped.startswith("### "):
            if in_list:
                output_lines.append(f"</{list_type}>")
                in_list = False
            title = line_stripped[4:].strip()
            output_lines.append(f'<h3 style="font-size: 15px; font-weight: 700; margin: 18px 0 8px; color: #1e293b; border-bottom: 1px solid #e2e8f0; padding-bottom: 3px;">{apply_inline_styles(title)}</h3>')
            continue

        if line_stripped.startswith("- ") or line_stripped.startswith("* "):
            if not in_list or list_type != "ul":
                if in_list:
                    output_lines.append(f"</{list_type}>")
                output_lines.append('<ul style="margin: 6px 0; padding-left: 20px; list-style-type: disc;">')
                in_list = True
                list_type = "ul"
            item = line_stripped[2:].strip()
            output_lines.append(f'<li style="margin-bottom: 4px; line-height: 1.5; color: #475569; font-size: 13px;">{apply_inline_styles(item)}</li>')
            continue

        if line_stripped and line_stripped[0].isdigit() and line_stripped[1:3] == ". ":
            if not in_list or list_type != "ol":
                if in_list:
                    output_lines.append(f"</{list_type}>")
                output_lines.append('<ol style="margin: 6px 0; padding-left: 20px;">')
                in_list = True
                list_type = "ol"
            item = line_stripped[3:].strip()
            output_lines.append(f'<li style="margin-bottom: 4px; line-height: 1.5; color: #475569; font-size: 13px;">{apply_inline_styles(item)}</li>')
            continue

        if not line_stripped:
            if in_list:
                output_lines.append(f"</{list_type}>")
                in_list = False
            continue

        if in_list:
            output_lines.append(f"</{list_type}>")
            in_list = False
        output_lines.append(f'<p style="margin: 6px 0 10px; line-height: 1.6; color: #475569; font-size: 13px;">{apply_inline_styles(line_stripped)}</p>')

    if in_list:
        output_lines.append(f"</{list_type}>")

    if in_code_block:
        code_content = "\n".join(code_block_lines)
        output_lines.append(
            f'<pre style="font-family:Consolas,Monaco,monospace;background-color:#1e293b;color:#f8fafc;padding:12px 16px;border-radius:8px;font-size:12px;border:1px solid #334155;overflow-x:auto;margin:12px 0;white-space:pre-wrap;word-break:break-all;text-align:left;"><code>{code_content}</code></pre>'
        )

    return "\n".join(output_lines)


def build_completion_report_html(job: models.ValidationJob, pipeline: models.Pipeline, db: Session, note: str = None) -> str:
    """
    Builds a unified, business-friendly HTML report for pipeline execution completion.
    """
    results = db.query(models.ValidationResult).filter(
        models.ValidationResult.job_id == job.id
    ).all()
    anomalies = [r for r in results if r.is_anomaly]
    passed_checks = [r for r in results if not r.is_anomaly]

    is_passed = job.status == "passed"
    is_mismatch = job.status == "mismatch" or (job.status == "failed" and len(anomalies) > 0)

    if is_passed:
        status_label = "Passed"
        badge_html = '<span style="background-color:#dcfce7;color:#15803d;padding:4px 12px;border-radius:20px;font-size:12px;font-weight:700;">PASSED</span>'
        status_style_color = "#16a34a"
    elif is_mismatch:
        status_label = "Completed with Mismatches"
        badge_html = '<span style="background-color:#fef3c7;color:#b45309;padding:4px 12px;border-radius:20px;font-size:12px;font-weight:700;">MISMATCHES DETECTED</span>'
        status_style_color = "#d97706"
    elif job.status == "cancelled":
        status_label = "Cancelled"
        badge_html = '<span style="background-color:#f1f5f9;color:#475569;padding:4px 12px;border-radius:20px;font-size:12px;font-weight:700;">CANCELLED</span>'
        status_style_color = "#64748b"
    else:
        status_label = "Execution Failed"
        badge_html = '<span style="background-color:#fee2e2;color:#b91c1c;padding:4px 12px;border-radius:20px;font-size:12px;font-weight:700;">FAILED</span>'
        status_style_color = "#dc2626"

    run_time = (job.completed_at.strftime('%B %d, %Y at %H:%M UTC')
                if job.completed_at else datetime.utcnow().strftime('%B %d, %Y at %H:%M UTC'))
    
    duration_s = ""
    if job.started_at and job.completed_at:
        secs = int((job.completed_at - job.started_at).total_seconds())
        duration_s = f"{secs}s" if secs < 60 else f"{secs // 60}m {secs % 60}s"

    def fmt_metric(name: str) -> str:
        return name.replace("_", " ").replace("agg ", "").title()

    rows_html = ""
    for i, r in enumerate(results[:10]):
        bg = "#fff5f5" if r.is_anomaly else ("#f8fafc" if i % 2 == 0 else "#ffffff")
        badge_cell = '<span style="color:#ef4444;font-weight:bold;">[Mismatch]</span>' if r.is_anomaly else '<span style="color:#22c55e;font-weight:bold;">[Passed]</span>'
        rows_html += f"""
        <tr style="background:{bg};">
          <td style="padding:10px 14px;font-size:12px;color:#374151;border-bottom:1px solid #e5e7eb;">{badge_cell} {fmt_metric(r.metric_name)}</td>
          <td style="padding:10px 14px;font-size:12px;font-family:monospace;color:#475569;border-bottom:1px solid #e5e7eb;">{r.source_value or '—'}</td>
          <td style="padding:10px 14px;font-size:12px;font-family:monospace;color:#475569;border-bottom:1px solid #e5e7eb;">{r.target_value or '—'}</td>
        </tr>
        """
    if len(results) > 10:
        rows_html += f"""
        <tr>
          <td colspan="3" style="padding:10px 14px;font-size:11px;color:#94a3b8;text-align:center;font-style:italic;">
            ... {len(results) - 10} more checks omitted — view full details in the dashboard
          </td>
        </tr>
        """

    results_table = ""
    if results:
        results_table = f"""
        <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;margin-bottom:28px;">
          <thead>
            <tr style="background:#0f172a;">
              <th width="45%" style="padding:10px 14px;font-size:11px;font-weight:700;color:#ffffff;text-align:left;text-transform:uppercase;letter-spacing:0.5px;">Check</th>
              <th width="27.5%" style="padding:10px 14px;font-size:11px;font-weight:700;color:#ffffff;text-align:left;text-transform:uppercase;letter-spacing:0.5px;">Source</th>
              <th width="27.5%" style="padding:10px 14px;font-size:11px;font-weight:700;color:#ffffff;text-align:left;text-transform:uppercase;letter-spacing:0.5px;">Target</th>
            </tr>
          </thead>
          <tbody>
            {rows_html}
          </tbody>
        </table>
        """

    diag_section = ""
    if not is_passed and job.ai_root_cause_analysis:
        diag_html = markdown_to_html(job.ai_root_cause_analysis)
        diag_section = f"""
        <div style="font-size:11px;font-weight:700;color:#4f46e5;text-transform:uppercase;letter-spacing:0.8px;margin-bottom:10px;">AI Diagnostics &amp; Root Cause Analysis</div>
        <div style="background:#f8fafc;border:1px solid #e5e7eb;border-left:4px solid #4f46e5;padding:16px 20px;border-radius:0 8px 8px 0;font-size:13px;color:#334155;line-height:1.7;margin-bottom:28px;">
          {diag_html}
        </div>
        """

    note_section = ""
    if note and note.strip():
        note_html = note.strip().replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;').replace('\n', '<br>')
        note_section = f"""
        <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:14px 16px;font-size:13px;color:#1e40af;line-height:1.6;margin-bottom:24px;">
          <strong>Note from sender:</strong><br>{note_html}
        </div>
        """

    key_cols = ", ".join(pipeline.key_columns or []) or "—"
    cmp_cols_raw = pipeline.compare_columns or []
    cmp_cols = ", ".join(
        (f"{c['source']} -> {c['target']}" if isinstance(c, dict) and 'source' in c else str(c))
        for c in cmp_cols_raw
    ) or "—"

    info_rows = "".join(
        f"""
        <tr style="background:{'#f8fafc' if i % 2 == 0 else '#ffffff'};">
          <td style="padding:10px 16px;font-size:12px;font-weight:600;color:#64748b;width:30%;border-bottom:1px solid #f1f5f9;">{lbl}</td>
          <td style="padding:10px 16px;font-size:13px;font-weight:600;color:#0f172a;border-bottom:1px solid #f1f5f9;">{val}</td>
        </tr>
        """
        for i, (lbl, val) in enumerate([
            ("Pipeline Name",    pipeline.name),
            ("Job ID",           f"#{job.id}"),
            ("Source Table",     pipeline.source_table or "—"),
            ("Target Table",     pipeline.target_table or "—"),
            ("Outcome",          badge_html),
            ("Total Checks",     str(len(results))),
            ("Anomalies Found",  f"<span style='color:{status_style_color};font-weight:bold;'>{len(anomalies)}</span>"),
            ("Passed Checks",    str(len(passed_checks))),
            ("Duration",         duration_s or "—"),
            ("Completed At",     run_time),
            ("Key Columns",      key_cols),
            ("Compare Columns",  cmp_cols),
        ])
    )

    info_table = f"""
    <div style="font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.8px;margin-bottom:10px;">Pipeline Run Summary</div>
    <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;margin-bottom:28px;">
      {info_rows}
    </table>
    """

    content_html = f"""
    {note_section}
    {info_table}
    {results_table}
    {diag_section}
    """

    return wrap_email_layout(
        title=pipeline.name,
        subtitle=f"Execution Report — {status_label}",
        content_html=content_html,
        cta_url=settings.FRONTEND_URL,
        cta_text="Open Dequa Dashboard",
        footer_text="Dequa ETL · Automated Pipeline Completion Report"
    )


def build_digest_html(buffer: list, digest_mode: str) -> str:
    """
    Builds a consolidated HTML failure digest for hourly/daily digest dispatches.
    """
    digest_rows = "".join(
        f"""
        <tr style="background:{'#f8fafc' if idx % 2 == 0 else '#ffffff'};">
          <td style="padding:12px 14px;font-size:13px;font-weight:700;color:#0f172a;border-bottom:1px solid #f1f5f9;">
            {item.get('pipeline_name', '—')}<br>
            <span style="font-size:11px;font-weight:400;color:#64748b;">Job #{item.get('job_id', '?')}</span>
          </td>
          <td style="padding:12px 14px;font-size:12px;color:#64748b;font-family:monospace;border-bottom:1px solid #f1f5f9;white-space:nowrap;">
            {item.get('timestamp', '')[:19].replace('T', ' ')}
          </td>
          <td style="padding:12px 14px;font-size:12px;color:#b91c1c;border-bottom:1px solid #f1f5f9;font-weight:500;">
            {item.get('anomalies', '—').replace(chr(10), '<br>').replace('*', '').replace('`', '')}
          </td>
        </tr>
        """
        for idx, item in enumerate(buffer)
    )

    content_html = f"""
    <p style="margin:0 0 20px 0;font-size:14px;color:#334155;line-height:1.6;">
      Your Dequa workspace detected <strong>{len(buffer)} reconciliation failure{'s' if len(buffer) > 1 else ''}</strong> during the last {digest_mode} cycle. 
      Please review the details below.
    </p>
    
    <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;margin-bottom:28px;">
      <thead>
        <tr style="background:#0f172a;">
          <th style="padding:12px 14px;font-size:11px;font-weight:700;color:#ffffff;text-align:left;text-transform:uppercase;letter-spacing:0.5px;">Pipeline</th>
          <th style="padding:12px 14px;font-size:11px;font-weight:700;color:#ffffff;text-align:left;text-transform:uppercase;letter-spacing:0.5px;white-space:nowrap;">Completed At</th>
          <th style="padding:12px 14px;font-size:11px;font-weight:700;color:#ffffff;text-align:left;text-transform:uppercase;letter-spacing:0.5px;">Anomalies</th>
        </tr>
      </thead>
      <tbody>
        {digest_rows}
      </tbody>
    </table>
    """

    return wrap_email_layout(
        title=f"{digest_mode.capitalize()} Pipeline Failures Digest",
        subtitle=f"{len(buffer)} failure{'s' if len(buffer) > 1 else ''} detected",
        content_html=content_html,
        cta_url=settings.FRONTEND_URL,
        cta_text="Open Dequa Dashboard",
        footer_text=f"Dequa ETL · Automated {digest_mode.capitalize()} Failure Digest"
    )


def build_test_alert_html(channel_name: str, destination: str) -> str:
    """
    Builds the alert channel verification email.
    """
    info_rows = "".join(
        f"""
        <tr style="background:{'#f8fafc' if i % 2 == 0 else '#ffffff'};">
          <td style="padding:10px 16px;font-size:12px;font-weight:600;color:#64748b;width:35%;border-bottom:1px solid #f1f5f9;">{lbl}</td>
          <td style="padding:10px 16px;font-size:13px;font-weight:600;color:#0f172a;border-bottom:1px solid #f1f5f9;">{val}</td>
        </tr>
        """
        for i, (lbl, val) in enumerate([
            ("Channel Name", channel_name),
            ("Destination",  destination),
            ("Status",       '<span style="color:#16a34a;font-weight:bold;">Active &amp; Verified</span>'),
        ])
    )

    content_html = f"""
    <p style="margin:0 0 20px 0;font-size:14px;color:#334155;line-height:1.6;">
      This is a verification email from your <strong>Dequa ETL</strong> workspace confirming that your alert channel is correctly configured. 
      Pipeline alerts will be delivered to this address automatically when execution anomalies are detected.
    </p>
    
    <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;margin-bottom:28px;">
      {info_rows}
    </table>
    
    <div style="background-color:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:14px 16px;font-size:13px;color:#15803d;line-height:1.5;">
      Connection verified! Pipeline failure notifications are now active on this channel.
    </div>
    """

    return wrap_email_layout(
        title="Alert Channel Connected",
        subtitle="Verification Test Success",
        content_html=content_html,
        cta_url=settings.FRONTEND_URL,
        cta_text="Open Dashboard",
        footer_text="Dequa ETL · Alert Integration Verification"
    )


def build_password_reset_html(reset_url: str) -> str:
    """
    Builds the password reset email.
    """
    content_html = f"""
    <p style="margin:0 0 16px 0;font-size:14px;color:#334155;line-height:1.6;">
      You requested a password reset for your Dequa ETL account. Please click the button below to set a new password.
    </p>
    
    <p style="margin:0 0 24px 0;font-size:13px;color:#64748b;">
      Note: This password reset link will expire in <strong>{settings.PASSWORD_RESET_EXPIRE_MINUTES} minutes</strong>. 
      If you did not request this change, you can safely ignore this email.
    </p>
    """

    return wrap_email_layout(
        title="Password Reset Request",
        subtitle="Dequa ETL Account Security",
        content_html=content_html,
        cta_url=reset_url,
        cta_text="Reset Password",
        footer_text="Dequa ETL · Identity &amp; Access Management"
    )


def build_scheduled_report_html(pipelines: list, jobs: list, report: models.ScheduledReport) -> str:
    """
    Builds the scheduled daily/weekly pipeline health digest email.
    """
    rows = ""
    for idx, p in enumerate(pipelines):
        pipeline_jobs = [j for j in jobs if j.pipeline_id == p.id]
        last_job = pipeline_jobs[0] if pipeline_jobs else None
        status_str = last_job.status if last_job else "never_run"
        if report.include_failed_only and status_str not in ("failed", "never_run"):
            continue
        
        bg = "#f8fafc" if idx % 2 == 0 else "#ffffff"
        color = {"passed": "#16a34a", "failed": "#dc2626", "running": "#2563eb", "pending": "#d97706"}.get(status_str, "#64748b")
        status_badge = {"passed": "PASSED", "failed": "FAILED", "running": "RUNNING", "pending": "PENDING"}.get(status_str, "NEVER RUN")
        
        rows += f"""
        <tr style="background:{bg};">
          <td style="padding:10px 14px;font-size:12px;color:#374151;border-bottom:1px solid #e2e8f0;font-weight:600;">{p.name}</td>
          <td style="padding:10px 14px;font-size:12px;border-bottom:1px solid #e2e8f0;">
            <span style="color:{color};font-weight:bold;font-size:11px;">{status_badge}</span>
          </td>
          <td style="padding:10px 14px;font-size:12px;color:#475569;border-bottom:1px solid #e2e8f0;">
            {last_job.started_at.strftime("%Y-%m-%d %H:%M") if last_job and last_job.started_at else "—"}
          </td>
        </tr>
        """

    if not rows:
        rows = '<tr><td colspan="3" style="padding:16px;text-align:center;color:#64748b;font-size:13px;font-style:italic;">No pipelines to report.</td></tr>'

    passed = sum(1 for j in jobs if j.status == "passed")
    failed = sum(1 for j in jobs if j.status == "failed")
    total = len(jobs)

    stat_boxes_html = f"""
    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;border-collapse:collapse;">
      <tr>
        <td width="32%" style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:16px;text-align:center;">
          <div style="font-size:24px;font-weight:bold;color:#16a34a;">{passed}</div>
          <div style="font-size:10px;color:#15803d;font-weight:750;letter-spacing:0.5px;margin-top:4px;text-transform:uppercase;">PASSED</div>
        </td>
        <td width="2%"></td>
        <td width="32%" style="background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:16px;text-align:center;">
          <div style="font-size:24px;font-weight:bold;color:#dc2626;">{failed}</div>
          <div style="font-size:10px;color:#b91c1c;font-weight:750;letter-spacing:0.5px;margin-top:4px;text-transform:uppercase;">FAILED</div>
        </td>
        <td width="2%"></td>
        <td width="32%" style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:16px;text-align:center;">
          <div style="font-size:24px;font-weight:bold;color:#2563eb;">{total}</div>
          <div style="font-size:10px;color:#1d4ed8;font-weight:750;letter-spacing:0.5px;margin-top:4px;text-transform:uppercase;">TOTAL RUNS</div>
        </td>
      </tr>
    </table>
    """

    pipelines_table_html = f"""
    <div style="font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.8px;margin-bottom:10px;">Pipeline Status List</div>
    <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;margin-bottom:24px;">
      <thead>
        <tr style="background:#0f172a;">
          <th width="50%" style="padding:10px 14px;font-size:11px;font-weight:700;color:#ffffff;text-align:left;text-transform:uppercase;letter-spacing:0.5px;">Pipeline</th>
          <th width="20%" style="padding:10px 14px;font-size:11px;font-weight:700;color:#ffffff;text-align:left;text-transform:uppercase;letter-spacing:0.5px;">Status</th>
          <th width="30%" style="padding:10px 14px;font-size:11px;font-weight:700;color:#ffffff;text-align:left;text-transform:uppercase;letter-spacing:0.5px;">Last Run</th>
        </tr>
      </thead>
      <tbody>
        {rows}
      </tbody>
    </table>
    """

    date_str = datetime.utcnow().strftime('%B %d, %Y')
    report_title = f"{'Daily' if report.frequency == 'daily' else 'Weekly'} Pipeline Health Digest"

    content_html = f"""
    {stat_boxes_html}
    {pipelines_table_html}
    """

    return wrap_email_layout(
        title=report_title,
        subtitle=f"Report Date: {date_str}",
        content_html=content_html,
        cta_url=settings.FRONTEND_URL,
        cta_text="Open Dequa Dashboard",
        footer_text=f"Dequa ETL · Automated {report.frequency.capitalize()} Digest Report"
    )


def build_system_digest_html(summary: dict) -> str:
    """
    Builds the system digest email layout (used when triggering the weekly health digest).
    """
    rows_html = "".join(
        f"""
        <tr style="background:{'#f8fafc' if i % 2 == 0 else '#ffffff'};">
          <td style="padding:10px 16px;font-size:12px;font-weight:600;color:#64748b;width:50%;border-bottom:1px solid #f1f5f9;">{lbl}</td>
          <td style="padding:10px 16px;font-size:13px;font-weight:600;color:#0f172a;border-bottom:1px solid #f1f5f9;">{val}</td>
        </tr>
        """
        for i, (lbl, val) in enumerate([
            ("Total Registered Pipelines", str(summary['total_pipelines'])),
            ("Total Executed Runs",         str(summary['total_jobs'])),
            ("Successful Runs",             str(summary['passed_jobs'])),
            ("Failed Runs",                 f"<span style='color:#dc2626;font-weight:bold;'>{summary['failed_jobs']}</span>"),
            ("Pass Rate",                   f"<span style='color:#16a34a;font-weight:bold;'>{summary['pass_rate']}%</span>"),
        ])
    )

    top_failing_html = ""
    if summary.get('top_failing'):
        top_failing_rows = "".join(
            f'<li style="margin-bottom: 6px; color:#475569; font-size:13px;">{item}</li>'
            for item in summary['top_failing']
        )
        top_failing_html = f"""
        <div style="font-size:11px;font-weight:700;color:#b45309;text-transform:uppercase;letter-spacing:0.8px;margin-top:20px;margin-bottom:10px;">Top Failing Pipelines</div>
        <ul style="margin: 0; padding-left: 20px; list-style-type: square;">
          {top_failing_rows}
        </ul>
        """

    content_html = f"""
    <p style="margin:0 0 20px 0;font-size:14px;color:#334155;line-height:1.6;">
      Here is the weekly health overview for your Dequa ETL workspace.
    </p>
    
    <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;margin-bottom:20px;">
      {rows_html}
    </table>
    
    {top_failing_html}
    """

    return wrap_email_layout(
        title="Weekly Health Digest",
        subtitle=f"Workspace Health Overview — {summary['pass_rate']}% Pass Rate",
        content_html=content_html,
        cta_url=settings.FRONTEND_URL,
        cta_text="Open Dequa Dashboard",
        footer_text="Dequa ETL · Weekly System Health Digest"
    )


def build_contact_confirmation_html(
    full_name: str,
    work_email: str,
    subject: str,
    message: str,
    ticket_id: str,
    estimated_response_time: str = "Within 4 hours"
) -> str:
    """
    Builds an automated confirmation HTML email sent to users who submit the public contact form.
    """
    subject_formatted = (subject or "General Inquiry").replace("_", " ").title()
    message_preview = message[:350] + ("..." if len(message) > 350 else "")

    info_rows = "".join(
        f"""
        <tr style="background:{'#f8fafc' if i % 2 == 0 else '#ffffff'};">
          <td style="padding:10px 16px;font-size:12px;font-weight:600;color:#64748b;width:35%;border-bottom:1px solid #f1f5f9;">{lbl}</td>
          <td style="padding:10px 16px;font-size:13px;font-weight:600;color:#0f172a;border-bottom:1px solid #f1f5f9;">{val}</td>
        </tr>
        """
        for i, (lbl, val) in enumerate([
            ("Ticket Reference", f"<span style='color:#4f46e5;font-family:monospace;font-weight:bold;'>{ticket_id}</span>"),
            ("Subject Category", subject_formatted),
            ("Submitter Email",  work_email),
            ("Expected SLA",     f"<span style='color:#16a34a;font-weight:bold;'>{estimated_response_time}</span>"),
        ])
    )

    content_html = f"""
    <p style="margin:0 0 16px 0;font-size:14px;color:#334155;line-height:1.6;">
      Hi <strong>{full_name}</strong>,
    </p>
    <p style="margin:0 0 20px 0;font-size:14px;color:#334155;line-height:1.6;">
      Thank you for contacting <strong>Dequa ETL</strong>! We have successfully received your inquiry and created a dedicated support ticket for your request.
    </p>

    <div style="font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.8px;margin-bottom:10px;">Inquiry Details</div>
    <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;margin-bottom:24px;">
      {info_rows}
    </table>

    <div style="font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.8px;margin-bottom:8px;">Message Summary</div>
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid #4f46e5;padding:16px 20px;border-radius:0 8px 8px 0;font-size:13px;color:#334155;line-height:1.7;margin-bottom:24px;">
      {message_preview}
    </div>

    <div style="background-color:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:14px 16px;font-size:13px;color:#1e40af;line-height:1.5;">
      Our team is currently reviewing your message. If you need to send additional diagnostic files or logs, simply reply directly to this email referencing <strong>{ticket_id}</strong>.
    </div>
    """

    return wrap_email_layout(
        title="We Received Your Inquiry",
        subtitle=f"Tracking Ref #{ticket_id} · {subject_formatted}",
        content_html=content_html,
        cta_url=settings.FRONTEND_URL,
        cta_text="Explore Dequa Platform",
        footer_text="Dequa ETL · Customer Care & Support System"
    )

