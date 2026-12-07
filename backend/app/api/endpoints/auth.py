from fastapi import APIRouter, Depends, HTTPException, status, Request, BackgroundTasks
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import func, text
from sqlalchemy.orm import Session, joinedload
from app.core.auth import create_access_token, get_current_user
from app.core.rate_limit import login_rate_limiter, reset_rate_limiter
from app.repositories import user_repository
from app.core.security import verify_password, create_password_reset_token, verify_password_reset_token, get_password_hash
from datetime import timedelta
from app.core.config import settings
from app.db.session import get_db
from app.schemas.auth_schema import LoginRequest, Token, PasswordResetRequest, PasswordResetComplete, PasswordResetVerify, PasswordResetResponse
from app.schemas.user_schema import UserResponse
from app.db.models.user import User
from app.services.email_service import email_service
from app.services import email_templates
import logging
from jose import jwt, JWTError, ExpiredSignatureError
from urllib.parse import urlencode
from fastapi.responses import RedirectResponse

router = APIRouter()

logging.basicConfig(level=logging.INFO)

MOODLE_SECRET_KEY = settings.MOODLE_SECRET_KEY
MOODLE_ISSUER = settings.MOODLE_ISSUER
FRONTEND_URL = settings.FRONTEND_URL

@router.get("/me", response_model=UserResponse)
def get_current_user_info(current_user = Depends(get_current_user)):
    """
    Get information about the currently logged in user.
    This endpoint can be used to:
    1. Validate if the current session is still valid
    2. Get fresh user data
    3. Check token expiration
    """
    return current_user

@router.post("/login", response_model=Token)
def login(request: Request, login_data: LoginRequest, db: Session = Depends(get_db)):
    """
    Login with JSON body for API clients
    """
    norm_email = (login_data.email or "").strip().lower()
    login_rate_limiter.check(request, "login", norm_email)
    # Authenticate user with department information loaded
    user = db.query(User).filter(func.lower(User.email) == norm_email).options(
        joinedload(User.role),
        joinedload(User.department)
    ).first()
    
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    if not verify_password(login_data.password, user.password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    # Check if user is active
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Your account has been deactivated. Please contact an administrator.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    # Create access token
    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": user.email, "role": user.role.name},
        expires_delta=access_token_expires
    )
    
    # Format department information (kept as list for frontend compatibility)
    departments = []
    if user.department:
        departments.append({
            "id": user.department.id,
            "name": user.department.name
        })
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "email": user.email,
            "name": user.name,
            "role": user.role.name,
            "department_id": user.department_id,
            "team_id": user.team_id,
            "is_initial_agent": bool(getattr(user, "is_initial_agent", False)),
            "user_departments": departments,
            "user_categories": []
        }
    }

@router.post("/login/form", response_model=Token)
def login_form(request: Request, form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    """
    Login with form data for Swagger UI
    Use username field for email
    """
    norm_email = (form_data.username or "").strip().lower()
    login_rate_limiter.check(request, "login_form", norm_email)
    # Authenticate user with department information loaded
    user = db.query(User).filter(func.lower(User.email) == norm_email).options(
        joinedload(User.role),
        joinedload(User.department)
    ).first()
    
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    if not verify_password(form_data.password, user.password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    # Check if user is active
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Your account has been deactivated. Please contact an administrator.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    # Create access token
    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": user.email, "role": user.role.name},
        expires_delta=access_token_expires
    )
    
    # Format department information
    departments = []
    if user.department:
        departments.append({
            "id": user.department.id,
            "name": user.department.name
        })
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "email": user.email,
            "name": user.name,
            "role": user.role.name,
            "department_id": user.department_id,
            "team_id": user.team_id,
            "is_initial_agent": bool(getattr(user, "is_initial_agent", False)),
            "user_departments": departments
        }
    }

