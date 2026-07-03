import sys, os
sys.path.insert(0, os.path.dirname(__file__))

from app.services.schema_observability import compare_schema_layouts, format_drift_message

# Mock layouts
prev = {
    "tables": {
        "users": {
            "type": "table",
            "columns": {
                "id": "INTEGER",
                "name": "VARCHAR",
                "email": "VARCHAR"
            }
        },
        "orders": {
            "type": "table",
            "columns": {
                "id": "INTEGER",
                "user_id": "INTEGER",
                "amount": "DECIMAL"
            }
        }
    }
}

curr = {
    "tables": {
        "users": {
            "type": "table",
            "columns": {
                "id": "INTEGER",
                "name": "VARCHAR",
                "email": "VARCHAR",
                "status": "VARCHAR" # New column
            }
        },
        # "orders" table is dropped
        "new_table": { # New table
            "type": "table",
            "columns": {
                "id": "INTEGER",
                "details": "JSON"
            }
        }
    }
}

print("Running schema diff test...")
diffs = compare_schema_layouts(prev, curr)

print("Diffs detected:")
print("Added tables:", diffs["added_tables"])
print("Removed tables:", diffs["removed_tables"])
print("Table changes keys:", list(diffs["table_changes"].keys()))

assert "new_table" in diffs["added_tables"]
assert "orders" in diffs["removed_tables"]
assert "users" in diffs["table_changes"]

user_changes = diffs["table_changes"]["users"]
assert ("status", "VARCHAR") in user_changes["added_columns"]

print("Formatting message:")
msg = format_drift_message(diffs, "TestConnection")
print(msg)

print("All comparative tests passed! ✅")
sys.exit(0)
