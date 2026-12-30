const API_BASE = window.SOFTMARKETING_API_URL || "/api";

// Recupera o token JWT armazenado no navegador
function obterToken() {
    return localStorage.getItem("access_token");
}

// Função para realizar requisições autenticadas
async function requisicaoAPI(url, options = {}) {
    const token = obterToken();

    if (!token) {
        window.location.href = "/login";
        throw new Error("Sessão não encontrada.");
    }

    const response = await fetch(url, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`,
            ...options.headers
        }
    });

    if (response.status === 401) {
        localStorage.removeItem("access_token");
        window.location.href = "/login";
        throw new Error("Sessão expirada.");
    }

    const dados = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(dados.detail || "Erro ao comunicar com o servidor.");
    }

    return dados;
}

// Gera as iniciais do nome
function gerarIniciais(nome) {
    if (!nome) return "AD";

    return nome
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map(parte => parte[0].toUpperCase())
        .join("");
}

// Preenche os dados na tela
function preencherPerfil(usuario) {
    document.getElementById("nome").value = usuario.name || "";
    document.getElementById("email").value = usuario.email || "";
    document.getElementById("cargo").value =
        usuario.role === "admin" ? "Administrador" : "Recrutador";

    document.getElementById("nomeUsuario").textContent =
        usuario.name || "Usuário";

    document.getElementById("avatar").textContent =
        gerarIniciais(usuario.name);
}

// Busca os dados do usuário autenticado
async function carregarPerfil() {
    try {
        const dados = await requisicaoAPI(API_URL, {
            method: "GET"
        });

        // Aceita tanto um objeto direto quanto { recruiter: {...} }
        const usuario = dados.recruiter || dados;

        preencherPerfil(usuario);

    } catch (error) {
        console.error("Erro ao carregar perfil:", error);
        alert(error.message || "Não foi possível carregar seu perfil.");
    }
}

// Atualiza os dados do usuário
async function salvarPerfil() {
    const nome = document.getElementById("nome").value.trim();
    const email = document.getElementById("email").value.trim();

    if (!nome || !email) {
        alert("Preencha o nome e o e-mail.");
        return;
    }

    const botao = document.querySelector(".actions button");

    try {
        botao.disabled = true;
        botao.textContent = "Salvando...";

        const dados = await requisicaoAPI(API_URL, {
            method: "PUT",
            body: JSON.stringify({
                name: nome,
                email: email
            })
        });

        const usuario = dados.recruiter || dados;

        preencherPerfil(usuario);

        alert("Perfil atualizado com sucesso!");

    } catch (error) {
        console.error("Erro ao salvar perfil:", error);
        alert(error.message || "Não foi possível atualizar o perfil.");

    } finally {
        botao.disabled = false;
        botao.textContent = "Salvar alterações";
    }
}

// Inicialização
document.addEventListener("DOMContentLoaded", () => {
    carregarPerfil();
});


