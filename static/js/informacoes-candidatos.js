const canalCandidatos=new BroadcastChannel("softmarketing-candidatos");
let candidatos=[];let candidatoSelecionado=null;let operacoesDisponiveis=[];
const lista=document.getElementById("lista"),ficha=document.getElementById("ficha"),mensagem=document.getElementById("mensagem"),pesquisa=document.getElementById("pesquisa");
function valor(v){return v&&String(v).trim()?String(v):"Não informado"}
function formatarData(v){if(!v)return "Não informado";const p=v.split("-");return p.length===3?`${p[2]}/${p[1]}/${p[0]}`:v}
function criarCampo(rotulo,conteudo,completo=false){const d=document.createElement("div");d.className=completo?"campo completo":"campo";const l=document.createElement("label");l.textContent=rotulo;const p=document.createElement("p");p.textContent=valor(conteudo);d.append(l,p);return d}
function renderizarLista(){lista.innerHTML="";const termo=pesquisa.value.toLowerCase().trim();const filtrados=candidatos.filter(c=>[c.nome,c.cpf,c.email,c.telefone].some(v=>String(v||"").toLowerCase().includes(termo)));if(!filtrados.length){lista.innerHTML='<p class="vazio">Nenhum candidato encontrado.</p>';return}filtrados.forEach(c=>{const b=document.createElement("button");b.type="button";b.className="candidato";if(candidatoSelecionado&&candidatoSelecionado.id===c.id)b.classList.add("selecionado");const n=document.createElement("strong");n.textContent=c.nome||"Sem nome";const e=document.createElement("small");e.textContent=c.email||"E-mail não informado";b.append(n,e);b.addEventListener("click",()=>{candidatoSelecionado=c;renderizarLista();renderizarFicha(c)});lista.appendChild(b)})}

