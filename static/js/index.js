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
    if (response.status === 401) { sair(); }
    if (!response.ok) throw new Error(typeof result.detail === "string" ? result.detail : "Não foi possível concluir a operação.");
    return result;
};

const fromApi = c => ({
    id: c.id, nome: c.name, email: c.email || "", telefone: c.phone || "",
    cpf: c.cpf, endereco: c.address || "", nascimento: c.birth_date || "",
    observacoes: c.notes || "", vaga: c.job_vacancy, data: c.interview_date,
    horario: c.interview_time, recrutador: c.recruiter_name, status: c.status,
    operacoes: c.operations || []
});

const toApi = c => ({
    name: c.nome, email: c.email || null, phone: c.telefone || null, cpf: c.cpf,
    address: c.endereco || null, birth_date: c.nascimento || null,
    notes: c.observacoes || null, job_vacancy: c.vaga, interview_date: c.data,
    interview_time: c.horario, recruiter_name: c.recrutador, status: c.status,
    operations: c.operacoes || []
});

let candidatos = [];
let recrutadores = [];
let operacoesDisponiveis = [];

function abrirInformacoes() {
    window.open("/informacoes-candidatos", "_blank");
}

function abrirFichaValidacao() {
    window.open("/ficha-validacao", "_blank");
}

function renderizarListaRecrutadores() {
    const lista = document.getElementById("listaRecrutadores");
    if (!lista) return;
    lista.innerHTML = "";
    if (!recrutadores.length) {
        lista.textContent = "Nenhum recrutador cadastrado.";
        return;
    }
    recrutadores.forEach(nome => {
        const tag = document.createElement("span");
        tag.className = "recrutador-tag";
        tag.textContent = nome;
        lista.appendChild(tag);
    });
}

const funcionario = JSON.parse(
    sessionStorage.getItem("funcionarioLogado") || "null"
);

if (funcionario) {
    document.getElementById("nomeUsuario").textContent = funcionario.name;
    document.getElementById("avatar").textContent =
        funcionario.name.substring(0,2).toUpperCase();
}

function atualizarIndicadoresPeriodo() {
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);

    // Usa a data local no formato AAAA-MM-DD para comparar com o campo da entrevista.
    const hojeISO = dataISO(hoje);

    const inicioSemana = new Date(hoje);
    inicioSemana.setHours(0, 0, 0, 0);
    const dia = inicioSemana.getDay();
    inicioSemana.setDate(inicioSemana.getDate() - (dia === 0 ? 6 : dia - 1));
    const fimSemana = new Date(inicioSemana);
    fimSemana.setDate(fimSemana.getDate() + 7);

    const inicioMes = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
    const fimMes = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 1);
    let diaTotal = 0;
    let semana = 0;
    let mes = 0;

    candidatos.forEach(c => {
        if (!c.data) return;
        if (c.data === hojeISO) diaTotal++;
        const partes = c.data.split("-").map(Number);
        if (partes.length !== 3 || partes.some(Number.isNaN)) return;
        const data = new Date(partes[0], partes[1] - 1, partes[2]);
        if (data >= inicioSemana && data < fimSemana) semana++;
        if (data >= inicioMes && data < fimMes) mes++;
    });

    const diaEl = document.getElementById("totalDia");
    const semanaEl = document.getElementById("totalSemana");
    const mesEl = document.getElementById("totalMes");
    if (diaEl) diaEl.textContent = diaTotal;
    if (semanaEl) semanaEl.textContent = semana;
    if (mesEl) mesEl.textContent = mes;
}

