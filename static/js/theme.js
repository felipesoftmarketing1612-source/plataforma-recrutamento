(() => {
    const storageKey = "softmarketing-theme";
    const savedTheme = localStorage.getItem(storageKey);
    let theme = savedTheme === "dark" ? "dark" : "light";

    document.documentElement.dataset.theme = theme;

    function updateButton(button) {
        const darkMode = theme === "dark";
        button.innerHTML = darkMode
            ? '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"></path></svg>'
            : '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.8 13A8.6 8.6 0 0 1 11 3.2 8.6 8.6 0 1 0 20.8 13Z"></path></svg>';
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
