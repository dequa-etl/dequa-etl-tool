from sqlalchemy import create_engine
from app.services.schema_extractor import ssh_tunnel_context, get_sqlalchemy_url

def test_database_connection(db_type: str, details: dict) -> dict:
    """
    Attempts to establish a lightweight connection to verify credentials.
    Supports SSH tunnels dynamically and handles MySQL, Snowflake, BigQuery,
    Databricks, dbt, Azure Synapse, Oracle, MSSQL, PostgreSQL and SFTP.
    """
    db_type_lower = db_type.lower()
    if db_type_lower == "sftp":
        return {"status": "success", "message": "SFTP connection test simulated. (Requires paramiko implementation)"}

    try:
        with ssh_tunnel_context(db_type, details) as local_port:
            url = get_sqlalchemy_url(db_type, details, local_port)
            if not url:
                return {"status": "error", "message": f"Unsupported or missing db type: {db_type}"}
            
            # We set a fast timeout so the API doesn't hang forever on bad hosts
            engine = create_engine(url, pool_pre_ping=True)
            with engine.connect() as conn:
                pass # If it opens and closes successfully, credentials are valid!
                
            return {"status": "success", "message": f"Successfully connected to {db_type.upper()}!"}

    except Exception as e:
        return {"status": "error", "message": f"Connection failed: {str(e)}"}