function atualizar() {

    const pesquisa = document.getElementById("pesquisa")
        .value.toLowerCase();

    const filtro = document.getElementById("filtro").value;

    const filtrados = candidatos.filter(c =>
        c.nome.toLowerCase().includes(pesquisa) &&
        (!filtro || c.status === filtro)
    );

    const lista = document.getElementById("lista");
    lista.innerHTML = "";

    filtrados.forEach(c => {

        const classe = {
            "Agendado":"agendado",
            "Aprovado":"aprovado",
            "Reprovado":"reprovado",
            "Desistiu":"desistiu",
            "Não compareceu":"faltou",
            "Declinou":"declinou",
            "Banco de Talentos":"banco"
        }[c.status];

        const tr = document.createElement("tr");

        const nomeTd = document.createElement("td");
        const nome = document.createElement("div");
        nome.className = "candidate-name";
        nome.textContent = c.nome;

        const email = document.createElement("div");
        email.className = "candidate-email";
        email.textContent = c.email || "";

        nomeTd.append(nome, email);

        const valores = [
            c.vaga,
            formatarData(c.data),
            c.recrutador
        ];

        tr.appendChild(nomeTd);

        valores.forEach(valor => {
            const td = document.createElement("td");
            td.textContent = valor;
            tr.appendChild(td);
        });

        const statusTd = document.createElement("td");
        const badge = document.createElement("span");
        badge.className = "status " + classe;
        badge.textContent = c.status;
        statusTd.appendChild(badge);

        tr.appendChild(statusTd);
        const actions = document.createElement("td");
        const edit = document.createElement("button");
        edit.type = "button";
        edit.textContent = "Editar";
        edit.addEventListener("click", () => editarCandidato(c));
        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "Excluir";
        remove.style.marginLeft = "6px";
        remove.addEventListener("click", () => excluirCandidato(c));
        if (c.status !== "Banco de Talentos") {
            const banco = document.createElement("button");
            banco.type = "button";
            banco.textContent = "Enviar ao banco";
            banco.style.marginLeft = "6px";
            banco.addEventListener("click", () => enviarAoBanco(c));
            actions.append(edit, banco, remove);
        } else {
            actions.append(edit, remove);
        }
        tr.appendChild(actions);
        lista.appendChild(tr);
    });

    if (!filtrados.length) {
        lista.innerHTML = '<tr><td colspan="6">Nenhum candidato encontrado.</td></tr>';
    }

    document.getElementById("quantidade").textContent =
        filtrados.length + " registros";

    document.getElementById("total").textContent = candidatos.length;

    document.getElementById("agendados").textContent =
        candidatos.filter(c => c.status === "Agendado").length;

    document.getElementById("aprovados").textContent =
        candidatos.filter(c => c.status === "Aprovado").length;

    document.getElementById("reprovados").textContent =
        candidatos.filter(c => c.status === "Reprovado").length;

    atualizarIndicadoresPeriodo();
    atualizarAgenda();
    atualizarGraficos();
}

function atualizarGraficos() {
    const mesAtual = new Date();
    const grupos = [...document.querySelectorAll(".chart .bar-group")].map(grupo => {
        const offset = Number(grupo.dataset.monthOffset);
        const mes = new Date(mesAtual.getFullYear(), mesAtual.getMonth() - offset, 1);
        const total = candidatos.filter(c => {
            if (!c.data) return false;
            const data = new Date(`${c.data}T12:00:00`);
            return data.getFullYear() === mes.getFullYear() && data.getMonth() === mes.getMonth();
        }).length;
        grupo.querySelector(".bar").style.height = `${total ? 100 : 0}%`;
        grupo.querySelector("small").textContent = mes.toLocaleDateString("pt-BR", {month: "short"}).replace(".", "");
        return total;
    });
    const maximo = Math.max(1, ...grupos);
    document.querySelectorAll(".chart .bar-group").forEach((grupo, index) => {
        grupo.querySelector(".bar").style.height = `${grupos[index] ? (grupos[index] / maximo) * 100 : 0}%`;
        grupo.querySelector(".bar").classList.toggle("active", Number(grupo.dataset.monthOffset) === 0);
    });

    const status = {
        Aprovado: "Aprovados",
        Reprovado: "Reprovados",
        Desistiu: "Desistentes",
        Agendado: "Agendados"
    };
    const total = candidatos.length;
    Object.entries(status).forEach(([nome, id]) => {
        const count = candidatos.filter(c => c.status === nome).length;
        const suffix = id === "Aprovados" ? "Aprovados" : id === "Reprovados" ? "Reprovados" : id;
        document.getElementById(`funil${suffix}`).textContent = count;
        document.getElementById(`barra${suffix}`).style.width = `${total ? (count / total) * 100 : 0}%`;
    });
}

