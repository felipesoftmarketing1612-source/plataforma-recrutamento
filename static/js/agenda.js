const app = window.RecruitmentApp;
let agendaModo = "semana";
let agendaDataAtual = new Date();
agendaDataAtual.setHours(0, 0, 0, 0);

function inicioSemana(data) {
    const inicio = new Date(data);
    const dia = (inicio.getDay() + 6) % 7;
    inicio.setDate(inicio.getDate() - dia);
    inicio.setHours(0, 0, 0, 0);
    return inicio;
}

function inicioMes(data) {
    return new Date(data.getFullYear(), data.getMonth(), 1);
}

function fimMes(data) {
    return new Date(data.getFullYear(), data.getMonth() + 1, 0);
}

function renderRecruiters() {
    const select = document.getElementById("agendaRecrutador");
    const previous = select.value;
    const names = app.state.recrutadores.map(recruiter => recruiter.name);
    select.replaceChildren(new Option("Todos os recrutadores", ""));
    names.forEach(name => select.add(new Option(name, name)));

    const user = app.state.funcionario;
    if (user && user.name && user.role !== "admin") {
        if (!names.includes(user.name)) select.add(new Option(user.name, user.name));
        select.value = user.name;
        select.disabled = true;
        document.getElementById("agendaResponsavel").textContent = `Agenda individual de ${user.name}`;
    } else {
        select.disabled = false;
        select.value = names.includes(previous) ? previous : "";
        document.getElementById("agendaResponsavel").textContent =
            user && user.role === "admin"
                ? "Visão geral — selecione um recrutador"
                : "Visão demonstrativa — selecione um recrutador";
    }

    const list = document.getElementById("listaRecrutadores");
    list.replaceChildren();
    if (!names.length) {
        list.textContent = "Nenhum recrutador cadastrado.";
        return;
    }
    names.forEach(name => {
        const tag = document.createElement("span");
        tag.className = "recrutador-tag";
        tag.textContent = name;
        list.appendChild(tag);
    });
}

function renderAgenda() {
    const container = document.getElementById("listaAgenda");
    const recruiter = document.getElementById("agendaRecrutador").value;
    const start = agendaModo === "semana"
        ? inicioSemana(agendaDataAtual)
        : agendaModo === "mes"
            ? inicioMes(agendaDataAtual)
            : new Date(agendaDataAtual);
    const end = agendaModo === "mes" ? fimMes(agendaDataAtual) : new Date(start);
    if (agendaModo !== "mes") {
        end.setDate(end.getDate() + (agendaModo === "semana" ? 6 : 0));
    }
    end.setHours(23, 59, 59, 999);

    const startDate = app.dataISO(start);
    const endDate = app.dataISO(end);
    const scheduled = app.state.candidatos
        .filter(candidate =>
            candidate.status === "Agendado" &&
            candidate.data >= startDate &&
            candidate.data <= endDate &&
            (!recruiter || candidate.recrutador === recruiter)
        )
        .sort((a, b) => (a.data + (a.horario || "")).localeCompare(b.data + (b.horario || "")));

    const period = agendaModo === "dia"
        ? agendaDataAtual.toLocaleDateString("pt-BR", {
            weekday: "long", day: "2-digit", month: "long", year: "numeric"
        })
        : agendaModo === "mes"
            ? start.toLocaleDateString("pt-BR", {month: "long", year: "numeric"})
            : `${start.toLocaleDateString("pt-BR", {day: "2-digit", month: "2-digit"})} a ` +
                end.toLocaleDateString("pt-BR", {day: "2-digit", month: "2-digit", year: "numeric"});
    document.getElementById("agendaPeriodo").textContent = period;
    document.getElementById("agendaTotal").textContent = scheduled.length;
    document.getElementById("agendaNomeRecrutador").textContent = recruiter || "Todos";
    document.getElementById("agendaData").value = app.dataISO(agendaDataAtual);

    const now = new Date();
    const next = scheduled.find(candidate =>
        new Date(`${candidate.data}T${candidate.horario || "00:00"}`) >= now
    );
    document.getElementById("agendaProxima").textContent =
        next ? next.horario : (scheduled.length ? "Ver agenda" : "—");

    container.replaceChildren();
    if (!scheduled.length) {
        const empty = document.createElement("div");
        empty.className = "agenda-vazio";
        const periodLabel = agendaModo === "dia"
            ? "neste dia"
            : agendaModo === "mes" ? "neste mês" : "nesta semana";
        empty.textContent = app.state.candidatos.length
            ? `Nenhuma entrevista com status "Agendado" ${periodLabel}. ` +
                `${app.state.candidatos.length} candidato(s) carregado(s); confira a data e o status.`
            : "Nenhum candidato foi retornado pelo banco de dados.";
        container.appendChild(empty);
        return;
    }

    let renderedDate = "";
    scheduled.forEach(candidate => {
        if (agendaModo !== "dia" && candidate.data !== renderedDate) {
            renderedDate = candidate.data;
            const title = document.createElement("div");
            title.className = "agenda-dia-titulo";
            title.textContent = new Date(`${candidate.data}T12:00:00`)
                .toLocaleDateString("pt-BR", {weekday: "long", day: "2-digit", month: "long"});
            container.appendChild(title);
        }

        const card = document.createElement("div");
        card.className = "agenda-card";
        const time = document.createElement("div");
        time.className = "agenda-hora";
        time.textContent = candidate.horario || "--:--";
        const details = document.createElement("div");
        details.className = "agenda-card-info";
        const name = document.createElement("strong");
        name.textContent = candidate.nome;
        const description = document.createElement("p");
        description.textContent =
            `${candidate.vaga || "Vaga não informada"} • ${candidate.recrutador || "Sem recrutador"}` +
            (candidate.email ? ` • ${candidate.email}` : "");
        details.append(name, description);
        card.append(time, details);
        container.appendChild(card);
    });
}

