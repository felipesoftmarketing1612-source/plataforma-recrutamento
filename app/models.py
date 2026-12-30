from datetime import date, time
from typing import Optional

from sqlalchemy import Boolean, Date, ForeignKey, Integer, String, Text, Time, UniqueConstraint, true
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from operations import OPERATIONS


class Recruiter(Base):
    __tablename__ = "recruiters"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(200), unique=True)
    password_hash: Mapped[str] = mapped_column(String(300))
    role: Mapped[str] = mapped_column(String(20), default="recruiter")
    approved: Mapped[bool] = mapped_column(Boolean, default=False)


class Candidate(Base):
    __tablename__ = "candidates"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    email: Mapped[Optional[str]] = mapped_column(String(200))
    phone: Mapped[Optional[str]] = mapped_column(String(30))
    cpf: Mapped[str] = mapped_column(String(14), unique=True)
    address: Mapped[Optional[str]] = mapped_column(String(300))
    birth_date: Mapped[Optional[date]] = mapped_column(Date)
    notes: Mapped[Optional[str]] = mapped_column(Text)
    rejection_reason: Mapped[Optional[str]] = mapped_column(Text)
    job_vacancy: Mapped[str] = mapped_column(String(150))
    interview_date: Mapped[date] = mapped_column(Date)
    interview_time: Mapped[time] = mapped_column(Time)
    recruiter_name: Mapped[str] = mapped_column(String(120))
    status: Mapped[str] = mapped_column(String(30), default="Agendado")
    operation_assignments: Mapped[list["CandidateOperation"]] = relationship(
        back_populates="candidate", cascade="all, delete-orphan"
    )
    followups: Mapped[list["CandidateFollowUp"]] = relationship(
        back_populates="candidate", cascade="all, delete-orphan"
    )

    @property
    def operations(self) -> list[str]:
        assigned = {assignment.operation for assignment in self.operation_assignments}
        return [operation for operation in OPERATIONS if operation in assigned]


class CandidateOperation(Base):
    __tablename__ = "candidate_operations"
    candidate_id: Mapped[int] = mapped_column(
        ForeignKey("candidates.id", ondelete="CASCADE"), primary_key=True
    )
    operation: Mapped[str] = mapped_column(String(120), primary_key=True)
    candidate: Mapped[Candidate] = relationship(back_populates="operation_assignments")


class CandidateFollowUp(Base):
    __tablename__ = "candidate_followups"
    __table_args__ = (
        UniqueConstraint("candidate_id", "operation", name="uq_followup_candidate_operation"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    candidate_id: Mapped[int] = mapped_column(
        ForeignKey("candidates.id", ondelete="CASCADE"), index=True
    )
    operation: Mapped[str] = mapped_column(String(120))
    admission_date: Mapped[Optional[date]] = mapped_column(Date)
    integration_date: Mapped[Optional[date]] = mapped_column(Date)
    training_start_date: Mapped[Optional[date]] = mapped_column(Date)
    training_end_date: Mapped[Optional[date]] = mapped_column(Date)
    withdrawal_stage: Mapped[Optional[str]] = mapped_column(String(30))
    withdrawal_date: Mapped[Optional[date]] = mapped_column(Date)
    candidate: Mapped[Candidate] = relationship(back_populates="followups")


class OperationVacancyBatch(Base):
    __tablename__ = "operation_vacancy_batches"

    id: Mapped[int] = mapped_column(primary_key=True)
    operation: Mapped[str] = mapped_column(String(120))
    job_title: Mapped[str] = mapped_column(String(150))
    quantity: Mapped[int] = mapped_column(Integer)
    shift: Mapped[str] = mapped_column(String(20))
    opened_date: Mapped[date] = mapped_column(Date)
    vacancies: Mapped[list["OperationVacancy"]] = relationship(
        back_populates="batch", cascade="all, delete-orphan", order_by="OperationVacancy.id"
    )


class OperationVacancy(Base):
    __tablename__ = "operation_vacancies"

    id: Mapped[int] = mapped_column(primary_key=True)
    batch_id: Mapped[int] = mapped_column(
        ForeignKey("operation_vacancy_batches.id", ondelete="CASCADE"), index=True
    )
    closed_date: Mapped[Optional[date]] = mapped_column(Date)
    include_in_report: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true(), nullable=False)
    batch: Mapped[OperationVacancyBatch] = relationship(back_populates="vacancies")
