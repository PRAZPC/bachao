from pydantic import BaseModel

class SOSRequest(BaseModel):
    type: str
    lat: float
    lng: float
    device_id: str
