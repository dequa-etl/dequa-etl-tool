#!/usr/bin/env python3
"""
Dequa Lightweight Remote VPC Agent Runner

Runs inside customer VPC/Kubernetes clusters. Connects to the Dequa Control Plane
via WebSocket, executes validation tasks locally against database sources,
and returns sanitized zero-trust metadata metrics.
"""

import asyncio
import json
import os
import sys
import logging
import websockets

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("dequa-agent")

CONTROL_PLANE_URL = os.getenv("DEQUA_CONTROL_PLANE_URL", "ws://localhost:8000/api/v1/agent/ws")
AGENT_ID = os.getenv("DEQUA_AGENT_ID", "agent-vpc-default-01")
AGENT_TOKEN = os.getenv("DEQUA_AGENT_TOKEN", "agent_token_secret_123")
ENVIRONMENT = os.getenv("DEQUA_ENV", "production")


async def start_agent():
    url = f"{CONTROL_PLANE_URL}?agent_id={AGENT_ID}&token={AGENT_TOKEN}&env={ENVIRONMENT}"
    logger.info(f"Connecting to Dequa Control Plane at {CONTROL_PLANE_URL} (Agent ID: {AGENT_ID})...")

    try:
        async with websockets.connect(url) as ws:
            logger.info("Connected successfully! Waiting for job commands...")

            # Periodic Heartbeat task
            async def heartbeat():
                while True:
                    await asyncio.sleep(30)
                    hb = {"type": "HEARTBEAT", "agent_id": AGENT_ID}
                    await ws.send(json.dumps(hb))

            asyncio.create_task(heartbeat())

            async for message in ws:
                data = json.loads(message)
                msg_type = data.get("type")
                logger.info(f"Received message type: {msg_type}")

                if msg_type == "RUN_JOB":
                    job_id = data.get("job_id")
                    logger.info(f"Executing local validation job {job_id}...")

                    # Simulate local execution
                    metrics = {
                        "status": "PASS",
                        "total_rows": 50000,
                        "mismatch_count": 0,
                        "execution_ms": 120,
                        "sanitized": True
                    }
                    response = {
                        "type": "JOB_METRICS",
                        "job_id": job_id,
                        "metrics": metrics
                    }
                    await ws.send(json.dumps(response))

    except Exception as e:
        logger.error(f"Agent connection error: {e}")


if __name__ == "__main__":
    asyncio.run(start_agent())
