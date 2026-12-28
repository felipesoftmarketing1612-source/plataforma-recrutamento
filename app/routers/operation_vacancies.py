from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import db
from app.dependencies import current_user
from app.models import OperationVacancy, OperationVacancyBatch, Recruiter
from app.schemas import (
    OperationVacancyBatchIn,
    OperationVacancyBatchOut,
    OperationVacancyOut,
    OperationVacancyUpdate,
)

api = APIRouter()


def opening_output(opening: OperationVacancyBatch) -> dict:
    return {
        "id": opening.id,
        "operation": opening.operation,
        "job_title": opening.job_title,
        "quantity": opening.quantity,
        "shift": opening.shift,
        "opened_date": opening.opened_date,
        "vacancies": [
            {"id": vacancy.id, "closed_date": vacancy.closed_date}
            for vacancy in opening.vacancies
        ],
    }


@api.get("/operation-vacancy-batches", response_model=list[OperationVacancyBatchOut])
def list_openings(_: Recruiter = Depends(current_user), s: Session = Depends(db)):
    openings = s.scalars(
        select(OperationVacancyBatch)
        .options(selectinload(OperationVacancyBatch.vacancies))
        .order_by(OperationVacancyBatch.opened_date.desc(), OperationVacancyBatch.id.desc())
    ).all()
    return [opening_output(opening) for opening in openings]


@api.post(
    "/operation-vacancy-batches",
    response_model=OperationVacancyBatchOut,
    status_code=201,
)
def create_opening(
    data: OperationVacancyBatchIn,
    _: Recruiter = Depends(current_user),
    s: Session = Depends(db),
):
    opening = OperationVacancyBatch(
        operation=data.operation,
        job_title=data.job_title.strip(),
        quantity=data.quantity,
        shift=data.shift,
        opened_date=data.opened_date,
        vacancies=[OperationVacancy() for _ in range(data.quantity)],
    )
    if not opening.job_title:
        raise HTTPException(422, "Informe o cargo das vagas.")
    s.add(opening)
    s.commit()
    s.refresh(opening)
    return opening_output(opening)


@api.put("/operation-vacancies/{vacancy_id}", response_model=OperationVacancyOut)
def update_vacancy(
    vacancy_id: int,
    data: OperationVacancyUpdate,
    _: Recruiter = Depends(current_user),
    s: Session = Depends(db),
):
    vacancy = s.get(OperationVacancy, vacancy_id)
    if not vacancy:
        raise HTTPException(404, "Vaga não encontrada.")
    if data.closed_date and data.closed_date < vacancy.batch.opened_date:
        raise HTTPException(422, "A data de fechamento não pode ser anterior à abertura.")
    vacancy.closed_date = data.closed_date
    s.commit()
    s.refresh(vacancy)
    return {"id": vacancy.id, "closed_date": vacancy.closed_date}
