from fastapi import APIRouter, Depends
from backend.core.security import verify_api_key
from backend.services.dispatcher import INCIDENTS

router = APIRouter()

@router.get("/incidents")
def list_incidents(
    auth=Depends(verify_api_key)
):

    return INCIDENTS
