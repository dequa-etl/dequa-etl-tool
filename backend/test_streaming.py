"""
Test suite for Real-Time Streaming Quality & Dead-Letter Queue (DLQ) Manager.
"""

from app.services.streaming_monitor import streaming_monitor


def test_topics_inventory():
    topics = streaming_monitor.get_topics_inventory()
    assert len(topics) >= 3
    assert any(t["topic"] == "orders.events.v1" for t in topics)
    assert any(t["throughput_msg_sec"] > 0 for t in topics)


def test_dlq_lifecycle():
    messages = streaming_monitor.get_dlq_messages()
    assert len(messages) > 0

    msg_id = messages[0]["id"]

    # Test Replay
    replay_res = streaming_monitor.replay_dlq_messages([msg_id])
    assert replay_res["status"] == "SUCCESS"
    assert replay_res["replayed_count"] == 1

    # Remaining messages should exclude replayed
    remaining = streaming_monitor.get_dlq_messages()
    assert all(m["id"] != msg_id for m in remaining)

    # Test Purge on next message if exists
    if remaining:
        purge_id = remaining[0]["id"]
        purge_res = streaming_monitor.purge_dlq_messages([purge_id])
        assert purge_res["status"] == "SUCCESS"
        assert purge_res["purged_count"] == 1


if __name__ == "__main__":
    test_topics_inventory()
    test_dlq_lifecycle()
    print("All Streaming Quality & DLQ tests passed successfully!")
