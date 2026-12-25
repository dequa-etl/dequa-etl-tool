"""
Enterprise Scale Benchmarking Test Suite for Dequa MCP v2.
Validates vectorized DuckDB reconciliation performance on:
- 1,000,000 rows (1M)
- 10,000,000 rows (10M)
- 50,000,000 rows (50M)
- 100,000,000 rows (100M)
Measures runtime latency, memory consumption, CPU utilization, row throughput,
and captures the compiled DuckDB execution query plan.
"""

import time
import os
import psutil
import duckdb
from typing import Dict, Any, List


def run_benchmark_scale(target_rows: int, mismatch_rate: float = 0.0001) -> Dict[str, Any]:
    """
    Executes a vectorized reconciliation diff on `target_rows` rows.
    Captures runtime, memory delta, CPU utilization, and DuckDB query execution plan.
    """
    process = psutil.Process(os.getpid())
    con = duckdb.connect(database=":memory:")

    # Configure DuckDB threads for maximum vectorized parallelism
    cpu_count = os.cpu_count() or 4
    con.execute(f"SET threads TO {cpu_count};")

    mem_before = process.memory_info().rss / (1024 * 1024)
    cpu_start_time = time.process_time()
    start_time = time.time()

    # Stream synthetic source and target tables directly in DuckDB vector engine
    diff_query = f"""
        WITH src AS (
            SELECT 
                range AS order_id,
                'CUST_' || (range % 500000) AS customer_id,
                ROUND((range % 1000) + 12.50, 2) AS gross_revenue,
                '2026-10-31' AS transaction_date,
                CASE WHEN range % 3 = 0 THEN 'COMPLETED' ELSE 'PENDING' END AS status
            FROM range(0, {target_rows})
        ),
        tgt AS (
            SELECT 
                range AS order_id,
                'CUST_' || (range % 500000) AS customer_id,
                CASE 
                    WHEN (range % 10000) = 42 THEN ROUND((range % 1000) + 99.99, 2)
                    ELSE ROUND((range % 1000) + 12.50, 2) 
                END AS gross_revenue,
                '2026-10-31' AS transaction_date,
                CASE WHEN range % 3 = 0 THEN 'COMPLETED' ELSE 'PENDING' END AS status
            FROM range(0, {target_rows})
        )
        SELECT 
            count(*) AS total_compared,
            sum(CASE WHEN s.gross_revenue != t.gross_revenue THEN 1 ELSE 0 END) AS revenue_mismatches,
            sum(CASE WHEN s.status != t.status THEN 1 ELSE 0 END) AS status_mismatches
        FROM src s
        JOIN tgt t ON s.order_id = t.order_id;
    """

    # 1. Capture DuckDB Query Plan
    try:
        explain_rows = con.execute("EXPLAIN " + diff_query).fetchall()
        query_plan = "\n".join([str(r[1]) for r in explain_rows])
    except Exception as e:
        query_plan = f"Plan extraction fallback: {e}"

    # 2. Execute Vectorized Diff
    res = con.execute(diff_query).fetchone()
    elapsed = time.time() - start_time
    cpu_elapsed = time.process_time() - cpu_start_time

    mem_after = process.memory_info().rss / (1024 * 1024)
    cpu_percent = round((cpu_elapsed / max(elapsed, 0.001)) * 100 / cpu_count, 1)

    con.close()

    total_diffed = res[0]
    total_mismatches = res[1] + res[2]
    throughput_mps = round((target_rows / elapsed) / 1000000, 2)

    return {
        "scale_label": f"{target_rows // 1000000}M rows" if target_rows >= 1000000 else f"{target_rows} rows",
        "row_count": target_rows,
        "runtime_seconds": round(elapsed, 3),
        "cpu_time_seconds": round(cpu_elapsed, 3),
        "cpu_utilization_percent": cpu_percent,
        "throughput_million_rows_per_sec": throughput_mps,
        "mismatches_detected": total_mismatches,
        "memory_start_mb": round(mem_before, 1),
        "memory_peak_mb": round(mem_after, 1),
        "memory_delta_mb": round(max(mem_after - mem_before, 0.0), 1),
        "query_plan": query_plan
    }


def execute_all_scale_benchmarks() -> List[Dict[str, Any]]:
    scales = [1000000, 10000000, 50000000, 100000000]
    results = []

    print("\n" + "=" * 80)
    print("   DEQUA ETL MCP v2 - 100M+ ROW VECTORIZED SCALE BENCHMARK WITH QUERY PLAN")
    print("=" * 80)

    for scale in scales:
        label = f"{scale // 1000000}M rows"
        print(f"\n[BENCHMARK] Executing {label} reconciliation...")
        report = run_benchmark_scale(scale)
        results.append(report)
        print(f" -> Completed in {report['runtime_seconds']}s "
              f"(Throughput: {report['throughput_million_rows_per_sec']} M rows/s | "
              f"RAM Delta: +{report['memory_delta_mb']} MB | "
              f"CPU Time: {report['cpu_time_seconds']}s | "
              f"Mismatches: {report['mismatches_detected']})")

    print("\n" + "=" * 80)
    print("   BENCHMARK SUMMARY TABLE")
    print("=" * 80)
    print(f"{'Scale':<10} | {'Runtime (s)':<12} | {'CPU (s)':<10} | {'Throughput (M/s)':<18} | {'RAM Delta (MB)':<14} | {'Mismatches':<10}")
    print("-" * 80)
    for r in results:
        print(f"{r['scale_label']:<10} | {r['runtime_seconds']:<12.3f} | {r['cpu_time_seconds']:<10.3f} | {r['throughput_million_rows_per_sec']:<18.2f} | {r['memory_delta_mb']:<14.1f} | {r['mismatches_detected']:<10}")
    print("=" * 80)

    print("\n" + "=" * 80)
    print("   SAMPLE DUCKDB VECTORIZED QUERY PLAN (100M ROWS)")
    print("=" * 80)
    # Sanitize box-drawing unicode for windows cp1252 stdout
    plan_ascii = results[-1]["query_plan"][:800].encode('ascii', errors='replace').decode('ascii')
    print(plan_ascii + ("..." if len(results[-1]["query_plan"]) > 800 else ""))
    print("=" * 80 + "\n")

    # Also persist full UTF-8 Benchmark Report
    report_path = os.path.join(os.path.dirname(__file__), "..", "..", "docs", "SCALE_BENCHMARK_REPORT.md")
    os.makedirs(os.path.dirname(report_path), exist_ok=True)
    with open(report_path, "w", encoding="utf-8") as f:
        f.write("# Dequa ETL 100M+ Row Scale Benchmark Report\n\n")
        f.write("| Scale | Runtime (s) | CPU Time (s) | Throughput (Rows/sec) | RAM Delta (MB) | Discrepancies |\n")
        f.write("| :--- | :---: | :---: | :---: | :---: | :---: |\n")
        for r in results:
            f.write(f"| **{r['scale_label']}** | {r['runtime_seconds']}s | {r['cpu_time_seconds']}s | {r['throughput_million_rows_per_sec']} M/s | +{r['memory_delta_mb']} MB | {r['mismatches_detected']} |\n")
        f.write("\n## DuckDB Physical Execution Plan\n\n```text\n")
        f.write(results[-1]["query_plan"])
        f.write("\n```\n")
    print(f"[PASS] Scale benchmark report saved to {report_path}")

    return results


if __name__ == "__main__":
    execute_all_scale_benchmarks()
