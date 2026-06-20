import os
import sys

# Add project root to python path
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from sqlalchemy.orm import Session
from app.database import models
from app.database.session import SessionLocal
from app.services.mapping_service import suggest_column_mappings

def test_llm_provider_config():
    db = SessionLocal()
    try:
        # Check if Tenant exists or create a default one
        tenant = db.query(models.Tenant).first()
        if not tenant:
            tenant = models.Tenant(name="Default Test Tenant")
            db.add(tenant)
            db.commit()
            db.refresh(tenant)
        
        tenant_id = tenant.id
        print(f"Using Tenant ID: {tenant_id}")
        
        # Query existing config for openai
        config = db.query(models.LLMProviderConfig).filter(
            models.LLMProviderConfig.tenant_id == tenant_id,
            models.LLMProviderConfig.provider_key == "openai"
        ).first()
        
        if config:
            print("Found existing openai configuration in DB.")
            print(f"Enabled: {config.enabled}, Model: {config.model}, Has API Key: {bool(config.api_key)}")
        else:
            print("No openai configuration found. Creating one...")
            config = models.LLMProviderConfig(
                tenant_id=tenant_id,
                provider_key="openai",
                enabled=True,
                model="gpt-4o",
                api_key="sk-testkey12345"
            )
            db.add(config)
            db.commit()
            db.refresh(config)
            print("Created openai configuration.")
            
        # Verify encryption/decryption
        print(f"Configured API Key (Decrypted on access): {config.api_key}")
        
        # Test suggest_column_mappings with db and tenant_id
        src_cols = ["id", "amount", "date"]
        tgt_cols = ["id", "total_amount", "date"]
        print("Running suggest_column_mappings...")
        suggestions = suggest_column_mappings(
            source_columns=src_cols,
            target_columns=tgt_cols,
            provider="openai",
            db=db,
            tenant_id=tenant_id
        )
        print("Suggestions:")
        for s in suggestions:
            print(f"  {s['source']} -> {s['target']} (confidence: {s['confidence']}, is_key: {s['is_key']}, reason: {s['reason']})")
            
    except Exception as e:
        print(f"Error occurred: {e}")
        import traceback
        traceback.print_exc()
    finally:
        db.close()

if __name__ == "__main__":
    test_llm_provider_config()
