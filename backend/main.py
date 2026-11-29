
import os

from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from sqlalchemy import func, case

import models
import schemas

from database import get_db
from auth import hash_password, verify_password
from security import create_access_token, verify_access_token


# ==============================
# APPLICATION
# ==============================

app = FastAPI(
    title="Spend Checker API",
    description="Personal Expense Management Application",
    version="1.0.0"
)


# ==============================
# CORS CONFIGURATION
# ==============================

allowed_origins = os.getenv(
    "FRONTEND_ORIGINS",
    "http://127.0.0.1:5500,http://localhost:5500"
).split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        origin.strip()
        for origin in allowed_origins
        if origin.strip()
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

bearer_scheme = HTTPBearer(auto_error=False)


# ==============================
# AUTHENTICATION
# ==============================

def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db)
):
    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="Authentication required"
        )

    payload = verify_access_token(credentials.credentials)

    if not payload or not payload.get("sub"):
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired token"
        )

    try:
        user_id = int(payload["sub"])
    except (ValueError, TypeError):
        raise HTTPException(
            status_code=401,
            detail="Invalid token"
        )

    user = db.query(models.User).filter(
        models.User.id == user_id
    ).first()

    if not user:
        raise HTTPException(
            status_code=401,
            detail="User not found"
        )

    return user


# ==============================
# HOME AND HEALTH
# ==============================

@app.get("/")
def home():
    return {
        "message": "Welcome to Spend Checker!",
        "status": "Running"
    }


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "database": "Connected"
    }


@app.get("/database-test")
def database_test(db: Session = Depends(get_db)):
    return {
        "message": "Database connected successfully!",
        "tables": [
            "users",
            "transactions",
            "budgets",
            "savings_goals"
        ]
    }


# ==============================
# USER REGISTRATION
# ==============================

@app.post("/register", response_model=schemas.UserResponse)
def register_user(
    user: schemas.UserCreate,
    db: Session = Depends(get_db)
):
    existing_user = db.query(models.User).filter(
        models.User.username == user.username
    ).first()

    if existing_user:
        raise HTTPException(
            status_code=400,
            detail="Username already registered"
        )

    # Keep the existing database email column populated for compatibility.
    # No real email address is collected or required from the user.
    internal_email = f"{user.username.lower()}@users.spendchecker.local"

    new_user = models.User(
        username=user.username,
        email=internal_email,
        hashed_password=hash_password(user.password)
    )

    db.add(new_user)

    try:
        db.commit()
        db.refresh(new_user)
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Could not create account"
        )

    return new_user


# ==============================
# USER LOGIN
# ==============================

@app.post("/login")
def login_user(
    user: schemas.UserLogin,
    db: Session = Depends(get_db)
):
    existing_user = db.query(models.User).filter(
        models.User.username == user.username
    ).first()

    if not existing_user or not verify_password(
        user.password,
        existing_user.hashed_password
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid username or password"
        )

    access_token = create_access_token(
        data={"sub": str(existing_user.id)}
    )

    return {
        "message": "Login successful!",
        "access_token": access_token,
        "token_type": "bearer"
    }


# ==============================
# USER PROFILE
# ==============================

@app.get("/users/me", response_model=schemas.UserResponse)
def get_my_profile(
    current_user: models.User = Depends(get_current_user)
):
    return current_user


# ==============================
# ADD TRANSACTION
# ==============================

@app.post(
    "/transactions",
    response_model=schemas.TransactionResponse
)
def add_transaction(
    transaction: schemas.TransactionCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    new_transaction = models.Transaction(
        title=transaction.title,
        amount=transaction.amount,
        transaction_type=transaction.transaction_type,
        category=transaction.category,
        date=transaction.date,
        description=transaction.description,
        user_id=current_user.id
    )

    db.add(new_transaction)
    db.commit()
    db.refresh(new_transaction)

    return new_transaction


# ==============================
# VIEW TRANSACTIONS
# ==============================

@app.get(
    "/transactions",
    response_model=list[schemas.TransactionResponse]
)
def get_transactions(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    transactions = db.query(models.Transaction).filter(
        models.Transaction.user_id == current_user.id
    ).order_by(
        models.Transaction.date.desc(),
        models.Transaction.id.desc()
    ).all()

    return transactions


# ==============================
# EDIT TRANSACTION
# ==============================

@app.put(
    "/transactions/{transaction_id}",
    response_model=schemas.TransactionResponse
)
def update_transaction(
    transaction_id: int,
    updated_data: schemas.TransactionUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    transaction = db.query(models.Transaction).filter(
        models.Transaction.id == transaction_id,
        models.Transaction.user_id == current_user.id
    ).first()

    if not transaction:
        raise HTTPException(
            status_code=404,
            detail="Transaction not found"
        )

    changes = updated_data.model_dump(exclude_unset=True)

    for field, value in changes.items():
        if field != "description" and value is None:
            raise HTTPException(
                status_code=400,
                detail=f"{field} cannot be empty"
            )

        setattr(transaction, field, value)

    db.commit()
    db.refresh(transaction)

    return transaction


# ==============================
# DELETE TRANSACTION
# ==============================

@app.delete("/transactions/{transaction_id}")
def delete_transaction(
    transaction_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    transaction = db.query(models.Transaction).filter(
        models.Transaction.id == transaction_id,
        models.Transaction.user_id == current_user.id
    ).first()

    if not transaction:
        raise HTTPException(
            status_code=404,
            detail="Transaction not found"
        )

    db.delete(transaction)
    db.commit()

    return {
        "message": "Transaction deleted successfully!"
    }


# ==============================
# DASHBOARD SUMMARY
# ==============================

@app.get(
    "/dashboard",
    response_model=schemas.DashboardResponse
)
def get_dashboard(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    result = db.query(
        func.coalesce(
            func.sum(
                case(
                    (
                        models.Transaction.transaction_type == "income",
                        models.Transaction.amount
                    ),
                    else_=0
                )
            ),
            0
        ).label("total_income"),

        func.coalesce(
            func.sum(
                case(
                    (
                        models.Transaction.transaction_type == "expense",
                        models.Transaction.amount
                    ),
                    else_=0
                )
            ),
            0
        ).label("total_expenses"),

        func.count(
            models.Transaction.id
        ).label("transaction_count")

    ).filter(
        models.Transaction.user_id == current_user.id
    ).first()

    income = float(result.total_income)
    expenses = float(result.total_expenses)

    return {
        "total_income": income,
        "total_expenses": expenses,
        "balance": income - expenses,
        "transaction_count": result.transaction_count
    }
