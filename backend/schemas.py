
from datetime import date as Date
from typing import Literal

from pydantic import BaseModel, EmailStr, Field


# ==============================
# USER SCHEMAS
# ==============================

class UserCreate(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    email: EmailStr
    password: str = Field(min_length=8, max_length=100)


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserResponse(BaseModel):
    id: int
    username: str
    email: str

    class Config:
        from_attributes = True


# ==============================
# TRANSACTION SCHEMAS
# ==============================

class TransactionCreate(BaseModel):
    title: str = Field(min_length=1, max_length=100)
    amount: float = Field(gt=0)
    transaction_type: Literal["income", "expense"]
    category: str = Field(min_length=1, max_length=50)
    date: Date
    description: str | None = None


class TransactionUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=100)
    amount: float | None = Field(default=None, gt=0)
    transaction_type: Literal["income", "expense"] | None = None
    category: str | None = Field(default=None, min_length=1, max_length=50)
    date: Date | None = None
    description: str | None = None


class TransactionResponse(BaseModel):
    id: int
    title: str
    amount: float
    transaction_type: str
    category: str
    date: Date
    description: str | None
    user_id: int

    class Config:
        from_attributes = True


# ==============================
# DASHBOARD SCHEMA
# ==============================

class DashboardResponse(BaseModel):
    total_income: float
    total_expenses: float
    balance: float
    transaction_count: int