function formatarData(data) {
    if (!data) return "Não informado";
    const [ano, mes, dia] = data.split("-");
    return `${dia}/${mes}/${ano}`;
}


let agendaModo = "dia";
let agendaDataAtual = new Date();
agendaDataAtual.setHours(0,0,0,0);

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

function alterarModoAgenda(modo) {
    agendaModo = modo;
    document.getElementById("modoDia").classList.toggle("active", modo === "dia");
    document.getElementById("modoSemana").classList.toggle("active", modo === "semana");
    atualizarAgenda();
}

function moverAgenda(direcao) {
    if (agendaModo === "dia") {
        agendaDataAtual.setDate(agendaDataAtual.getDate() + direcao);
    } else {
        agendaDataAtual.setDate(agendaDataAtual.getDate() + (7 * direcao));
    }
    document.getElementById("agendaData").value = dataISO(agendaDataAtual);
    atualizarAgenda();
}

function irParaHoje() {
    agendaDataAtual = new Date();
    agendaDataAtual.setHours(0,0,0,0);
    document.getElementById("agendaData").value = dataISO(agendaDataAtual);
    atualizarAgenda();
}

function preencherFiltroRecrutador() {
    const select = document.getElementById("agendaRecrutador");
    const atual = select.value;
    const nomes = [...recrutadores];
    select.innerHTML = '<option value="">Todos os recrutadores</option>';
    nomes.forEach(nome => {
        const option = document.createElement("option");
        option.value = nome;
        option.textContent = nome;
        select.appendChild(option);
    });

    // Um usuário autenticado vê somente a própria agenda.
    if (funcionario && funcionario.name) {
        const nomeLogado = funcionario.name;
        if (!nomes.includes(nomeLogado)) {
            const option = document.createElement("option");
            option.value = nomeLogado;
            option.textContent = nomeLogado;
            select.appendChild(option);
        }
        select.value = nomeLogado;
        select.disabled = true;
        document.getElementById("agendaResponsavel").textContent = "Agenda individual de " + nomeLogado;
    } else {
        select.disabled = false;
        select.value = nomes.includes(atual) ? atual : "";
        document.getElementById("agendaResponsavel").textContent = "Visão demonstrativa — selecione um recrutador";
    }
}

