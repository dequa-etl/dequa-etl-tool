import os
import json
import logging

logger = logging.getLogger("dequa.vault")

# Load environment configurations
VAULT_URL = os.getenv("VAULT_URL")
VAULT_TOKEN = os.getenv("VAULT_TOKEN")
VAULT_MOUNT_POINT = os.getenv("VAULT_MOUNT_POINT", "secret")

_local_vault_cache = {}
_base_backend_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
_local_vault_file = os.path.join(_base_backend_dir, "scratch", "vault_simulator.json")

class VaultService:
    @classmethod
    def _get_client(cls):
        if not VAULT_URL or not VAULT_TOKEN:
            return None
        try:
            import hvac
            client = hvac.Client(url=VAULT_URL, token=VAULT_TOKEN)
            if client.is_authenticated():
                return client
        except ImportError:
            logger.warning("hvac client library not installed. Running in Vault simulator mode.")
        except Exception as e:
            logger.error(f"Failed to connect to HashiCorp Vault: {e}. Running in Vault simulator mode.")
        return None

    @classmethod
    def store_secret(cls, secret_id: str, secret_data: dict) -> None:
        client = cls._get_client()
        if client:
            try:
                # Store secret in KV engine v2
                client.secrets.kv.v2.create_or_update_secret(
                    mount_point=VAULT_MOUNT_POINT,
                    path=secret_id,
                    secret=secret_data
                )
                logger.info(f"Successfully stored secret '{secret_id}' in HashiCorp Vault.")
                return
            except Exception as e:
                logger.error(f"Error storing secret '{secret_id}' in Vault: {e}. Falling back to simulator.")
        
        # Simulator fallback
        _local_vault_cache[secret_id] = secret_data
        cls._save_local_vault()
        logger.info(f"[Vault Simulator] Stored secret '{secret_id}' locally.")

    @classmethod
    def get_secret(cls, secret_id: str) -> dict:
        client = cls._get_client()
        if client:
            try:
                response = client.secrets.kv.v2.read_secret_version(
                    mount_point=VAULT_MOUNT_POINT,
                    path=secret_id
                )
                return response['data']['data']
            except Exception as e:
                logger.error(f"Error retrieving secret '{secret_id}' from Vault: {e}. Falling back to simulator.")
        
        # Simulator fallback
        cls._load_local_vault()
        secret = _local_vault_cache.get(secret_id, {})
        logger.info(f"[Vault Simulator] Retrieved secret '{secret_id}' locally.")
        return secret

    @classmethod
    def delete_secret(cls, secret_id: str) -> None:
        client = cls._get_client()
        if client:
            try:
                client.secrets.kv.v2.delete_metadata_and_all_versions(
                    mount_point=VAULT_MOUNT_POINT,
                    path=secret_id
                )
                logger.info(f"Successfully deleted secret '{secret_id}' from HashiCorp Vault.")
                return
            except Exception as e:
                logger.error(f"Error deleting secret '{secret_id}' from Vault: {e}. Falling back to simulator.")
        
        # Simulator fallback
        if secret_id in _local_vault_cache:
            del _local_vault_cache[secret_id]
            cls._save_local_vault()
        logger.info(f"[Vault Simulator] Deleted secret '{secret_id}' locally.")

    @classmethod
    def _save_local_vault(cls):
        try:
            os.makedirs(os.path.dirname(_local_vault_file), exist_ok=True)
            with open(_local_vault_file, "w") as f:
                json.dump(_local_vault_cache, f)
        except Exception as e:
            logger.error(f"Failed to save local vault simulator: {e}")

    @classmethod
    def _load_local_vault(cls):
        global _local_vault_cache
        if os.path.exists(_local_vault_file):
            try:
                with open(_local_vault_file, "r") as f:
                    _local_vault_cache = json.load(f)
            except Exception as e:
                logger.error(f"Failed to load local vault simulator: {e}")
