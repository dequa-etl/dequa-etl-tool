# Product Demo Video Script — Dequa ETL (3-Minute Walkthrough)

This document contains the storyboard, visual guidelines, and narration script for the official 3-minute Dequa ETL product tour video.

---

## Storyboard Overview

| Time | Scene | Visual Action | Narration Audio |
|------|-------|---------------|-----------------|
| **0:00 - 0:30** | **1. The Problem** | Show a failing traditional ETL pipeline log console with thousands of lines of red stack trace errors. Zoom into a cryptic database mismatch warning. | *"As data engineers, we spend hours writing manual validation SQL assertions. And when data quality breaks, finding the root cause in logs feels like searching for a needle in a haystack."* |
| **0:30 - 1:15** | **2. Connecting Dequa** | Switch to the Dequa Console. Show adding a PostgreSQL source connection, testing connectivity, and enabling schema synchronization. | *"Meet Dequa ETL — the AI-native data observability platform. Connect to PostgreSQL, Snowflake, BigQuery, or SFTP instances in under 30 seconds. Dequa automatically profiles your columns, types, and schema dependencies."* |
| **1:15 - 2:00** | **3. AI Test Generator** | Click the 'Generate Smart Assertions' button. Show AI writing a set of rules (null checks, range boundaries, date formatting). Run a pipeline execution. | *"No more writing manual validations. Dequa's AI Engine profiles your data and generates a complete test suite for you. You can run checks instantly, schedule them, or trigger alerts."* |
| **2:00 - 2:45** | **4. AI Root Cause Analysis** | Show a validation run failing. Click 'Run AI RCA'. Show the AI response panel explaining that a date timezone conversion shift between UTC and IST caused the format mismatch. | *"When pipeline runs fail, Dequa goes beyond warnings. Our AI Root Cause Analysis scans the exact data drift, structural alterations, and format variations, explaining exactly why your validations failed."* |
| **2:45 - 3:00** | **5. Outro & CTA** | Display the clean Dequa dashboard summary score (99.8%). Zoom out to show the signup link: `dequa-etl.io`. | *"Bring observability, AI assertions, and self-serve triage to your data stack. Get started free at dequa-etl.io."* |
