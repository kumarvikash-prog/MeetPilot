from dotenv import load_dotenv
from langchain_google_genai import ChatGoogleGenerativeAI
from pydantic import BaseModel

load_dotenv()


class SmokeOutput(BaseModel):
    summary: str
    action_count: int


if __name__ == "__main__":
    llm = ChatGoogleGenerativeAI(model="gemini-3.6-flash", max_retries=2, timeout=20)
    result = llm.with_structured_output(SmokeOutput).invoke(
        "Meeting note: Priya will update the docs. Return a 1-sentence summary and action_count=1."
    )
    print(type(result).__name__, result.model_dump())