function atualizarAgenda() {
    const div = document.getElementById("listaAgenda");
    if (!div) return;

    const filtroRecrutador = document.getElementById("agendaRecrutador").value;
    const inicio = agendaModo === "semana" ? inicioSemana(agendaDataAtual) : new Date(agendaDataAtual);
    const fim = new Date(inicio);
    fim.setDate(fim.getDate() + (agendaModo === "semana" ? 6 : 0));
    fim.setHours(23,59,59,999);

    const dataInicio = dataISO(inicio);
    const dataFim = dataISO(fim);

    let agenda = candidatos.filter(c =>
        c.status === "Agendado" &&
        c.data >= dataInicio &&
        c.data <= dataFim &&
        (!filtroRecrutador || c.recrutador === filtroRecrutador)
    ).sort((a,b) => (a.data + (a.horario || "")).localeCompare(b.data + (b.horario || "")));

    const opcoesData = {day:"2-digit", month:"2-digit"};
    const periodo = agendaModo === "dia"
        ? agendaDataAtual.toLocaleDateString("pt-BR", {weekday:"long", day:"2-digit", month:"long", year:"numeric"})
        : `${inicio.toLocaleDateString("pt-BR", opcoesData)} a ${fim.toLocaleDateString("pt-BR", {day:"2-digit",month:"2-digit",year:"numeric"})}`;
    document.getElementById("agendaPeriodo").textContent = periodo;
    document.getElementById("agendaTotal").textContent = agenda.length;
    document.getElementById("agendaNomeRecrutador").textContent = filtroRecrutador || "Todos";
    document.getElementById("agendaData").value = dataISO(agendaDataAtual);

    const agora = new Date();
    const proxima = agenda.find(c => new Date(`${c.data}T${c.horario || "00:00"}`) >= agora);
    document.getElementById("agendaProxima").textContent = proxima ? proxima.horario : (agenda.length ? "Ver agenda" : "—");

    div.innerHTML = "";
    if (!agenda.length) {
        div.innerHTML = '<div class="agenda-vazio">Nenhuma entrevista agendada neste período.</div>';
        return;
    }

    let diaRenderizado = "";
    agenda.forEach(c => {
        if (agendaModo === "semana" && c.data !== diaRenderizado) {
            diaRenderizado = c.data;
            const titulo = document.createElement("div");
            titulo.className = "agenda-dia-titulo";
            const data = new Date(`${c.data}T12:00:00`);
            titulo.textContent = data.toLocaleDateString("pt-BR", {weekday:"long", day:"2-digit", month:"long"});
            div.appendChild(titulo);
        }

        const card = document.createElement("div");
        card.className = "agenda-card";
        const hora = document.createElement("div");
        hora.className = "agenda-hora";
        hora.textContent = c.horario || "--:--";

        const info = document.createElement("div");
        info.className = "agenda-card-info";
        const nome = document.createElement("strong");
        nome.textContent = c.nome;
        const detalhe = document.createElement("p");
        detalhe.textContent = `${c.vaga || "Vaga não informada"} • ${c.recrutador || "Sem recrutador"}${c.email ? " • " + c.email : ""}`;
        info.append(nome, detalhe);
        card.append(hora, info);
        div.appendChild(card);
    });
}

function atualizarRelatorio() {
    const inicio = document.getElementById("relatorioInicio").value;
    const fim = document.getElementById("relatorioFim").value;
    const selectRecrutador = document.getElementById("relatorioRecrutador");
    const recrutadorSelecionado = selectRecrutador.value;
    const status = document.getElementById("relatorioStatus").value;

    if (inicio && fim && inicio > fim) {
        alert("A data inicial não pode ser maior que a data final.");
        return;
    }

    const nomes = [...new Set(candidatos.map(c => c.recrutador).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, "pt-BR"));
    selectRecrutador.innerHTML = '<option value="">Todos</option>';
    nomes.forEach(nome => {
        const option = document.createElement("option");
        option.value = nome;
        option.textContent = nome;
        selectRecrutador.appendChild(option);
    });
    selectRecrutador.value = nomes.includes(recrutadorSelecionado) ? recrutadorSelecionado : "";

    const filtrados = candidatos.filter(c => {
        if (!c.data) return false;
        if (inicio && c.data < inicio) return false;
        if (fim && c.data > fim) return false;
        if (recrutadorSelecionado && c.recrutador !== recrutadorSelecionado) return false;
        if (status && c.status !== status) return false;
        return true;
    });
    const contar = nome => filtrados.filter(c => c.status === nome).length;

    document.getElementById("relTotal").textContent = filtrados.length;
    document.getElementById("relAprovados").textContent = contar("Aprovado");
    document.getElementById("relReprovados").textContent = contar("Reprovado");
    document.getElementById("relAgendados").textContent = contar("Agendado");
    document.getElementById("relDesistiu").textContent = contar("Desistiu");
    document.getElementById("relFaltas").textContent = contar("Não compareceu");

    const tabela = document.getElementById("tabelaRelatorio");
    tabela.innerHTML = "";
    filtrados.sort((a, b) => (a.data + (a.horario || "")).localeCompare(b.data + (b.horario || "")));

    if (!filtrados.length) {
        const linha = tabela.insertRow();
        const celula = linha.insertCell();
        celula.colSpan = 6;
        celula.textContent = "Nenhum candidato encontrado para os filtros selecionados.";
    } else {
        filtrados.forEach(c => {
            const linha = tabela.insertRow();
            [c.nome, c.vaga, formatarData(c.data), c.horario, c.recrutador, c.status]
                .forEach(valor => {
                    const celula = linha.insertCell();
                    celula.textContent = valor || "Não informado";
                });
        });
    }
}

