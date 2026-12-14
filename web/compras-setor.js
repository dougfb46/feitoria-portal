export function instalarSetorPedido({host,pedidoId,classificacao,dono,call,onSaved}){
 const section=document.createElement('section');section.className='panel';const title=document.createElement('h3');title.textContent='Acompanhamento pelo Malta';section.append(title);
 const current=document.createElement('p');current.textContent=classificacao?'Setor autorizado: '+classificacao.setor:'Pedido ainda não classificado para acompanhamento da equipe.';section.append(current);
 const info=document.createElement('p');info.className='sub';info.textContent='A equipe autorizada vê somente itens, quantidades e situação do próprio setor. Valores, notas e dados pessoais ficam fora dessa consulta.';section.append(info);
 if(dono){
  const form=document.createElement('form');const select=document.createElement('select');select.setAttribute('aria-label','Setor do pedido');select.required=true;
  for(const [value,text] of [['','Selecione o setor'],['cozinha','Cozinha'],['salao','Salão'],['bar','Bar'],['limpeza','Limpeza'],['apoio','Apoio']]){const option=document.createElement('option');option.value=value;option.textContent=text;select.append(option);}select.value=classificacao?.setor??'';
  const reason=document.createElement('input');reason.setAttribute('aria-label','Motivo da classificação');reason.placeholder='Motivo da classificação';reason.required=true;reason.minLength=3;reason.maxLength=300;
  const save=document.createElement('button');save.type='submit';save.textContent='Salvar setor';const status=document.createElement('p');status.setAttribute('aria-live','polite');form.append(select,reason,save,status);section.append(form);
  form.onsubmit=async event=>{event.preventDefault();save.disabled=true;try{const r=await call('classificar_setor',{pedido_id:pedidoId,setor:select.value,motivo:reason.value,classificacao_anterior:classificacao?.id??null});status.textContent='Setor salvo. Recibo: '+r.recibo;classificacao={id:r.recibo,setor:select.value};current.textContent='Setor autorizado: '+select.value;reason.value='';if(onSaved)await onSaved();}catch(e){status.textContent=e.message||'Não foi possível salvar.';}finally{save.disabled=false;}};
 }
 host.append(section);
}
