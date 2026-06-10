from app.schemas.core import NotificationChannelUpdate

payload = {
    "name": "Slack Engineering Feed",
    "channel_type": "slack",
    "destination": "https://hooks.slack.com/services/...",
    "is_active": True,
    "cc_addresses": None,
    "bcc_addresses": None,
    "smtp_host": None,
    "smtp_port": None,
    "smtp_username": None,
    "smtp_password": None,
    "smtp_use_tls": None,
    "notify_on_severities": ["error", "warning", "info"],
    "pipeline_filter": None,
    "tenant_id": 1,
    "max_retries": 3,
    "retry_delay_ms": 5000,
    "payload_template": None,
    "digest_mode": "instant",
    "rate_limit_max": None,
    "rate_limit_window_hours": None
}

try:
    update = NotificationChannelUpdate(**payload)
    print("Success:")
    print(update.model_dump(exclude_unset=True))
except Exception as e:
    print("Error:")
    print(e)
