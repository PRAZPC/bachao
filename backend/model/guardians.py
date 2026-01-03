from pydantic import BaseModel

class Guardian(BaseModel):
    id: str
    name: str
    tier: int
    lat: float
    lng: float
    available: bool = True