function renderizarFicha(c) {
    ficha.innerHTML = "";

    const d = document.createElement("div");
    d.className = "detalhes";

    d.append(
        criarCampo("Nome completo", c.nome)
    );

    // CPF editável
    const cpfCampo = document.createElement("div");
    cpfCampo.className = "campo completo";

    const cpfLabel = document.createElement("label");
    cpfLabel.textContent = "CPF";

    const cpfInput = document.createElement("input");
    cpfInput.type = "text";
    cpfInput.placeholder = "Digite o CPF do candidato";
    cpfInput.value = c.cpf || "";
    cpfInput.autocomplete = "off";

    const salvarCpf = document.createElement("button");
    salvarCpf.type = "button";
    salvarCpf.textContent = "Salvar CPF";

    salvarCpf.style.marginTop = "10px";
    salvarCpf.style.padding = "6px 6px";
    salvarCpf.style.background = "#2563eb";
    salvarCpf.style.color = "white";
    salvarCpf.style.border = "none";
    salvarCpf.style.cursor = "pointer";

    const retornoCpf = document.createElement("p");
    retornoCpf.style.fontSize = "12px";
    retornoCpf.style.marginTop = "8px";

    salvarCpf.addEventListener("click", function() {
        const cpf = cpfInput.value.trim();

        if (!cpf) {
            retornoCpf.style.color = "#dc2626";
            retornoCpf.textContent = "Digite o CPF antes de salvar.";
            cpfInput.focus();
            return;
        }

        c.cpf = cpf;

        canalCandidatos.postMessage({
            tipo: "atualizarCpf",
            id: c.id,
            cpf: cpf
        });

        retornoCpf.style.color = "#15803d";
        retornoCpf.textContent = "CPF atualizado com sucesso!";
    });

    cpfCampo.append(
        cpfLabel,
        cpfInput,
        salvarCpf,
        retornoCpf
    );

    d.appendChild(cpfCampo);

    // Demais informações
    d.append(
        criarCampo("Telefone / WhatsApp", c.telefone),
        criarCampo("E-mail", c.email),
        criarCampo("Data de nascimento", formatarData(c.nascimento)),
        criarCampo("Endereço", c.endereco, true),
        criarCampo("Vaga pretendida", c.vaga),
        criarCampo("Data da entrevista", formatarData(c.data)),
        criarCampo("Horário da entrevista", c.horario),
        criarCampo("Recrutador responsável", c.recrutador),
        criarCampo("Observações", c.observacoes, true)
    );

    const operacoesCampo=document.createElement("div");
    operacoesCampo.className="campo completo";
    const operacoesLabel=document.createElement("label");
    operacoesLabel.textContent="Operações";
    const operacoesSelect=document.createElement("select");
    operacoesSelect.multiple=true;
    operacoesSelect.size=6;
    operacoesSelect.setAttribute("aria-label","Operações do candidato");
    operacoesDisponiveis.forEach(operation=>{
        const option=document.createElement("option");
        option.value=operation;
        option.textContent=operation;
        option.selected=(c.operacoes||[]).includes(operation);
        operacoesSelect.appendChild(option);
    });
    const operacoesAjuda=document.createElement("small");
    operacoesAjuda.textContent="Selecione uma ou mais operações. Deixe vazio para remover todas.";
    operacoesAjuda.style.cssText="display:block;color:var(--muted);margin-top:6px";
    const salvarOperacoes=document.createElement("button");
    salvarOperacoes.type="button";
    salvarOperacoes.textContent="Salvar operações";
    salvarOperacoes.style.cssText="margin-top:10px;padding:9px 13px;background:var(--primary);color:#fff;border:0;border-radius:7px;cursor:pointer";
    const retornoOperacoes=document.createElement("p");
    retornoOperacoes.id="retornoOperacoes";
    retornoOperacoes.style.cssText="font-size:12px;margin-top:8px";
    salvarOperacoes.addEventListener("click",()=>{
        retornoOperacoes.style.color="var(--muted)";
        retornoOperacoes.textContent="Salvando operações...";
        canalCandidatos.postMessage({
            tipo:"atualizarOperacoes",
            id:c.id,
            operacoes:Array.from(operacoesSelect.selectedOptions,option=>option.value)
        });
    });
    operacoesCampo.append(operacoesLabel,operacoesSelect,operacoesAjuda,salvarOperacoes,retornoOperacoes);
    d.appendChild(operacoesCampo);

    const sc = document.createElement("div");
    sc.className = "campo";

    const l = document.createElement("label");
    l.textContent = "Status do processo";

    const st = document.createElement("span");
    st.className = "status";
    st.textContent = valor(c.status);

    sc.append(l, st);
    d.appendChild(sc);

    ficha.appendChild(d);
}

canalCandidatos.onmessage=e=>{
    if(!e.data)return;
    if(e.data.tipo==="dados"){
        candidatos=e.data.candidatos||[];
        operacoesDisponiveis=e.data.operacoesDisponiveis||[];
        mensagem.textContent=candidatos.length+" candidato(s) recebido(s) do sistema.";
        if(candidatoSelecionado)candidatoSelecionado=candidatos.find(c=>c.id===candidatoSelecionado.id)||null;
        renderizarLista();
        if(candidatoSelecionado)renderizarFicha(candidatoSelecionado);
        else ficha.innerHTML='<p class="vazio">Selecione um candidato na lista para visualizar suas informações completas.</p>';
    }else if(e.data.tipo==="resultadoOperacoes"){
        const retorno=document.getElementById("retornoOperacoes");
        if(!retorno||!candidatoSelecionado||candidatoSelecionado.id!==e.data.id)return;
        retorno.style.color=e.data.sucesso?"#15803d":"#dc2626";
        retorno.textContent=e.data.sucesso?"Operações atualizadas com sucesso!":e.data.mensagem||"Não foi possível salvar as operações.";
    }
};
pesquisa.addEventListener("input",renderizarLista);
canalCandidatos.postMessage({tipo:"solicitar"});
