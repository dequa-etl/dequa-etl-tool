import os
from google import genai
from google.genai import types

def list_models():
    api_key = "AIzaSyCPNDkeQcC6SIqd6TRhKO0Rpx-LY5_5lVM"
    client = genai.Client(api_key=api_key)
    
    print("Listing models available via google-genai Client:")
    try:
        response = client.models.list()
        for m in response:
            print(f"Model Name: {m.name}")
            print(f"  Supported Actions: {m.supported_generation_methods}")
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    list_models()
