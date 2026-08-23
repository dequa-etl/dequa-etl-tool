#!/usr/bin/env python3
"""
Dequa SDK — Installation Verification & Smoke Test Script
Cross-platform self-test script that validates core modules, assertions, and integrations.
Works both when dequa-sdk is installed via pip and when run directly from the repo.
"""

import sys
import os

# Ensure UTF-8 output stream on Windows consoles
if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

# Add local path fallback if running directly from repo
_current_dir = os.path.dirname(os.path.abspath(__file__))
_parent_dir = os.path.dirname(_current_dir)
if _parent_dir not in sys.path:
    sys.path.insert(0, _parent_dir)
if _current_dir not in sys.path:
    sys.path.insert(0, _current_dir)

def run_verification():
    print("=" * 60)
    print("  [DEQUA SDK] INSTALLATION VERIFICATION & SMOKE TEST")
    print("=" * 60)

    # 1. Check Package Imports
    print("\n[1/4] Checking core module imports...")
    try:
        import pandas as pd
        try:
            import dequa_sdk
            from dequa_sdk import validate, ValidationReport, QuarantineRouter, Client
            from dequa_sdk.integrations.airflow import DequaCheckOperator
            from dequa_sdk.integrations.dbt import DbtManifestParser
            version = getattr(dequa_sdk, "__version__", "1.0.0")
        except ImportError:
            # Direct file import fallback
            from validators import validate, ValidationReport
            from quarantine import QuarantineRouter
            from client import Client
            from integrations.airflow import DequaCheckOperator
            from integrations.dbt import DbtManifestParser
            version = "1.0.0 (local)"

        print(f"  [+] dequa_sdk (v{version}) imported successfully")
        print("  [+] Core validators, quarantine router, and client loaded")
        print("  [+] Airflow & dbt Core integrations loaded")
    except Exception as e:
        print(f"  [-] Import failed: {e}")
        return False

    # 2. Test In-Memory Assertion Engine
    print("\n[2/4] Testing in-memory validation engine...")
    test_df = pd.DataFrame({
        "order_id": [1, 2, 3, 4],
        "user_id": [101, 102, None, 104],  # Intentional null at index 2
        "amount": [99.50, 150.00, -10.00, 500.00],  # Intentional negative amount at index 2
        "status": ["COMPLETED", "COMPLETED", "FAILED", "COMPLETED"]
    })

    report = validate(
        df=test_df,
        rules=["not_null(user_id)", "min_value(amount, 0)", "unique(order_id)"],
        dataset_name="smoke_test_sales"
    )

    if round(report.pass_rate, 1) in (33.3, 33.4):
        print(f"  [+] Engine correctly detected anomalies (Pass Rate: {report.pass_rate:.1f}%)")
        print(f"  [+] Quarantined corrupted row at index: {report.quarantine_indices}")
    else:
        print(f"  [-] Unexpected pass rate calculation: {report.pass_rate}%")
        return False

    # 3. Test Quarantine Router
    print("\n[3/4] Testing Quarantine Router record splitting...")
    clean_df, quarantine_df = QuarantineRouter.route(test_df, report)
    if len(clean_df) == 3 and len(quarantine_df) == 1:
        print(f"  [+] Successfully split into clean stream ({len(clean_df)} rows) and quarantine stream ({len(quarantine_df)} rows)")
    else:
        print(f"  [-] Quarantine splitting failed: clean={len(clean_df)}, quarantine={len(quarantine_df)}")
        return False

    # 4. Final Diagnostics
    print("\n[4/4] Environment Diagnostics...")
    print(f"  [+] Python Version: {sys.version.split()[0]}")
    print(f"  [+] Pandas Version: {pd.__version__}")

    print("\n" + "=" * 60)
    print("  ALL CHECKS PASSED - DEQUA SDK IS WORKING 100%!")
    print("=" * 60 + "\n")
    return True

if __name__ == "__main__":
    success = run_verification()
    sys.exit(0 if success else 1)
