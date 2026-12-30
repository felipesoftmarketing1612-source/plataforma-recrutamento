const token=sessionStorage.getItem("accessToken");
if(!token)location.replace("/login");
const $=id=>document.getElementById(id);
let operacoes=[],candidatos=[],aberturas=[];
const AREAS=[
  {nome:"Saúde e Diagnóstico",termos:["AMIL","DENTAL","HOSPITAL","MATERNIDADE","CLINICAS","MEDICINA DIAGNOSTICA","DOCTORALIA","ERASTO GAERTNER","HPP","SAUDE","UNIMED","TASY"]},
  {nome:"Administrativo e Recursos Humanos",termos:["ADMINISTRATIVO","DIRETORIA","FINANCEIRO","RECURSOS HUMANOS","RH SESMT","R&ST"]},
  {nome:"Pesquisa e Inteligência",termos:["PESQUISA","INTELIGENCIA","SOFTRESEARCH"]},
  {nome:"Tecnologia e Projetos",termos:["DESENVOLVIMENTO","PROJETOS","SQUAD","T.I"]},
  {nome:"Energia, Saneamento e Mobilidade",termos:["COPEL","SANEPAR","METROCARD"]},
  {nome:"Comercial e Varejo",termos:["COMERCIAL","ANGELONI","ARLEQUIM","ATRIUM","BULLLA","CNHI","COCAMAR","WEPINK"]}
];

async function api(path,options={}){
  const response=await fetch("/api"+path,{
    ...options,
    headers:{
      Authorization:"Bearer "+token,
      ...(options.body?{"Content-Type":"application/json"}:{}),
      ...options.headers
    }
  });
  const result=response.status===204?null:await response.json();
  if(response.status===401){
    sessionStorage.removeItem("accessToken");
    location.replace("/login");
    throw new Error("Sua sessão expirou.");
  }
  if(!response.ok){
    const detail=typeof result.detail==="string"
      ?result.detail
      :Array.isArray(result.detail)?result.detail.map(item=>item.msg).join(" "):"";
    throw new Error(detail||"Não foi possível concluir a operação.");
  }
  return result;
}

function dataFormatada(value){
  if(!value)return "Data não informada";
  const parts=value.split("-");
  return parts.length===3?`${parts[2]}/${parts[1]}/${parts[0]}`:value;
}

function dataISO(date){
  const year=date.getFullYear();
  const month=String(date.getMonth()+1).padStart(2,"0");
  const day=String(date.getDate()).padStart(2,"0");
  return `${year}-${month}-${day}`;
}

function diasEntre(start,end){
  const toUtc=value=>{
    const [year,month,day]=value.split("-").map(Number);
    return Date.UTC(year,month-1,day);
  };
  return Math.max(0,Math.floor((toUtc(end)-toUtc(start))/86400000));
}

function textoDias(days){
  return `${days} ${days===1?"dia":"dias"}`;
}

function areaDaOperacao(operation){
  const nome=operation.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleUpperCase("pt-BR");
  const area=AREAS.find(item=>item.termos.some(term=>nome.includes(term.normalize("NFD").replace(/[\u0300-\u036f]/g,""))));
  return area?area.nome:"Atendimento e Operações";
}

function criarCandidato(candidate){
  const item=document.createElement("article");
  item.className="candidato";
  const name=document.createElement("strong");
  name.textContent=candidate.name||"Sem nome";
  const info=document.createElement("p");
  info.textContent=`CPF: ${candidate.cpf||"Não informado"} · Vaga: ${candidate.job_vacancy||"Não informada"} · Entrevista: ${dataFormatada(candidate.interview_date)}`;
  const status=document.createElement("span");
  status.className="status"+(candidate.status==="Aprovado"?" aprovado":"");
  status.textContent=candidate.status||"Sem status";
  item.append(name,info,status);
  return item;
}

function campoFormulario(labelText,control){
  const label=document.createElement("label");
  label.textContent=labelText;
  label.appendChild(control);
  return label;
}

