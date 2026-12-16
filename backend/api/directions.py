"""Read-only driving directions for the service directory."""

from fastapi import APIRouter
from pydantic import BaseModel, Field

from services.routing import road_route


router = APIRouter()


class RoutePoint(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


class RouteRequest(BaseModel):
    origin: RoutePoint
    destination: RoutePoint


@router.post("/directions")
def preview_directions(request: RouteRequest):
    return {"route": road_route(
        request.origin.latitude,
        request.origin.longitude,
        request.destination.latitude,
        request.destination.longitude,
    )}
