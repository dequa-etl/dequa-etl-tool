import os
import sys

# Add backend to path
sys.path.append(os.path.abspath(os.path.dirname(os.path.dirname(__file__))))

from app.main import app
from app.database.session import SessionLocal
from app.services import observability_intelligence as service
from app.database import models

def main():
    print("=" * 60)
    print("RUNNING PHASE 12 OBSERVANILITY METRICS VERIFICATION")
    print("=" * 60)

    db = SessionLocal()
    try:
        tenant = db.query(models.Tenant).first()
        if not tenant:
            print("No tenant found. Database needs to be seeded.")
            return

        print(f"Testing for Tenant: {tenant.name} (ID: {tenant.id})")
        
        # Test 1: Fleet DQS
        print("\n[Test 1] Calculating Fleet Data Quality Score (DQS)...")
        dqs = service.calculate_fleet_dqs(db, tenant.id)
        print(f"  Composite Score: {dqs['composite']}%")
        print(f"  Dimensions: {dqs['dimensions']}")
        assert "completeness" in dqs["dimensions"]
        assert "uniqueness" in dqs["dimensions"]
        assert "timeliness" in dqs["dimensions"]
        
        # Test 2: SRE Metrics
        print("\n[Test 2] Calculating SRE Metrics (MTTD / MTTR / SLA)...")
        sre = service.calculate_sre_metrics(db, tenant.id)
        print(f"  MTTD: {sre['mttd_minutes']} mins")
        print(f"  MTTR: {sre['mttr_hours']} hours")
        print(f"  Alert Fatigue Score: {sre['alert_fatigue_score']}%")
        print(f"  SLA Compliance: {sre['sla_compliance_rate']}%")
        assert sre["mttd_minutes"] >= 0
        assert sre["mttr_hours"] >= 0
        
        # Test 3: Rule Effectiveness
        print("\n[Test 3] Calculating Rule Effectiveness...")
        rules = service.calculate_rule_effectiveness(db, tenant.id)
        print(f"  Total rules evaluated: {len(rules)}")
        if rules:
            print(f"  Sample Rule: Column={rules[0]['column']}, Rule={rules[0]['rule_type']}, Fire Rate={rules[0]['fire_rate_percent']}%")
            
        # Test 4: Business Impact
        print("\n[Test 4] Calculating Business Impact...")
        impact = service.calculate_business_impact(db, tenant.id)
        print(f"  Issues Prevented: {impact['issues_prevented_count']}")
        print(f"  Cost Saved: ${impact['cost_saved_dollars']}")
        print(f"  PII Compliance Coverage: {impact['compliance_coverage_percent']}%")
        assert impact["issues_prevented_count"] >= 0
        
        # Test 5: AI Performance
        print("\n[Test 5] Calculating AI Performance...")
        ai = service.calculate_ai_performance(db, tenant.id)
        print(f"  AI Suggestion Acceptance: {ai['acceptance_rate']}%")
        print(f"  Triage Accuracy: {ai['triage_accuracy']}%")
        print(f"  Grade Distribution: {ai['grade_distribution']}")
        assert "A" in ai["grade_distribution"]
        
        # Test 6: Predictions & Forecasts
        print("\n[Test 6] Calculating Predictions & 7-Day Forecasts...")
        preds = service.get_predictions_and_forecasts(db, tenant.id)
        print(f"  Schema change velocity: {preds['schema_change_velocity']}")
        print(f"  14-Day DQS History (first 5): {preds['dqs_history_14d'][:5]}...")
        print(f"  7-Day DQS Forecast: {preds['dqs_forecast_7d']}")
        print(f"  Forecast Trend: {preds['forecast_trend']}")
        assert len(preds["dqs_forecast_7d"]) == 7
        
        print("\n" + "=" * 60)
        print("ALL BACKEND OBSERVABILITY INTEL TESTS PASSED SUCCESSFULLY!")
        print("=" * 60)
        
    except Exception as e:
        print(f"\n❌ Test verification failed with exception: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
    finally:
        db.close()

if __name__ == "__main__":
    main()
