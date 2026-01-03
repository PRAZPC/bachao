from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from backend.api import sms, sos, dispatcher
from backend.ws import incidents
from backend.core.config import settings
from backend.ws import guardians

app = FastAPI(title="Bachao Backend", version="0.1")


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(sms.router, prefix=settings.API_PREFIX)
app.include_router(sos.router, prefix=settings.API_PREFIX)
app.include_router(dispatcher.router, prefix=settings.API_PREFIX)


app.include_router(incidents.router, prefix="/ws", tags=["WebSocket"])
app.include_router(guardians.router, prefix="/ws", tags=["WebSocket"])
@app.get("/")
def root():
    return {"status": "Bachao backend running"}