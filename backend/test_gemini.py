import asyncio
import os
from dotenv import load_dotenv
from openai import AsyncOpenAI

load_dotenv("../.env")

async def main():
    api_key = os.getenv("GEMINI_API_KEY")
    model = os.getenv("MODEL", "gemini-3.1-flash-lite")

    if not api_key:
        raise ValueError("GEMINI_API_KEY is missing from the root .env file.")

    client = AsyncOpenAI(
        api_key=api_key,
        base_url="https://generativelanguage.googleapis.com/v1beta/openai/",
    )

    response = await client.chat.completions.create(
        model=model,
        messages=[
            {"role": "user", "content": "Introduce yourself in one short sentence."}
        ],
        max_tokens=60,
    )

    print("Model:", model)
    print("Gemini response:", response.choices[0].message.content)

    await client.close()

asyncio.run(main())
