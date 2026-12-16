from pydantic import BaseModel, Field, field_validator, EmailStr
from typing import Optional
from core.phone import canonicalize_phone


class PhoneVerification(BaseModel):
    phone_number: str = Field(..., min_length=10, max_length=20)
    otp: int = Field(..., description="OTP code for verification")

    @field_validator('phone_number')
    @classmethod
    def validate_phone_digits(cls, v: str) -> str:
        # Canonical 10-digit form; raises ValueError (HTTP 422) for anything else
        return canonicalize_phone(v)


class BasicInfo(BaseModel):
    name: str = Field(..., min_length=1)
    age: int = Field(..., ge=0, le=120)
    email: EmailStr
    nid: Optional[str] = None


class MedicalIdUpdate(BaseModel):
    blood_group: str | None = Field(max_length=20)
    allergies: str | None = Field(max_length=500)
    conditions: str | None = Field(max_length=500)
