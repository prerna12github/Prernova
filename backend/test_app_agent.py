import asyncio

from app.agent import get_response


async def main():
    questions = [
        "Who are you?",
        "What are Prerna's technical skills?",
        "Tell me about her Agentic Literature Review Assistant.",
    ]

    for question in questions:
        print(f"\nVisitor: {question}")

        response = await get_response(question)

        print(f"Prernova: {response}")
        print("-" * 60)


if __name__ == "__main__":
    asyncio.run(main())
