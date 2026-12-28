from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import db
from app.dependencies import current_user
from app.models import Candidate, CandidateFollowUp, CandidateOperation, Recruiter
from app.schemas import CandidateFollowUpOut, CandidateFollowUpUpdate
from app.services import candidate_followup_out, ensure_approved_candidate_followups

api = APIRouter()


@api.get("/candidate-followups", response_model=list[CandidateFollowUpOut])
def list_candidate_followups(_: Recruiter = Depends(current_user), s: Session = Depends(db)):
    ensure_approved_candidate_followups(s)
    rows = s.execute(
        select(CandidateFollowUp, Candidate)
        .join(Candidate, Candidate.id == CandidateFollowUp.candidate_id)
        .join(
            CandidateOperation,
            (CandidateOperation.candidate_id == CandidateFollowUp.candidate_id)
            & (CandidateOperation.operation == CandidateFollowUp.operation),
        )
        .where(Candidate.status.in_(("Aprovado", "Desistiu")))
        .order_by(Candidate.name, CandidateFollowUp.operation)
    ).all()
    return [candidate_followup_out(followup, candidate) for followup, candidate in rows]


@api.put("/candidate-followups/{followup_id}", response_model=CandidateFollowUpOut)
def update_candidate_followup(
    followup_id: int,
    data: CandidateFollowUpUpdate,
    _: Recruiter = Depends(current_user),
    s: Session = Depends(db),
):
    followup = s.get(CandidateFollowUp, followup_id)
    if not followup:
        raise HTTPException(404, "Acompanhamento não encontrado.")
    candidate = s.get(Candidate, followup.candidate_id)
    if not candidate:
        raise HTTPException(404, "Candidato não encontrado.")
    previous_withdrawal_stage = followup.withdrawal_stage
    for key, value in data.model_dump().items():
        setattr(followup, key, value)
    if data.withdrawal_stage is not None:
        candidate.status = "Desistiu"
    elif previous_withdrawal_stage is not None and candidate.status == "Desistiu":
        candidate.status = "Aprovado"
    s.commit()
    s.refresh(followup)
    return candidate_followup_out(followup, candidate)
