FROM python:3.11-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    gcc \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

COPY agent_runner.py /app/agent_runner.py

RUN pip install --no-cache-dir websockets requests PyYAML

ENV DEQUA_CONTROL_PLANE_URL="ws://control-plane:8000/api/v1/agent/ws"
ENV DEQUA_AGENT_ID="dequa-agent-vpc-01"
ENV DEQUA_ENV="production"

CMD ["python", "agent_runner.py"]
