
const API_BASE = window.SOFTMARKETING_API_URL || "/api";

// ==========================================
// AUTENTICAÇÃO
// ==========================================

async function apiFetch(path, options = {}) {
    if (!accessToken) {
        window.location.replace("/login");
        throw new Error("Sua sessão expirou. Entre novamente.");
    }

    const response = await fetch(`${apiBase}${path}`, {
        ...options,
        headers: {
            Authorization: `Bearer ${accessToken}`,
            ...(options.body ? {"Content-Type": "application/json"} : {}),
            ...options.headers
        }
    });
    const result = response.status === 204 ? null : await response.json();

    if (response.status === 401) {
        sessionStorage.removeItem("accessToken");
        sessionStorage.removeItem("funcionarioLogado");
        window.location.replace("/login");
        throw new Error("Sua sessão expirou. Entre novamente.");
    }
    if (!response.ok) {
        const detail = typeof result.detail === "string"
            ? result.detail
            : Array.isArray(result.detail)
                ? result.detail.map(item => item.msg).join(" ")
                : "Não foi possível concluir a operação.";
        throw new Error(detail);
    }
    return result;
}


// ==========================================
// VARIÁVEIS
// ==========================================

let cargos = [];
let cargoEditando = null;


// ==========================================
// LISTAR CARGOS
// ==========================================

async function carregarCargos() {

    const lista = document.getElementById("listaCargos");

    lista.innerHTML = `
        <tr>
            <td colspan="4" class="empty">
                Carregando cargos...
            </td>
        </tr>
    `;

    try {

        const dados = await apiFetch("/cargos", {
            method: "GET"
        });

        cargos = Array.isArray(dados) ? dados : dados.cargos || [];

        renderizarCargos();

    } catch (error) {

        console.error("Erro ao carregar cargos:", error);

        lista.innerHTML = `
            <tr>
                <td colspan="4" class="empty">
                    Não foi possível carregar os cargos.
                </td>
            </tr>
        `;
    }
}


// ==========================================
// RENDERIZAR CARGOS
// ==========================================

