const API_BASE = window.SOFTMARKETING_API_URL || "/api";
const accessToken = sessionStorage.getItem("accessToken");
if (!accessToken) window.location.replace("/login");

const apiFetch = async (path, options = {}) => {
    const response = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers: {
            Authorization: `Bearer ${accessToken}`,
            ...(options.body ? {"Content-Type": "application/json"} : {}),
            ...options.headers
        }
    });
    if (response.status === 204) return null;
    const result = await response.json();
    if (response.status === 401) {
        sessionStorage.removeItem("accessToken");
        sessionStorage.removeItem("funcionarioLogado");
        window.location.replace("/login");
        throw new Error("Sua sessão expirou. Entre novamente.");
    }
    if (!response.ok) {
        throw new Error(typeof result.detail === "string" ? result.detail : "Não foi possível concluir a operação.");
    }
    return result;
};

let acompanhamentos = [];
let acompanhamentoModo = "dia";
let acompanhamentoDataAtual = new Date();
acompanhamentoDataAtual.setHours(0,0,0,0);

function dataISO(data) {
    const ano = data.getFullYear();
    const mes = String(data.getMonth() + 1).padStart(2, "0");
    const dia = String(data.getDate()).padStart(2, "0");
    return `${ano}-${mes}-${dia}`;
}

function inicioSemana(data) {
    const inicio = new Date(data);
    const dia = (inicio.getDay() + 6) % 7;
    inicio.setDate(inicio.getDate() - dia);
    inicio.setHours(0,0,0,0);
    return inicio;
}

function inicioMes(data) {
    return new Date(data.getFullYear(), data.getMonth(), 1);
}

function fimMes(data) {
    return new Date(data.getFullYear(), data.getMonth() + 1, 0);
}

function alterarModoAcompanhamento(modo) {
    acompanhamentoModo = modo;
    document.getElementById("acompanhamentoModoDia").classList.toggle("active", modo === "dia");
    document.getElementById("acompanhamentoModoSemana").classList.toggle("active", modo === "semana");
    document.getElementById("acompanhamentoModoMes").classList.toggle("active", modo === "mes");
    atualizarAgendaAcompanhamento();
}

function moverAcompanhamento(direcao) {
    if (acompanhamentoModo === "dia") {
        acompanhamentoDataAtual.setDate(acompanhamentoDataAtual.getDate() + direcao);
    } else if (acompanhamentoModo === "semana") {
        acompanhamentoDataAtual.setDate(acompanhamentoDataAtual.getDate() + 7 * direcao);
    } else {
        const dia = acompanhamentoDataAtual.getDate();
        const proximoMes = new Date(
            acompanhamentoDataAtual.getFullYear(),
            acompanhamentoDataAtual.getMonth() + direcao,
            1
        );
        const ultimoDia = fimMes(proximoMes).getDate();
        proximoMes.setDate(Math.min(dia, ultimoDia));
        acompanhamentoDataAtual = proximoMes;
    }
    atualizarAgendaAcompanhamento();
}

function irParaHojeAcompanhamento() {
    acompanhamentoDataAtual = new Date();
    acompanhamentoDataAtual.setHours(0,0,0,0);
    atualizarAgendaAcompanhamento();
}

