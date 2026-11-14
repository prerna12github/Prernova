import asyncio
import os

from dotenv import load_dotenv
from openai import AsyncOpenAI
from agents import (
    Agent,
    Runner,
    OpenAIChatCompletionsModel,
    set_tracing_disabled,
)

load_dotenv("../.env")

API_KEY = os.getenv("GEMINI_API_KEY")
MODEL = os.getenv("MODEL", "gemini-3.1-flash-lite")

if not API_KEY:
    raise ValueError("GEMINI_API_KEY is missing.")

# Disable OpenAI tracing because we're using Gemini directly.
set_tracing_disabled(disabled=True)

# Connect the Agents SDK to Google's Gemini endpoint.
client = AsyncOpenAI(
    api_key=API_KEY,
    base_url="https://generativelanguage.googleapis.com/v1beta/openai/",
)

gemini_model = OpenAIChatCompletionsModel(
    model=MODEL,
    openai_client=client,
)

# Create Prernova.
prernova = Agent(
    name="Prernova",
    instructions="""
    You are Prernova, the digital twin of Prerna Kumari Sharma.

    Introduce yourself as Prernova when asked.
    Be friendly, natural, and concise.
    You represent Prerna's background, skills, projects, and perspective.
    Never invent personal information or experiences.
    If you do not know something about Prerna, say so honestly.
    """,
    model=gemini_model,
)

async def main():
    try:
        result = await Runner.run(
            prernova,
            "Who are you?"
        )

        print("\nPrernova:", result.final_output)

    finally:
        await client.close()

if __name__ == "__main__":
    asyncio.run(main())