@router.get("/moodle/sso")
def moodle_sso(
    token: str,
    db: Session = Depends(get_db)
):
    """
    Handle SSO from Moodle. Disabled automatically when MOODLE_SECRET_KEY is unset or a mock placeholder.
    """
    if not MOODLE_SECRET_KEY or MOODLE_SECRET_KEY.startswith("mock_"):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Moodle SSO is disabled for Internal Ticksy",
        )
    try:
        # Verify and decode the JWT token from Moodle
        payload = jwt.decode(
            token,
            MOODLE_SECRET_KEY,
            algorithms=["HS256"],
            issuer=MOODLE_ISSUER
        )
        
        logging.info("Payload: %s", payload)
        
        # Extract user info from payload
        email = (payload.get("email") or "").strip().lower()
        name = payload.get("name")
        
        if not email:
            # Redirect to frontend with error
            params = {
                "error": "Invalid token: missing email",
                "status": "error"
            }
            redirect_url = f"{FRONTEND_URL}/login?{urlencode(params)}"
            return RedirectResponse(url=redirect_url)
            
        # Check if user exists with all related data loaded
        user = db.query(User).filter(func.lower(User.email) == email).options(
            joinedload(User.role),
            joinedload(User.department)
        ).first()
        
        if not user:
            # Redirect to frontend with user not found error
            params = {
                "error": "User not found",
                "status": "error",
                "email": email
            }
            redirect_url = f"{FRONTEND_URL}/login?{urlencode(params)}"
            return RedirectResponse(url=redirect_url)
        
        # Check if user is active
        if not user.is_active:
            # Redirect to frontend with inactive user error
            params = {
                "error": "Account deactivated",
                "status": "error",
                "email": email
            }
            redirect_url = f"{FRONTEND_URL}/login?{urlencode(params)}"
            return RedirectResponse(url=redirect_url)
        
        # Create access token with role information
        access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
        access_token = create_access_token(
            data={"sub": user.email, "role": user.role.name},
            expires_delta=access_token_expires
        )
        
        # Format department information
        departments = []
        if user.department:
            departments.append({
                "id": user.department.id,
                "name": user.department.name
            })
        
        # Format category information
        categories = []
        
        # Create auth response data
        auth_data = {
            "access_token": access_token,
            "token_type": "bearer",
            "user": {
                "id": user.id,
                "email": user.email,
                "name": user.name,
                "role": {
                    "id": user.role.id,
                    "name": user.role.name,
                    "description": user.role.description
                },
                "department_id": user.department_id,
                "team_id": user.team_id,
                "is_initial_agent": bool(getattr(user, "is_initial_agent", False)),
                "departments": departments,
                "categories": categories
            }
        }
        
        # Encode the auth data for URL
        encoded_auth = jwt.encode(auth_data, MOODLE_SECRET_KEY, algorithm="HS256")
        
        # Redirect to frontend with success data
        params = {
            "sso_data": encoded_auth,
            "status": "success",
            "redirect": "/dashboard"
        }
        redirect_url = f"{FRONTEND_URL}?{urlencode(params)}"
        return RedirectResponse(url=redirect_url)
        
    except JWTError:
        # Redirect to frontend with invalid token error
        params = {
            "error": "Invalid authentication token",
            "status": "error"
        }
        redirect_url = f"{FRONTEND_URL}/login?{urlencode(params)}"
        return RedirectResponse(url=redirect_url)

