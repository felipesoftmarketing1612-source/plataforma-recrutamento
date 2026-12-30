from datetime import date, time
from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator, model_validator

from app.constants import WITHDRAWAL_STAGES
from operations import OPERATIONS


class CandidateIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    email: Optional[str] = None
    phone: Optional[str] = None
    cpf: str = Field(min_length=1, max_length=14)
    address: Optional[str] = None
    birth_date: Optional[date] = None
    notes: Optional[str] = None
    rejection_reason: Optional[str] = Field(default=None, max_length=1000)
    job_vacancy: str = Field(default="Operador de Telemarketing", min_length=1, max_length=150)
    interview_date: date
    interview_time: time
    recruiter_name: str
    status: str = "Agendado"
    operations: Optional[list[str]] = None

    @field_validator("operations")
    @classmethod
    def validate_operations(cls, value: Optional[list[str]]) -> Optional[list[str]]:
        if value is not None and any(operation not in OPERATIONS for operation in value):
            raise ValueError("Operação inválida.")
        if value is not None and len(value) != len(set(value)):
            raise ValueError("Não é permitido repetir uma operação.")
        return value

    @field_validator("rejection_reason")
    @classmethod
    def clean_rejection_reason(cls, value: Optional[str]) -> Optional[str]:
        return value.strip() or None if value else None

    @field_validator("job_vacancy")
    @classmethod
    def clean_job_vacancy(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Informe a vaga ou função do candidato.")
        return value


class CandidateOut(CandidateIn):
    id: int
    operations: list[str] = Field(default_factory=list)
    model_config = {"from_attributes": True}


class CandidateFollowUpUpdate(BaseModel):
    admission_date: Optional[date] = None
    integration_date: Optional[date] = None
    training_start_date: Optional[date] = None
    training_end_date: Optional[date] = None
    withdrawal_stage: Optional[str] = None
    withdrawal_date: Optional[date] = None

    @model_validator(mode="after")
    def validate_followup_dates(self) -> "CandidateFollowUpUpdate":
        if self.withdrawal_stage not in WITHDRAWAL_STAGES and self.withdrawal_stage is not None:
            raise ValueError("Etapa de desistência inválida.")
        if (self.withdrawal_stage is None) != (self.withdrawal_date is None):
            raise ValueError("Informe a etapa e a data da desistência, ou deixe os dois campos vazios.")
        if (
            self.training_start_date
            and self.training_end_date
            and self.training_start_date > self.training_end_date
        ):
            raise ValueError("O fim do treinamento não pode ser anterior ao início.")
        return self


class CandidateFollowUpOut(BaseModel):
    id: int
    candidate_id: int
    candidate_name: str
    cpf: str
    job_vacancy: str
    recruiter_name: str
    candidate_status: str
    operation: str
    admission_date: Optional[date]
    integration_date: Optional[date]
    training_start_date: Optional[date]
    training_end_date: Optional[date]
    withdrawal_stage: Optional[str]
    withdrawal_date: Optional[date]


class OperationVacancyBatchIn(BaseModel):
    operation: str = Field(min_length=1, max_length=120)
    job_title: str = Field(min_length=1, max_length=150)
    quantity: int = Field(ge=1)
    shift: Literal["Manhã", "Tarde", "Noite"]
    opened_date: date

    @field_validator("operation")
    @classmethod
    def validate_operation(cls, value: str) -> str:
        if value not in OPERATIONS:
            raise ValueError("Operação inválida.")
        return value


class OperationVacancyOut(BaseModel):
    id: int
    closed_date: Optional[date]
    include_in_report: bool


class OperationVacancyBatchOut(BaseModel):
    id: int
    operation: str
    job_title: str
    quantity: int
    shift: str
    opened_date: date
    vacancies: list[OperationVacancyOut]


class OperationVacancyUpdate(BaseModel):
    closed_date: Optional[date] = None
    include_in_report: Optional[bool] = None


class RegisterIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: str = Field(min_length=3, max_length=200)
    password: str = Field(min_length=12, max_length=128)


class ProfileUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: str = Field(min_length=3, max_length=200)
    password: Optional[str] = Field(default=None, min_length=12, max_length=128)


class LoginIn(BaseModel):
    email: str
    password: str
