from pydantic import BaseModel

class SMSPayload(BaseModel):
    sender: str | None = None
    body: str
