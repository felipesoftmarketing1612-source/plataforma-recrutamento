const app = window.RecruitmentApp;
let reportGenerated = false;

function daysBetween(start, end) {
    const toUtc = value => {
        const [year, month, day] = value.split("-").map(Number);
        return Date.UTC(year, month - 1, day);
    };
    return Math.max(0, Math.floor((toUtc(end) - toUtc(start)) / 86400000));
}

function sumOpenedVacancies(openings, start, end, operation) {
    return openings.reduce((total, opening) => {
        if (operation && opening.operation !== operation) return total;
        if (opening.opened_date < start || opening.opened_date > end) return total;
        return total + opening.quantity;
    }, 0);
}

function vacancyPeriods() {
    const today = new Date();
    const weekStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    return {
        today: app.dataISO(today),
        weekStart: app.dataISO(weekStart),
        weekEnd: app.dataISO(weekEnd),
        monthStart: app.dataISO(monthStart),
        monthEnd: app.dataISO(monthEnd)
    };
}

function renderVacancyReport(openings, start, end) {
    const periods = vacancyPeriods();
    const periodOpenings = openings.filter(opening =>
        (!start || opening.opened_date >= start) &&
        (!end || opening.opened_date <= end)
    );
    const weekTotal = sumOpenedVacancies(openings, periods.weekStart, periods.weekEnd);
    const monthTotal = sumOpenedVacancies(openings, periods.monthStart, periods.monthEnd);
    const selectedPeriodTotal = periodOpenings.reduce((total, opening) => total + opening.quantity, 0);
    document.getElementById("relVagasSemana").textContent = weekTotal;
    document.getElementById("relVagasMes").textContent = monthTotal;
    document.getElementById("relVagasPeriodo").textContent = selectedPeriodTotal;

    const operations = [...new Set([
        ...app.state.operacoesDisponiveis,
        ...openings.map(opening => opening.operation)
    ])].sort((a, b) => a.localeCompare(b, "pt-BR"));
    const operationTable = document.getElementById("tabelaVagasPorOperacao");
    operationTable.replaceChildren();
    const operationRows = operations.map(operation => ({
        operation,
        week: sumOpenedVacancies(openings, periods.weekStart, periods.weekEnd, operation),
        month: sumOpenedVacancies(openings, periods.monthStart, periods.monthEnd, operation),
        selected: periodOpenings
            .filter(opening => opening.operation === operation)
            .reduce((total, opening) => total + opening.quantity, 0)
    })).filter(row => row.week || row.month || row.selected);
    if (!operationRows.length) {
        const row = operationTable.insertRow();
        const cell = row.insertCell();
        cell.colSpan = 4;
        cell.textContent = "Nenhuma abertura encontrada para os períodos selecionados.";
    } else {
        operationRows.forEach(item => {
            const row = operationTable.insertRow();
            [item.operation, item.week, item.month, item.selected].forEach(value => {
                const cell = row.insertCell();
                cell.textContent = value;
            });
        });
    }

    const vacancyRows = [];
    periodOpenings.forEach(opening => {
        opening.vacancies.forEach(vacancy => {
            const closed = Boolean(vacancy.closed_date);
            vacancyRows.push({
                operation: opening.operation,
                jobTitle: opening.job_title,
                shift: opening.shift,
                opened: opening.opened_date,
                closed: vacancy.closed_date,
                duration: daysBetween(opening.opened_date, vacancy.closed_date || periods.today),
                status: closed ? "Fechada" : "Em aberto"
            });
        });
    });
    vacancyRows.sort((a, b) =>
        (a.opened + a.operation + a.jobTitle).localeCompare(b.opened + b.operation + b.jobTitle)
    );
    const openVacancies = vacancyRows.filter(vacancy => !vacancy.closed);
    const closedVacancies = vacancyRows.filter(vacancy => vacancy.closed);
    document.getElementById("relVagasAbertasQuantidade").textContent = openVacancies.length;
    document.getElementById("relVagasFechadasQuantidade").textContent = closedVacancies.length;
    renderVacancyRows(
        "tabelaVagasAbertasRelatorio",
        openVacancies,
        "Nenhuma vaga aberta encontrada para o período selecionado.",
        5
    );
    renderVacancyRows(
        "tabelaVagasFechadasRelatorio",
        closedVacancies,
        "Nenhuma vaga fechada encontrada para o período selecionado.",
        6
    );
}

