from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import public
from app.constants import TALENT_BANK_STATUSES
from app.database import db
from app.dependencies import current_user
from app.models import Candidate, CandidateOperation, Recruiter
from app.schemas import CandidateIn, CandidateOut
from app.services import check_status, ensure_candidate_followups
from operations import OPERATIONS

api = APIRouter()


@api.get("/recruiters")
def recruiters(_: Recruiter = Depends(current_user), s: Session = Depends(db)):
    rows = s.scalars(select(Recruiter).where(Recruiter.approved == True).order_by(Recruiter.name)).all()  # noqa: E712
    return [{"id": r.id, "name": r.name} for r in rows]


@api.get("/operations")
def list_operations(_: Recruiter = Depends(current_user)):
    return OPERATIONS


@api.get("/candidates", response_model=list[CandidateOut])
def list_candidates(_: Recruiter = Depends(current_user), s: Session = Depends(db)):
    return s.scalars(select(Candidate).order_by(Candidate.interview_date.desc(), Candidate.interview_time)).all()


@api.post("/candidates", response_model=CandidateOut, status_code=201)
def create_candidate(c: CandidateIn, _: Recruiter = Depends(current_user), s: Session = Depends(db)):
    check_status(c.status)
    if c.status == "Reprovado" and not c.rejection_reason:
        raise HTTPException(422, "Informe o motivo da reprovação.")
    if s.scalar(select(Candidate).where(Candidate.cpf == c.cpf)):
        raise HTTPException(409, "CPF já cadastrado.")
    data = c.model_dump(exclude={"operations"})
    if c.operations and c.status in TALENT_BANK_STATUSES:
        data["status"] = "Aprovado"
    o = Candidate(**data)
    o.operation_assignments = [
        CandidateOperation(operation=operation) for operation in c.operations or []
    ]
    s.add(o)
    s.flush()
    ensure_candidate_followups(s, o)
    s.commit()
    s.refresh(o)
    return o


@api.patch("/candidates/{cid}", response_model=CandidateOut)
def update_candidate(cid: int, c: CandidateIn, _: Recruiter = Depends(current_user), s: Session = Depends(db)):
    check_status(c.status)
    o = s.get(Candidate, cid)
    if not o:
        raise HTTPException(404, "Candidato não encontrado.")
    dup = s.scalar(select(Candidate).where(Candidate.cpf == c.cpf, Candidate.id != cid))
    if dup:
        raise HTTPException(409, "CPF já cadastrado.")
    assigned_operations = {assignment.operation for assignment in o.operation_assignments}
    for k, v in c.model_dump(exclude={"operations", "rejection_reason"}).items():
        setattr(o, k, v)
    if "rejection_reason" in c.model_fields_set:
        o.rejection_reason = c.rejection_reason
    if c.operations is not None:
        desired_operations = set(c.operations)
        o.operation_assignments = [
            assignment
            for assignment in o.operation_assignments
            if assignment.operation in desired_operations
        ]
        existing_operations = {assignment.operation for assignment in o.operation_assignments}
        o.operation_assignments.extend(
            CandidateOperation(operation=operation)
            for operation in desired_operations - existing_operations
        )
        if desired_operations - assigned_operations and o.status in TALENT_BANK_STATUSES:
            o.status = "Aprovado"
    ensure_candidate_followups(s, o)
    s.commit()
    s.refresh(o)
    return o


@api.delete("/candidates/{cid}", status_code=204)
def delete_candidate(cid: int, _: Recruiter = Depends(current_user), s: Session = Depends(db)):
    o = s.get(Candidate, cid)
    if not o:
        raise HTTPException(404, "Candidato não encontrado.")
    s.delete(o)
    s.commit()
