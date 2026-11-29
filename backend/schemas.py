
from datetime import date
from typing import Optional, Literal

from pydantic import BaseModel, Field, ConfigDict


# ==========================================
# USER REGISTRATION
# ==========================================

class UserCreate(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    password: str = Field(min_length=8, max_length=100)


# ==========================================
# USER LOGIN
# ==========================================

class UserLogin(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    password: str = Field(min_length=8, max_length=100)


# ==========================================
# USER RESPONSE
# ==========================================

class UserResponse(BaseModel):
    id: int
    username: str

    model_config = ConfigDict(from_attributes=True)


# ==========================================
# TRANSACTION CREATION
# ==========================================

class TransactionCreate(BaseModel):
    title: str = Field(min_length=1, max_length=100)
    amount: float = Field(gt=0)
    transaction_type: Literal["income", "expense"]
    category: str = Field(min_length=1, max_length=50)
    date: date
    description: Optional[str] = None


# ==========================================
# TRANSACTION UPDATE
# ==========================================

class TransactionUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=100)
    amount: Optional[float] = Field(default=None, gt=0)
    transaction_type: Optional[Literal["income", "expense"]] = None
    category: Optional[str] = Field(default=None, min_length=1, max_length=50)
    date: Optional[date] = None
    description: Optional[str] = None


# ==========================================
# TRANSACTION RESPONSE
# ==========================================

class TransactionResponse(BaseModel):
    id: int
    title: str
    amount: float
    transaction_type: str
    category: str
    date: date
    description: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


# ==========================================
# DASHBOARD RESPONSE
# ==========================================

class DashboardResponse(BaseModel):
    total_income: float
    total_expenses: float
    balance: float
    transaction_count: int
