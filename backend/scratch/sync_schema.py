from app.database.session import engine
from app.database import models
from sqlalchemy import inspect, text

def sync_all_columns():
    inspector = inspect(engine)
    existing_tables = inspector.get_table_names()
    print("Existing tables:", existing_tables)

    with engine.connect() as conn:
        for mapper in models.Base.registry.mappers:
            cls = mapper.class_
            table_name = getattr(cls, "__tablename__", None)
            if not table_name or table_name not in existing_tables:
                continue

            existing_cols = {col["name"] for col in inspector.get_columns(table_name)}
            for col in mapper.columns:
                col_name = col.key
                if col_name not in existing_cols:
                    col_type = col.type.compile(engine.dialect)
                    default_clause = ""
                    if col.default is not None and hasattr(col.default, "arg") and not callable(col.default.arg):
                        if isinstance(col.default.arg, bool):
                            default_clause = f" DEFAULT {'TRUE' if col.default.arg else 'FALSE'}"
                        elif isinstance(col.default.arg, (int, float)):
                            default_clause = f" DEFAULT {col.default.arg}"
                        elif isinstance(col.default.arg, str):
                            default_clause = f" DEFAULT '{col.default.arg}'"

                    sql = f"ALTER TABLE {table_name} ADD COLUMN IF NOT EXISTS {col_name} {col_type}{default_clause}"
                    print(f"Adding missing column: {sql}")
                    try:
                        conn.execute(text(sql))
                        conn.commit()
                    except Exception as e:
                        print(f"Failed to add column {col_name} on {table_name}: {e}")
                        conn.rollback()

    print("Schema sync complete.")

if __name__ == "__main__":
    sync_all_columns()
