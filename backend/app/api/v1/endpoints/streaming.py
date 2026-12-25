"""
Real-Time Stream Quality & Dead-Letter Queue (DLQ) Manager API Endpoints
"""

from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Body
from app.services.streaming_monitor import streaming_monitor
from app.api.deps import get_current_user_flexible

router = APIRouter()


@router.get("/topics", summary="Get monitored streaming topics and live throughput/lag stats")
async def get_streaming_topics(
    current_user: Any = Depends(get_current_user_flexible)
) -> Dict[str, Any]:
    """Returns real-time Kafka/Redpanda topic metrics and consumer lag."""
    return {"topics": streaming_monitor.get_topics_inventory()}


@router.get("/dlq/messages", summary="Get quarantined dead-letter queue poison-pill messages")
async def get_dlq_messages(
    current_user: Any = Depends(get_current_user_flexible)
) -> Dict[str, Any]:
    """Returns quarantined messages with failure details and raw payloads."""
    return {"messages": streaming_monitor.get_dlq_messages()}


@router.post("/dlq/replay", summary="Replay DLQ messages back into target topic")
async def replay_dlq_messages(
    payload: Dict[str, Any] = Body(...),
    current_user: Any = Depends(get_current_user_flexible)
) -> Dict[str, Any]:
    """Replays selected quarantined messages back into the streaming topic."""
    message_ids = payload.get("message_ids", [])
    target_topic = payload.get("target_topic")
    return streaming_monitor.replay_dlq_messages(message_ids, target_topic=target_topic)


@router.post("/dlq/purge", summary="Purge toxic poison-pill messages from DLQ")
async def purge_dlq_messages(
    payload: Dict[str, Any] = Body(...),
    current_user: Any = Depends(get_current_user_flexible)
) -> Dict[str, Any]:
    """Discards unrecoverable poison-pill messages."""
    message_ids = payload.get("message_ids", [])
    return streaming_monitor.purge_dlq_messages(message_ids)
