from typing import Optional
from pydantic import BaseModel, Field

class SOSRequest(BaseModel):
    type: str
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    device_id: str
    # Optional location quality from the app (older app versions omit them)
    accuracy_m: Optional[float] = Field(default=None, ge=0, le=100000)
    age_s: Optional[float] = Field(default=None, ge=0, le=2592000)
