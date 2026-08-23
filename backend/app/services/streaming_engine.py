import json
import threading
from confluent_kafka import Consumer, KafkaError
from app.core.websocket import manager
from app.database.session import SessionLocal
from app.database import models
from datetime import datetime

class StreamingEngine:
    """
    E4: Connects to Kafka streams for real-time validation and pushes anomalies to WebSocket UI.
    """
    def __init__(self, bootstrap_servers: str, topic: str, group_id: str):
        self.bootstrap_servers = bootstrap_servers
        self.topic = topic
        self.group_id = group_id
        self.consumer = None
        self.is_running = False
        self._thread = None

    def start(self):
        if self.is_running:
            return
        self.is_running = True
        self._thread = threading.Thread(target=self._run_loop, daemon=True)
        self._thread.start()
        print(f"[StreamingEngine] Started consuming from {self.topic} on {self.bootstrap_servers}")

    def stop(self):
        self.is_running = False
        if self.consumer:
            self.consumer.close()
        if self._thread:
            self._thread.join()
        print(f"[StreamingEngine] Stopped consuming from {self.topic}")

    def _run_loop(self):
        try:
            self.consumer = Consumer({
                'bootstrap.servers': self.bootstrap_servers,
                'group.id': self.group_id,
                'auto.offset.reset': 'earliest'
            })
            self.consumer.subscribe([self.topic])

            while self.is_running:
                msg = self.consumer.poll(1.0)
                if msg is None:
                    continue
                if msg.error():
                    if msg.error().code() == KafkaError._PARTITION_EOF:
                        continue
                    else:
                        print(f"[StreamingEngine] Kafka error: {msg.error()}")
                        break

                try:
                    payload = json.loads(msg.value().decode('utf-8'))
                    self._process_message(payload)
                except Exception as e:
                    print(f"[StreamingEngine] Failed to process message: {e}")

        except Exception as e:
            print(f"[StreamingEngine] Critical Error: {e}")
        finally:
            if self.consumer:
                self.consumer.close()

    def _process_message(self, payload: dict):
        """
        Processes a single streaming payload, runs lightweight validation, and broadcasts anomalies.
        Expected payload format: {"pipeline_id": 123, "data": {"id": 1, "amount": 500}}
        """
        pipeline_id = payload.get("pipeline_id")
        data = payload.get("data", {})
        
        # Super lightweight validation rule: amount > 1000 is an anomaly (stub rule)
        is_anomaly = False
        if "amount" in data and isinstance(data["amount"], (int, float)) and data["amount"] > 1000:
            is_anomaly = True

        if is_anomaly:
            # Broadcast to WebSocket UI
            anomaly_payload = {
                "type": "streaming_anomaly",
                "pipeline_id": pipeline_id,
                "timestamp": datetime.utcnow().isoformat() + "Z",
                "details": f"Streaming anomaly detected: High amount {data['amount']}"
            }
            # Use asyncio to run the broadcast
            import asyncio
            loop = getattr(manager, "loop", None)
            if loop and not loop.is_closed():
                asyncio.run_coroutine_threadsafe(manager.broadcast(anomaly_payload), loop)
            else:
                print("[StreamingEngine] No running event loop to broadcast anomaly")
