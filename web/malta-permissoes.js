export async function instalarPermissoesMalta({call,host}){
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
 const labels={'inventory.read':'Consultar estoque, sem custos','checklist.status.read':'Acompanhar situação dos checklists','purchase.operational.read':'Consultar pedidos classificados no setor, sem valores','supplier.contact.read':'Consultar contatos comerciais de fornecedores ativos, sem banco ou Pix'};
 const base=document.createElement('section');base.className='card';
 base.innerHTML='<h2>Acessos ao Malta no WhatsApp</h2><p class="sub">Equipe, líder e gerente são perfis do Malta. Não concedem acesso aos demais módulos da gestão. Relatórios financeiros de gestão, ponto da equipe e dados pessoais continuam exclusivos dos donos no privado. Contagem e conferência do próprio caixa são operacionais; sangrias e reforços seguem a função autorizada e o fluxo do PDV.</p><p><a href="assets/malta-consultor-tijolinho-v2.png" target="_blank" rel="noopener">Foto do Malta</a></p><div data-status aria-live="polite"></div><form><label>Pessoa do elenco<select name="pessoa" required></select></label><label>WhatsApp com DDD<input name="telefone" type="tel" placeholder="+55 11 …" required autocomplete="off"></label><div class="grid2"><label>Perfil<select name="perfil"><option value="equipe">Equipe</option><option value="lider">Líder</option><option value="gerente">Gerente do Malta</option></select></label><label>Setor<select name="setor"><option value="salao">Salão</option><option value="bar">Bar</option><option value="cozinha">Cozinha</option><option value="limpeza">Limpeza</option><option value="apoio">Apoio</option></select></label></div><p>Incluído: cardápio, chopes, drinks, promoções, agenda publicada, documentos operacionais aprovados e execução do próprio checklist com evidência e recibo.</p><div data-extra></div><label><input name="ativo" type="checkbox" checked style="width:auto"> Acesso ativo</label><label>Validade opcional<input name="validade" type="date"></label><label>Motivo da alteração<input name="motivo" required minlength="3" maxlength="300"></label><div class="acoes" style="justify-content:flex-start"><button type="submit" class="prim">Salvar acesso</button><button type="button" data-novo>Novo cadastro</button></div></form><div data-lista class="rolar"></div><p class="sub">Revogação vale na próxima consulta. Um número novo pode levar até dois minutos para ser liberado no WhatsApp. Não envie o número de outra pessoa sem confirmação dos donos.</p>';
 host.append(base);const form=base.querySelector('form');const status=base.querySelector('[data-status]');let data,selected=null;
 base.querySelector('[data-extra]').innerHTML=Object.entries(labels).map(([key,label])=>'<label><input type="checkbox" name="extra" value="'+key+'" style="width:auto"> '+label+'</label>').join('');
 function message(text){status.textContent=text;}
 function reset(){selected=null;form.reset();form.elements.ativo.checked=true;form.elements.telefone.readOnly=false;message('Novo acesso.');}
 async function load(){
  data=await call('malta-acessos',{acao:'listar'});
  form.elements.pessoa.innerHTML=data.colaboradores.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.nome)+'</option>').join('');
  base.querySelector('[data-lista]').innerHTML='<table style="min-width:650px"><thead><tr><th>Pessoa</th><th>Perfil / setor</th><th>Situação</th><th></th></tr></thead><tbody>'+data.acessos.map(a=>'<tr><td>'+esc(a.nome)+'<br><small>Final '+esc(a.telefone.slice(-4))+'</small></td><td>'+esc(a.perfil??'Sem concessão')+' / '+esc(a.setor??'—')+'</td><td>'+(a.vigente?'Ativo':'Inativo ou expirado')+'</td><td><button type="button" data-id="'+esc(a.id??'')+'">Editar</button></td></tr>').join('')+'</tbody></table>';
  base.querySelectorAll('[data-id]').forEach(button=>button.onclick=()=>{
   const a=data.acessos.find(a=>a.id===button.dataset.id);if(!a)return;
   selected=a;form.elements.pessoa.value=a.employee_id;form.elements.telefone.value=a.telefone;form.elements.perfil.value=a.perfil;form.elements.setor.value=a.setor;form.elements.ativo.checked=a.ativo;form.elements.validade.value=a.expira_em?new Date(a.expira_em).toLocaleDateString('en-CA',{timeZone:'America/Sao_Paulo'}):'';form.elements.motivo.value='';
   form.querySelectorAll('[name=extra]').forEach(x=>x.checked=a.permissoes.includes(x.value));message('Editando '+a.nome+'. Para revogar, desmarque Acesso ativo e salve com o motivo.');form.scrollIntoView({behavior:'smooth',block:'start'});
  });
 }
 base.querySelector('[data-novo]').onclick=reset;
 form.onsubmit=async event=>{
  event.preventDefault();const submit=form.querySelector('[type=submit]');submit.disabled=true;
  try{
   const same=selected&&selected.employee_id===form.elements.pessoa.value&&selected.telefone==='+'+form.elements.telefone.value.replace(/\D/g,'');
   const result=await call('malta-acessos',{acao:'salvar',employee_id:form.elements.pessoa.value,telefone:form.elements.telefone.value,perfil:form.elements.perfil.value,setor:form.elements.setor.value,ativo:form.elements.ativo.checked,permissoes:[...form.querySelectorAll('[name=extra]:checked')].map(x=>x.value),expira_em:form.elements.validade.value?form.elements.validade.value+'T23:59:59-03:00':null,motivo:form.elements.motivo.value,anterior:same?selected.id:null});
   await load();reset();message('Acesso salvo. Recibo: '+result.recibo+'. '+result.orientacao);
  }catch(e){message(e.message||'Não foi possível salvar.');}finally{submit.disabled=false;}
 };
 try{await load();}catch(e){message(e.message||'Não foi possível consultar os acessos.');form.hidden=true;}
}