function criarFormularioAbertura(operation){
  const form=document.createElement("form");
  form.className="vagas-form";
  const jobTitle=document.createElement("input");
  jobTitle.type="text";
  jobTitle.required=true;
  jobTitle.maxLength=150;
  jobTitle.value="Operador de Telemarketing";
  const quantity=document.createElement("input");
  quantity.type="number";
  quantity.min="1";
  quantity.step="1";
  quantity.value="1";
  quantity.required=true;
  const openedDate=document.createElement("input");
  openedDate.type="date";
  openedDate.value=dataISO(new Date());
  openedDate.required=true;
  const shift=document.createElement("select");
  ["Manhã","Tarde","Noite"].forEach(value=>shift.add(new Option(value,value)));
  form.append(
    campoFormulario("Cargo/vaga",jobTitle),
    campoFormulario("Vagas abertas",quantity),
    campoFormulario("Data de abertura",openedDate),
    campoFormulario("Turno",shift)
  );
  const submit=document.createElement("button");
  submit.type="submit";
  submit.textContent="Salvar abertura";
  form.appendChild(submit);
  const feedback=document.createElement("span");
  feedback.className="vagas-feedback";
  feedback.setAttribute("role","status");
  form.appendChild(feedback);
  form.addEventListener("submit",async event=>{
    event.preventDefault();
    feedback.textContent="";
    submit.disabled=true;
    submit.textContent="Salvando...";
    try{
      await api("/operation-vacancy-batches",{
        method:"POST",
        body:JSON.stringify({
          operation,
          job_title:jobTitle.value.trim(),
          quantity:Number(quantity.value),
          opened_date:openedDate.value,
          shift:shift.value
        })
      });
      await carregar();
    }catch(error){
      feedback.textContent=error.message;
      submit.disabled=false;
      submit.textContent="Salvar abertura";
    }
  });
  return form;
}

function criarLinhaVaga(opening,vacancy,index){
  const row=document.createElement("div");
  row.className="vaga-individual";
  const details=document.createElement("div");
  const name=document.createElement("strong");
  name.textContent=`Vaga ${index+1}`;
  const closedDate=document.createElement("input");
  closedDate.type="date";
  closedDate.min=opening.opened_date;
  closedDate.value=vacancy.closed_date||"";
  closedDate.setAttribute("aria-label",`Data de fechamento da vaga ${index+1} de ${opening.job_title}`);
  const today=dataISO(new Date());
  const elapsed=diasEntre(opening.opened_date,vacancy.closed_date||today);
  const status=document.createElement("p");
  status.className="vaga-tempo";
  status.textContent=vacancy.closed_date
    ?`Fechada em ${dataFormatada(vacancy.closed_date)} · ${textoDias(elapsed)}`
    :`Em aberto há ${textoDias(elapsed)}`;
  details.append(name,status);
  const save=document.createElement("button");
  save.type="button";
  save.textContent=vacancy.closed_date?"Salvar fechamento":"Registrar fechamento";
  closedDate.addEventListener("input",()=>{
    save.textContent=vacancy.closed_date&&!closedDate.value
      ?"Reabrir vaga"
      :vacancy.closed_date?"Salvar fechamento":"Registrar fechamento";
  });
  const reportLabel=document.createElement("label");
  reportLabel.className="report-toggle";
  const reportCheckbox=document.createElement("input");
  reportCheckbox.type="checkbox";
  reportCheckbox.checked=vacancy.include_in_report!==false;
  const reportText=document.createElement("span");
  reportText.textContent="No relatório";
  reportLabel.append(reportCheckbox,reportText);
  const feedback=document.createElement("span");
  feedback.className="vagas-feedback";
  const remove=document.createElement("button");
  remove.type="button";
  remove.className="delete-vacancy";
  remove.textContent="Apagar vaga";
  row.append(details,closedDate,save,reportLabel,remove,feedback);
  save.addEventListener("click",async()=>{
    feedback.textContent="";
    if(!closedDate.value&&!vacancy.closed_date){
      feedback.textContent="Informe a data de fechamento.";
      closedDate.focus();
      return;
    }
    save.disabled=true;
    try{
      await api(`/operation-vacancies/${encodeURIComponent(vacancy.id)}`,{
        method:"PUT",
        body:JSON.stringify({closed_date:closedDate.value||null})
      });
      await carregar();
    }catch(error){
      feedback.textContent=error.message;
      save.disabled=false;
    }
  });
  reportCheckbox.addEventListener("change",async()=>{
    feedback.textContent="";
    reportCheckbox.disabled=true;
    try{
      await api(`/operation-vacancies/${encodeURIComponent(vacancy.id)}`,{
        method:"PUT",
        body:JSON.stringify({include_in_report:reportCheckbox.checked})
      });
      await carregar();
    }catch(error){
      feedback.textContent=error.message;
      reportCheckbox.checked=vacancy.include_in_report!==false;
      reportCheckbox.disabled=false;
    }
  });
  remove.addEventListener("click",async()=>{
    if(!confirm(`Apagar a vaga ${index+1} de "${opening.job_title}"?`))return;
    feedback.textContent="";
    remove.disabled=true;
    try{
      await api(`/operation-vacancies/${encodeURIComponent(vacancy.id)}`,{method:"DELETE"});
      await carregar();
    }catch(error){
      feedback.textContent=error.message;
      remove.disabled=false;
    }
  });
  return row;
}

