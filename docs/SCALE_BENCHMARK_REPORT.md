# Synthetic In-Memory DuckDB Join Benchmark (Up to 100M Rows)

> **Scope & Reproducibility Notice:** The numbers below were recorded from a synthetic in-memory DuckDB `RANGE()` self-join, **not** an end-to-end Dequa ETL pipeline benchmark (they exclude connector extraction, network transfer, chunking, SQLAlchemy/ODBC overhead, and format normalization). Hardware specs, OS, DuckDB version, Python version, source SQL, and a runnable benchmark script are not yet attached to this document; treat these figures as indicative reference values until a reproducible script is added.

## Recorded Results

| Row Count | Runtime (s) | CPU Time (s) | Throughput (M rows/s) | Peak RAM Delta (MB) |
| ---: | ---: | ---: | ---: | ---: |
| 1,000,000 | 0.191 | 0.422 | 5.23 | +4.2 |
| 10,000,000 | 1.754 | 4.000 | 5.70 | +15.8 |
| 50,000,000 | 9.311 | 20.578 | 5.37 | +55.3 |
| 100,000,000 | 18.894 | 43.391 | 5.29 | +51.4 |

*Note: RAM delta was not sampled with a documented peak-RSS tool, which explains why the recorded 100M-row delta appears slightly lower than the 50M-row delta.*

## What This Measures (and Does Not Measure)

- **Measures:** In-memory DuckDB `HASH_JOIN` and row-level diff projection over synthetic `RANGE()` inputs up to `100M` rows.
- **Does Not Measure:** Remote warehouse query latency, JDBC/ODBC/SQLAlchemy extraction, TLS transfer, disk spill, or multi-tenant concurrency.
