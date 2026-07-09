"""
License key: DEQUA-{B32_PAYLOAD}-{HMAC8}
Payload (8 bytes): days(4) + tier_id(1) + max_users(2) + checksum(1)
"""
import hmac as _hmac
import hashlib
import struct
import base64
from datetime import datetime, timezone

TIERS = {0: 'trial', 1: 'team', 2: 'enterprise'}
TIER_IDS = {'trial': 0, 'team': 1, 'enterprise': 2}


def _get_secret():
    try:
        from app.core.config import settings
        return settings.LICENSE_SECRET
    except Exception:
        return "dequa-license-secret-change-in-production"


def _pack_payload(expires_at, tier, max_users):
    days = int(expires_at.timestamp()) // 86400
    tier_id = TIER_IDS.get(tier, 0)
    b = struct.pack('>I', days) + bytes([tier_id]) + struct.pack('>H', max_users)
    checksum = 0
    for byte in b:
        checksum ^= byte
    return b + bytes([checksum])


def _hmac_check(payload_b32):
    secret = _get_secret()
    return _hmac.new(secret.encode(), payload_b32.encode(), hashlib.sha256).hexdigest()[:8].upper()


def generate_license_key(expires_at, tier, max_users):
    payload = _pack_payload(expires_at, tier, max_users)
    payload_b32 = base64.b32encode(payload).decode().rstrip('=')
    check = _hmac_check(payload_b32)
    parts = [payload_b32[i:i+5] for i in range(0, len(payload_b32), 5)]
    return 'DEQUA-' + '-'.join(parts) + '-' + check


def validate_license_key(key):
    """Returns dict: is_valid, tier, max_users, expires_at, error"""
    try:
        key = key.strip().upper()
        if not key.startswith('DEQUA-'):
            return {'is_valid': False, 'error': 'Invalid key format'}
        parts = key[6:].split('-')
        check = parts[-1]
        payload_b32 = ''.join(parts[:-1])
        expected = _hmac_check(payload_b32)
        if not _hmac.compare_digest(check, expected):
            return {'is_valid': False, 'error': 'Invalid license key — signature mismatch'}
        padding = (8 - len(payload_b32) % 8) % 8
        raw = base64.b32decode(payload_b32 + '=' * padding)
        if len(raw) != 8:
            return {'is_valid': False, 'error': 'Corrupted key payload'}
        days, = struct.unpack('>I', raw[0:4])
        tier_id = raw[4]
        max_users, = struct.unpack('>H', raw[5:7])
        checksum = 0
        for b in raw[:7]:
            checksum ^= b
        if checksum != raw[7]:
            return {'is_valid': False, 'error': 'Key checksum failed'}
        expires_at = datetime.fromtimestamp(days * 86400, tz=timezone.utc)
        if expires_at < datetime.now(tz=timezone.utc):
            return {'is_valid': False, 'error': f'License expired on {expires_at.strftime("%Y-%m-%d")}'}
        return {
            'is_valid': True,
            'tier': TIERS.get(tier_id, 'trial'),
            'max_users': max_users,
            'expires_at': expires_at,
            'error': None
        }
    except Exception as e:
        return {'is_valid': False, 'error': f'Key parse error: {str(e)}'}