function criarPainelVagas(operation,openings){
  const section=document.createElement("section");
  section.className="vagas-operacao";
  const title=document.createElement("h3");
  title.textContent="Vagas abertas e prazo de fechamento";
  section.append(title,criarFormularioAbertura(operation));
  if(!openings.length){
    const empty=document.createElement("p");
    empty.className="vazio";
    empty.textContent="Nenhum lote de vagas registrado para esta operação.";
    section.appendChild(empty);
    return section;
  }
  const list=document.createElement("div");
  list.className="lotes-vagas";
  openings.forEach(opening=>{
    const batch=document.createElement("article");
    batch.className="lote-vagas";
    const heading=document.createElement("div");
    heading.className="lote-vagas-topo";
    const description=document.createElement("div");
    const jobTitle=document.createElement("strong");
    jobTitle.textContent=opening.job_title;
    const summary=document.createElement("p");
    const closedCount=opening.vacancies.filter(vacancy=>vacancy.closed_date).length;
    summary.textContent=
      `${opening.quantity} vaga(s) · ${opening.shift} · aberta em ${dataFormatada(opening.opened_date)} · `+
      `${opening.quantity-closedCount} aberta(s), ${closedCount} fechada(s)`;
    description.append(jobTitle,summary);
    heading.appendChild(description);
    batch.appendChild(heading);
    opening.vacancies.forEach((vacancy,index)=>
      batch.appendChild(criarLinhaVaga(opening,vacancy,index))
    );
    list.appendChild(batch);
  });
  section.appendChild(list);
  return section;
}