# Email auto-login endpoint
@router.get("/email-login")
def email_auto_login(
    request: Request,
    token: str,
    db: Session = Depends(get_db)
):
    """
    Handle auto-login from email links. Expects a JWT token containing user information.
    """
    login_rate_limiter.check(request, "email_login")
    try:
        # Verify and decode the JWT token
        payload = jwt.decode(
            token,
            settings.SECRET_KEY,
            algorithms=[settings.ALGORITHM]
        )
        
        # Verify token purpose so password-reset tokens cannot be reused for login
        if payload.get("sub") != "email_login":
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token type"
            )

        # Extract user info from payload
        email = (payload.get("email") or "").strip().lower()
        ticket_id = payload.get("ticket_id")
        
        if not email:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token data"
            )
        
        # Get user from database
        user = db.query(User).filter(func.lower(User.email) == email).options(
            joinedload(User.role),
            joinedload(User.department)
        ).first()
        
        if not user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="User not found"
            )
        
        # Check if user is active
        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Your account has been deactivated. Please contact an administrator.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        
        # Create access token
        access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
        access_token = create_access_token(
            data={"sub": user.email, "role": user.role.name},
            expires_delta=access_token_expires
        )
        
        # Format department information
        departments = []
        if user.department:
            departments.append({
                "id": user.department.id,
                "name": user.department.name
            })
        
        # Format category information
        categories = []
        
        # Create auth data for frontend
        auth_data = {
            "access_token": access_token,
            "token_type": "bearer",
            "user": {
                "id": user.id,
                "email": user.email,
                "name": user.name,
                "role": {
                    "id": user.role.id,
                    "name": user.role.name,
                    "description": user.role.description
                },
                "department_id": user.department_id,
                "team_id": user.team_id,
                "is_initial_agent": bool(getattr(user, "is_initial_agent", False)),
                "departments": departments,
                "categories": categories
            },
            # Include ticket_id in the auth data if available
            "ticket_id": ticket_id
        }
        
        # Encode the auth data for URL
        encoded_auth = jwt.encode(auth_data, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
        
        # Redirect to frontend with encoded auth data and ticket ID if available
        params = {
            "sso_data": encoded_auth
        }
        
        if ticket_id:
            params["ticket_redirect"] = str(ticket_id)
            params["redirect"] = f"/tickets/{ticket_id}"
        else:
            params["redirect"] = "/dashboard"

        redirect_url = f"{settings.FRONTEND_URL}?{urlencode(params)}"
        return RedirectResponse(url=redirect_url)
        
    except ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token has expired"
        )
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token"
        )

@router.post("/password-reset/request", response_model=PasswordResetResponse)
def request_password_reset(
    request: Request,
    request_data: PasswordResetRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db)
):
    """
    Request a password reset. Sends an email with a reset link if the email exists.
    Always returns success to prevent email enumeration.
    """
    reset_rate_limiter.check(request, "pwd_reset_req", request_data.email_address)
    user = user_repository.get_user_by_email(db, request_data.email_address)
    if user and user.is_active:
        token = create_password_reset_token(user.email)
        reset_url = f"{settings.FRONTEND_URL}/reset-password?token={token}"
        subject = "Password Reset Request"
        body = email_templates.get_password_reset_template(user.name, reset_url)
        background_tasks.add_task(
            email_service.send_email,
            recipients=[user.email],
            subject=subject,
            body=body
        )

    return {"message": "If the email exists in our system, you will receive a password reset link"}

@router.post("/password-reset/verify", response_model=PasswordResetResponse)
def verify_reset_token(request: Request, token_data: PasswordResetVerify, db: Session = Depends(get_db)):
    """
    Verify if a password reset token is valid and not yet consumed.
    """
    reset_rate_limiter.check(request, "pwd_reset_verify")
    try:
        claims = verify_password_reset_token(token_data.token, return_claims=True)
        jti = claims.get("jti")
        if jti:
            used = db.execute(
                text("SELECT 1 FROM used_password_reset_tokens WHERE jti = :jti"),
                {"jti": jti},
            ).first()
            if used:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Reset token has already been used"
                )
        return {"message": "Token is valid"}
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired reset token"
        )

@router.post("/password-reset/complete", response_model=PasswordResetResponse)
def complete_password_reset(
    request: Request,
    reset_data: PasswordResetComplete,
    db: Session = Depends(get_db)
):
    """
    Complete the password reset process by setting a new password (strictly single-use token).
    """
    reset_rate_limiter.check(request, "pwd_reset_complete")
    try:
        claims = verify_password_reset_token(reset_data.token, return_claims=True)
        email = claims.get("email")
        jti = claims.get("jti")
        if jti:
            inserted = db.execute(
                text("""
                    INSERT INTO used_password_reset_tokens (jti)
                    VALUES (:jti)
                    ON CONFLICT (jti) DO NOTHING
                    RETURNING jti
                """),
                {"jti": jti},
            ).first()
            if not inserted:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Reset token has already been used"
                )

        user = user_repository.get_user_by_email(db, email)
        if not user or not user.is_active:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User not found"
            )

        user.password = get_password_hash(reset_data.new_password)
        db.commit()

        return {"message": "Password has been reset successfully"}
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired reset token"
        )