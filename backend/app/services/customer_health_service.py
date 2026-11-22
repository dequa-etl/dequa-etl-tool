"""
Customer Health & Account Telemetry Engine (DEQ-506)

Implements the 7-factor Customer Health Score (0-100), automated churn risk
detection, conversion probability estimation, and expansion opportunity scoring.
"""

from typing import Dict, Any, List, Tuple, Optional
from datetime import datetime, timezone, timedelta
from sqlalchemy.orm import Session
from app.database import models


class CustomerHealthService:
    """
    Core calculation and risk-scoring engine for enterprise pilot customer health.
    """

    @staticmethod
    def calculate_7_factor_scores(
        days_since_last_login: int,
        pipelines_active: int,
        validations_7d: int,
        ai_interactions_7d: int,
        incidents_resolved_7d: int,
        critical_unresolved: bool,
        contracts_active: int,
        active_users_7d: int,
        team_size: int
    ) -> Dict[str, Any]:
        """
        Calculate the 7 weighted components:
        - Login Activity:      20% (max 20)
        - Pipeline Activity:   20% (max 20)
        - Validation Activity: 20% (max 20)
        - AI Usage:            10% (max 10)
        - Incident Resolution: 10% (max 10)
        - Contract Adoption:   10% (max 10)
        - Team Engagement:     10% (max 10)
        """
        # 1. Login Activity (max 20 pts)
        if days_since_last_login == 0:
            login_score = 20.0
        elif days_since_last_login <= 3:
            login_score = 17.0
        elif days_since_last_login <= 7:
            login_score = 12.0
        elif days_since_last_login <= 13:
            login_score = 6.0
        else:
            login_score = 0.0

        # 2. Pipeline Activity (max 20 pts)
        if pipelines_active >= 10:
            pipeline_score = 20.0
        elif pipelines_active >= 5:
            pipeline_score = 16.0
        elif pipelines_active >= 2:
            pipeline_score = 12.0
        elif pipelines_active == 1:
            pipeline_score = 8.0
        else:
            pipeline_score = 0.0

        # 3. Validation Activity (max 20 pts)
        if validations_7d >= 50:
            validation_score = 20.0
        elif validations_7d >= 20:
            validation_score = 16.0
        elif validations_7d >= 5:
            validation_score = 12.0
        elif validations_7d >= 1:
            validation_score = 6.0
        else:
            validation_score = 0.0

        # 4. AI Usage (max 10 pts)
        if ai_interactions_7d >= 15:
            ai_score = 10.0
        elif ai_interactions_7d >= 5:
            ai_score = 7.5
        elif ai_interactions_7d >= 1:
            ai_score = 4.0
        else:
            ai_score = 0.0

        # 5. Incident Resolution (max 10 pts)
        if critical_unresolved:
            incident_score = 0.0
        elif incidents_resolved_7d >= 3:
            incident_score = 10.0
        elif incidents_resolved_7d >= 1:
            incident_score = 8.0
        else:
            # No incidents detected or none resolved
            incident_score = 6.0

        # 6. Contract Adoption (max 10 pts)
        if contracts_active >= 3:
            contract_score = 10.0
        elif contracts_active >= 1:
            contract_score = 7.0
        else:
            contract_score = 0.0

        # 7. Team Engagement (max 10 pts)
        denom = max(team_size, 1)
        ratio = active_users_7d / denom
        if ratio >= 0.60:
            engagement_score = 10.0
        elif ratio >= 0.30:
            engagement_score = 7.0
        elif ratio >= 0.15:
            engagement_score = 4.0
        else:
            engagement_score = 1.0

        total_health = round(
            login_score + pipeline_score + validation_score +
            ai_score + incident_score + contract_score + engagement_score,
            1
        )
        total_health = max(0.0, min(100.0, total_health))

        # Status categorisation
        if total_health >= 80.0:
            health_status = "HEALTHY"
        elif total_health >= 50.0:
            health_status = "ATTENTION"
        else:
            health_status = "AT_RISK"

        return {
            "health_score": total_health,
            "health_status": health_status,
            "login_score": login_score,
            "pipeline_score": pipeline_score,
            "validation_score": validation_score,
            "ai_score": ai_score,
            "incident_score": incident_score,
            "contract_score": contract_score,
            "engagement_score": engagement_score
        }

    @staticmethod
    def detect_churn_risks(
        days_since_last_login: int,
        validations_7d: int,
        pipelines_active: int,
        nps_score: Optional[int],
        usage_trend_pct: float,
        activation_pct: int,
        days_in_onboarding: int,
        critical_unresolved: bool,
        contracts_active: int,
        active_users_7d: int,
        team_size: int
    ) -> Tuple[str, List[str]]:
        """
        Evaluates risk triggers and returns churn risk level ('LOW', 'MEDIUM', 'HIGH')
        and the list of detected risk descriptions.
        """
        red_flags: List[str] = []
        yellow_flags: List[str] = []

        # Red Flags (Immediate Threat)
        if days_since_last_login >= 14:
            red_flags.append("No user login recorded in the last 14 days")
        if validations_7d == 0:
            red_flags.append("Zero validation runs executed in the past 7 days")
        if pipelines_active == 0:
            red_flags.append("No active data pipelines configured")
        if nps_score is not None and nps_score <= 6:
            red_flags.append(f"Detractor NPS score ({nps_score}/10) logged")
        if days_in_onboarding > 14 and activation_pct < 40:
            red_flags.append("Stalled in onboarding > 14 days without reaching Milestone 2")
        if critical_unresolved:
            red_flags.append("Unresolved critical data quality incident open > 48 hours")

        # Yellow Flags (Emerging Friction)
        if usage_trend_pct <= -25.0:
            yellow_flags.append(f"Validation usage declining ({usage_trend_pct:.1f}% WoW)")
        if 4 <= days_since_last_login < 14:
            yellow_flags.append(f"No login activity in {days_since_last_login} days")
        if nps_score is not None and 7 <= nps_score <= 8:
            yellow_flags.append(f"Passive NPS sentiment ({nps_score}/10)")
        if contracts_active == 0 and pipelines_active > 0:
            yellow_flags.append("Zero data contracts defined in Governance Studio")
        if team_size > 0 and (active_users_7d / team_size) < 0.25:
            yellow_flags.append(f"Low team seat adoption ({active_users_7d}/{team_size} active)")

        all_flags = red_flags + yellow_flags

        if len(red_flags) > 0 or len(yellow_flags) >= 3:
            level = "HIGH"
        elif len(yellow_flags) >= 1:
            level = "MEDIUM"
        else:
            level = "LOW"

        return level, all_flags

    @staticmethod
    def estimate_conversion_probability(
        health_score: float,
        activation_pct: int,
        nps_score: Optional[int],
        days_to_pilot_end: int
    ) -> int:
        """
        Computes likelihood (0-100%) that the partner will convert to paid Enterprise MSA.
        """
        # Base health factor (40%)
        health_factor = (health_score / 100.0) * 40.0

        # Activation factor (30%)
        activation_factor = (activation_pct / 100.0) * 30.0

        # NPS factor (20%)
        if nps_score is None:
            nps_factor = 14.0  # neutral benchmark
        elif nps_score >= 9:
            nps_factor = 20.0
        elif nps_score >= 8:
            nps_factor = 16.0
        elif nps_score >= 7:
            nps_factor = 10.0
        else:
            nps_factor = 2.0

        # Timeline factor (10%)
        if days_to_pilot_end > 30:
            time_factor = 8.0
        elif days_to_pilot_end > 10:
            time_factor = 10.0
        elif days_to_pilot_end > 0:
            time_factor = 9.0
        else:
            time_factor = 6.0

        prob = int(round(health_factor + activation_factor + nps_factor + time_factor))
        return max(5, min(99, prob))

    @staticmethod
    def assess_expansion_opportunity(
        team_size: int,
        pipelines_active: int,
        health_score: float
    ) -> Tuple[str, int]:
        """
        Evaluates cross-sell and annual expansion ARR potential.
        """
        if (team_size >= 25 or pipelines_active >= 15) and health_score >= 80.0:
            return "VERY_HIGH", 72000
        elif (team_size >= 12 or pipelines_active >= 8) and health_score >= 70.0:
            return "HIGH", 48000
        elif (team_size >= 6 or pipelines_active >= 3) and health_score >= 55.0:
            return "MEDIUM", 24000
        else:
            return "LOW", 12000

    @staticmethod
    def determine_recommended_intervention(
        health_status: str,
        risk_factors: List[str],
        activation_pct: int,
        company_name: str
    ) -> str:
        """
        Prescribes exact operational Customer Success play.
        """
        if health_status == "AT_RISK":
            if any("No user login" in r for r in risk_factors):
                return f"Urgent: Dispatch CTO Personal Outreach to {company_name} sponsor within 4 hours; offer 15-min pairing."
            if any("Zero validation" in r for r in risk_factors):
                return f"Solutions Architect Pairing Session: Help {company_name} build first automated pipeline in Quality Studio."
            return f"Executive Intervention: Schedule account health triage with {company_name} lead to resolve blockers."

        if health_status == "ATTENTION":
            if any("declining" in r for r in risk_factors):
                return f"Proactive Check-in: Share advanced SQL pushdown optimizations and verify dbt integration."
            if any("contracts" in r for r in risk_factors):
                return f"Offer Governance Studio Workshop: Guide {company_name} in formalizing CI/CD contract gates."
            return f"Customer Success Sync: Review milestone progression and unblock next evaluation phase."

        # HEALTHY
        if activation_pct >= 100:
            return f"Commercial Conversion Ready: Deliver Day 30 Executive Trust Center presentation and 50% Lifetime MSA."
        if activation_pct >= 80:
            return f"Trust Review Scheduled: Finalize Executive Trust Score and gather Day 30 board report signoff."
        return f"Milestone Acceleration: Guide {company_name} to activate remaining data contract and incident milestones."

    @classmethod
    def compute_and_save_health(
        cls,
        db: Session,
        pilot: models.PilotCustomer,
        telemetry_inputs: Optional[Dict[str, Any]] = None
    ) -> models.CustomerHealthTelemetry:
        """
        Runs the full scoring and risk detection pipeline for a pilot customer
        and upserts the CustomerHealthTelemetry record.
        """
        inputs = telemetry_inputs or {}
        days_since_last_login = inputs.get(
            "days_since_last_login",
            max(0, (datetime.now(timezone.utc) - pilot.last_active_at.replace(tzinfo=timezone.utc)).days)
        )
        pipelines_active = inputs.get("pipelines_active", 8 if pilot.milestone_pipeline else 0)
        validations_7d = inputs.get("validations_7d", 42 if pilot.milestone_pipeline else 0)
        ai_interactions_7d = inputs.get("ai_interactions_7d", 14 if pilot.milestone_incident else 0)
        incidents_resolved_7d = inputs.get("incidents_resolved_7d", 2 if pilot.milestone_incident else 0)
        critical_unresolved = inputs.get("critical_unresolved", False)
        contracts_active = inputs.get("contracts_active", 2 if pilot.milestone_contract else 0)
        active_users_7d = inputs.get("active_users_7d", max(1, pilot.team_size // 2))
        usage_trend_pct = inputs.get("usage_trend_pct", 15.0)

        # 1. 7-factor scores
        score_res = cls.calculate_7_factor_scores(
            days_since_last_login=days_since_last_login,
            pipelines_active=pipelines_active,
            validations_7d=validations_7d,
            ai_interactions_7d=ai_interactions_7d,
            incidents_resolved_7d=incidents_resolved_7d,
            critical_unresolved=critical_unresolved,
            contracts_active=contracts_active,
            active_users_7d=active_users_7d,
            team_size=pilot.team_size
        )

        # 2. Churn risks
        days_in_onboarding = max(1, (datetime.now(timezone.utc) - pilot.pilot_start_date.replace(tzinfo=timezone.utc)).days)
        risk_level, risk_factors = cls.detect_churn_risks(
            days_since_last_login=days_since_last_login,
            validations_7d=validations_7d,
            pipelines_active=pipelines_active,
            nps_score=pilot.nps_score,
            usage_trend_pct=usage_trend_pct,
            activation_pct=pilot.activation_pct,
            days_in_onboarding=days_in_onboarding,
            critical_unresolved=critical_unresolved,
            contracts_active=contracts_active,
            active_users_7d=active_users_7d,
            team_size=pilot.team_size
        )

        # 3. Conversion probability
        days_to_pilot_end = 30
        if pilot.pilot_end_date:
            days_to_pilot_end = max(0, (pilot.pilot_end_date.replace(tzinfo=timezone.utc) - datetime.now(timezone.utc)).days)
        conv_prob = cls.estimate_conversion_probability(
            health_score=score_res["health_score"],
            activation_pct=pilot.activation_pct,
            nps_score=pilot.nps_score,
            days_to_pilot_end=days_to_pilot_end
        )

        # 4. Expansion potential
        exp_potential, exp_arr = cls.assess_expansion_opportunity(
            team_size=pilot.team_size,
            pipelines_active=pipelines_active,
            health_score=score_res["health_score"]
        )

        # 5. Recommended intervention
        recommendation = cls.determine_recommended_intervention(
            health_status=score_res["health_status"],
            risk_factors=risk_factors,
            activation_pct=pilot.activation_pct,
            company_name=pilot.name
        )

        # Upsert in DB
        record = db.query(models.CustomerHealthTelemetry).filter(
            models.CustomerHealthTelemetry.pilot_customer_id == pilot.id
        ).first()

        now = datetime.now(timezone.utc)
        if not record:
            record = models.CustomerHealthTelemetry(
                pilot_customer_id=pilot.id,
                tenant_id=pilot.tenant_id,
                created_at=now
            )
            db.add(record)

        record.health_score = score_res["health_score"]
        record.health_status = score_res["health_status"]
        record.login_score = score_res["login_score"]
        record.pipeline_score = score_res["pipeline_score"]
        record.validation_score = score_res["validation_score"]
        record.ai_score = score_res["ai_score"]
        record.incident_score = score_res["incident_score"]
        record.contract_score = score_res["contract_score"]
        record.engagement_score = score_res["engagement_score"]
        record.churn_risk_level = risk_level
        record.churn_risk_factors = risk_factors
        record.conversion_probability_pct = conv_prob
        record.expansion_potential = exp_potential
        record.estimated_expansion_arr = exp_arr
        record.recommended_intervention = recommendation
        record.active_users_7d = active_users_7d
        record.pipelines_active = pipelines_active
        record.validations_7d = validations_7d
        record.ai_interactions_7d = ai_interactions_7d
        record.incidents_resolved_7d = incidents_resolved_7d
        record.contracts_active = contracts_active
        record.days_since_last_login = days_since_last_login
        record.usage_trend_pct = usage_trend_pct
        record.last_calculated_at = now
        record.updated_at = now

        db.commit()
        db.refresh(record)
        return record
