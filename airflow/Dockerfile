FROM apache/airflow:3.2.1-python3.11

# Switch to root to install any system compile libraries if needed
USER root
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    libpq-dev \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# Switch back to airflow user to install python libraries
USER airflow

# Upgrade pip and install standard ETL & database dependencies
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir \
    pandas \
    openpyxl \
    sqlalchemy \
    requests \
    psycopg2-binary
