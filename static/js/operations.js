const token=sessionStorage.getItem("accessToken");
if(!token)location.replace("/login");
const $=id=>document.getElementById(id);
let operacoes=[],candidatos=[];
const AREAS=[
  {nome:"Saúde e Diagnóstico",termos:["AMIL","DENTAL","HOSPITAL","MATERNIDADE","CLINICAS","MEDICINA DIAGNOSTICA","DOCTORALIA","ERASTO GAERTNER","HPP","SAUDE","UNIMED","TASY"]},
  {nome:"Administrativo e Recursos Humanos",termos:["ADMINISTRATIVO","DIRETORIA","FINANCEIRO","RECURSOS HUMANOS","RH SESMT","R&ST"]},
  {nome:"Pesquisa e Inteligência",termos:["PESQUISA","INTELIGENCIA","SOFTRESEARCH"]},
  {nome:"Tecnologia e Projetos",termos:["DESENVOLVIMENTO","PROJETOS","SQUAD","T.I"]},
  {nome:"Energia, Saneamento e Mobilidade",termos:["COPEL","SANEPAR","METROCARD"]},
  {nome:"Comercial e Varejo",termos:["COMERCIAL","ANGELONI","ARLEQUIM","ATRIUM","BULLLA","CNHI","COCAMAR","WEPINK"]}
];

async function api(path){
  const response=await fetch("/api"+path,{headers:{Authorization:"Bearer "+token}});
  const result=response.status===204?null:await response.json();
  if(response.status===401){
    sessionStorage.removeItem("accessToken");
    location.replace("/login");
    throw new Error("Sua sessão expirou.");
  }
  if(!response.ok)throw new Error(typeof result.detail==="string"?result.detail:"Não foi possível carregar os dados.");
  return result;
}

function dataFormatada(value){
  if(!value)return "Data não informada";
  const parts=value.split("-");
  return parts.length===3?`${parts[2]}/${parts[1]}/${parts[0]}`:value;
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

function renderizar(){
  const termo=$("pesquisa").value.trim().toLocaleLowerCase("pt-BR");
  const container=$("lista");
  container.replaceChildren();
  let totalVinculos=0;
  let operacoesVisiveis=0;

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
    if(termo&&!areaCorresponde&&!operation.toLocaleLowerCase("pt-BR").includes(termo)&&!correspondentes.length)return;

    areaVisivel=true;
    operacoesVisiveis++;
    const card=document.createElement("details");
    card.className="operacao";
    const summary=document.createElement("summary");
    const name=document.createElement("strong");
    name.textContent=operation;
    const count=document.createElement("span");
    count.className="total";
    count.textContent=`${vinculados.length} candidato(s)`;
    summary.append(name,count);
    const list=document.createElement("div");
    list.className="candidatos";
    const mostrarTodos=!termo||areaCorresponde||operation.toLocaleLowerCase("pt-BR").includes(termo);
    const resultado=mostrarTodos?vinculados:correspondentes;
    if(!resultado.length){
      const empty=document.createElement("p");
      empty.className="vazio";
      empty.textContent="Nenhum candidato vinculado a esta operação.";
      list.appendChild(empty);
    }else{
      resultado.forEach(candidate=>list.appendChild(criarCandidato(candidate)));
    }
    card.append(summary,list);
    cards.appendChild(card);
    });

    if(areaVisivel){
      areaElement.append(topo,cards);
      container.appendChild(areaElement);
    }
  });

  $("resumo").textContent=`${operacoes.length} operações · ${totalVinculos} vínculo(s) com candidatos${termo?` · ${operacoesVisiveis} operação(ões) encontrada(s)`:""}.`;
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
    const [availableOperations,allCandidates]=await Promise.all([api("/operations"),api("/candidates")]);
    operacoes=availableOperations;
    candidatos=allCandidates;
    renderizar();
  }catch(error){
    $("resumo").textContent=error.message;
  }
}

$("pesquisa").addEventListener("input",renderizar);
$("atualizar").addEventListener("click",carregar);
carregar();
