# Aegis Scripts

## generate_license.py — License Key Generator

Generates license keys to send to paying customers.

**Usage:**
```
export AEGIS_LICENSE_SECRET=your-production-secret-here
python scripts/generate_license.py
```

**Important:** Use the same `AEGIS_LICENSE_SECRET` value that's set in your backend `.env` file. Without it, keys you generate won't validate.

**Pricing tiers to use:**
| Tier | Price | Users | Duration |
|------|-------|-------|----------|
| team | $2K-$5K/year | 10 | 365 days |
| enterprise | $10K-$25K/year | unlimited | 365 days |
