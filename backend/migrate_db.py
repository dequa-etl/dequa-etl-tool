import sqlite3
import os

db_path = 'etl_saas.db'
if os.path.exists(db_path):
    conn = sqlite3.connect(db_path)
    try:
        conn.execute('ALTER TABLE pipelines ADD COLUMN created_at DATETIME')
        conn.execute('ALTER TABLE pipelines ADD COLUMN updated_at DATETIME')
        conn.execute('ALTER TABLE pipelines ADD COLUMN created_by VARCHAR')
        conn.commit()
        print('Migration successful')
    except Exception as e:
        print('Migration error:', e)
    finally:
        conn.close()
else:
    print('DB file not found:', os.path.abspath(db_path))