function renderVacancyRows(tableId, vacancies, emptyMessage, columnCount) {
    const table = document.getElementById(tableId);
    table.replaceChildren();
    if (!vacancies.length) {
        const row = table.insertRow();
        const cell = row.insertCell();
        cell.colSpan = columnCount;
        cell.textContent = emptyMessage;
        return;
    }

    vacancies.forEach(vacancy => {
        const row = table.insertRow();
        const values = [
            vacancy.operation,
            vacancy.jobTitle,
            vacancy.shift,
            app.formatarData(vacancy.opened)
        ];
        if (vacancy.closed) values.push(app.formatarData(vacancy.closed));
        values.push(vacancy.duration);
        values.forEach(value => {
            const cell = row.insertCell();
            cell.textContent = value;
        });
    });
}

async function updateReport() {
    const start = document.getElementById("relatorioInicio").value;
    const end = document.getElementById("relatorioFim").value;
    const recruiterSelect = document.getElementById("relatorioRecrutador");
    const selectedRecruiter = recruiterSelect.value;
    const selectedStatus = document.getElementById("relatorioStatus").value;

    if (start && end && start > end) {
        alert("A data inicial não pode ser maior que a data final.");
        return;
    }

    reportGenerated = false;
    let openings;
    try {
        openings = await app.apiFetch("/operation-vacancy-batches");
    } catch (error) {
        alert(`Não foi possível carregar as vagas abertas: ${error.message}`);
        return;
    }

    const recruiters = [...new Set(app.state.candidatos.map(candidate => candidate.recrutador).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, "pt-BR"));
    recruiterSelect.replaceChildren(new Option("Todos", ""));
    recruiters.forEach(name => recruiterSelect.add(new Option(name, name)));
    recruiterSelect.value = recruiters.includes(selectedRecruiter) ? selectedRecruiter : "";

    const filtered = app.state.candidatos.filter(candidate => {
        if (!candidate.data) return false;
        if (start && candidate.data < start) return false;
        if (end && candidate.data > end) return false;
        if (selectedRecruiter && candidate.recrutador !== selectedRecruiter) return false;
        if (selectedStatus && candidate.status !== selectedStatus) return false;
        return true;
    }).sort((a, b) => (a.data + (a.horario || "")).localeCompare(b.data + (b.horario || "")));
    const countStatus = status => filtered.filter(candidate => candidate.status === status).length;

    document.getElementById("relTotal").textContent = filtered.length;
    document.getElementById("relAprovados").textContent = countStatus("Aprovado");
    document.getElementById("relReprovados").textContent = countStatus("Reprovado");
    document.getElementById("relAgendados").textContent = countStatus("Agendado");
    document.getElementById("relDesistiu").textContent = countStatus("Desistiu");
    document.getElementById("relFaltas").textContent = countStatus("Não compareceu");
    renderVacancyReport(openings, start, end);

    const table = document.getElementById("tabelaRelatorio");
    table.replaceChildren();
    if (!filtered.length) {
        const row = table.insertRow();
        const cell = row.insertCell();
        cell.colSpan = 6;
        cell.textContent = "Nenhum candidato encontrado para os filtros selecionados.";
    } else {
        filtered.forEach(candidate => {
            const row = table.insertRow();
            [candidate.nome, candidate.vaga, app.formatarData(candidate.data), candidate.horario, candidate.recrutador, candidate.status]
                .forEach(value => {
                    const cell = row.insertCell();
                    cell.textContent = value || "Não informado";
                });
        });
    }
    reportGenerated = true;
}

function downloadReportPdf() {
    if (!reportGenerated) {
        alert("Gere o relatório antes de baixar.");
        return;
    }
    const start = document.getElementById("relatorioInicio").value || "Todos";
    const end = document.getElementById("relatorioFim").value || "Todos";
    const content = document.getElementById("resultadoRelatorio").innerHTML;
    const reportWindow = window.open("", "_blank");
    if (!reportWindow) {
        alert("Permita pop-ups para gerar o PDF.");
        return;
    }

    reportWindow.document.open();
    reportWindow.document.write(`<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="UTF-8">
<title>Relatório de Recrutamento</title>
<link rel="stylesheet" href="${window.location.origin}/static/css/report.css"></head><body>
<h2>Relatório de Recrutamento</h2>
<div class="periodo">Período: ${start} até ${end}<br>Emitido em: ${new Date().toLocaleDateString("pt-BR")}</div>
${content}
<script>window.onload=function(){window.print();};<\/script>
</body></html>`);
    reportWindow.document.close();
}

document.querySelector('[data-action="generate-report"]').addEventListener("click", updateReport);
document.querySelector('[data-action="download-report"]').addEventListener("click", downloadReportPdf);
document.addEventListener("recruitment:candidates-updated", () => {
    if (reportGenerated) updateReport();
});

app.setReloadCandidates(app.loadCandidates);
Promise.all([app.loadCandidates(), app.loadOperations()]).catch(error => alert(error.message));
