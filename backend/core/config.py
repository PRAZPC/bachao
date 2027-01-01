from pydantic import AnyHttpUrl, field_validator
from pydantic_settings import BaseSettings
from typing import List


# Browser origins that are always allowed while debug is on (local development only).
DEV_ORIGINS = [
    "http://localhost:8081",
    "http://127.0.0.1:8081",
    "http://localhost:8000",
    "http://127.0.0.1:8000",
]


class Settings(BaseSettings):
    API_PREFIX: str = "/api"
    debug: bool = False
    # Updated CORS origins to include React Native/Expo development
    ALLOWED_ORIGINS: str = "http://localhost:3000,http://localhost:8081,http://localhost:19000,http://localhost:19006,exp://localhost:19000,exp://192.168.1.1:19000,exp://192.168.1.65:8081"
    DATABASE_URL: str = "sqlite:///./bachao.db"
    OSRM_ROUTE_URL: AnyHttpUrl = AnyHttpUrl("https://router.project-osrm.org/route/v1/driving")
    

    SECRET_KEY: str = "your-secret-key-change-in-production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440
    # Shared secret the SMS gateway sends in the X-SMS-Secret header (see core/sms_auth.py)
    SMS_INGRESS_SECRET: str = ""
    # Include exception type, message and traceback in 500 responses.
    # Keep False everywhere except short local debugging sessions; debug mode alone does not enable it.
    EXPOSE_ERROR_DETAILS: bool = False

    @field_validator("OSRM_ROUTE_URL")
    @classmethod
    def route_url_without_credentials_or_query(cls, url: AnyHttpUrl) -> AnyHttpUrl:
        if any(part is not None for part in (url.username, url.password, url.query, url.fragment)):
            raise ValueError("Set the OSRM route endpoint without credentials, a query string or a fragment.")
        return url

    @property
    def allowed_origins_list(self) -> List[str]:
        # Whitespace trimmed; empty entries and the wildcard are dropped
        # (a wildcard must never be combined with credentials).
        items = [o.strip().rstrip("/") for o in (self.ALLOWED_ORIGINS or "").split(",")]
        return [o for o in items if o and o != "*"]

    @property
    def cors_origins(self) -> List[str]:
        origins = list(self.allowed_origins_list)
        if self.debug:
            for dev in DEV_ORIGINS:
                if dev not in origins:
                    origins.append(dev)
        return origins

    model_config = {
        "env_file": ".env",
        "env_file_encoding": "utf-8",
        "case_sensitive": False,
        "extra": "ignore"
    }


settings = Settings()