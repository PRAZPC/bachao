from pydantic import BaseModel, Field

class SMSPayload(BaseModel):
    sender: str | None = Field(default=None, max_length=32)
    body: str = Field(max_length=1000)
