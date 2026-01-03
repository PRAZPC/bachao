from pydantic import BaseModel
from datetime import datetime

class DispatcherIncident(BaseModel):
    id: str
    type: str
    lat: float
    lng: float
    status: str
    created_at: datetime
    guardians_notified: int
    guardians_accepted: int
