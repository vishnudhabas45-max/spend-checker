
import os
from datetime import datetime, timedelta, timezone
from jose import jwt

# Local development fallback. Set PIGEON? No — use SPEND_CHECKER_SECRET_KEY
# as an environment variable when deploying.
SECRET_KEY = os.getenv(
    "SPEND_CHECKER_SECRET_KEY",
    "spend-checker-local-development-only-secret"
)

ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 30


def create_access_token(data: dict):
    to_encode = data.copy()

    expire = datetime.now(timezone.utc) + timedelta(
        minutes=ACCESS_TOKEN_EXPIRE_MINUTES
    )

    to_encode.update({"exp": expire})

    return jwt.encode(
        to_encode,
        SECRET_KEY,
        algorithm=ALGORITHM
    )


def verify_access_token(token: str):
    try:
        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM]
        )
        return payload
    except Exception:
        return None
