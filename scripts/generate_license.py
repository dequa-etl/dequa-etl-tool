#!/usr/bin/env python3
"""
Dequa License Key Generator
Run: python scripts/generate_license.py
Set DEQUA_LICENSE_SECRET env var to your production secret.
"""
import os
import sys
import hmac
import struct
import hashlib
import base64
from datetime import datetime, timezone, timedelta

LICENSE_SECRET = os.environ.get('DEQUA_LICENSE_SECRET', 'dequa-license-secret-change-in-production')

TIERS = {0: 'trial', 1: 'team', 2: 'enterprise'}
TIER_IDS = {'trial': 0, 'team': 1, 'enterprise': 2}

def _pack_payload(expires_at, tier, max_users):
    days = int(expires_at.timestamp()) // 86400
    tier_id = TIER_IDS.get(tier, 0)
    b = struct.pack('>I', days) + bytes([tier_id]) + struct.pack('>H', max_users)
    checksum = 0
    for byte in b:
        checksum ^= byte
    return b + bytes([checksum])

def _hmac_check(payload_b32):
    return hmac.new(LICENSE_SECRET.encode(), payload_b32.encode(), hashlib.sha256).hexdigest()[:8].upper()

def generate_license_key(expires_at, tier, max_users):
    payload = _pack_payload(expires_at, tier, max_users)
    payload_b32 = base64.b32encode(payload).decode().rstrip('=')
    check = _hmac_check(payload_b32)
    parts = [payload_b32[i:i+5] for i in range(0, len(payload_b32), 5)]
    return 'DEQUA-' + '-'.join(parts) + '-' + check

def main():
    print("=" * 60)
    print("  Dequa License Key Generator")
    print("=" * 60)
    print()
    print("Tier options:")
    print("  1. trial      — 3 users,  30 days  (free evaluation)")
    print("  2. team       — 10 users, 365 days ($2,000-$5,000/year)")
    print("  3. enterprise — 9999 users, 365 days ($10,000-$25,000/year)")
    tier_input = input("\nSelect tier [1/2/3]: ").strip()
    tier_map = {'1': ('trial', 3, 30), '2': ('team', 10, 365), '3': ('enterprise', 9999, 365)}
    tier, default_users, default_days = tier_map.get(tier_input, ('trial', 3, 30))

    users_input = input(f"Max users [{default_users}]: ").strip()
    max_users = int(users_input) if users_input.isdigit() else default_users

    days_input = input(f"License duration in days [{default_days}]: ").strip()
    days = int(days_input) if days_input.isdigit() else default_days

    customer = input("Customer / company name (for your records): ").strip()

    expires_at = datetime.now(tz=timezone.utc) + timedelta(days=days)
    key = generate_license_key(expires_at, tier, max_users)

    print()
    print("=" * 60)
    print(f"  Customer:   {customer or 'N/A'}")
    print(f"  Tier:       {tier.upper()}")
    print(f"  Max users:  {max_users}")
    print(f"  Expires:    {expires_at.strftime('%Y-%m-%d')} ({days} days from today)")
    print()
    print("  LICENSE KEY:")
    print(f"  {key}")
    print("=" * 60)
    print()
    print("Send this key to the customer.")
    print("They activate it in: Settings → License → Enter License Key")

if __name__ == '__main__':
    main()
