"""Uvicorn entry point for an isolated Bachao development session."""
import os
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
DATA = ROOT / ".bachao-dev" / "data"

# The startup process and Uvicorn's reload workers must pass the same guard
# before any Bachao imports can create upload directories or initialize tables.
if (Path.cwd() != DATA or DATA.resolve() != DATA or
        os.environ.get("DATABASE_URL") != "sqlite:///./bachao.db" or
        os.environ.get("BACHAO_DEV_OTP") != "1" or
        not os.environ.get("BACHAO_DEV_INSTANCE")):
    raise RuntimeError("Start the isolated backend through scripts/dev.py.")

sys.path[:0] = [str(BACKEND), str(ROOT / "packages")]

if __name__ == "__main__":
    import uvicorn

    uvicorn.run("dev_backend:app", host="127.0.0.1", port=8000, reload=True,
                reload_dirs=[str(BACKEND), str(ROOT / "packages")], access_log=False, log_level="warning")
elif __name__ == "dev_backend":
    from core.config import settings
    from core.database import engine

    if (engine.url.get_backend_name() != "sqlite" or not engine.url.database or
            Path(engine.url.database).resolve() != DATA / "bachao.db" or
            settings.API_PREFIX != "/api"):
        raise RuntimeError("The backend did not resolve the dedicated local SQLite database and API prefix.")

    from app.main import app

    @app.middleware("http")
    async def identify_instance(request, call_next):
        response = await call_next(request)
        if request.url.path == "/api/health" and response.status_code == 200:
            response.headers["X-Bachao-Dev-Instance"] = os.environ["BACHAO_DEV_INSTANCE"]
        return response