function editarCandidato(c) {
    document.getElementById("tituloFormulario").textContent = "Editar candidato";
    document.getElementById("candidateId").value = c.id;
    document.getElementById("nome").value = c.nome;
    document.getElementById("email").value = c.email;
    document.getElementById("telefone").value = c.telefone;
    document.getElementById("cpf").value = c.cpf;
    document.getElementById("endereco").value = c.endereco;
    document.getElementById("nascimento").value = c.nascimento;
    document.getElementById("observacoes").value = c.observacoes;
    document.getElementById("data").value = c.data;
    document.getElementById("horario").value = (c.horario || "").slice(0, 5);
    document.getElementById("recrutador").value = c.recrutador;
    document.getElementById("status").value = c.status;
    Array.from(document.getElementById("operacoes").options).forEach(option => {
        option.selected = (c.operacoes || []).includes(option.value);
    });
    abrirModal();
}

async function enviarAoBanco(c) {
    if (!confirm(`Enviar ${c.nome} para o Banco de Talentos?`)) return;
    try {
        await apiFetch(`/candidates/${encodeURIComponent(c.id)}`, {
            method: "PATCH",
            body: JSON.stringify(toApi({...c, status: "Banco de Talentos"}))
        });
        await carregarCandidatos();
        publicarParaOutrasAbas();
    } catch (error) {
        alert(error.message);
    }
}

async function excluirCandidato(c) {
    if (!confirm(`Excluir o cadastro de ${c.nome}?`)) return;
    try {
        await apiFetch(`/candidates/${encodeURIComponent(c.id)}`, {method: "DELETE"});
        await carregarCandidatos();
        publicarParaOutrasAbas();
    } catch (error) {
        alert(error.message);
    }
}

async function carregarCandidatos() {
    try {
        candidatos = (await apiFetch("/candidates")).map(fromApi);
        atualizar();
    } catch (error) {
        alert(error.message);
    }
}

async function carregarRecrutadores() {
    try {
        recrutadores = await apiFetch("/recruiters");
        recrutadores = recrutadores.map(r => r.name);
        renderizarListaRecrutadores();
        preencherFiltroRecrutador();
        preencherSelectRecrutadores();
        if (funcionario.role === "admin") await carregarAprovacoes();
    } catch (error) {
        alert(error.message);
    }
}

async function carregarOperacoes() {
    try {
        operacoesDisponiveis = await apiFetch("/operations");
        const select = document.getElementById("operacoes");
        select.replaceChildren();
        operacoesDisponiveis.forEach(operation => select.add(new Option(operation, operation)));
        enviarDados();
    } catch (error) {
        alert(error.message);
    }
}

function preencherSelectRecrutadores() {
    ["recrutador", "relatorioRecrutador"].forEach(id => {
        const select = document.getElementById(id);
        const selected = select.value;
        const emptyLabel = id === "recrutador" ? "Selecione um recrutador" : "Todos";
        select.replaceChildren(new Option(emptyLabel, ""));
        recrutadores.forEach(name => select.add(new Option(name, name)));
        select.value = recrutadores.includes(selected) ? selected : "";
    });
}

