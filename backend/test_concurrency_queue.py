"""
Job Queuing & Concurrency Limits Verification Suite
==================================================
Tests S5: tenant-level concurrency limits and job queuing.

Run with:
    wsl backend/venv/bin/python backend/test_concurrency_queue.py
"""

import sys
import os
import time
import unittest
import threading

# Setup Python paths
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "backend"))
sys.path.insert(0, os.path.dirname(__file__))

from app.core import task_queue
from app.database.session import SessionLocal


class TestConcurrencyQueue(unittest.TestCase):
    def setUp(self):
        # Reset task_queue tracking state under lock
        with task_queue._lock:
            task_queue._active_runs.clear()
            task_queue._queued_runs.clear()

    def tearDown(self):
        # Best-effort cleanup so other tests don't inherit queue state
        with task_queue._lock:
            task_queue._active_runs.clear()
            task_queue._queued_runs.clear()

    def test_concurrency_limiting_and_queuing(self):
        print("Starting concurrency queuing test...", flush=True)

        # We'll use a threading Event to block the execution of the jobs,
        # ensuring they stay running until we signal them to proceed.
        start_event = threading.Event()
        completed_jobs = []
        completed_lock = threading.Lock()

        def dummy_job(job_id):
            print(f"Job {job_id} started running...", flush=True)
            start_event.wait()  # block until allowed to finish
            with completed_lock:
                completed_jobs.append(job_id)
            print(f"Job {job_id} finished.", flush=True)

        try:
            # Submit 5 jobs
            futures = []
            for i in range(1, 6):
                # job_id as first argument to submit_job
                fut = task_queue.submit_job(dummy_job, i)
                futures.append(fut)

            # Immediately check active and queued status
            with task_queue._lock:
                active = list(task_queue._active_runs[1])
                queued = [item[0] for item in task_queue._queued_runs[1]]

            print(f"Active runs: {active}", flush=True)
            print(f"Queued runs: {queued}", flush=True)

            # Concurrency limit is 2, so 2 should be active, 3 queued
            self.assertEqual(len(active), 2)
            self.assertEqual(len(queued), 3)

            # Now let the first batch finish
            print("Releasing jobs...", flush=True)
            start_event.set()

            # Poll completed_jobs until all 5 complete (max 15 seconds)
            start_time = time.time()
            while time.time() - start_time < 15:
                with completed_lock:
                    if len(completed_jobs) == 5:
                        break
                time.sleep(0.05)

            # Print final status
            with completed_lock:
                print(f"Completed jobs: {sorted(completed_jobs)}", flush=True)
            with task_queue._lock:
                print(f"Final active: {list(task_queue._active_runs[1])}", flush=True)
                print(f"Final queued: {[item[0] for item in task_queue._queued_runs[1]]}", flush=True)

            with completed_lock:
                self.assertEqual(sorted(completed_jobs), [1, 2, 3, 4, 5])

            # Wait for the queue to fully drain (bounded)
            drain_deadline = time.time() + 5
            while time.time() < drain_deadline:
                with task_queue._lock:
                    if not task_queue._queued_runs[1] and not task_queue._active_runs[1]:
                        break
                time.sleep(0.05)

            with task_queue._lock:
                self.assertEqual(len(task_queue._active_runs[1]), 0)
                self.assertEqual(len(task_queue._queued_runs[1]), 0)

            print("✅ Concurrency limiting and job queuing E2E verification passed!", flush=True)
        finally:
            # Never leave jobs blocked on the event (they would pin executor
            # threads for the rest of the test run)
            start_event.set()


if __name__ == "__main__":
    unittest.main()