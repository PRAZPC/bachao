from typing import Optional
from pydantic import BaseModel, Field
from model.database_models import IncidentType

class SOSRequest(BaseModel):
    type: str
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    device_id: str
    # Optional location quality from the app (older app versions omit them)
    accuracy_m: Optional[float] = Field(default=None, ge=0, le=100000)
    age_s: Optional[float] = Field(default=None, ge=0, le=2592000)
    # Made once per press by the app and sent again on a retry, so a retried SOS is stored once
    request_id: Optional[str] = Field(default=None, min_length=8, max_length=50, pattern=r"^[A-Za-z0-9-]+$")
    # Optional: the more exact kind the person picked, as type id, a dot and kind id, for example medical.cardiac_arrest. Older apps omit it.
    sub_type: Optional[str] = Field(default=None, max_length=40, pattern=r"^[a-z0-9_]+(\.[a-z0-9_]+)?$")

    description: Optional[str] = Field(default=None, max_length=500)


class DispatchPreviewRequest(BaseModel):
    type: IncidentType
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