function renderizar(){
  const termo=$("pesquisa").value.trim().toLocaleLowerCase("pt-BR");
  const container=$("lista");
  container.replaceChildren();
  let totalVinculos=0;
  let operacoesVisiveis=0;
  const vagasAbertas=aberturas.reduce((total,opening)=>
    total+opening.vacancies.filter(vacancy=>!vacancy.closed_date).length,0
  );

  const agrupadas=new Map();
  operacoes.forEach(operation=>{
    const area=areaDaOperacao(operation);
    if(!agrupadas.has(area))agrupadas.set(area,[]);
    agrupadas.get(area).push(operation);
  });

  const areasEmOrdem=[...AREAS.map(area=>area.nome),"Atendimento e Operações"];
  areasEmOrdem.forEach(area=>{
    const operacoesDaArea=agrupadas.get(area)||[];
    const areaCorresponde=area.toLocaleLowerCase("pt-BR").includes(termo);
    const areaElement=document.createElement("section");
    areaElement.className="area";
    const topo=document.createElement("div");
    topo.className="area-topo";
    const titulo=document.createElement("h2");
    titulo.textContent=area;
    const operacoesArea=document.createElement("span");
    operacoesArea.className="total";
    operacoesArea.textContent=`${operacoesDaArea.length} operação(ões)`;
    topo.append(titulo,operacoesArea);
    const cards=document.createElement("div");
    cards.className="area-operacoes";
    let areaVisivel=false;

    operacoesDaArea.forEach(operation=>{
    const vinculados=candidatos.filter(candidate=>(candidate.operations||[]).includes(operation));
    totalVinculos+=vinculados.length;
    const correspondentes=vinculados.filter(candidate=>
      [candidate.name,candidate.cpf,candidate.job_vacancy,candidate.email,candidate.phone]
        .some(value=>String(value||"").toLocaleLowerCase("pt-BR").includes(termo))
    );
    const operationOpenings=aberturas.filter(opening=>opening.operation===operation);
    const matchingOpenings=operationOpenings.filter(opening=>
      [opening.job_title,opening.shift].some(value=>
        String(value||"").toLocaleLowerCase("pt-BR").includes(termo)
      )
    );
    if(
      termo&&!areaCorresponde&&
      !operation.toLocaleLowerCase("pt-BR").includes(termo)&&
      !correspondentes.length&&!matchingOpenings.length
    )return;

    areaVisivel=true;
    operacoesVisiveis++;
    const card=document.createElement("details");
    card.className="operacao";
    const summary=document.createElement("summary");
    const name=document.createElement("strong");
    name.textContent=operation;
    const count=document.createElement("span");
    count.className="total";
    const openVacancyCount=operationOpenings.reduce((total,opening)=>
      total+opening.vacancies.filter(vacancy=>!vacancy.closed_date).length,0
    );
    count.textContent=`${vinculados.length} candidato(s) · ${openVacancyCount} vaga(s) aberta(s)`;
    summary.append(name,count);
    const content=document.createElement("div");
    content.className="operacao-conteudo";
    const showAll=!termo||areaCorresponde||operation.toLocaleLowerCase("pt-BR").includes(termo);
    const visibleOpenings=showAll?operationOpenings:matchingOpenings;
    content.appendChild(criarPainelVagas(operation,visibleOpenings));
    const list=document.createElement("div");
    list.className="candidatos";
    const resultado=showAll?vinculados:correspondentes;
    if(!resultado.length){
      const empty=document.createElement("p");
      empty.className="vazio";
      empty.textContent="Nenhum candidato vinculado a esta operação.";
      list.appendChild(empty);
    }else{
      resultado.forEach(candidate=>list.appendChild(criarCandidato(candidate)));
    }
    content.appendChild(list);
    card.append(summary,content);
    cards.appendChild(card);
    });

    if(areaVisivel){
      areaElement.append(topo,cards);
      container.appendChild(areaElement);
    }
  });

  $("resumo").textContent=
    `${operacoes.length} operações · ${totalVinculos} vínculo(s) com candidatos · `+
    `${vagasAbertas} vaga(s) aberta(s)${termo?` · ${operacoesVisiveis} operação(ões) encontrada(s)`:""}.`;
  if(!operacoesVisiveis){
    const empty=document.createElement("p");
    empty.className="vazio";
    empty.textContent="Nenhuma operação encontrada.";
    container.appendChild(empty);
  }
}

async function carregar(){
  $("resumo").textContent="Carregando operações...";
  try{
    const [availableOperations,allCandidates,allOpenings]=await Promise.all([
      api("/operations"),
      api("/candidates"),
      api("/operation-vacancy-batches")
    ]);
    operacoes=availableOperations;
    candidatos=allCandidates;
    aberturas=allOpenings;
    renderizar();
  }catch(error){
    $("resumo").textContent=error.message;
  }
}

$("pesquisa").addEventListener("input",renderizar);
$("atualizar").addEventListener("click",carregar);
carregar();
