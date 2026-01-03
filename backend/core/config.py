from pydantic_settings import BaseSettings
from typing import List


class Settings(BaseSettings):
    API_PREFIX: str = "/api"
    debug: bool = False
    ALLOWED_ORIGINS: str = "http://localhost:3000"
    API_KEY: str = "abcdefgh"
    DATABASE_URL: str = ""

    @property
    def allowed_origins_list(self) -> List[str]:
        return self.ALLOWED_ORIGINS.split(",") if self.ALLOWED_ORIGINS else []

    model_config = {
        "env_file": ".env",
        "env_file_encoding": "utf-8",
        "case_sensitive": False,
        "extra": "ignore"
    }


settings = Settings()