async function carregarAprovacoes() {
    const section = document.getElementById("aprovacoes");
    const list = document.getElementById("listaAprovacoes");
    section.hidden = false;
    try {
        const pending = await apiFetch("/auth/pending");
        list.replaceChildren();
        if (!pending.length) {
            list.textContent = "Nenhum cadastro aguardando aprovação.";
            return;
        }
        pending.forEach(recruiter => {
            const row = document.createElement("span");
            row.className = "recrutador-tag";
            row.textContent = `${recruiter.name} (${recruiter.email}) `;
            const approve = document.createElement("button");
            approve.type = "button";
            approve.className = "recrutador-aprovar";
            approve.textContent = "Aprovar";
            approve.addEventListener("click", async () => {
                try {
                    await apiFetch(`/auth/${recruiter.id}/approve`, {method: "PATCH"});
                    await carregarRecrutadores();
                } catch (error) {
                    alert(error.message);
                }
            });
            const reject = document.createElement("button");
            reject.type = "button";
            reject.className = "recrutador-recusar";
            reject.textContent = "Recusar";
            reject.addEventListener("click", async () => {
                if (!confirm(`Recusar o cadastro de ${recruiter.name}? O recrutador poderá se cadastrar novamente.`)) return;
                try {
                    await apiFetch(`/auth/${recruiter.id}/pending`, {method: "DELETE"});
                    await carregarAprovacoes();
                } catch (error) {
                    alert(error.message);
                }
            });
            row.appendChild(approve);
            row.appendChild(reject);
            list.appendChild(row);
        });
    } catch (error) {
        alert(error.message);
    }
}

const canalCandidatos = new BroadcastChannel("softmarketing-candidatos");
function enviarDados() {
    canalCandidatos.postMessage({tipo: "dados", candidatos, operacoesDisponiveis});
}
function publicarParaOutrasAbas() {
    canalCandidatos.postMessage({tipo: "atualizar"});
    enviarDados();
}
canalCandidatos.onmessage = async event => {
    const msg = event.data;
    if (msg?.tipo === "solicitar") {
        enviarDados();
    } else if (msg?.tipo === "atualizar") {
        await carregarCandidatos();
    } else if (msg?.tipo === "atualizarCpf") {
        const c = candidatos.find(x => String(x.id) === String(msg.id));
        if (!c) return;
        try {
            await apiFetch(`/candidates/${encodeURIComponent(c.id)}`, {
                method: "PATCH",
                body: JSON.stringify(toApi({...c, cpf: msg.cpf}))
            });
            await carregarCandidatos();
            publicarParaOutrasAbas();
        } catch (error) {
            alert("Não foi possível salvar o CPF: " + error.message);
            await carregarCandidatos();
            publicarParaOutrasAbas();
        }
    } else if (msg?.tipo === "atualizarOperacoes") {
        const c = candidatos.find(x => String(x.id) === String(msg.id));
        if (!c) return;
        try {
            await apiFetch(`/candidates/${encodeURIComponent(c.id)}`, {
                method: "PATCH",
                body: JSON.stringify(toApi({...c, operacoes: msg.operacoes}))
            });
            await carregarCandidatos();
            publicarParaOutrasAbas();
            canalCandidatos.postMessage({tipo: "resultadoOperacoes", id: c.id, sucesso: true});
        } catch (error) {
            await carregarCandidatos();
            publicarParaOutrasAbas();
            canalCandidatos.postMessage({
                tipo: "resultadoOperacoes", id: c.id, sucesso: false, mensagem: error.message
            });
        }
    }
};

function baixarRelatorioPDF() {
    const total = Number(document.getElementById("relTotal").textContent);
    if (!total) {
        alert("Gere um relatório com candidatos antes de baixar.");
        return;
    }

    const inicio = document.getElementById("relatorioInicio").value || "Todos";
    const fim = document.getElementById("relatorioFim").value || "Todos";
    const conteudo = document.getElementById("resultadoRelatorio").innerHTML;
    const janela = window.open("", "_blank");
    if (!janela) {
        alert("Permita pop-ups para gerar o PDF.");
        return;
    }

    janela.document.open();
    janela.document.write(`<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="UTF-8">
<title>Relatório de Recrutamento</title>
<link rel="stylesheet" href="${window.location.origin}/static/css/report.css"></head><body>
<h2>Relatório de Recrutamento</h2>
<div class="periodo">Período: ${inicio} até ${fim}<br>Emitido em: ${new Date().toLocaleDateString("pt-BR")}</div>
${conteudo}
<script>window.onload=function(){window.print();};<\/script>
</body></html>`);
    janela.document.close();
}

function abrirModal() {
    document.getElementById("modal").style.display = "flex";
}

