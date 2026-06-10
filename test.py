from databricks import sql
import os

connection = sql.connect(
                        server_hostname = "dbc-33c7c75d-2e65.cloud.databricks.com",
                        http_path = "/sql/1.0/warehouses/1cfc8209c77dfa13",
                        access_token = "dapiafbee98acf4f696207539afc436defa0")

cursor = connection.cursor()

cursor.execute("SELECT * FROM test_data.cost_source limit 10")
print(cursor.fetchall())

cursor.close()
connection.close()