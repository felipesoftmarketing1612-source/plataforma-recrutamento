const root=document.getElementById('document');
document.getElementById('clear').addEventListener('click',()=>{if(confirm('Deseja limpar todos os campos do formulário?')){root.querySelectorAll('input,textarea,select').forEach(el=>{if(el.type==='checkbox'||el.type==='radio')el.checked=false;else el.value='';});}});
document.getElementById('download').addEventListener('click',async function(){const btn=this;btn.disabled=true;btn.textContent='Preparando PDF...';try{
 const clone=root.cloneNode(true);clone.querySelectorAll('input,textarea,select').forEach((el,i)=>{const original=root.querySelectorAll('input,textarea,select')[i];const tag=document.createElement('div');tag.textContent=(original.type==='checkbox'||original.type==='radio')?(original.checked?'☑':'☐')+' '+(original.closest('label')?.textContent.trim()||''):original.value;tag.style.cssText='min-height:25px;padding:5px 7px;border:1px solid #aebbb3;border-radius:4px;white-space:pre-wrap;font:10px Arial;color:#17231d;';if(original.type==='checkbox'||original.type==='radio'){tag.style.display='inline-block';tag.style.border='0';tag.style.minHeight='0';tag.style.padding='0 4px'}el.replaceWith(tag);});
 const sheets=[...clone.querySelectorAll('.sheet')];
 const mk=(items)=>{const d=document.createElement('div');d.style.cssText='width:760px;background:#fff;padding:8px;font-family:Arial,Helvetica,sans-serif;color:#202a26;font-size:12px';items.forEach(n=>{n.style.cssText+=';box-shadow:none;border:0;margin:0 0 10px;padding:0';d.appendChild(n)});return d};
 const head=clone.querySelector('.intro');
 const pages=[mk([head,sheets[0],sheets[1]]),mk([sheets[2],sheets[3]])];
 const base={margin:0,image:{type:'jpeg',quality:.98},html2canvas:{scale:2,useCORS:true,backgroundColor:'#ffffff'},jsPDF:{unit:'mm',format:'a4',orientation:'portrait'}};
 const M=8,PW=210-2*M,PH=297-2*M;
 let pdf=null,n0=0;
 for(let i=0;i<pages.length;i++){
  const canvas=await html2pdf().set(base).from(pages[i]).toCanvas().get('canvas');
  if(!pdf){pdf=await html2pdf().set(base).from(pages[i]).toPdf().get('pdf');n0=pdf.getNumberOfPages();}
  let w=PW,h=PW*canvas.height/canvas.width;if(h>PH){h=PH;w=PH*canvas.width/canvas.height;}
  pdf.addPage('a4','portrait');
  pdf.addImage(canvas.toDataURL('image/jpeg',.98),'JPEG',(210-w)/2,M,w,h);
 }
 for(let k=n0;k>=1;k--)pdf.deletePage(k);
 pdf.save('ficha-validacao-candidatos-preenchida.pdf');
 }catch(e){console.error(e);alert('Não foi possível gerar o PDF. Verifique sua conexão e tente novamente.')}finally{btn.disabled=false;btn.textContent='Baixar PDF preenchido';}});
