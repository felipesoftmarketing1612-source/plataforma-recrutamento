(() => {
    const storageKey = "softmarketing-theme";
    const savedTheme = localStorage.getItem(storageKey);
    let theme = savedTheme === "dark" ? "dark" : "light";

    document.documentElement.dataset.theme = theme;

    function updateButton(button) {
        const darkMode = theme === "dark";
        button.textContent = darkMode ? "☀️" : "🌙";
        button.setAttribute("aria-label", darkMode ? "Ativar modo claro" : "Ativar modo escuro");
        button.title = darkMode ? "Ativar modo claro" : "Ativar modo escuro";
    }

    function setTheme(nextTheme, persist = true) {
        theme = nextTheme === "dark" ? "dark" : "light";
        document.documentElement.dataset.theme = theme;
        if (persist) localStorage.setItem(storageKey, theme);
        updateButton(toggle);
    }

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "theme-toggle";
    toggle.addEventListener("click", () => setTheme(theme === "dark" ? "light" : "dark"));
    updateButton(toggle);

    const mainTopbar = document.querySelector(".layout .topbar");
    const formActions = document.querySelector(".topbar .actions");
    const header = document.querySelector("header");

    if (mainTopbar) {
        const profile = mainTopbar.querySelector(".profile");
        if (profile) mainTopbar.insertBefore(toggle, profile);
        else mainTopbar.appendChild(toggle);
    } else if (formActions) {
        formActions.appendChild(toggle);
    } else if (header) {
        header.appendChild(toggle);
    } else {
        toggle.classList.add("theme-toggle-floating");
        document.body.appendChild(toggle);
    }

    window.addEventListener("storage", event => {
        if (event.key === storageKey) setTheme(event.newValue, false);
    });
})();
