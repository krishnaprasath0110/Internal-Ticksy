from datetime import datetime, timedelta, timezone
from typing import Optional, Annotated
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt, ExpiredSignatureError
from sqlalchemy.orm import Session
from app.core.config import settings
from app.db.session import get_db
from app.repositories import user_repository
from app.schemas.auth_schema import TokenData

oauth2_scheme = OAuth2PasswordBearer(tokenUrl=f"/api/auth/login")

credentials_exception = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="Could not validate credentials",
    headers={"WWW-Authenticate": "Bearer"},
)

expired_exception = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="Token has expired",
    headers={"WWW-Authenticate": "Bearer"},
)

def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.now(timezone.utc) + expires_delta
    else:
        expire = datetime.now(timezone.utc) + timedelta(minutes=15)
    to_encode.update({"exp": expire.timestamp()})
    encoded_jwt = jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
    return encoded_jwt

async def get_current_user(token: Annotated[str, Depends(oauth2_scheme)], db: Session = Depends(get_db)):
    try:
        # Decode token and validate signature
        payload = jwt.decode(
            token, 
            settings.SECRET_KEY, 
            algorithms=[settings.ALGORITHM],
            options={"verify_exp": True}  # JWT library will handle expiration check
        )
        
        email: str = payload.get("sub")
        if email is None:
            raise credentials_exception
            
        token_data = TokenData(email=email)
        
    except ExpiredSignatureError:
        raise expired_exception
    except JWTError:
        raise credentials_exception
        
    user = user_repository.get_user_by_email(email=token_data.email, db=db)
    if user is None or not user.is_active:
        raise credentials_exception

    return user

async def get_current_active_user(current_user = Depends(get_current_user)):
    if not current_user.is_active:
        raise HTTPException(status_code=400, detail="Inactive user")
    return current_user

ROLE_ADMIN = "admin"
ROLE_GM = "general-manager"
ROLE_DEPT_MANAGER = "department-manager"
ROLE_WATCHER = "watcher"
ROLE_AGENT = "agent"


def _role_name(user) -> str:
    if not user or not getattr(user, "role", None):
        return ""
    return (user.role.name or "").lower()


def is_admin(user) -> bool:
    return _role_name(user) == ROLE_ADMIN


def is_gm(user) -> bool:
    return _role_name(user) == ROLE_GM


def is_dept_manager(user) -> bool:
    return _role_name(user) == ROLE_DEPT_MANAGER


def is_watcher(user) -> bool:
    return _role_name(user) == ROLE_WATCHER


def is_global_viewer(user) -> bool:
    """Admin, General Manager, and Watcher have global visibility across all departments."""
    return _role_name(user) in (ROLE_ADMIN, ROLE_GM, ROLE_WATCHER)


def can_reassign_cross_dept(user) -> bool:
    """Only Admin and General Manager can reassign tickets across departments."""
    return _role_name(user) in (ROLE_ADMIN, ROLE_GM)


def is_admin_or_delegated(user) -> bool:
    """Strict Admin check (delegated admin removed in enterprise RBAC)."""
    return is_admin(user)


def require_admin(current_user=Depends(get_current_user)):
    """Strictly require Admin role."""
    if not is_admin(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator privileges required for this operation",
        )
    return current_user


def deny_watcher(current_user=Depends(get_current_user)):
    """Enforce read-only access for Watcher across every mutating route."""
    if is_watcher(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Watcher role has strictly read-only access",
        )
    return current_user


def require_roles(*allowed_roles: str):
    """Dependency factory enforcing backend RBAC roles."""
    allowed = {r.lower() for r in allowed_roles}

    def _checker(current_user=Depends(get_current_user)):
        if _role_name(current_user) not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to perform this operation",
            )
        return current_user

    return _checker


# Backwards-compatible aliases
get_primary_admin = require_admin
get_current_admin = require_admin


def get_current_agent(current_user=Depends(get_current_user)):
    if _role_name(current_user) not in (ROLE_AGENT, ROLE_ADMIN, ROLE_GM, ROLE_DEPT_MANAGER):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to perform this action",
        )
    return current_user

def authenticate_user(email: str, password: str, db: Session):
    user = user_repository.get_user_by_email(email=email, db=db)
    if not user:
        return False
    if not verify_password(password, user.password):
        return False
    return user
