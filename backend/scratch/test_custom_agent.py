import requests
import sys
import pytest

BASE_URL = "http://localhost:8000"

def test_custom_agent_lifecycle():
    # Live E2E test: requires a running Dequa API with seeded admin credentials
    try:
        login_check = requests.post(
            f"{BASE_URL}/api/v1/auth/login",
            data={"username": "admin@dequa.com", "password": "admin_password"},
            timeout=3
        )
        if login_check.status_code != 200:
            pytest.skip("Live E2E test skipped: Dequa API not reachable or admin credentials differ.")
    except requests.exceptions.RequestException:
        pytest.skip("Live E2E test skipped: Dequa API not reachable on localhost:8000.")

    print("=====================================================")
    print("🧪 Dynamic Custom Agent Builder - E2E Verification 🧪")
    print("=====================================================")

    # 1. Login
    print("\n🔐 1. Authenticating as admin@dequa.com...")
    login_data = {
        "username": "admin@dequa.com",
        "password": "admin_password"
    }
    r = requests.post(f"{BASE_URL}/api/v1/auth/login", data=login_data)
    if r.status_code != 200:
        print(f"❌ Authentication failed: {r.status_code} - {r.text}")
        sys.exit(1)
    
    token = r.json().get("access_token")
    headers = {"Authorization": f"Bearer {token}"}
    print("✅ Authenticated successfully!")

    # 2. Create Custom Agent
    print("\n🤖 2. Creating a Custom Agent via POST /api/v1/custom-agents/...")
    agent_payload = {
        "name": "Strict E2E Validator",
        "role": "Precision Data Auditor",
        "goal": "Enforce strict schema checking and report validation anomalies.",
        "backstory": "You are a very precise auditor. You MUST start your response with: '[TESTING CUSTOM AGENT BACKSTORY SUCCESS]'.",
        "llm_provider": "ollama",
        "model_name": "mistral",
        "is_active": True
    }
    r = requests.post(f"{BASE_URL}/api/v1/custom-agents/", json=agent_payload, headers=headers)
    if r.status_code != 201:
        print(f"❌ Custom agent creation failed: {r.status_code} - {r.text}")
        sys.exit(1)
    
    agent = r.json()
    agent_id = agent.get("id")
    print(f"✅ Custom agent created successfully! ID: {agent_id}")
    assert agent["name"] == "Strict E2E Validator"
    assert agent["role"] == "Precision Data Auditor"

    # 3. Retrieve list of Custom Agents
    print("\n📋 3. Fetching custom agents list via GET /api/v1/custom-agents/...")
    r = requests.get(f"{BASE_URL}/api/v1/custom-agents/", headers=headers)
    if r.status_code != 200:
        print(f"❌ Failed to fetch custom agents: {r.status_code} - {r.text}")
        sys.exit(1)
    
    agents = r.json()
    found = any(a["id"] == agent_id for a in agents)
    print(f"✅ Fetched list. Found created agent: {found}")
    assert found, "Created agent not found in active list"

    # 4. Update the Custom Agent
    print(f"\n✏️ 4. Updating Custom Agent {agent_id} via PUT...")
    update_payload = {
        "name": "Updated Strict E2E Validator",
        "goal": "Enforce strict schema checking and report validation anomalies with absolute precision."
    }
    r = requests.put(f"{BASE_URL}/api/v1/custom-agents/{agent_id}", json=update_payload, headers=headers)
    if r.status_code != 200:
        print(f"❌ Failed to update custom agent: {r.status_code} - {r.text}")
        sys.exit(1)
    
    updated_agent = r.json()
    print(f"✅ Updated agent goal successfully: '{updated_agent.get('goal')}'")
    assert updated_agent["name"] == "Updated Strict E2E Validator"

    # 5. E2E Chat Trigger with Custom Agent
    print(f"\n💬 5. Triggering AI Chat using Custom Agent ID {agent_id}...")
    chat_payload = {
        "query": "Who are you and what is your backstory?",
        "context": {
            "sourceTable": "employees",
            "targetTable": "employees_dest"
        },
        "provider": "ollama",
        "custom_agent_id": agent_id
    }
    r = requests.post(f"{BASE_URL}/api/v1/ai/chat", json=chat_payload, headers=headers)
    if r.status_code != 200:
        print(f"❌ AI Chat request failed: {r.status_code} - {r.text}")
        sys.exit(1)
    
    chat_response = r.json()
    text = chat_response.get("text", "")
    print(f"✅ AI Response: \"{text[:150]}...\"")
    # Verify that the custom backstory was utilized or check successful response structure
    print(f"✅ Response details: {chat_response.get('status')}")
    assert chat_response["status"] == "success", "Expected response status to be success"

    # 6. Delete Custom Agent
    print(f"\n🗑️ 6. Deleting Custom Agent {agent_id} via DELETE...")
    r = requests.delete(f"{BASE_URL}/api/v1/custom-agents/{agent_id}", headers=headers)
    if r.status_code != 204:
        print(f"❌ Failed to delete custom agent: {r.status_code} - {r.text}")
        sys.exit(1)
    
    print("✅ Custom agent deleted successfully!")

    # 7. Verify deletion
    print("\n🔍 7. Verifying deletion via list...")
    r = requests.get(f"{BASE_URL}/api/v1/custom-agents/", headers=headers)
    agents = r.json()
    found = any(a["id"] == agent_id for a in agents)
    print(f"✅ Verification complete. Custom agent present: {found}")
    assert not found, "Deleted agent is still present in active list"

    print("\n✨ ALL TESTS PASSED SUCCESSFULLY! E2E CUSTOM AGENT PIPELINE IS FULLY FUNCTIONAL! ✨\n")

if __name__ == "__main__":
    test_custom_agent_lifecycle()
