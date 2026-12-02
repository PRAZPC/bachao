from pydantic import BaseModel, Field

class SOSRequest(BaseModel):
    type: str
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    device_id: str
