const app = window.RecruitmentApp;
let reportGenerated = false;

function daysBetween(start, end) {
    const toUtc = value => {
        const [year, month, day] = value.split("-").map(Number);
        return Date.UTC(year, month - 1, day);
    };
    return Math.max(0, Math.floor((toUtc(end) - toUtc(start)) / 86400000));
}

function reportableVacancyCount(opening) {
    return opening.vacancies.filter(vacancy => vacancy.include_in_report !== false).length;
}

function sumOpenedVacancies(openings, start, end, operation) {
    return openings.reduce((total, opening) => {
        if (operation && opening.operation !== operation) return total;
        if (opening.opened_date < start || opening.opened_date > end) return total;
        return total + reportableVacancyCount(opening);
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
    const selectedPeriodTotal = periodOpenings.reduce(
        (total, opening) => total + reportableVacancyCount(opening),
        0
    );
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
            .reduce((total, opening) => total + reportableVacancyCount(opening), 0)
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
        opening.vacancies.filter(vacancy => vacancy.include_in_report !== false).forEach(vacancy => {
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

function createReportColumnChart(title, description, items, total) {
    const heightLevels = 100;
    const maxValue = Math.max(0, ...items.map(item => item.value));
    const columns = items.map(item => {
        const barHeight = maxValue ? Math.round(item.value / maxValue * heightLevels) : 0;
        const percentage = total ? Math.round(item.value / total * 100) : 0;
        return `<div class="chart-column">
            <span class="chart-value">${item.value}</span>
            <div class="chart-plot">
                <span class="chart-track"></span>
                <span class="chart-bar" style="height:${barHeight}%;background-color:${item.color}"></span>
            </div>
            <span class="chart-label">${item.label}</span>
            <span class="chart-percent">${percentage}%</span>
        </div>`;
    }).join("");

    return `<section class="relatorio-grafico">
        <h3>${title}</h3>
        <p>${description}</p>
        <div class="chart-columns" role="img" aria-label="${title}" style="grid-template-columns:repeat(${items.length},minmax(0,1fr))">${columns}</div>
    </section>`;
}

function createReportCharts() {
    const statusRows = [...document.querySelectorAll("#tabelaRelatorio tr")];
    const statusCounts = new Map();
    statusRows.forEach(row => {
        const status = row.cells[5]?.textContent.trim();
        if (status) statusCounts.set(status, (statusCounts.get(status) || 0) + 1);
    });

    const candidateStatuses = [
        {label: "Agendado", color: "#3b82f6"},
        {label: "Aprovado", color: "#10b981"},
        {label: "Reprovado", color: "#ef4444"},
        {label: "Desistiu", color: "#f59e0b"},
        {label: "Não compareceu", color: "#64748b"},
        {label: "Declinou", color: "#8b5cf6"},
        {label: "Banco de Talentos", color: "#06b6d4"}
    ];
    const candidateItems = candidateStatuses.map(status => ({
        ...status,
        value: statusCounts.get(status.label) || 0
    }));
    const candidateTotal = candidateItems.reduce((sum, item) => sum + item.value, 0);
    const openVacancies = Number(document.getElementById("relVagasAbertasQuantidade").textContent) || 0;
    const closedVacancies = Number(document.getElementById("relVagasFechadasQuantidade").textContent) || 0;
    const vacancyItems = [
        {label: "Abertas", value: openVacancies, color: "#0e9f6e"},
        {label: "Fechadas", value: closedVacancies, color: "#f59e0b"}
    ];
    const vacancyTotal = openVacancies + closedVacancies;

    return [
        createReportColumnChart(
            "Candidatos por status",
            `${candidateTotal} candidato${candidateTotal === 1 ? "" : "s"} no período e filtros selecionados`,
            candidateItems,
            candidateTotal
        ),
        createReportColumnChart(
            "Vagas abertas e fechadas",
            `${vacancyTotal} vaga${vacancyTotal === 1 ? "" : "s"} no período selecionado`,
            vacancyItems,
            vacancyTotal
        )
    ].join("");
}

async function downloadReportPdf() {
    if (!reportGenerated) {
        alert("Gere o relatório antes de baixar.");
        return;
    }
    if (typeof window.html2pdf !== "function") {
        alert("Não foi possível carregar o gerador de PDF. Verifique sua conexão e tente novamente.");
        return;
    }

    const start = document.getElementById("relatorioInicio").value || "Todos";
    const end = document.getElementById("relatorioFim").value || "Todos";
    const reportContent = document.getElementById("resultadoRelatorio").cloneNode(true);
    const operationHeading = [...reportContent.children].find(element =>
        element.matches("h2") && element.textContent.trim() === "Aberturas por operação"
    );
    if (operationHeading) {
        let element = operationHeading;
        while (element) {
            const nextElement = element.nextElementSibling;
            element.remove();
            element = nextElement;
        }
    }

    const pdfContent = document.createElement("div");
    pdfContent.className = "relatorio-pdf-document";
    pdfContent.style.width = "720px";
    pdfContent.style.margin = "0 auto";
    pdfContent.style.padding = "20px";
    pdfContent.style.boxSizing = "border-box";
    pdfContent.innerHTML = `
        <h1>Relatório de Recrutamento</h1>
        <div class="periodo">Período: ${start} até ${end}<br>Emitido em: ${new Date().toLocaleDateString("pt-BR")}</div>
        <div class="relatorio-graficos">${createReportCharts()}</div>`;
    pdfContent.append(reportContent);

    const button = document.querySelector('[data-action="download-report"]');
    button.disabled = true;
    const originalText = button.textContent;
    button.textContent = "Preparando PDF...";
    try {
        await window.html2pdf().set({
            margin: 8,
            filename: "relatorio-recrutamento.pdf",
            image: {type: "jpeg", quality: 0.98},
            html2canvas: {scale: 2, useCORS: true, backgroundColor: "#ffffff"},
            jsPDF: {unit: "mm", format: "a4", orientation: "portrait"},
            pagebreak: {mode: ["css", "legacy"]}
        }).from(pdfContent).save();
    } catch (error) {
        console.error("Não foi possível gerar o PDF do relatório.", error);
        alert("Não foi possível gerar o PDF. Tente novamente.");
    } finally {
        button.disabled = false;
        button.textContent = originalText;
    }
}

document.querySelector('[data-action="generate-report"]').addEventListener("click", updateReport);
document.querySelector('[data-action="download-report"]').addEventListener("click", downloadReportPdf);
document.addEventListener("recruitment:candidates-updated", () => {
    if (reportGenerated) updateReport();
});

app.setReloadCandidates(app.loadCandidates);
Promise.all([app.loadCandidates(), app.loadOperations()]).catch(error => alert(error.message));
