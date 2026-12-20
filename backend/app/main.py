from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from api import application_documents, sms, sos, dispatcher, user, guardians, health, dashboard, metrics, staff_auth, organizations, organization_incidents, abilities_dashboard, volunteers, directions
from ws import incidents, guardians as guardian_ws, organizations as organization_ws
from core.config import settings
from core.init_db import init_database
import os

# Import middleware
from middleware import (
    RequestIDMiddleware,
    TimingMiddleware,
    LoggingMiddleware,
    RateLimiterMiddleware,
    ErrorHandlerMiddleware,
    AuthWrapperMiddleware,
    APIVersioningMiddleware,
    RequestValidationMiddleware,
    CompressionMiddleware,
    APIMetricsMiddleware
)

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize database tables on startup"""
    print("[*] Starting Bachao Backend...")
    print("[*] Initializing database...")
    init_database()
    print("[OK] Database ready!")
    print("[*] Middleware enabled:")
    print("   - Request ID tracking")
    print("   - Performance timing")
    print("   - Request logging")
    print("   - Rate limiting (60/min, 1000/hour; SMS gateway route 600/min, 10000/hour)")
    print("   - Error handling")
    print("   - API versioning (v1)")
    print("   - Request validation & security")
    print("   - Response compression (gzip)")
    print("   - API metrics collection")

    # Create uploads directories
    os.makedirs("uploads/user_photos", exist_ok=True)
    os.makedirs("uploads/citizenship", exist_ok=True)
    os.makedirs("uploads/certificates", exist_ok=True)
    print("[OK] Upload directories created!")
    yield


app = FastAPI(
    title="Bachao Emergency Backend",
    version="1.0",
    lifespan=lifespan,
    description="Emergency response system with SMS ingress, guardian dispatch, and real-time coordination"
)

# Register middleware in reverse order (last added executes first)
# Error handler should catch errors from all other middleware
# Error detail in responses is controlled by its own flag, never by debug mode.
app.add_middleware(ErrorHandlerMiddleware, debug=settings.EXPOSE_ERROR_DETAILS)

# CORS middleware - only the origins in ALLOWED_ORIGINS (plus local dev origins while debug is on).
# Never use a wildcard or a catch-all regex together with credentials.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
)

# Response compression (gzip)
app.add_middleware(CompressionMiddleware, minimum_size=1024, compression_level=6)

# Request validation and security
app.add_middleware(RequestValidationMiddleware, max_request_size=10 * 1024 * 1024)

# API versioning
app.add_middleware(
    APIVersioningMiddleware,
    default_version="1",
    supported_versions={"1"},
    deprecated_versions=set()
)

# API metrics collection
app.add_middleware(APIMetricsMiddleware)

# Rate limiting to protect against abuse
app.add_middleware(RateLimiterMiddleware, requests_per_minute=60, requests_per_hour=1000)

# Logging middleware
app.add_middleware(LoggingMiddleware)

# Timing middleware
app.add_middleware(TimingMiddleware, slow_request_threshold=1.0)

# Request ID middleware (executes first to generate ID for all other middleware)
app.add_middleware(RequestIDMiddleware)

# Optional: Auth wrapper middleware (disabled by default)
# Uncomment to enable global authentication enforcement
# app.add_middleware(AuthWrapperMiddleware, enabled=True)

# API Routes
app.include_router(health.router, prefix=settings.API_PREFIX, tags=["Health"])
app.include_router(directions.router, prefix=settings.API_PREFIX, tags=["Directions"])
app.include_router(user.router, prefix=settings.API_PREFIX + "/users", tags=["Users"])
app.include_router(guardians.router, prefix=settings.API_PREFIX + "/guardians", tags=["Guardians"])
app.include_router(organizations.router, prefix=settings.API_PREFIX + "/organizations", tags=["Organizations"])
app.include_router(volunteers.router, prefix=settings.API_PREFIX + "/volunteers", tags=["Volunteers"])
app.include_router(application_documents.router, prefix=settings.API_PREFIX + "/application-documents", tags=["Application documents"])
app.include_router(organization_incidents.router, prefix=settings.API_PREFIX + "/organizations", tags=["Organization incidents"])
app.include_router(sms.router, prefix=settings.API_PREFIX + "/sms", tags=["SMS"])
app.include_router(sos.router, prefix=settings.API_PREFIX + "/sos", tags=["SOS"])
app.include_router(dispatcher.router, prefix=settings.API_PREFIX + "/dispatch", tags=["Dispatcher"])
app.include_router(dashboard.router, prefix=settings.API_PREFIX, tags=["Dashboard"])
app.include_router(abilities_dashboard.router, prefix=settings.API_PREFIX, tags=["Dashboard abilities"])
app.include_router(staff_auth.router, prefix=settings.API_PREFIX, tags=["Staff sign-in"])
app.include_router(metrics.router, prefix=settings.API_PREFIX, tags=["Metrics"])

# WebSocket Routes
app.include_router(incidents.router, prefix="/ws", tags=["WebSocket - Incidents"])
app.include_router(guardian_ws.router, prefix="/ws", tags=["WebSocket - Guardians"])
app.include_router(organization_ws.router, prefix="/ws", tags=["WebSocket - Organizations"])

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