function atualizarAgendaAcompanhamento() {
    const div = document.getElementById("listaAcompanhamentoAgenda");
    if (!div) return;

    const inicio = acompanhamentoModo === "semana"
        ? inicioSemana(acompanhamentoDataAtual)
        : acompanhamentoModo === "mes"
            ? inicioMes(acompanhamentoDataAtual)
            : new Date(acompanhamentoDataAtual);
    const fim = acompanhamentoModo === "mes"
        ? fimMes(acompanhamentoDataAtual)
        : new Date(inicio);
    if (acompanhamentoModo !== "mes") {
        fim.setDate(fim.getDate() + (acompanhamentoModo === "semana" ? 6 : 0));
    }
    const dataInicio = dataISO(inicio);
    const dataFim = dataISO(fim);
    const eventos = [];

    acompanhamentos.forEach(item => {
        [
            ["admission_date", "Admissão"],
            ["integration_date", "Integração"],
            ["training_start_date", "Início do treinamento"],
            ["training_end_date", "Fim do treinamento"],
            ["withdrawal_date", `Desistência na etapa ${item.withdrawal_stage || ""}`]
        ].forEach(([key, label]) => {
            if (item[key]) {
                eventos.push({
                    data: item[key],
                    etapa: label,
                    candidato: item.candidate_name,
                    vaga: item.job_vacancy,
                    operacao: item.operation
                });
            }
        });
    });

    const filtrados = eventos
        .filter(evento => evento.data >= dataInicio && evento.data <= dataFim)
        .sort((a, b) => (a.data + a.candidato).localeCompare(b.data + b.candidato));
    const periodo = acompanhamentoModo === "dia"
        ? acompanhamentoDataAtual.toLocaleDateString("pt-BR", {
            weekday:"long", day:"2-digit", month:"long", year:"numeric"
        })
        : acompanhamentoModo === "mes"
            ? inicio.toLocaleDateString("pt-BR", {month:"long", year:"numeric"})
            : `${inicio.toLocaleDateString("pt-BR", {day:"2-digit", month:"2-digit"})} a ${fim.toLocaleDateString("pt-BR", {day:"2-digit", month:"2-digit", year:"numeric"})}`;

    document.getElementById("acompanhamentoPeriodo").textContent = periodo;
    document.getElementById("acompanhamentoData").value = dataISO(acompanhamentoDataAtual);
    document.getElementById("acompanhamentoTotal").textContent = acompanhamentos.length;
    document.getElementById("acompanhamentoEventos").textContent = filtrados.length;
    document.getElementById("acompanhamentoDesistencias").textContent =
        acompanhamentos.filter(item => item.withdrawal_stage).length;

    div.replaceChildren();
    if (!filtrados.length) {
        div.innerHTML = '<div class="agenda-vazio">Nenhuma etapa marcada neste período.</div>';
        return;
    }

    let dataRenderizada = "";
    filtrados.forEach(evento => {
        if (acompanhamentoModo !== "dia" && evento.data !== dataRenderizada) {
            dataRenderizada = evento.data;
            const titulo = document.createElement("div");
            titulo.className = "agenda-dia-titulo";
            titulo.textContent = new Date(`${evento.data}T12:00:00`).toLocaleDateString(
                "pt-BR", {weekday:"long", day:"2-digit", month:"long"}
            );
            div.appendChild(titulo);
        }

        const card = document.createElement("div");
        card.className = "agenda-card";
        const etapa = document.createElement("div");
        etapa.className = "agenda-hora";
        etapa.textContent = evento.etapa;
        const info = document.createElement("div");
        info.className = "agenda-card-info";
        const nome = document.createElement("strong");
        nome.textContent = evento.candidato;
        const detalhe = document.createElement("p");
        detalhe.textContent = `${evento.operacao} · ${evento.vaga}`;
        info.append(nome, detalhe);
        card.append(etapa, info);
        div.appendChild(card);
    });
}

