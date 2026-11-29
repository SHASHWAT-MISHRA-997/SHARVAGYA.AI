"""
SHARVAGYA.AI — Auth Schemas
"""

from pydantic import BaseModel, EmailStr, Field, field_validator
import re
from typing import Optional
from uuid import UUID
from datetime import datetime


class UserRegister(BaseModel):
    email: EmailStr
    username: str = Field(..., min_length=3, max_length=40, pattern=r"^[A-Za-z0-9._-]+$")
    password: str = Field(..., min_length=8, max_length=128)
    full_name: Optional[str] = Field(None, max_length=255)
    org_name: str = Field(..., min_length=1, max_length=255)

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return str(value or "").strip().lower()

    @field_validator("username", "org_name", mode="before")
    @classmethod
    def strip_required_text(cls, value: str) -> str:
        return str(value or "").strip()

    @field_validator("full_name", mode="before")
    @classmethod
    def strip_optional_text(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        stripped = str(value).strip()
        return stripped or None

    @field_validator("password")
    @classmethod
    def validate_password_strength(cls, value: str) -> str:
        if not (re.search(r"[A-Za-z]", value) and re.search(r"\d", value)):
            raise ValueError("Password must include at least one letter and one number")
        return value


class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return str(value or "").strip().lower()


class ForgotPasswordRequest(BaseModel):
    email: EmailStr

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        return str(value or "").strip().lower()


class ResetPasswordRequest(BaseModel):
    token: str = Field(..., min_length=16, max_length=4096)
    new_password: str = Field(..., min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def validate_password_strength(cls, value: str) -> str:
        if not (re.search(r"[A-Za-z]", value) and re.search(r"\d", value)):
            raise ValueError("Password must include at least one letter and one number")
        return value


class GoogleSignInRequest(BaseModel):
    credential: str = Field(..., min_length=16, max_length=8192)


class MessageResponse(BaseModel):
    message: str
    inbox_url: Optional[str] = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: "UserResponse"
    organization: "OrgResponse"


class UserResponse(BaseModel):
    id: UUID
    email: str
    username: str
    full_name: Optional[str]
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


class OrgResponse(BaseModel):
    id: UUID
    name: str
    slug: str
    is_active: bool
    risk_threshold_low: str
    risk_threshold_medium: str
    risk_threshold_high: str
    risk_threshold_critical: str
    webhook_url: Optional[str]
    webhook_enabled: bool
    created_at: datetime

    class Config:
        from_attributes = True


class UserWithOrg(BaseModel):
    user: UserResponse
    organization: OrgResponse
    role: str
