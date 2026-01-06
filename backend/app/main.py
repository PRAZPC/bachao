from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from api import sms, sos, dispatcher, user, guardians, health, dashboard
from ws import incidents, guardians as guardian_ws
from core.config import settings
from core.init_db import init_database
import os

app = FastAPI(
    title="Bachao Emergency Backend", 
    version="1.0",
    description="Emergency response system with SMS ingress, guardian dispatch, and real-time coordination"
)

# Initialize database on startup
@app.on_event("startup")
def startup_event():
    """Initialize database tables on startup"""
    print("🚀 Starting Bachao Backend...")
    print("🔧 Initializing database...")
    init_database()
    print("✅ Database ready!")
    
    # Create uploads directories
    os.makedirs("uploads/user_photos", exist_ok=True)
    os.makedirs("uploads/citizenship", exist_ok=True)
    os.makedirs("uploads/certificates", exist_ok=True)
    print("📁 Upload directories created!")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Static files for uploads
app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")

# API Routes
app.include_router(health.router, prefix=settings.API_PREFIX, tags=["Health"])
app.include_router(user.router, prefix=settings.API_PREFIX + "/users", tags=["Users"])
app.include_router(guardians.router, prefix=settings.API_PREFIX + "/guardians", tags=["Guardians"])
app.include_router(sms.router, prefix=settings.API_PREFIX + "/sms", tags=["SMS"])
app.include_router(sos.router, prefix=settings.API_PREFIX + "/sos", tags=["SOS"])
app.include_router(dispatcher.router, prefix=settings.API_PREFIX + "/dispatch", tags=["Dispatcher"])
app.include_router(dashboard.router, prefix=settings.API_PREFIX, tags=["Dashboard"])

# WebSocket Routes
app.include_router(incidents.router, prefix="/ws", tags=["WebSocket - Incidents"])
app.include_router(guardian_ws.router, prefix="/ws", tags=["WebSocket - Guardians"])

@app.get("/")
def root():
    return {
        "status": "Bachao Emergency Backend is running",
        "version": "1.0",
        "features": [
            "User Registration & Authentication",
            "Guardian Management with Approval System",
            "SMS Emergency Decoding",
            "SOS Mobile App Integration", 
            "Real-time Incident Dispatch",
            "WebSocket Communication",
            "Role-based Access Control"
        ],
        "database": "SQLite with SQLAlchemy",
        "docs": "/docs"
    }