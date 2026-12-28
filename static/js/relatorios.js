const app = window.RecruitmentApp;
let reportGenerated = false;

function updateReport() {
    const start = document.getElementById("relatorioInicio").value;
    const end = document.getElementById("relatorioFim").value;
    const recruiterSelect = document.getElementById("relatorioRecrutador");
    const selectedRecruiter = recruiterSelect.value;
    const selectedStatus = document.getElementById("relatorioStatus").value;

    if (start && end && start > end) {
        alert("A data inicial não pode ser maior que a data final.");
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
    if (!Number(document.getElementById("relTotal").textContent)) {
        alert("Gere um relatório com candidatos antes de baixar.");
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
