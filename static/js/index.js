const app = window.RecruitmentApp;

function renderOverview() {
    const candidates = app.state.candidatos;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const weekStart = new Date(today);
    const weekday = weekStart.getDay();
    weekStart.setDate(weekStart.getDate() - (weekday === 0 ? 6 : weekday - 1));
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 7);
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 1);

    const totals = {today: 0, week: 0, month: 0};
    candidates.forEach(candidate => {
        if (!candidate.data) return;
        const [year, month, day] = candidate.data.split("-").map(Number);
        const date = new Date(year, month - 1, day);
        if (candidate.data === app.dataISO(today)) totals.today++;
        if (date >= weekStart && date < weekEnd) totals.week++;
        if (date >= monthStart && date < monthEnd) totals.month++;
    });

    document.getElementById("total").textContent = candidates.length;
    document.getElementById("agendados").textContent =
        candidates.filter(candidate => candidate.status === "Agendado").length;
    document.getElementById("aprovados").textContent =
        candidates.filter(candidate => candidate.status === "Aprovado").length;
    document.getElementById("reprovados").textContent =
        candidates.filter(candidate => candidate.status === "Reprovado").length;
    document.getElementById("totalDia").textContent = totals.today;
    document.getElementById("totalSemana").textContent = totals.week;
    document.getElementById("totalMes").textContent = totals.month;

    const currentMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    const monthlyTotals = [...document.querySelectorAll(".chart .bar-group")].map(group => {
        const offset = Number(group.dataset.monthOffset);
        const month = new Date(currentMonth.getFullYear(), currentMonth.getMonth() - offset, 1);
        const count = candidates.filter(candidate => {
            if (!candidate.data) return false;
            const [year, monthNumber] = candidate.data.split("-").map(Number);
            return year === month.getFullYear() && monthNumber - 1 === month.getMonth();
        }).length;
        group.querySelector("small").textContent =
            month.toLocaleDateString("pt-BR", {month: "short"}).replace(".", "");
        group.querySelector(".bar").classList.toggle("active", offset === 0);
        return count;
    });
    const maximum = Math.max(1, ...monthlyTotals);
    document.querySelectorAll(".chart .bar-group").forEach((group, index) => {
        const height = monthlyTotals[index] ? (monthlyTotals[index] / maximum) * 100 : 0;
        group.querySelector(".bar").style.height = `${height}%`;
    });
}

app.setReloadCandidates(app.loadCandidates);
document.addEventListener("recruitment:candidates-updated", renderOverview);
Promise.all([app.loadCandidates(), app.loadOperations()]).catch(error => alert(error.message));
