"""
Test suite for AI Synthetic Data Generation & Chaos Engineering.
"""

from app.services.synthetic_data_service import synthetic_data_service


def test_generate_preset_dataset():
    ecommerce_schema = synthetic_data_service.PRESETS["ecommerce"]
    records = synthetic_data_service.generate_dataset(ecommerce_schema, num_rows=25, seed=42)

    assert len(records) == 25
    first = records[0]
    assert "order_id" in first
    assert "customer_email" in first
    assert "@" in first["customer_email"]
    assert "amount" in first
    assert isinstance(first["amount"], float)
    assert first["status"] in ["PENDING", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"]


def test_chaos_mutations_injection():
    schema = synthetic_data_service.PRESETS["ecommerce"]
    base_data = synthetic_data_service.generate_dataset(schema, num_rows=50, seed=123)

    chaos_recipe = {
        "inject_null_spikes": True,
        "null_spike_rate_pct": 30.0,
        "inject_outliers": True,
        "inject_malformed_dates": True,
        "inject_schema_drift": True
    }

    result = synthetic_data_service.apply_chaos_mutations(base_data, chaos_recipe)
    mutated = result["mutated_dataset"]

    assert len(mutated) == 50
    assert result["mutations_applied_count"] > 0

    # Verify schema drift
    assert any("_unexpected_rogue_column" in r for r in mutated)

    # Verify null spikes
    has_null = any(any(val is None for val in r.values()) for r in mutated)
    assert has_null


if __name__ == "__main__":
    test_generate_preset_dataset()
    test_chaos_mutations_injection()
    print("All Synthetic Data & Chaos tests passed successfully!")
