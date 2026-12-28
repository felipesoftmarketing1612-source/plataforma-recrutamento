const token=sessionStorage.getItem("accessToken");
if(!token)location.replace("/login");
const BANCO=["Banco de Talentos","Reprovado","Desistiu","Não compareceu"];
let todos=[],sel=null,operacoesDisponiveis=[];
const $=id=>document.getElementById(id);
async function api(path,opt={}){
  const r=await fetch("/api"+path,{...opt,headers:{Authorization:"Bearer "+token,...(opt.body?{"Content-Type":"application/json"}:{})}});
  if(r.status===401){sessionStorage.removeItem("accessToken");location.replace("/login");}
  const j=r.status===204?null:await r.json();
  if(!r.ok)throw new Error(typeof j.detail==="string"?j.detail:"Erro na operação.");
  return j;
}
const fd=v=>{if(!v)return "Não informado";const p=v.split("-");return p.length===3?`${p[2]}/${p[1]}/${p[0]}`:v};
const val=v=>v&&String(v).trim()?String(v):"Não informado";
function campo(l,v,full){const d=document.createElement("div");d.className="campo"+(full?" completo":"");const a=document.createElement("label");a.textContent=l;const p=document.createElement("p");p.textContent=v;d.append(a,p);return d}
function cls(s){return s==="Não compareceu"?"Nao":s==="Banco de Talentos"?"Banco":s}
async function carregar(){
  try{
    const [all,operations]=await Promise.all([api("/candidates"),api("/operations")]);
    operacoesDisponiveis=operations;
    todos=all.filter(c=>BANCO.includes(c.status));
    const vagas=[...new Set(todos.map(c=>c.job_vacancy))].sort();
    $("fVaga").innerHTML='<option value="">Todas as vagas</option>';
    vagas.forEach(v=>{const o=document.createElement("option");o.textContent=v;$("fVaga").appendChild(o)});
    $("msg").textContent=todos.length+" candidato(s) no banco de talentos.";
    if(sel)sel=todos.find(c=>c.id===sel.id)||null;
    lista();ficha();
  }catch(e){$("msg").textContent=e.message}
}
function lista(){
  const t=$("busca").value.toLowerCase().trim(),s=$("fStatus").value,v=$("fVaga").value;
  const f=todos.filter(c=>(!s||c.status===s)&&(!v||c.job_vacancy===v)&&[c.name,c.cpf,c.email,c.phone,c.notes].some(x=>String(x||"").toLowerCase().includes(t)));
  const L=$("lista");L.innerHTML="";
  if(!f.length){L.innerHTML='<p class="vazio">Nenhum candidato encontrado.</p>';return}
  f.forEach(c=>{
    const b=document.createElement("button");b.type="button";b.className="item"+(sel&&sel.id===c.id?" sel":"");
    const n=document.createElement("strong");n.textContent=c.name;
    const a=document.createElement("small");a.textContent=c.job_vacancy+" · "+fd(c.interview_date);
    const e=document.createElement("small");e.textContent=c.phone||c.email||"Sem contato";
    const g=document.createElement("span");g.className="badge "+cls(c.status);g.textContent=c.status;
    b.append(n,a,e,g);b.onclick=()=>{sel=c;lista();ficha()};L.appendChild(b);
  });
}
function ficha(){
  const F=$("ficha");F.innerHTML="";
  if(!sel){F.innerHTML='<p class="vazio">Selecione um candidato na lista.</p>';return}
  const c=sel,d=document.createElement("div");d.className="detalhes";
  d.append(campo("Nome completo",c.name),campo("CPF",c.cpf),campo("Telefone / WhatsApp",val(c.phone)),campo("E-mail",val(c.email)),
    campo("Vaga da entrevista",c.job_vacancy),campo("Data da entrevista",fd(c.interview_date)),
    campo("Recrutador",c.recruiter_name),campo("Motivo (status)",c.status));
  const operationField=document.createElement("div");operationField.className="campo completo";
  const operationLabel=document.createElement("label");operationLabel.textContent="Operações";
  const operationSelect=document.createElement("select");operationSelect.multiple=true;operationSelect.size=6;
  operationSelect.setAttribute("aria-label","Operações do candidato");
  operacoesDisponiveis.forEach(operation=>{
    const option=new Option(operation,operation);
    option.selected=(c.operations||[]).includes(operation);
    operationSelect.add(option);
  });
  const operationHelp=document.createElement("small");
  operationHelp.textContent="Selecione uma ou mais operações. Deixe vazio para remover todas.";
  operationHelp.style.cssText="display:block;color:var(--muted);margin-top:6px";
  operationField.append(operationLabel,operationSelect,operationHelp);
  d.appendChild(operationField);
  const o=document.createElement("div");o.className="campo completo";
  const l=document.createElement("label");l.textContent="Observações / motivo detalhado";
  const t=document.createElement("textarea");t.value=c.notes||"";t.placeholder="Ex.: bom perfil, mas sem disponibilidade de horário; recontatar em 3 meses.";
  const ac=document.createElement("div");ac.className="acoes";
  const sv=document.createElement("button");sv.className="p";sv.textContent="Salvar observações";
  const re=document.createElement("button");re.className="s";re.textContent="Devolver ao processo (Agendado)";
  const r=document.createElement("span");r.id="saveStatus";r.style.fontSize="12px";
  const salvar=async(extra,ok)=>{
    const {id,...body}=c;Object.assign(body,{notes:t.value.trim()||null},extra);
    try{
      const atualizado=await api("/candidates/"+id,{method:"PATCH",body:JSON.stringify(body)});
      await carregar();
      if(extra.status&&!BANCO.includes(extra.status))return;
      const feedback=$("saveStatus");
      if(feedback){feedback.style.color="#15803d";feedback.textContent=ok}
      else if(extra.operations&&atualizado.status==="Aprovado"){
        $("msg").textContent=atualizado.name+" foi aprovado e saiu do Banco de Talentos após receber uma operação.";
      }
    }
    catch(e){r.style.color="#dc2626";r.textContent=e.message}
  };
  sv.onclick=()=>salvar({},"Salvo.");
  const svOperations=document.createElement("button");svOperations.className="s";svOperations.textContent="Salvar operações";
  svOperations.onclick=()=>salvar({operations:Array.from(operationSelect.selectedOptions,option=>option.value)},"Operações atualizadas.");
  re.onclick=()=>{if(confirm("Devolver este candidato ao processo como Agendado? Ele sairá do banco de talentos."))salvar({status:"Agendado"},"")};
  ac.append(svOperations,sv,re,r);o.append(l,t,ac);d.appendChild(o);F.appendChild(d);
}
["busca","fStatus","fVaga"].forEach(i=>$(i).addEventListener("input",lista));
carregar();
