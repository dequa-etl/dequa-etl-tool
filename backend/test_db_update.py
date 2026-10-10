import sys
import os

from sqlalchemy.orm import Session
from app.database.session import SessionLocal
from app.database import models


def main():
    db = SessionLocal()
    channel = db.query(models.NotificationChannel).first()
    if not channel:
        print("No channel found")
        return

    print("Channel ID:", channel.id)

    payload = {
        "name": "Updated name",
        "channel_type": "slack",
        "destination": "http://hook",
        "is_active": True,
        "cc_addresses": None,
        "bcc_addresses": None,
        "smtp_host": None,
        "smtp_port": None,
        "smtp_username": None,
        "smtp_password": None,
        "smtp_use_tls": None,
        "notify_on_severities": ["error"],
        "pipeline_filter": None,
        "max_retries": 3,
        "retry_delay_ms": 5000,
        "payload_template": None,
        "digest_mode": "instant",
        "rate_limit_max": None,
        "rate_limit_window_hours": None
    }

    from app.schemas.core import NotificationChannelUpdate
    channel_update = NotificationChannelUpdate(**payload)
    print("Schema parsed")

    for key, value in channel_update.model_dump(exclude_unset=True).items():
        setattr(channel, key, value)

    try:
        db.commit()
        print("Success")
    except Exception as e:
        print("DB error:")
        print(e)


if __name__ == "__main__":
    main()