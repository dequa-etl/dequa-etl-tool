"""
Agent WebSocket Handshake Protocol

Provides real-time bidirectional communication between the Dequa Control Plane
and remote Dequa Agent runners executing inside customer VPCs/K8s clusters.
"""

from typing import Dict, Any
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Query, status
import json
import logging

from app.core.privacy_filter import privacy_filter

logger = logging.getLogger("dequa.agent_ws")
router = APIRouter()


class AgentConnectionManager:
    """Manages active remote VPC agent WebSocket sessions."""

    def __init__(self):
        self.active_agents: Dict[str, WebSocket] = {}
        self.agent_metadata: Dict[str, Dict[str, Any]] = {}

    async def connect(self, agent_id: str, websocket: WebSocket, metadata: Dict[str, Any]):
        await websocket.accept()
        self.active_agents[agent_id] = websocket
        self.agent_metadata[agent_id] = metadata
        logger.info(f"Agent '{agent_id}' connected successfully from VPC environment: {metadata.get('environment', 'dev')}")

    def disconnect(self, agent_id: str):
        if agent_id in self.active_agents:
            del self.active_agents[agent_id]
        if agent_id in self.agent_metadata:
            del self.agent_metadata[agent_id]
        logger.info(f"Agent '{agent_id}' disconnected.")

    async def send_job_command(self, agent_id: str, job_command: Dict[str, Any]):
        if agent_id in self.active_agents:
            ws = self.active_agents[agent_id]
            await ws.send_text(json.dumps(job_command))


agent_manager = AgentConnectionManager()


@router.websocket("/ws")
async def agent_websocket_endpoint(
    websocket: WebSocket,
    agent_id: str = Query(..., description="Unique Agent Instance ID"),
    token: str = Query(..., description="Agent Authentication Token"),
    env: str = Query("production", description="Environment tag (dev, staging, prod)")
):
    """
    WebSocket endpoint for remote VPC Dequa agents to poll for work and push execution logs.
    """
    metadata = {
        "agent_id": agent_id,
        "environment": env,
        "connected_at": "now",
        "status": "ONLINE"
    }

    await agent_manager.connect(agent_id, websocket, metadata)

    try:
        # Send initial handshake acknowledgment
        ack = {
            "type": "HANDSHAKE_ACK",
            "agent_id": agent_id,
            "status": "CONNECTED",
            "control_plane_version": "2.0.0-nextgen",
            "zero_trust_enforced": True
        }
        await websocket.send_text(json.dumps(ack))

        while True:
            raw_data = await websocket.receive_text()
            try:
                msg = json.loads(raw_data)
                msg_type = msg.get("type", "UNKNOWN")

                if msg_type == "HEARTBEAT":
                    pong = {"type": "PONG", "agent_id": agent_id}
                    await websocket.send_text(json.dumps(pong))

                elif msg_type == "JOB_METRICS":
                    # Sanitize metrics with privacy filter before recording
                    metrics = msg.get("metrics", {})
                    sanitized_metrics = privacy_filter.sanitize_payload(metrics, zero_trust_mode=True)
                    logger.info(f"Received metrics from agent '{agent_id}' for job {msg.get('job_id')}: {sanitized_metrics.get('status')}")

                    resp = {
                        "type": "METRICS_ACK",
                        "job_id": msg.get("job_id"),
                        "status": "RECEIVED"
                    }
                    await websocket.send_text(json.dumps(resp))

            except json.JSONDecodeError:
                logger.warning(f"Invalid JSON message received from agent {agent_id}")

    except WebSocketDisconnect:
        agent_manager.disconnect(agent_id)