function escaparHTML(valor) {

    return String(valor ?? "").replace(/[&<>"']/g, caractere => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[caractere]);
}

function renderizarCargos() {

    const lista = document.getElementById("listaCargos");

    const pesquisa = document
        .getElementById("pesquisa")
        .value.toLowerCase();

    const filtrados = cargos.filter(cargo =>
        cargo.name.toLowerCase().includes(pesquisa)
    );

    lista.innerHTML = "";

    const nomesNiveis = {
        admin: "Administrador",
        manager: "Gerente",
        recruiter: "Recrutador",
        operacional: "Operacional"
    };

    filtrados.forEach(cargo => {

        const linha = document.createElement("tr");

        linha.innerHTML = `
            <td>
                <strong>${escaparHTML(cargo.name)}</strong>
            </td>

            <td>
                ${escaparHTML(cargo.category)}
            </td>

            <td>
                <span class="level ${escaparHTML(cargo.level)}">
                    ${escaparHTML(
                        nomesNiveis[cargo.level] || cargo.level
                    )}
                </span>
            </td>

            <td>
                <div class="actions">

                    <button
                        type="button"
                        class="btn-edit"
                        data-action="edit"
                        data-id="${Number(cargo.id)}">
                        Editar
                    </button>

                    <button
                        type="button"
                        class="btn-delete"
                        data-action="delete"
                        data-id="${Number(cargo.id)}">
                        Excluir
                    </button>

                </div>
            </td>
        `;

        lista.appendChild(linha);
    });

    if (filtrados.length === 0) {

        lista.innerHTML = `
            <tr>
                <td colspan="4" class="empty">
                    Nenhum cargo encontrado.
                </td>
            </tr>
        `;
    }

    atualizarEstatisticas();
}


// ==========================================
// ATUALIZAR ESTATÍSTICAS
// ==========================================

function atualizarEstatisticas() {

    document.getElementById("totalCargos").textContent =
        cargos.length;

    document.getElementById("totalAdmin").textContent =
        cargos.filter(c => c.level === "admin").length;

    document.getElementById("totalOperacional").textContent =
        cargos.filter(c => c.level === "operacional").length;
}


// ==========================================
// ABRIR E FECHAR MODAL
// ==========================================

function abrirModal() {

    cargoEditando = null;

    document.getElementById("formCargo").reset();

    document.getElementById("tituloModal").textContent =
        "Cadastrar novo cargo";

    document.getElementById("modalCargo").classList.add("active");
}

function fecharModal() {

    document.getElementById("modalCargo").classList.remove("active");

    cargoEditando = null;
}


// ==========================================
// EDITAR CARGO
// ==========================================

function editarCargo(id) {

    const cargo = cargos.find(c => c.id === id);

    if (!cargo) return;

    cargoEditando = id;

    document.getElementById("nomeCargo").value = cargo.name;
    document.getElementById("categoria").value = cargo.category;
    document.getElementById("nivel").value = cargo.level;

    document.getElementById("tituloModal").textContent =
        "Editar cargo";

    document.getElementById("modalCargo").classList.add("active");
}


// ==========================================
// SALVAR CARGO (POST / PUT)
// ==========================================

async function salvarCargo(event) {

    event.preventDefault();

    const nome = document.getElementById("nomeCargo").value.trim();
    const categoria = document.getElementById("categoria").value;
    const nivel = document.getElementById("nivel").value;

    if (!nome || !categoria || !nivel) {
        alert("Preencha todos os campos.");
        return;
    }

    const duplicado = cargos.some(c =>
        c.name.toLowerCase() === nome.toLowerCase() &&
        c.id !== cargoEditando
    );

    if (duplicado) {
        alert("Este cargo já está cadastrado.");
        return;
    }

    const botao = document.querySelector(
        "#formCargo button[type='submit']"
    );

    try {

        botao.disabled = true;
        botao.textContent = "Salvando...";

        const payload = {
            name: nome,
            category: categoria,
            level: nivel
        };

        const editando = cargoEditando !== null;

        const url = editando
            ? `/cargos/${cargoEditando}`
            : "/cargos";

        const dados = await apiFetch(url, {
            method: editando ? "PUT" : "POST",
            body: JSON.stringify(payload)
        });

        fecharModal();

        await carregarCargos();

        alert(
            editando
                ? "Cargo atualizado com sucesso!"
                : "Cargo cadastrado com sucesso!"
        );

    } catch (error) {

        console.error("Erro ao salvar cargo:", error);
        alert(error.message);

    } finally {

        botao.disabled = false;
        botao.textContent = "Salvar cargo";
    }
}


// ==========================================
// EXCLUIR CARGO
// ==========================================

async function excluirCargo(id) {

    const cargo = cargos.find(c => c.id === id);

    if (!cargo) return;

    const confirmar = confirm(
        `Deseja realmente excluir o cargo "${cargo.name}"?`
    );

    if (!confirmar) return;

    try {

        await apiFetch(`/cargos/${id}`, {
            method: "DELETE"
        });

        await carregarCargos();

        alert("Cargo excluído com sucesso!");

    } catch (error) {

        console.error("Erro ao excluir cargo:", error);
        alert(error.message);
    }
}


// ==========================================
// EVENTOS
// ==========================================

document.addEventListener("DOMContentLoaded", () => {

    carregarCargos();

    document
        .getElementById("formCargo")
        .addEventListener("submit", salvarCargo);

    document
        .getElementById("listaCargos")
        .addEventListener("click", event => {

            const botao = event.target.closest("button[data-action]");

            if (!botao) return;

            const id = Number(botao.dataset.id);

            if (botao.dataset.action === "edit") {
                editarCargo(id);
            }

            if (botao.dataset.action === "delete") {
                excluirCargo(id);
            }
        });

});


