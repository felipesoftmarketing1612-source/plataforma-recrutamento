const apiBase = window.SOFTMARKETING_API_URL || "/api";
const accessToken = sessionStorage.getItem("accessToken");
const profileForm = document.getElementById("profileForm");
const profileFields = document.getElementById("profileFields");
const feedback = document.getElementById("feedback");
const saveButton = document.getElementById("saveProfile");

function mostrarFeedback(message, type = "") {
    feedback.textContent = message;
    feedback.className = `feedback${type ? ` ${type}` : ""}`;
}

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

function iniciais(nome) {
    return nome.trim().split(/\s+/).slice(0, 2).map(parte => parte[0]).join("").toUpperCase() || "U";
}

function preencherPerfil(usuario) {
    document.getElementById("name").value = usuario.name || "";
    document.getElementById("email").value = usuario.email || "";
    document.getElementById("profileName").textContent = usuario.name || "Meu perfil";
    document.getElementById("avatar").textContent = iniciais(usuario.name || "");
    document.getElementById("roleDescription").textContent =
        usuario.role === "admin" ? "Administrador" : "Recrutador";
    sessionStorage.setItem("funcionarioLogado", JSON.stringify(usuario));
}

async function carregarPerfil() {
    mostrarFeedback("Carregando informações...");
    try {
        const result = await apiFetch("/auth/profile");
        preencherPerfil(result.recruiter);
        profileFields.disabled = false;
        mostrarFeedback("");
    } catch (error) {
        mostrarFeedback(error.message, "error");
    }
}

profileForm.addEventListener("submit", async event => {
    event.preventDefault();
    const password = document.getElementById("password").value;
    const passwordConfirm = document.getElementById("passwordConfirm").value;
    if (password !== passwordConfirm) {
        mostrarFeedback("As senhas informadas não coincidem.", "error");
        return;
    }

    const payload = {
        name: document.getElementById("name").value.trim(),
        email: document.getElementById("email").value.trim()
    };
    if (password) payload.password = password;

    saveButton.disabled = true;
    saveButton.textContent = "Salvando...";
    mostrarFeedback("");
    try {
        const result = await apiFetch("/auth/profile", {
            method: "POST",
            body: JSON.stringify(payload)
        });
        preencherPerfil(result.recruiter);
        document.getElementById("password").value = "";
        document.getElementById("passwordConfirm").value = "";
        mostrarFeedback(result.message || "Perfil atualizado com sucesso.", "success");
    } catch (error) {
        mostrarFeedback(error.message, "error");
    } finally {
        saveButton.disabled = false;
        saveButton.textContent = "Salvar alterações";
    }
});

carregarPerfil();
