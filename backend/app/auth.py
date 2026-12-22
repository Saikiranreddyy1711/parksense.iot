from __future__ import annotations

import hmac
import secrets
from typing import Dict, Literal, Optional

from pydantic import BaseModel

Role = Literal["admin", "user"]


class UserAccount(BaseModel):
    username: str
    display_name: str
    role: Role
    email: str


class LoginRequest(BaseModel):
    username: str
    password: str


class LoginResponse(BaseModel):
    token: str
    user: UserAccount


_DEMO_USERS: Dict[str, tuple[str, UserAccount]] = {
    "admin": (
        "admin123",
        UserAccount(
            username="admin",
            display_name="Alex Rivera",
            role="admin",
            email="admin@parkgrid.iot",
        ),
    ),
    "user": (
        "user123",
        UserAccount(
            username="user",
            display_name="Samira Patel",
            role="user",
            email="driver@parkgrid.iot",
        ),
    ),
}


class AuthManager:
    """Simple in-memory session token manager for Admin and Driver (User) logins."""

    def __init__(self) -> None:
        self._sessions: Dict[str, UserAccount] = {}

    def login(self, username: str, password: str) -> Optional[LoginResponse]:
        key = username.strip().lower()
        record = _DEMO_USERS.get(key)
        if not record:
            return None
        expected_pw, account = record
        if not hmac.compare_digest(password, expected_pw):
            return None
        token = secrets.token_urlsafe(24)
        self._sessions[token] = account
        return LoginResponse(token=token, user=account)

    def logout(self, token: Optional[str]) -> None:
        if token:
            self._sessions.pop(token, None)

    def get_user(self, token: Optional[str]) -> Optional[UserAccount]:
        if not token:
            return None
        return self._sessions.get(token)
