import paramiko


def create_verified_ssh_client() -> paramiko.SSHClient:
    """Create an SSH client that only accepts explicitly known host keys."""
    client = paramiko.SSHClient()
    client.load_system_host_keys()
    client.set_missing_host_key_policy(paramiko.RejectPolicy())
    return client
