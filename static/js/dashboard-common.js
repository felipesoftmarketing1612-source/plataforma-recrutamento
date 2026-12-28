const apiBase = window.SOFTMARKETING_API_URL || "/api";
const accessToken = sessionStorage.getItem("accessToken");
const funcionario = JSON.parse(sessionStorage.getItem("funcionarioLogado") || "null");
const candidateChannel = new BroadcastChannel("softmarketing-candidatos");
const state = {
    candidatos: [],
    recrutadores: [],
    operacoesDisponiveis: [],
    funcionario
};
let reloadCandidates = loadCandidates;

if (!accessToken) window.location.replace("/login");

if (funcionario) {
    const name = document.getElementById("nomeUsuario");
    const avatar = document.getElementById("avatar");
    if (name) name.textContent = funcionario.name;
    if (avatar) avatar.textContent = funcionario.name.substring(0, 2).toUpperCase();
}

async function apiFetch(path, options = {}) {
    const response = await fetch(`${apiBase}${path}`, {
        ...options,
        headers: {
            Authorization: `Bearer ${accessToken}`,
            ...(options.body ? {"Content-Type": "application/json"} : {}),
            ...options.headers
        }
    });
    if (response.status === 204) return null;
    const result = await response.json();
    if (response.status === 401) logout();
    if (!response.ok) {
        throw new Error(typeof result.detail === "string" ? result.detail : "Não foi possível concluir a operação.");
    }
    return result;
}

function fromApi(candidate) {
    return {
        id: candidate.id,
        nome: candidate.name,
        email: candidate.email || "",
        telefone: candidate.phone || "",
        cpf: candidate.cpf,
        endereco: candidate.address || "",
        nascimento: candidate.birth_date || "",
        observacoes: candidate.notes || "",
        motivoReprovacao: candidate.rejection_reason || "",
        vaga: candidate.job_vacancy,
        data: candidate.interview_date,
        horario: candidate.interview_time,
        recrutador: candidate.recruiter_name,
        status: candidate.status,
        operacoes: candidate.operations || []
    };
}

function toApi(candidate) {
    return {
        name: candidate.nome,
        email: candidate.email || null,
        phone: candidate.telefone || null,
        cpf: candidate.cpf,
        address: candidate.endereco || null,
        birth_date: candidate.nascimento || null,
        notes: candidate.observacoes || null,
        rejection_reason: candidate.motivoReprovacao || null,
        job_vacancy: candidate.vaga,
        interview_date: candidate.data,
        interview_time: candidate.horario,
        recruiter_name: candidate.recrutador,
        status: candidate.status,
        operations: candidate.operacoes || []
    };
}

function formatarData(data) {
    if (!data) return "Não informado";
    const [ano, mes, dia] = data.split("-");
    return `${dia}/${mes}/${ano}`;
}

function dataISO(data) {
    const ano = data.getFullYear();
    const mes = String(data.getMonth() + 1).padStart(2, "0");
    const dia = String(data.getDate()).padStart(2, "0");
    return `${ano}-${mes}-${dia}`;
}

function publishData() {
    candidateChannel.postMessage({
        tipo: "dados",
        candidatos: state.candidatos,
        operacoesDisponiveis: state.operacoesDisponiveis
    });
}

async function loadCandidates() {
    state.candidatos = (await apiFetch("/candidates")).map(fromApi);
    document.dispatchEvent(new CustomEvent("recruitment:candidates-updated"));
    publishData();
    return state.candidatos;
}

async function loadRecruiters() {
    state.recrutadores = await apiFetch("/recruiters");
    return state.recrutadores;
}

async function loadOperations() {
    state.operacoesDisponiveis = await apiFetch("/operations");
    publishData();
    return state.operacoesDisponiveis;
}

function setReloadCandidates(handler) {
    reloadCandidates = handler;
}

async function refreshOtherTabs() {
    candidateChannel.postMessage({tipo: "atualizar"});
    publishData();
}

function logout() {
    sessionStorage.removeItem("accessToken");
    sessionStorage.removeItem("funcionarioLogado");
    window.location.href = "/login";
}

document.querySelectorAll('[data-action="logout"]').forEach(button => {
    button.addEventListener("click", logout);
});

candidateChannel.onmessage = async event => {
    const message = event.data;
    if (!message) return;
    if (message.tipo === "solicitar") {
        publishData();
        return;
    }
    if (message.tipo === "atualizar") {
        try {
            await reloadCandidates();
        } catch (error) {
            alert(error.message);
        }
        return;
    }
    if (message.tipo !== "atualizarCpf" && message.tipo !== "atualizarOperacoes") return;

    let candidate = state.candidatos.find(item => String(item.id) === String(message.id));
    if (!candidate) {
        await loadCandidates();
        candidate = state.candidatos.find(item => String(item.id) === String(message.id));
    }
    if (!candidate) return;

    try {
        const updated = message.tipo === "atualizarCpf"
            ? {...candidate, cpf: message.cpf}
            : {...candidate, operacoes: message.operacoes};
        await apiFetch(`/candidates/${encodeURIComponent(candidate.id)}`, {
            method: "PATCH",
            body: JSON.stringify(toApi(updated))
        });
        await reloadCandidates();
        await refreshOtherTabs();
        if (message.tipo === "atualizarOperacoes") {
            candidateChannel.postMessage({tipo: "resultadoOperacoes", id: candidate.id, sucesso: true});
        }
    } catch (error) {
        await reloadCandidates();
        await refreshOtherTabs();
        if (message.tipo === "atualizarCpf") {
            alert("Não foi possível salvar o CPF: " + error.message);
        } else {
            candidateChannel.postMessage({
                tipo: "resultadoOperacoes",
                id: candidate.id,
                sucesso: false,
                mensagem: error.message
            });
        }
    }
};

window.RecruitmentApp = {
    state,
    apiFetch,
    fromApi,
    toApi,
    formatarData,
    dataISO,
    loadCandidates,
    loadRecruiters,
    loadOperations,
    setReloadCandidates,
    refreshOtherTabs
};
