from fastapi import FastAPI, File, UploadFile, Form, HTTPException

from pydantic import BaseModel, Field, field_validator, EmailStr
from typing import Optional
from core.phone import canonicalize_phone
import uuid





class PhoneVerification(BaseModel):
    phone_number: str = Field(..., min_length=10, max_length=20)
    otp : Optional[int]
    @field_validator('phone_number')
    @classmethod
    def validate_phone_digits(cls, v: str) -> str:
        # Canonical 10-digit form; raises ValueError (HTTP 422) for anything else
        return canonicalize_phone(v)


class BasicInfo(BaseModel):
    name: str = Field(..., min_length=1)
    age: int = Field(..., ge=0, le=120)
    email: EmailStr
    nid: Optional[int] = None




