from pydantic import BaseModel, Field, field_validator, EmailStr
from typing import Optional


class PhoneVerification(BaseModel):
    phone_number: str = Field(..., min_length=10, max_length=15)
    otp: int = Field(..., description="OTP code for verification")
    
    @field_validator('phone_number')
    @classmethod
    def validate_phone_number(cls, v: str) -> str:
        # Allow phone numbers with or without '+' prefix
        # Remove '+' for validation if present
        phone_to_check = v.replace('+', '').replace('-', '').replace(' ', '')
        
        if not phone_to_check.isdigit():
            raise ValueError('Phone number must contain only digits (and optionally + prefix)')
        
        if len(phone_to_check) < 10:
            raise ValueError('Phone number must be at least 10 digits')
            
        return v


class BasicInfo(BaseModel):
    name: str = Field(..., min_length=1)
    age: int = Field(..., ge=0, le=120)
    email: EmailStr
    nid: Optional[str] = None