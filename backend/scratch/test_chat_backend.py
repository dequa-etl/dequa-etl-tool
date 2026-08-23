import requests

BASE_URL = "http://localhost:8000/api/v1"

def test_api_chat():
    print("[1] Logging in as admin@dequa.com on port 8000 inside WSL...")
    login_data = {
        "username": "admin@dequa.com",
        "password": "admin_password"
    }
    
    response = requests.post(f"{BASE_URL}/auth/login", data=login_data)
    if response.status_code != 200:
        print(f"FAILED: Login failed with status {response.status_code}: {response.text}")
        return
        
    res_json = response.json()
    token = res_json["access_token"]
    print("SUCCESS: Login successful! Token acquired.")
    
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json"
    }
    
    prompts = [
        "hello",
        "what is etl",
        "what is a pipeline"
    ]
    
    for prompt in prompts:
        print(f"\nSending Chat Query: '{prompt}'...")
        payload = {
            "query": prompt,
            "provider": "ollama",
            "context": None
        }
        
        chat_response = requests.post(f"{BASE_URL}/ai/chat", json=payload, headers=headers)
        print(f"Response Status: {chat_response.status_code}")
        if chat_response.status_code == 200:
            chat_data = chat_response.json()
            print("Response Text:")
            print(chat_data.get("text"))
            print("Token Usage:")
            print(chat_data.get("token_usage"))
        else:
            print(f"FAILED: Error: {chat_response.text}")

if __name__ == "__main__":
    test_api_chat()