function renderizarAcompanhamentos() {
    const lista = document.getElementById("listaAcompanhamentos");
    if (!lista) return;
    lista.replaceChildren();
    if (!acompanhamentos.length) {
        lista.innerHTML = '<div class="agenda-vazio">Ainda não há candidatos aprovados com operação vinculada.</div>';
        atualizarAgendaAcompanhamento();
        return;
    }

    acompanhamentos.forEach(item => {
        const card = document.createElement("article");
        card.className = "acompanhamento-card";
        card.dataset.followupId = item.id;

        const topo = document.createElement("div");
        topo.className = "acompanhamento-card-top";
        const identificacao = document.createElement("div");
        const nome = document.createElement("h3");
        nome.textContent = item.candidate_name;
        const detalhe = document.createElement("p");
        detalhe.textContent = `${item.operation} · ${item.job_vacancy} · CPF ${item.cpf}`;
        identificacao.append(nome, detalhe);
        const badge = document.createElement("span");
        badge.className = "acompanhamento-badge";
        badge.textContent = item.withdrawal_stage
            ? `Desistiu na etapa ${item.withdrawal_stage.toLowerCase()}`
            : "Em andamento";
        topo.append(identificacao, badge);
        card.appendChild(topo);

        const fields = document.createElement("div");
        fields.className = "acompanhamento-fields";
        const dateInputs = {};
        [
            ["Data da admissão", "admission_date"],
            ["Data da integração", "integration_date"],
            ["Início do treinamento", "training_start_date"],
            ["Fim do treinamento", "training_end_date"]
        ].forEach(([labelText, key]) => {
            const field = document.createElement("div");
            field.className = "acompanhamento-field";
            const label = document.createElement("label");
            label.textContent = labelText;
            const input = document.createElement("input");
            input.type = "date";
            input.value = item[key] || "";
            input.setAttribute("aria-label", `${labelText} de ${item.candidate_name}`);
            dateInputs[key] = input;
            field.append(label, input);
            fields.appendChild(field);
        });

        const stageField = document.createElement("div");
        stageField.className = "acompanhamento-field";
        const stageLabel = document.createElement("label");
        stageLabel.textContent = "Desistiu em qual etapa?";
        const stageSelect = document.createElement("select");
        stageSelect.add(new Option("Não desistiu", ""));
        ["Admissão", "Integração", "Treinamento"].forEach(stage => {
            stageSelect.add(new Option(stage, stage));
        });
        stageSelect.value = item.withdrawal_stage || "";
        stageSelect.setAttribute("aria-label", `Etapa da desistência de ${item.candidate_name}`);
        stageField.append(stageLabel, stageSelect);
        fields.appendChild(stageField);

        const withdrawalField = document.createElement("div");
        withdrawalField.className = "acompanhamento-field";
        const withdrawalLabel = document.createElement("label");
        withdrawalLabel.textContent = "Data da desistência";
        const withdrawalInput = document.createElement("input");
        withdrawalInput.type = "date";
        withdrawalInput.value = item.withdrawal_date || "";
        withdrawalInput.disabled = !stageSelect.value;
        withdrawalInput.required = Boolean(stageSelect.value);
        withdrawalInput.setAttribute("aria-label", `Data da desistência de ${item.candidate_name}`);
        stageSelect.addEventListener("change", () => {
            withdrawalInput.disabled = !stageSelect.value;
            withdrawalInput.required = Boolean(stageSelect.value);
            if (!stageSelect.value) withdrawalInput.value = "";
        });
        withdrawalField.append(withdrawalLabel, withdrawalInput);
        fields.appendChild(withdrawalField);
        card.appendChild(fields);

        const actions = document.createElement("div");
        actions.className = "acompanhamento-save";
        const save = document.createElement("button");
        save.type = "button";
        save.textContent = "Salvar acompanhamento";
        const feedback = document.createElement("span");
        feedback.className = "acompanhamento-feedback";
        actions.append(save, feedback);
        card.appendChild(actions);

        save.addEventListener("click", async () => {
            feedback.className = "acompanhamento-feedback";
            feedback.textContent = "";
            if (stageSelect.value && !withdrawalInput.value) {
                feedback.classList.add("error");
                feedback.textContent = "Informe a data da desistência.";
                withdrawalInput.focus();
                return;
            }
            if (
                dateInputs.training_start_date.value &&
                dateInputs.training_end_date.value &&
                dateInputs.training_start_date.value > dateInputs.training_end_date.value
            ) {
                feedback.classList.add("error");
                feedback.textContent = "O fim do treinamento não pode ser antes do início.";
                dateInputs.training_end_date.focus();
                return;
            }

            save.disabled = true;
            save.textContent = "Salvando...";
            try {
                const updated = await apiFetch(`/candidate-followups/${encodeURIComponent(item.id)}`, {
                    method: "PUT",
                    body: JSON.stringify({
                        admission_date: dateInputs.admission_date.value || null,
                        integration_date: dateInputs.integration_date.value || null,
                        training_start_date: dateInputs.training_start_date.value || null,
                        training_end_date: dateInputs.training_end_date.value || null,
                        withdrawal_stage: stageSelect.value || null,
                        withdrawal_date: withdrawalInput.value || null
                    })
                });
                acompanhamentos = acompanhamentos.map(record => record.id === updated.id ? updated : record);
                renderizarAcompanhamentos();
                const updatedCard = lista.querySelector(`[data-followup-id="${updated.id}"]`);
                const updatedFeedback = updatedCard.querySelector(".acompanhamento-feedback");
                updatedFeedback.classList.add("success");
                updatedFeedback.textContent = "Acompanhamento salvo.";
            } catch (error) {
                feedback.classList.add("error");
                feedback.textContent = error.message;
                save.disabled = false;
                save.textContent = "Salvar acompanhamento";
            }
        });
        lista.appendChild(card);
    });
    atualizarAgendaAcompanhamento();
}

async function carregarAcompanhamentos() {
    const lista = document.getElementById("listaAcompanhamentos");
    if (!lista) return;
    try {
        acompanhamentos = await apiFetch("/candidate-followups");
        renderizarAcompanhamentos();
    } catch (error) {
        lista.textContent = `Não foi possível carregar os acompanhamentos: ${error.message}`;
    }
}

document.getElementById("acompanhamentoData").addEventListener("change", event => {
    if (!event.target.value) return;
    acompanhamentoDataAtual = new Date(`${event.target.value}T00:00:00`);
    atualizarAgendaAcompanhamento();
});
document.getElementById("acompanhamentoData").value = dataISO(acompanhamentoDataAtual);
document.querySelectorAll('[data-action="move-period"]').forEach(button => {
    button.addEventListener("click", () => moverAcompanhamento(Number(button.dataset.offset)));
});
document.querySelector('[data-action="today"]').addEventListener("click", irParaHojeAcompanhamento);
document.querySelectorAll('[data-action="set-mode"]').forEach(button => {
    button.addEventListener("click", () => alterarModoAcompanhamento(button.dataset.mode));
});
carregarAcompanhamentos();