function fecharModal() {
    document.getElementById("modal").style.display = "none";
    document.getElementById("form").reset();
    document.getElementById("tituloFormulario").textContent = "Cadastrar entrevista";
}

document.getElementById("form").addEventListener("submit", async e => {
    e.preventDefault();

    const candidato = {
        nome: document.getElementById("nome").value.trim(),
        email: document.getElementById("email").value.trim(),
        telefone: document.getElementById("telefone").value.trim(),
        cpf: document.getElementById("cpf").value.trim(),
        endereco: document.getElementById("endereco").value.trim(),
        nascimento: document.getElementById("nascimento").value,
        observacoes: document.getElementById("observacoes").value.trim(),
        operacoes: Array.from(document.getElementById("operacoes").selectedOptions, option => option.value),
        vaga: "Operador de Telemarketing",
        data: document.getElementById("data").value,
        horario: document.getElementById("horario").value,
        recrutador: document.getElementById("recrutador").value,
        status: document.getElementById("status").value
    };

    const candidateId = document.getElementById("candidateId").value;
    try {
        await apiFetch(candidateId ? `/candidates/${encodeURIComponent(candidateId)}` : "/candidates", {
            method: candidateId ? "PATCH" : "POST",
            body: JSON.stringify(toApi(candidato))
        });
        e.target.reset();
        document.getElementById("tituloFormulario").textContent = "Cadastrar entrevista";
        fecharModal();
        await carregarCandidatos();
        publicarParaOutrasAbas();
    } catch (error) {
        alert(error.message);
    }
});

document.getElementById("pesquisa").addEventListener("input", atualizar);
document.getElementById("filtro").addEventListener("change", atualizar);
document.getElementById("agendaData").addEventListener("change", e => {
    if (!e.target.value) return;
    agendaDataAtual = new Date(`${e.target.value}T00:00:00`);
    atualizarAgenda();
});
document.getElementById("agendaRecrutador").addEventListener("change", atualizarAgenda);

function irPara(id, elemento) {
    const secao = document.getElementById(id);
    if (!secao) return;
    secao.scrollIntoView({ behavior: "smooth" });

    document.querySelectorAll(".nav-item").forEach(item => item.classList.remove("active"));
    if (elemento) elemento.classList.add("active");
    if (id === "relatorios") atualizarRelatorio();
}

function sair() {
    sessionStorage.removeItem("accessToken");
    sessionStorage.removeItem("funcionarioLogado");
    window.location.href = "/login";
}

document.querySelectorAll(".sidebar .nav-item[data-section]").forEach(item => {
    item.addEventListener("click", () => irPara(item.dataset.section, item));
});

document.querySelectorAll("[data-action]").forEach(element => {
    element.addEventListener("click", () => {
        switch (element.dataset.action) {
            case "open-candidate-info":
                abrirInformacoes();
                break;
            case "open-new-tab":
                window.open(element.dataset.url, "_blank");
                break;
            case "open-validation-sheet":
                abrirFichaValidacao();
                break;
            case "open-candidate-modal":
                abrirModal();
                break;
            case "navigate":
                window.location.href = element.dataset.url;
                break;
            case "logout":
                sair();
                break;
            case "register-recruiter":
                window.open("/login?cadastro=1", "_blank");
                break;
            case "refresh-approvals":
                carregarAprovacoes();
                break;
            case "move-agenda":
                moverAgenda(Number(element.dataset.offset));
                break;
            case "agenda-today":
                irParaHoje();
                break;
            case "agenda-mode":
                alterarModoAgenda(element.dataset.mode);
                break;
            case "generate-report":
                atualizarRelatorio();
                break;
            case "download-report":
                baixarRelatorioPDF();
                break;
            case "close-candidate-modal":
                fecharModal();
                break;
        }
    });
});

renderizarListaRecrutadores();
document.getElementById("agendaData").value = dataISO(agendaDataAtual);
if (accessToken && funcionario) {
    document.getElementById("relatorioRecrutador").value = "";
    carregarRecrutadores();
    carregarCandidatos();
    carregarOperacoes();
}
