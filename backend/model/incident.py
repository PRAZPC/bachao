from pydantic import BaseModel
from datetime import datetime
from uuid import uuid4

class Incident(BaseModel):
    id: str = str(uuid4())
    type: str
    lat: float
    lng: float
    source: str
    sender: str | None = None
    sub_type: str | None = None  # kind key from the SMS code, for example medical.heart
    created_at: datetime = datetime.utcnow()
    status: str = "ACTIVE"
