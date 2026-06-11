import sqlite3, json
c=sqlite3.connect('d:/AI-Agent/etl_agent_saas/backend/etl_saas.db')
for row in c.execute('SELECT id, name FROM pipelines').fetchall():
    print(row)
