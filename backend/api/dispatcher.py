from fastapi import APIRouter
from services.dispatcher import INCIDENTS

router = APIRouter()

@router.get("/incidents")
def list_incidents():

    return INCIDENTS
