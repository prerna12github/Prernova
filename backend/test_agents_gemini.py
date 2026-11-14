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

async def main():
    set_tracing_disabled(True)

    client = AsyncOpenAI(
        api_key=os.getenv("GEMINI_API_KEY"),
        base_url="https://generativelanguage.googleapis.com/v1beta/openai/",
    )

    model = OpenAIChatCompletionsModel(
        model=os.getenv("MODEL", "gemini-3.1-flash-lite"),
        openai_client=client,
    )

    agent = Agent(
        name="Prernova",
        instructions=(
            "You are Prernova, the digital twin of Prerna. "
            "For this test, introduce yourself in two short sentences."
        ),
        model=model,
    )

    result = await Runner.run(
        agent,
        "Who are you?",
    )

    print("Prernova:", result.final_output)

    await client.close()

asyncio.run(main())
