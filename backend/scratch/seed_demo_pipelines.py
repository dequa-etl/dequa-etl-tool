from app.database.session import SessionLocal
from app.database import models

def seed_connections_and_pipelines():
    db = SessionLocal()
    try:
        tenant = db.query(models.Tenant).first()
        if not tenant:
            tenant = models.Tenant(
                name="Dequa Enterprise",
                branding_config={"primary_color": "#6366f1"},
                subscription_tier="enterprise",
            )
            db.add(tenant)
            db.commit()
            db.refresh(tenant)

        env = db.query(models.Environment).filter(models.Environment.tenant_id == tenant.id).first()
        if not env:
            env = models.Environment(
                name="Development",
                label="Dev",
                color="indigo",
                is_prod=False,
                is_default=True,
                tenant_id=tenant.id,
            )
            db.add(env)
            db.commit()
            db.refresh(env)

        if db.query(models.DataConnection).count() == 0:
            c1 = models.DataConnection(
                name="SQLite Bronze Source",
                db_type="sqlite",
                connection_details={"host": "localhost", "database": "etl_saas.db"},
                tenant_id=tenant.id,
                environment_id=env.id,
            )
            c2 = models.DataConnection(
                name="SQLite Gold Target",
                db_type="sqlite",
                connection_details={"host": "localhost", "database": "etl_saas.db"},
                tenant_id=tenant.id,
                environment_id=env.id,
            )
            c3 = models.DataConnection(
                name="Oracle Ingestion ERP",
                db_type="oracle",
                connection_details={"host": "oracle-db.internal", "username": "admin", "service_name": "ORCL"},
                tenant_id=tenant.id,
                environment_id=env.id,
            )
            c4 = models.DataConnection(
                name="Snowflake Marketing Lake",
                db_type="snowflake",
                connection_details={"host": "snowflake.com", "username": "sales_eng"},
                tenant_id=tenant.id,
                environment_id=env.id,
            )
            db.add_all([c1, c2, c3, c4])
            db.commit()
            db.refresh(c1)
            db.refresh(c2)
            print("Seeded 4 data connections.")
        else:
            c1 = db.query(models.DataConnection).filter(models.DataConnection.name == "SQLite Bronze Source").first()
            c2 = db.query(models.DataConnection).filter(models.DataConnection.name == "SQLite Gold Target").first()

        if db.query(models.Pipeline).count() == 0 and c1 and c2:
            p1 = models.Pipeline(
                name="Sales Source to Destination Reconciliation",
                description="Validates sales figures between Bronze landing and Gold aggregations",
                source_conn_id=c1.id,
                target_conn_id=c2.id,
                source_table="BRONZE_SALES",
                target_table="GOLD_SALES_AGG",
                key_columns=["id"],
                compare_columns=[{"source": "amount", "target": "total_amount"}, "date"],
                tenant_id=tenant.id,
                environment_id=env.id,
                status="active",
                folder="Finance",
            )
            db.add(p1)
            db.commit()
            print("Seeded sample pipeline.")

        print("Seeding complete.")
    except Exception as e:
        print("Error during seeding:", e)
        import traceback
        traceback.print_exc()
        db.rollback()
    finally:
        db.close()

if __name__ == "__main__":
    seed_connections_and_pipelines()
