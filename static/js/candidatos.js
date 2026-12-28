const app = window.RecruitmentApp;
const candidateList = document.getElementById("lista");

function renderCandidates() {
    const search = document.getElementById("pesquisa").value.trim().toLowerCase();
    const status = document.getElementById("filtro").value;
    const filtered = app.state.candidatos.filter(candidate =>
        candidate.nome.toLowerCase().includes(search) &&
        (!status || candidate.status === status)
    );
    candidateList.replaceChildren();

    if (!filtered.length) {
        candidateList.innerHTML = '<tr><td colspan="6">Nenhum candidato encontrado.</td></tr>';
    }

    filtered.forEach(candidate => {
        const row = document.createElement("tr");
        const nameCell = document.createElement("td");
        const name = document.createElement("div");
        name.className = "candidate-name";
        name.textContent = candidate.nome;
        const email = document.createElement("div");
        email.className = "candidate-email";
        email.textContent = candidate.email;
        nameCell.append(name, email);
        if (candidate.status === "Reprovado" && candidate.motivoReprovacao) {
            const rejectionReason = document.createElement("div");
            rejectionReason.className = "candidate-rejection-reason";
            rejectionReason.textContent = `Motivo: ${candidate.motivoReprovacao}`;
            nameCell.appendChild(rejectionReason);
        }
        row.appendChild(nameCell);

        [candidate.vaga, app.formatarData(candidate.data), candidate.recrutador].forEach(value => {
            const cell = document.createElement("td");
            cell.textContent = value || "Não informado";
            row.appendChild(cell);
        });

        const statusCell = document.createElement("td");
        const statusClass = {
            "Agendado": "agendado",
            "Aprovado": "aprovado",
            "Reprovado": "reprovado",
            "Desistiu": "desistiu",
            "Não compareceu": "faltou",
            "Declinou": "declinou",
            "Banco de Talentos": "banco"
        }[candidate.status];
        const badge = document.createElement("span");
        badge.className = `status ${statusClass || ""}`;
        badge.textContent = candidate.status;
        statusCell.appendChild(badge);
        row.appendChild(statusCell);

        const actions = document.createElement("td");
        actions.appendChild(createActionButton("Editar", () => editCandidate(candidate)));
        if (candidate.status !== "Banco de Talentos") {
            actions.appendChild(createActionButton("Enviar ao banco", () => sendToTalentBank(candidate)));
        }
        actions.appendChild(createActionButton("Excluir", () => deleteCandidate(candidate)));
        row.appendChild(actions);
        candidateList.appendChild(row);
    });

    document.getElementById("quantidade").textContent = `${filtered.length} registros`;
}

function createActionButton(label, action) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "table-action";
    button.textContent = label;
    button.addEventListener("click", action);
    return button;
}

function openCandidateModal() {
    const modal = document.getElementById("modal");
    modal.style.display = "flex";
    modal.setAttribute("aria-hidden", "false");
}

function closeCandidateModal() {
    const modal = document.getElementById("modal");
    modal.style.display = "none";
    modal.setAttribute("aria-hidden", "true");
    document.getElementById("form").reset();
    document.getElementById("candidateId").value = "";
    document.getElementById("tituloFormulario").textContent = "Cadastrar entrevista";
    updateRejectionReasonVisibility();
}

function updateRejectionReasonVisibility() {
    const rejected = document.getElementById("status").value === "Reprovado";
    const container = document.getElementById("motivoReprovacaoContainer");
    const reason = document.getElementById("motivoReprovacao");
    if (!rejected && !document.getElementById("candidateId").value) reason.value = "";
    container.hidden = !rejected;
    reason.required = rejected;
}

