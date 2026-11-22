"""
Platform Parity Audit - Artifact Generation Suite
Builds the complete suite of 12 artifacts for the CTO Platform Parity Audit.
"""

import os
import json
import datetime

ARTIFACT_DIR = r"C:\Users\velmo\.gemini\antigravity\brain\432ac1cd-48bf-4ec9-b644-338a5bf4e9a4"

def save_artifact(filename: str, summary: str, content: str):
    os.makedirs(ARTIFACT_DIR, exist_ok=True)
    filepath = os.path.join(ARTIFACT_DIR, filename)
    with open(filepath, "w", encoding="utf-8") as f:
        f.write(content.strip() + "\n")
    
    meta_path = filepath + ".metadata.json"
    meta = {
        "summary": summary,
        "updatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "userFacing": True,
        "requestFeedback": False
    }
    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)
    print(f"Generated {filename} ({len(content)} bytes)")
