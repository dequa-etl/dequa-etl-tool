import sqlite3, json
c=sqlite3.connect('d:/AI-Agent/etl_agent_saas/backend/etl_saas.db')
for p in c.execute("SELECT id, name, source_conn_id, target_conn_id FROM pipelines").fetchall():
    print(p)
    src = c.execute('SELECT connection_details FROM data_connections WHERE id=?', (p[2],)).fetchone()
    if src: print('Source:', src[0])
