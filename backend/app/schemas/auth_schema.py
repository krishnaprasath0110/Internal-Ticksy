from pydantic import BaseModel, EmailStr, Field

class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)

class Token(BaseModel):
    access_token: str
    token_type: str
    user: dict
    
class PasswordResetRequest(BaseModel):
    email_address: EmailStr

class PasswordResetVerify(BaseModel):
    token: str

class PasswordResetComplete(BaseModel):
    token: str
    new_password: str = Field(..., min_length=8, max_length=128)

class PasswordResetResponse(BaseModel):
    message: str

class TokenData(BaseModel):
    email: str | None = None
    role: str | None = None
