const root=document.getElementById('document');
document.getElementById('clear').addEventListener('click',()=>{if(confirm('Deseja limpar todos os campos do formulário?')){root.querySelectorAll('input,textarea,select').forEach(el=>{if(el.type==='checkbox'||el.type==='radio')el.checked=false;else el.value='';});}});
document.getElementById('download').addEventListener('click',async function(){
 const btn=this;
 btn.disabled=true;
 btn.textContent='Preparando PDF...';
 try{
  const clone=root.cloneNode(true);
  const sourceFields=[...root.querySelectorAll('input,textarea,select')];
  clone.querySelectorAll('input,textarea,select').forEach((el,index)=>{
   const original=sourceFields[index];
   const value=document.createElement('div');
   value.textContent=(original.type==='checkbox'||original.type==='radio')
    ?(original.checked?'☑':'☐')+' '+(original.closest('label')?.textContent.trim()||'')
    :original.value;
   value.style.cssText='min-height:25px;padding:5px 7px;border:1px solid #aebbb3;border-radius:4px;white-space:pre-wrap;font:10px Arial;color:#17231d;';
   if(original.type==='checkbox'||original.type==='radio'){
    value.style.display='inline-block';
    value.style.border='0';
    value.style.minHeight='0';
    value.style.padding='0 4px';
   }
   el.replaceWith(value);
  });
  clone.style.cssText='width:760px;max-width:none;margin:0;padding:8px;background:#fff;font-family:Arial,Helvetica,sans-serif;color:#202a26;font-size:12px';
  clone.querySelectorAll('.sheet').forEach(sheet=>{
   sheet.style.boxShadow='none';
   sheet.style.borderRadius='0';
   sheet.style.marginBottom='10px';
  });
  await html2pdf().set({
   margin:8,
   filename:'ficha-validacao-candidatos-preenchida.pdf',
   image:{type:'jpeg',quality:.98},
   html2canvas:{scale:2,useCORS:true,backgroundColor:'#ffffff'},
   jsPDF:{unit:'mm',format:'a4',orientation:'portrait'},
   pagebreak:{mode:['css','legacy'],avoid:['.field','.question','.eval']}
  }).from(clone).save();
 }catch(e){
  console.error(e);
  alert('Não foi possível gerar o PDF. Verifique sua conexão e tente novamente.');
 }finally{
  btn.disabled=false;
  btn.textContent='Baixar PDF preenchido';
 }
});
