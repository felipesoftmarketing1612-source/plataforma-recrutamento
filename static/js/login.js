const API_BASE = window.SOFTMARKETING_API_URL || "/api";
const loginForm = document.getElementById("loginForm");
const registrationForm = document.getElementById("registrationForm");
const errorMessage = document.getElementById("error");

document.getElementById("showRegistration").addEventListener("click", () => {
    loginForm.style.display = "none";
    registrationForm.style.display = "block";
    document.getElementById("loginTitle").textContent = "Cadastro de recrutador";
    document.querySelector(".subtitle").textContent = "Seu acesso será liberado após aprovação de um administrador.";
    errorMessage.textContent = "";
});

document.getElementById("showLogin").addEventListener("click", () => {
    registrationForm.style.display = "none";
    loginForm.style.display = "block";
    document.getElementById("loginTitle").textContent = "Acesso ao sistema";
    document.querySelector(".subtitle").textContent = "Entre com sua conta de recrutador ou administrador.";
    document.getElementById("registrationMessage").textContent = "";
});

loginForm.addEventListener("submit", async function(event) {
    event.preventDefault();
    errorMessage.textContent = "";
    try {
        const response = await fetch(`${API_BASE}/auth/login`, {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({
                email: document.getElementById("email").value.trim(),
                password: document.getElementById("senha").value
            })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.detail || "Não foi possível entrar.");
        sessionStorage.setItem("accessToken", result.access_token);
        sessionStorage.setItem("funcionarioLogado", JSON.stringify(result.recruiter));
        window.location.href = "/";
    } catch (error) {
        errorMessage.textContent = error.message || "Não foi possível conectar à API.";
    }
});

registrationForm.addEventListener("submit", async event => {
    event.preventDefault();
    const message = document.getElementById("registrationMessage");
    message.textContent = "";
    try {
        const response = await fetch(`${API_BASE}/auth/register`, {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify({
                name: document.getElementById("registerName").value.trim(),
                email: document.getElementById("registerEmail").value.trim(),
                password: document.getElementById("registerPassword").value
            })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.detail || "Não foi possível enviar o cadastro.");
        message.style.color = "#15803d";
        message.textContent = result.message;
        registrationForm.reset();
    } catch (error) {
        message.style.color = "#dc2626";
        message.textContent = error.message || "Não foi possível conectar à API.";
    }
});

if (new URLSearchParams(window.location.search).has("cadastro")) {
    document.getElementById("showRegistration").click();
}
