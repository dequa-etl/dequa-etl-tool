"""
Test suite for AI PII Discovery & Sensitive Data Governance.
"""

from app.services.pii_discovery_service import pii_discovery_service


def test_scan_columns_for_pii():
    columns = [
        {"name": "user_id", "type": "INTEGER"},
        {"name": "customer_email", "type": "VARCHAR"},
        {"name": "ssn_number", "type": "VARCHAR"},
        {"name": "card_number", "type": "VARCHAR"},
        {"name": "order_amount", "type": "DECIMAL"}
    ]

    res = pii_discovery_service.scan_columns_for_pii(
        table_name="customer_orders",
        columns=columns
    )

    assert res["table_name"] == "customer_orders"
    assert res["total_columns"] == 5
    assert res["pii_columns_count"] == 3
    assert res["compliance_status"] == "SENSITIVE_DATA_DETECTED"
    assert len(res["suggested_masking_ddl"]) == 3


def test_apply_masking():
    records = [
        {"user_id": 1, "email": "john.doe@company.com", "ssn": "123-45-6789", "card_num": "4111222233334444", "phone": "555-123-4567"}
    ]
    masked = pii_discovery_service.apply_masking(records)
    row = masked[0]

    assert "@company.com" in row["email"]
    assert row["email"].startswith("j***@")
    assert row["ssn"].endswith("6789")
    assert row["ssn"].startswith("***-**-")
    assert row["card_num"].endswith("4444")
    assert row["card_num"].startswith("****-****-****-")


def test_fleet_inventory_and_audit():
    inv = pii_discovery_service.get_fleet_inventory()
    assert inv["total_tables_scanned"] > 0
    assert inv["overall_compliance_score"] >= 90
    assert inv["gdpr_grade"] == "A+"

    audit = pii_discovery_service.get_compliance_audit()
    assert "GDPR_Article_30" in audit["frameworks"]
    assert audit["frameworks"]["GDPR_Article_30"]["status"] == "PASSED"


if __name__ == "__main__":
    test_scan_columns_for_pii()
    test_apply_masking()
    test_fleet_inventory_and_audit()
    print("All PII Governance tests passed successfully!")