function editCandidate(candidate) {
    document.getElementById("tituloFormulario").textContent = "Editar candidato";
    document.getElementById("candidateId").value = candidate.id;
    document.getElementById("nome").value = candidate.nome;
    document.getElementById("email").value = candidate.email;
    document.getElementById("telefone").value = candidate.telefone;
    document.getElementById("cpf").value = candidate.cpf;
    document.getElementById("endereco").value = candidate.endereco;
    document.getElementById("nascimento").value = candidate.nascimento;
    document.getElementById("observacoes").value = candidate.observacoes;
    document.getElementById("vaga").value = candidate.vaga || "";
    document.getElementById("motivoReprovacao").value = candidate.motivoReprovacao || "";
    document.getElementById("data").value = candidate.data;
    document.getElementById("horario").value = (candidate.horario || "").slice(0, 5);
    document.getElementById("recrutador").value = candidate.recrutador;
    document.getElementById("status").value = candidate.status;
    updateRejectionReasonVisibility();
    Array.from(document.getElementById("operacoes").options).forEach(option => {
        option.selected = candidate.operacoes.includes(option.value);
    });
    openCandidateModal();
}

async function sendToTalentBank(candidate) {
    if (!confirm(`Enviar ${candidate.nome} para o Banco de Talentos?`)) return;
    try {
        await app.apiFetch(`/candidates/${encodeURIComponent(candidate.id)}`, {
            method: "PATCH",
            body: JSON.stringify(app.toApi({...candidate, status: "Banco de Talentos"}))
        });
        await app.loadCandidates();
        await app.refreshOtherTabs();
    } catch (error) {
        alert(error.message);
    }
}

async function deleteCandidate(candidate) {
    if (!confirm(`Excluir o cadastro de ${candidate.nome}?`)) return;
    try {
        await app.apiFetch(`/candidates/${encodeURIComponent(candidate.id)}`, {method: "DELETE"});
        await app.loadCandidates();
        await app.refreshOtherTabs();
    } catch (error) {
        alert(error.message);
    }
}

function populateRecruiters() {
    const select = document.getElementById("recrutador");
    select.replaceChildren(new Option("Selecione um recrutador", ""));
    app.state.recrutadores.forEach(recruiter => select.add(new Option(recruiter.name, recruiter.name)));
}

function populateOperations() {
    const select = document.getElementById("operacoes");
    select.replaceChildren();
    app.state.operacoesDisponiveis.forEach(operation => select.add(new Option(operation, operation)));
}

document.addEventListener("recruitment:candidates-updated", renderCandidates);
document.getElementById("pesquisa").addEventListener("input", renderCandidates);
document.getElementById("filtro").addEventListener("change", renderCandidates);
document.getElementById("status").addEventListener("change", updateRejectionReasonVisibility);
document.querySelectorAll('[data-action="open-candidate-modal"]').forEach(button => {
    button.addEventListener("click", openCandidateModal);
});
document.querySelectorAll('[data-action="close-candidate-modal"]').forEach(button => {
    button.addEventListener("click", closeCandidateModal);
});
document.getElementById("form").addEventListener("submit", async event => {
    event.preventDefault();
    const candidate = {
        nome: document.getElementById("nome").value.trim(),
        email: document.getElementById("email").value.trim(),
        telefone: document.getElementById("telefone").value.trim(),
        cpf: document.getElementById("cpf").value.trim(),
        endereco: document.getElementById("endereco").value.trim(),
        nascimento: document.getElementById("nascimento").value,
        observacoes: document.getElementById("observacoes").value.trim(),
        motivoReprovacao: document.getElementById("motivoReprovacao").value.trim(),
        operacoes: Array.from(document.getElementById("operacoes").selectedOptions, option => option.value),
        vaga: document.getElementById("vaga").value.trim(),
        data: document.getElementById("data").value,
        horario: document.getElementById("horario").value,
        recrutador: document.getElementById("recrutador").value,
        status: document.getElementById("status").value
    };
    const candidateId = document.getElementById("candidateId").value;
    try {
        await app.apiFetch(
            candidateId ? `/candidates/${encodeURIComponent(candidateId)}` : "/candidates",
            {method: candidateId ? "PATCH" : "POST", body: JSON.stringify(app.toApi(candidate))}
        );
        closeCandidateModal();
        await app.loadCandidates();
        await app.refreshOtherTabs();
    } catch (error) {
        alert(error.message);
    }
});

app.setReloadCandidates(app.loadCandidates);
Promise.all([app.loadCandidates(), app.loadRecruiters(), app.loadOperations()])
    .then(() => {
        populateRecruiters();
        populateOperations();
        if (new URLSearchParams(window.location.search).get("novo") === "1") openCandidateModal();
    })
    .catch(error => alert(error.message));
