from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.constants import STATUSES, TALENT_BANK_STATUSES
from app.models import Candidate, CandidateFollowUp, CandidateOperation


def check_status(status: str):
    if status not in STATUSES:
        raise HTTPException(422, "Status inválido.")


def ensure_candidate_followups(s: Session, candidate: Candidate) -> None:
    if candidate.status != "Aprovado":
        return
    existing_operations = set(
        s.scalars(
            select(CandidateFollowUp.operation).where(
                CandidateFollowUp.candidate_id == candidate.id
            )
        ).all()
    )
    s.add_all(
        CandidateFollowUp(candidate_id=candidate.id, operation=assignment.operation)
        for assignment in candidate.operation_assignments
        if assignment.operation not in existing_operations
    )


def ensure_approved_candidate_followups(s: Session) -> None:
    approved_assignments = set(
        s.execute(
            select(CandidateOperation.candidate_id, CandidateOperation.operation)
            .join(Candidate, Candidate.id == CandidateOperation.candidate_id)
            .where(Candidate.status == "Aprovado")
        ).tuples().all()
    )
    existing_assignments = set(
        s.execute(
            select(CandidateFollowUp.candidate_id, CandidateFollowUp.operation)
        ).tuples().all()
    )
    missing = approved_assignments - existing_assignments
    if missing:
        s.add_all(
            CandidateFollowUp(candidate_id=candidate_id, operation=operation)
            for candidate_id, operation in missing
        )
        s.commit()


def candidate_followup_out(followup: CandidateFollowUp, candidate: Candidate) -> dict:
    return {
        "id": followup.id,
        "candidate_id": candidate.id,
        "candidate_name": candidate.name,
        "cpf": candidate.cpf,
        "job_vacancy": candidate.job_vacancy,
        "recruiter_name": candidate.recruiter_name,
        "candidate_status": candidate.status,
        "operation": followup.operation,
        "admission_date": followup.admission_date,
        "integration_date": followup.integration_date,
        "training_start_date": followup.training_start_date,
        "training_end_date": followup.training_end_date,
        "withdrawal_stage": followup.withdrawal_stage,
        "withdrawal_date": followup.withdrawal_date,
    }
