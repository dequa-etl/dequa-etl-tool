# Dequa ETL 100M+ Row Scale Benchmark Report

| Scale | Runtime (s) | CPU Time (s) | Throughput (Rows/sec) | RAM Delta (MB) | Discrepancies |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **1M rows** | 0.191s | 0.359s | 5.23 M/s | +9.1 MB | 100 |
| **10M rows** | 1.754s | 3.844s | 5.7 M/s | +21.9 MB | 1000 |
| **50M rows** | 9.311s | 20.578s | 5.37 M/s | +55.3 MB | 5000 |
| **100M rows** | 19.21s | 43.062s | 5.21 M/s | +51.4 MB | 10000 |

## DuckDB Physical Execution Plan

```text
┌───────────────────────────┐
│    UNGROUPED_AGGREGATE    │
│    ────────────────────   │
│        Aggregates:        │
│        count_star()       │
│          sum(#0)          │
│          sum(#1)          │
└─────────────┬─────────────┘
┌─────────────┴─────────────┐
│         PROJECTION        │
│    ────────────────────   │
│ CASE  WHEN ((gross_revenue│
│  != gross_revenue)) THEN  │
│       (1) ELSE 0 END      │
│   CASE  WHEN ((status !=  │
│  status)) THEN (1) ELSE 0 │
│             END           │
│                           │
│     ~100,000,000 rows     │
└─────────────┬─────────────┘
┌─────────────┴─────────────┐
│         PROJECTION        │
│    ────────────────────   │
│             #0            │
│             #1            │
│             #2            │
│__internal_decompress_strin│
│           g(#3)           │
│                           │
│     ~100,000,000 rows     │
└─────────────┬─────────────┘
┌─────────────┴─────────────┐
│         HASH_JOIN         │
│    ────────────────────   │
│      Join Type: INNER     │
│                           │
│        Conditions:        ├──────────────┐
│    order_id = order_id    │              │
│                           │              │
│     ~100,000,000 rows     │              │
└─────────────┬─────────────┘              │
┌─────────────┴─────────────┐┌─────────────┴─────────────┐
│         PROJECTION        ││         PROJECTION        │
│    ────────────────────   ││    ────────────────────   │
│          order_id         ││             #0            │
│       gross_revenue       ││             #1            │
│           status          ││__internal_compress_string_│
│                           ││        uhugeint(#2)       │
│                           ││                           │
│     ~100,000,000 rows     ││     ~100,000,000 rows     │
└─────────────┬─────────────┘└─────────────┬─────────────┘
┌─────────────┴─────────────┐┌─────────────┴─────────────┐
│           RANGE           ││         PROJECTION        │
│    ────────────────────   ││    ────────────────────   │
│      Function: RANGE      ││          order_id         │
│                           ││       gross_revenue       │
│                           ││           status          │
│                           ││                           │
│     ~100,000,000 rows     ││     ~100,000,000 rows     │
└───────────────────────────┘└─────────────┬─────────────┘
                             ┌─────────────┴─────────────┐
                             │           RANGE           │
                             │    ────────────────────   │
                             │      Function: RANGE      │
                             │                           │
                             │     ~100,000,000 rows     │
                             └───────────────────────────┘

```