function moveAgenda(offset) {
    if (agendaModo === "dia") {
        agendaDataAtual.setDate(agendaDataAtual.getDate() + offset);
    } else if (agendaModo === "semana") {
        agendaDataAtual.setDate(agendaDataAtual.getDate() + 7 * offset);
    } else {
        const day = agendaDataAtual.getDate();
        const nextMonth = new Date(
            agendaDataAtual.getFullYear(),
            agendaDataAtual.getMonth() + offset,
            1
        );
        nextMonth.setDate(Math.min(day, fimMes(nextMonth).getDate()));
        agendaDataAtual = nextMonth;
    }
    renderAgenda();
}

function goToToday() {
    agendaDataAtual = new Date();
    agendaDataAtual.setHours(0, 0, 0, 0);
    renderAgenda();
}

async function loadApprovals() {
    const list = document.getElementById("listaAprovacoes");
    try {
        const pending = await app.apiFetch("/auth/pending");
        list.replaceChildren();
        if (!pending.length) {
            list.textContent = "Nenhum cadastro aguardando aprovação.";
            return;
        }
        pending.forEach(recruiter => {
            const row = document.createElement("span");
            row.className = "recrutador-tag";
            row.append(`${recruiter.name} (${recruiter.email}) `);
            row.appendChild(createApprovalButton("Aprovar", "recrutador-aprovar", async () => {
                await app.apiFetch(`/auth/${recruiter.id}/approve`, {method: "PATCH"});
                await refreshRecruiters();
            }));
            row.appendChild(createApprovalButton("Recusar", "recrutador-recusar", async () => {
                if (!confirm(`Recusar o cadastro de ${recruiter.name}? O recrutador poderá se cadastrar novamente.`)) return;
                await app.apiFetch(`/auth/${recruiter.id}/pending`, {method: "DELETE"});
                await loadApprovals();
            }));
            list.appendChild(row);
        });
    } catch (error) {
        alert(error.message);
    }
}

function createApprovalButton(label, className, action) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = label;
    button.addEventListener("click", async () => {
        try {
            await action();
        } catch (error) {
            alert(error.message);
        }
    });
    return button;
}

async function refreshRecruiters() {
    await app.loadRecruiters();
    renderRecruiters();
    await loadApprovals();
}

document.addEventListener("recruitment:candidates-updated", renderAgenda);
document.querySelectorAll('[data-action="move-agenda"]').forEach(button => {
    button.addEventListener("click", () => moveAgenda(Number(button.dataset.offset)));
});
document.querySelectorAll('[data-action="agenda-mode"]').forEach(button => {
    button.addEventListener("click", () => {
        agendaModo = button.dataset.mode;
        document.getElementById("modoDia").classList.toggle("active", agendaModo === "dia");
        document.getElementById("modoSemana").classList.toggle("active", agendaModo === "semana");
        document.getElementById("modoMes").classList.toggle("active", agendaModo === "mes");
        renderAgenda();
    });
});
document.querySelector('[data-action="agenda-today"]').addEventListener("click", goToToday);
document.querySelector('[data-action="register-recruiter"]').addEventListener("click", () => {
    window.open("/login?cadastro=1", "_blank");
});
document.querySelector('[data-action="refresh-approvals"]').addEventListener("click", loadApprovals);
document.getElementById("agendaData").addEventListener("change", event => {
    if (!event.target.value) return;
    agendaDataAtual = new Date(`${event.target.value}T00:00:00`);
    renderAgenda();
});
document.getElementById("agendaRecrutador").addEventListener("change", renderAgenda);

app.setReloadCandidates(app.loadCandidates);
Promise.all([app.loadCandidates(), app.loadRecruiters(), app.loadOperations()])
    .then(() => {
        renderRecruiters();
        renderAgenda();
        if (app.state.funcionario && app.state.funcionario.role === "admin") {
            document.getElementById("aprovacoes").hidden = false;
            loadApprovals();
        }
    })
    .catch(error => alert(error.message));
