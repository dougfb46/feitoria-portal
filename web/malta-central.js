const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const data=x=>x?new Date(x).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'Sem prazo';
const lista=(rows,fn,vazio)=>!Array.isArray(rows)?'<p>Consulta indisponível.</p>':rows.length?'<ul>'+rows.map(x=>'<li>'+fn(x)+'</li>').join('')+'</ul>':'<p class="sub">'+vazio+'</p>';
const caixa=(titulo,html)=>'<article><h3>'+titulo+'</h3>'+html+'</article>';
import {montarCuradoria} from './malta-curadoria.js?v=2812b';
import {montarVozTurno} from './malta-voz-turno.js?v=2812c';
const botoes=['Hoje','Anotações','Memória','Atividade','Melhorias','Semana','Curadoria'];
export function conteudo(d,tela){
 const {painel:p,config:c,memoria:m}=d;
 const t=p.turno,o=p.ocorrencias;
 if(tela===5){
 const w=d.semana;
 if(!w)return caixa('Semana','Relatório indisponível. Atualize a central.');
 const origem=x=>esc(x.setor||'Setor não informado')+' · '+esc(x.turno||'Turno não informado');
 return caixa('Semana do PUB','<div class="mc-previa">'+esc(w.relatorio)+'</div><p>Sete dias operacionais completos. Sinais incluem relatos de aprendizado, ocorrências de itens e revisões reprovadas. Um caso pode gerar vários registros.</p>')+
 caixa('Próximas duas horas',w.prazos?'<strong>'+esc(w.prazos)+' tarefa(s) em aberto</strong><p>Primeiro prazo em '+esc(data(w.proximo))+'. Confira os responsáveis no turno.</p>':'Sem tarefas com prazo nesta janela.')+
 caixa('Checklists iniciados na semana',lista(w.execucoes,x=>esc(x.codigo)+' · '+origem(x)+'<small>'+esc(x.n)+' início(s)</small>','Sem execuções no período.')+'<small>Turno informado na execução. Inclui checklists em andamento e exclui testes identificados do Malta.</small>')+
 caixa('Recorrências por setor e turno',lista(w.padroes,x=>origem(x)+'<br>'+esc(x.padrao.replaceAll('/',' · '))+'<small>'+esc(x.n)+' registros em '+esc(x.dias)+' dia(s)</small>','Nenhum padrão recorrente.')+'<small>Até 40 padrões em 30 dias. A cozinha é identificada pelo título quando o setor consta como geral.</small>')+
 caixa('Treinamento sugerido',lista(w.padroes.filter(x=>x.treino),x=>esc(x.treino)+'<small>'+origem(x)+'</small>','Sem indicação recorrente de treinamento.'))+
 caixa('Depois das melhorias',lista(w.efeitos,x=>esc(x.proposta)+'<small>Execução em '+esc(data(x.criado_em))+'</small>'+esc(x.resultado)+' · '+esc(x.antes)+' antes / '+esc(x.depois)+' depois','Ainda não há execução para comparar.')+'<p>Sete dias antes e depois da execução. Variação de registros não comprova causa. Até 20 execuções dos últimos 90 dias.</p>');
 }
 if(tela===4){
 const r=d.revisao;
 if(!r)return caixa('Melhorias','Consulta indisponível. Atualize para tentar novamente.');
 const acao=(x,op,label)=>'<button data-revisar="'+op+'" data-ciclo="'+esc(x.ciclo)+'" data-versao="'+esc(x.versao)+'">'+label+'</button>';
 const idade=x=>Math.max(0,Math.floor((Date.now()-Date.parse(x.criado_em))/86400000));
 const item=x=>'<strong>'+esc(x.proposta)+'</strong><small>'+esc(x.evidencias)+' registros · '+esc(x.dias)+' dia(s) operacional(is) · '+esc(x.fontes)+' origem(ns) identificada(s) · '+esc(data(x.ultima||x.criado_em))+'</small>';
 return caixa('Para decisão dos donos','<p>Últimos 30 dias. Mesmo tema em dois dias operacionais ou por duas pessoas. Os registros podem se referir ao mesmo caso. Aprovar registra uma decisão compartilhada, sem alterar regras ou enviar mensagens.</p>'+lista(r.propostas,x=>item(x)+'<div class="mc-linha">'+acao(x,'aprovar','Aprovar')+acao(x,'recusar','Recusar')+'</div>','Sem padrões novos para avaliar.'))+
 caixa('Aprovadas a executar',lista(r.pendentes,x=>item(x)+'<p>'+idade(x)+' dia(s) desde a aprovação</p>'+acao(x,'executar','Marcar como executada'),'Nenhuma execução pendente.'))+
 caixa('Minhas decisões em aberto',lista(d.notas?.filter(x=>x.tipo==='decisao'),x=>esc(x.texto)+'<small>'+idade(x)+' dia(s) · '+(idade(x)>=7?'Revisar agora':'Em acompanhamento')+'</small><button data-fim="'+esc(x.id)+'">Arquivar</button>','Sem decisões pessoais na seleção recente.'))+
 caixa('Últimas decisões compartilhadas',lista(r.historico,x=>esc(({aprovar:'Aprovada',recusar:'Recusada',executar:'Executada'})[x.estado])+' · '+esc(data(x.criado_em))+'<br>'+esc(x.proposta),'Sem decisões compartilhadas.'));
 }
 if(tela===0)return caixa('Resumo executivo',`
 <div class="mc-previa">${esc(d.previa)}</div>
 <form id="mc-rotina"><label><input type="checkbox" name="ativo" ${c.ativo?'checked':''}> Receber no meu WhatsApp todos os dias</label>
 <div class="mc-linha"><label>Horário de Brasília <input required name="hora" type="time" value="${esc(c.horario.slice(0,5))}"></label>
 <button class="prim">Salvar horário e envio</button></div></form>
 <p class="sub">${d.controle===true?'Pausa geral ativa. O resumo não será enviado.':d.controle===null?'Controle geral indisponível.':c.ativo?'Ativo para o seu número. Uma vez por dia.':'Somente prévia. Nenhum envio automático.'}</p>`)+
 caixa('Prioridades do turno',`<p class="sub">${esc(t?.dia_operacional?.split('-').reverse().join('/'))} · Dia operacional até 01h</p>`+
 lista(t?.tarefas?.slice(0,6),x=>esc(x.titulo)+'<small>'+esc(data(x.vence_em))+' · '+esc(({vencido:'Vencida',no_prazo:'No prazo',sem_prazo:'Sem prazo'})[x.prazo])+'</small>','Sem tarefas pendentes hoje.')+
 (t?.tarefas?.length>6?'<p class="sub">Exibindo as seis primeiras por prazo.</p>':'')+
 lista(t?.checklists_em_andamento,x=>esc(x.codigo)+' · '+esc(x.turno),'Nenhum checklist em andamento.'))+
 caixa('Minha agenda',lista(d.agenda,x=>esc(x.titulo)+'<small>'+esc(data(x.inicio))+' · '+esc(x.tipo)+'</small>','Sem compromissos futuros.')+'<p class="sub">No WhatsApp, diga “Agende reunião amanhã às 14h”.</p>')+
 caixa('Ocorrências abertas',lista(o?.relatos_whatsapp&&[...o.relatos_whatsapp,...o.sem_resolucao_registrada].slice(0,10),x=>esc(x.protocolo||'Checklist')+' · '+esc(x.criticidade)+'<small>'+esc(data(x.criado_em??x.criada_em))+'</small>','Nenhuma ocorrência aberta.')+'<a href="./gestao-servicos.html">Abrir gestão de ocorrências</a>');
 if(tela===1)return caixa('Anotar para retomar',`<form id="mc-nota"><label>Tipo<select name="tipo"><option value="pendencia">Pendência</option><option value="decisao">Decisão</option></select></label>
 <label>Assunto<input name="texto" required minlength="3" maxlength="120" autocomplete="off" placeholder="Conferir a escala de sábado"></label>
 <p class="sub">Só você vê suas anotações privadas. Não inclua dados pessoais ou senhas.</p><button class="prim">Anotar</button></form>
 <p>Também por WhatsApp, com “Anote uma decisão” ou “Anote uma pendência”.</p>`)+caixa('Em aberto',lista(d.notas?.slice(0,50),x=>'<small>'+(x.tipo==='decisao'?'Decisão':'Pendência')+' · '+esc(data(x.criado_em))+'</small>'+esc(x.texto)+' <button data-fim="'+esc(x.id)+'">'+(x.tipo==='decisao'?'Arquivar':'Concluir')+'</button>','Sem anotações abertas.')+(d.notas?.length>50?'Mostrando as 50 mais recentes.':''));
 if(tela===2)return caixa('Contexto do meu WhatsApp',m.indisponivel?'Consulta indisponível.':`
 <p>${m.pausada?'Memória pausada':'Memória ativa'} · ${esc(m.formato||'Formato padrão')}</p>
 <button data-mem="${m.pausada?'ATIVAR':'PAUSAR'}">${m.pausada?'Retomar':'Pausar'} memória</button>
 <p class="sub">A pausa não apaga as anotações explícitas nem interrompe lembretes.</p>
 ${m.pausada?'':'<div class="mc-linha"><button data-mem="PREFERENCIA curto">Respostas curtas</button><button data-mem="PREFERENCIA passos">Passo a passo</button><button data-mem="PREFERENCIA padrao">Padrão</button></div>'+lista(m.assuntos,x=>esc(x.tema)+' · '+esc(x.assunto)+'<small>'+esc(x.data)+'</small>','Sem assuntos recentes.')}`)+
 caixa('Conhecimento da unidade',d.base?'<p>'+d.base.autorizados+' registros liberados para o Malta · '+d.base.propostas+' propostas em revisão</p><p class="sub">Nenhuma proposta é aprovada automaticamente.</p>':'Consulta indisponível.')+
 caixa('O que a equipe pergunta',lista(p.aprendizado?.temas_sem_revisao,x=>esc(x.assunto.replace('/',' · '))+' · '+x.registros+(x.recorrente?' registros recorrentes':' registro'),'Sem sinais pendentes.')+'<small>Últimos 30 dias · até 200 registros, sem nomes.</small>');
 const q=d.atividade?.dialogo;
 return (q&&q.confere!=null?caixa('Conferência com as fontes','<ul><li>'+esc(q.confere)+' com dados numéricos conferidos</li><li>'+esc(q.diverge)+' com divergência</li><li>'+esc(q.trecho)+' com trecho de manual localizado</li><li>'+esc(q.sem_fonte)+' sem evidência suficiente</li></ul><small>Conversas livres do seu privado. A comparação cobre itens e versões de checklists, virada do dia do PUB e trechos literais de manuais autorizados. Vale apenas para o trecho verificado. Amostra das últimas 500 consultas em sete dias.</small>'):'')+(q?caixa('Como o Malta respondeu','<p>'+esc(q.total)+' respostas verificadas · '+esc(q.voz)+' por áudio recebido</p><ul><li>'+esc(q.esclarecer)+' pedidos de esclarecimento</li><li>'+esc(q.parcial)+' respostas com informação indisponível</li><li>'+esc(q.bloqueada)+' respostas bloqueadas pela verificação</li></ul><small>Resumos, retomadas, prioridades, preferências e revisões do seu privado. Até 500 consultas em sete dias. A verificação não confirma a exatidão dos dados.</small>'):'')+caixa('Minhas consultas',d.atividade?'<p>'+d.atividade.concluidas+' concluídas em '+d.atividade.consultas+' consultas.</p><small>Últimos sete dias · até 500 consultas. A conclusão técnica não mede se a resposta foi útil.</small>':'Consulta indisponível.')+
 caixa('Eventos dos meus avisos',lista(d.log,x=>esc(x.evento)+'<small>'+esc(data(x.criado_em))+'</small>','Sem eventos.')+'<p class="sub">Enviado significa aceite pelo canal. Em caso de entrega incerta, confira antes de repetir.</p>')+
 caixa('Equipe e automações','<p>Os controles da equipe ficam nesta página, abaixo da central. As permissões de cada pessoa continuam individuais.</p><a href="#estadoMalta">Ver cobrança de turnos</a>');
}
export async function instalarCentral({host,call,voz}){
 if(host.hidden||host.querySelector('#malta-central'))return;
 const root=document.createElement('section');root.id='malta-central';root.className='card';
 root.innerHTML=`<style>
 #malta-central{border-top:4px solid #316751;overflow-wrap:anywhere}
 #malta-central .mc-linha{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
 #malta-central .mc-titulo{justify-content:space-between}
 #malta-central h2{font-size:23px;margin:0}#malta-central h3{font-size:16px;margin:0 0 10px}
 #malta-central nav{margin:16px 0 0}#malta-central button[aria-pressed=true]{background:#244f40;color:white}
 #malta-central .mc-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,310px),1fr));gap:14px}
 #malta-central article{padding:16px;border:1px solid var(--line-2);border-radius:14px;min-width:0}
 #malta-central .mc-previa{background:#edf5ee;white-space:pre-line;padding:14px;border-radius:12px;line-height:1.7}
 #malta-central .mc-voz{grid-column:1/-1;color:#133e31;background:#f8f6eb;border-color:#dedbc8;border-left:4px solid #b78832}
 #malta-central .mc-voz h3{font-size:18px;margin-bottom:1px}
 #malta-central .mc-voz small{font-size:14px;color:#43564a}
 #malta-central .mc-voz button{background:#194c3c;color:white;border:none;min-height:44px;font-weight:600}
 #malta-central .mc-voz button:focus-visible{outline:3px solid #a67014;outline-offset:3px}
 #malta-central .mc-voz p:empty{display:none}
 #malta-central .mc-voz p{font-size:14px;margin:12px 0 0}
 #malta-central .mc-voz audio{width:100%;max-width:28rem;display:block;margin:10px 0}
 #malta-central .mc-voz-texto:not(:empty){white-space:pre-line;margin-top:12px;line-height:1.55;max-width:66ch}
 @media(max-width:440px){#malta-central .mc-voz button{width:100%}}
 #malta-central ul{list-style:none;padding:0;margin:0}#malta-central li{padding:9px 0;border-bottom:1px solid var(--line)}
 #malta-central small{display:block;font-size:12px}#malta-central input[type=checkbox]{width:auto}
 #malta-central button{font-size:14px}#malta-central a{color:#245540;text-decoration:underline}
 #malta-central input,#malta-central select{max-width:100%}#malta-central [role=status]{color:#305342}
 #malta-central [role=alert]{color:#922419}
 #malta-central .mc-sinal{margin-top:16px;padding-top:16px;border-top:1px solid var(--line-2)}
 #malta-central .mc-sinal small,#malta-central .mc-sinal label{color:#4b5c54}
 #malta-central .mc-sinal summary{cursor:pointer;color:#244f40;font-weight:600;padding:10px 0}
 #malta-central .mc-sinal button{margin:6px 0;min-height:44px}
 #malta-central .mc-sugestao{background:#f7f7ef;border-radius:12px;padding:2px 12px;margin-top:12px}
 #malta-central .mc-sugestao[open]{padding-bottom:12px}
 #malta-central .mc-faixa{display:inline-block;padding:3px 8px;border-radius:8px;background:var(--amber-bg);color:#674811;font-size:13px}
 #malta-central .mc-prontas{background:var(--sage-soft);color:#224b39}
 #malta-central .mc-texto-sugerido{white-space:pre-line;background:var(--card);padding:10px;border-left:3px solid var(--sage);margin:10px 0}
 #malta-central .mc-pendente{color:#674811}
 #malta-central .mc-sugestao button,#malta-central .mc-editor button{background:#244f40;color:white}
 #malta-central .mc-sugestao button:hover,#malta-central .mc-editor button:hover{background:#183b2f}
 #malta-central .mc-editor{margin:5px 0}
 #malta-central #mc-filtro-revisao,#malta-central .mc-editor select,#malta-central .mc-editor textarea{display:block;width:100%;font:inherit;color:var(--ink);background:var(--card);padding:10px;border:1px solid #8b9a90;border-radius:10px;margin-top:4px}
 #malta-central .mc-editor textarea{resize:vertical;min-height:9em}
 #malta-central .mc-editor input,#malta-central .mc-editor textarea,#malta-central .mc-editor select,#malta-central #mc-filtro-revisao{font-size:16px}
 #malta-central .mc-sinal :focus-visible,#malta-central #mc-filtro-revisao:focus-visible{outline:3px solid #346947;outline-offset:2px}
 @media(max-width:520px){#malta-central{padding:12px}#malta-central nav button{flex:1 0 40%}}
 </style>
 <div class="mc-linha mc-titulo"><div><small>GESTÃO PRIVADA · PUB MOGI</small><h2>Central de inteligência do Malta</h2></div><button data-sync>Atualizar</button></div>
 <nav class="mc-linha" aria-label="Seções do Malta">${botoes.map((b,i)=>'<button data-tela="'+i+'">'+b+'</button>').join('')}</nav>
 <p role="status" aria-live="polite"></p><div class="mc-grid"></div>`;
 host.prepend(root);
 const linkCuradoria=()=>location.hash==='#malta-curadoria';
 let d,tab=linkCuradoria()?6:0,busy=false,aguardaLink=false,fecharVoz;
 function encerrarVoz(){fecharVoz?.();fecharVoz=undefined}
 const msg=root.querySelector('p'),grid=root.querySelector('.mc-grid');
 function render(){
  encerrarVoz();
  root.querySelectorAll('[data-tela]').forEach(x=>x.setAttribute('aria-pressed',String(Number(x.dataset.tela)===tab)));
  if(tab===6)return montarCuradoria(grid,d.curadoria,esc,caixa);
  grid.innerHTML=conteudo(d,tab);
  if(tab===0&&voz)fecharVoz=montarVozTurno({grid,host,voz,call});
 }
 async function atualizar(op){
  if(busy||host.hidden||!root.isConnected)return;
  encerrarVoz();
  busy=true;msg.setAttribute('role','status');msg.textContent=op?'Salvando…':'Consultando o Malta…';grid.inert=true;
  const api=x=>call('sr-malte-conhecimento/central',x);
  let salvo=false;
  try{
   if(op){const r=await api({...op,chave:crypto.randomUUID()});if(!r.salvo)throw Error('Gravação não confirmada.');salvo=true;}
   if(tab===6){
    d={...d,curadoria:await api({op:'curadoria'})};
   }else d=await api({op:'abrir'});
   if(host.hidden||!root.isConnected){grid.replaceChildren();d=null;return}
   render();
   if(tab===6&&op?.produto_id){
    const f=grid.querySelector('#mc-ficha');
    const idx=[...d.curadoria.produtos].sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR')).findIndex(p=>p.id===op.produto_id);
    if(f&&idx>=0){f.elements.produto.value=idx;f.elements.produto.onchange()}
   }
   msg.textContent=(salvo?'Salvo. ':'')+'Atualizado às '+new Date().toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo'});
  }catch(e){msg.setAttribute('role','alert');msg.textContent=(salvo?'Salvo. Atualize para conferir. ':'')+e.message;if(!op||salvo){grid.replaceChildren();d=null}}
  finally{grid.inert=false;busy=false;if(aguardaLink){aguardaLink=false;abrirLink()}}
 }
 function abrirLink(){
  if(!linkCuradoria()||host.hidden||!root.isConnected)return;
  if(busy){aguardaLink=true;return}
  root.scrollIntoView();
  if(tab!==6){tab=6;void atualizar()}
 }
 root.addEventListener('click',e=>{
  if(busy)return;
  const t=e.target.closest('button')?.dataset;if(!t)return;
  if(t.tela!==undefined){tab=Number(t.tela);if(tab!==6&&d?.painel)render();else atualizar();return}
  if(t.arquivar!==undefined){
   const motivo=prompt('Para confirmar o arquivamento desta sugestão, informe o motivo em pelo menos 5 caracteres.');
   if(motivo?.trim().length>=5)atualizar({op:'arquivar_sinal',id:d.curadoria.sinais[t.arquivar].id,motivo});
   return;
  }
  if(t.revisar){
   const pergunta=({aprovar:'Aprovar para acompanhamento?',recusar:'Recusar esta sugestão?',executar:'Confirmar que a melhoria foi executada?'})[t.revisar];
   if(pergunta&&confirm(pergunta+'\\n'+e.target.closest('li').querySelector('strong').textContent))atualizar({op:t.revisar,ciclo:t.ciclo,versao:t.versao});
   return;
  }
  if(t.sync!==undefined)atualizar();
  if(t.fim)atualizar({op:'concluir',alvo:t.fim});
  if(t.mem)atualizar({op:'memoria',comando:t.mem});
 });
 root.addEventListener('submit',e=>{
  e.preventDefault();const f=new FormData(e.target);
  if(e.target.dataset.sinal!==undefined){
   const sinal=d.curadoria.sinais[e.target.dataset.sinal];
   if(!sinal||!['dono','equipe'].includes(f.get('acesso'))||(sinal.tema==='financeiro'&&f.get('acesso')!=='dono')){
    msg.textContent='Confira a referência e a visibilidade. A área financeira é privada dos donos.';return;
   }
   const publico=f.get('acesso')==='equipe'?'equipe e donos':'somente os donos';
   if(confirm('Publicar “'+f.get('titulo')+'” para '+publico+'?'))atualizar({...Object.fromEntries(f),op:'aprovar_sinal',id:sinal.id});
   return;
  }
  if(e.target.id==='mc-ficha'){
   const estado=e.submitter?.value||'rascunho';
   if(estado==='publicado'&&['estilo','notas','fonte'].some(k=>!f.get(k).trim())){msg.textContent='Preencha estilo, notas e fonte para publicar.';return}
   if(estado!=='rascunho'&&!confirm((estado==='publicado'?'Publicar a ficha de ':'Retirar a ficha de ')+e.target.elements.produto.selectedOptions[0].textContent+'?'))return;
   atualizar({...Object.fromEntries(f),op:'sensorial',estado,produto_id:Number(e.target.dataset.produto),revisao:Number(e.target.dataset.revisao)});
  }
  if(e.target.id==='mc-rotina')atualizar({op:'rotina',horario:f.get('hora'),ativo:f.has('ativo')});
  if(e.target.id==='mc-nota')atualizar({op:f.get('tipo'),texto:f.get('texto').trim()});
 });
 window.addEventListener('hashchange',abrirLink);
 const timer=setInterval(()=>{if(!root.isConnected){clearInterval(timer);window.removeEventListener('hashchange',abrirLink);return}if(tab===5&&!document.hidden&&!host.hidden&&!busy)atualizar()},300000);
 await atualizar();
 if(!host.hidden&&root.isConnected&&(location.hash==='#malta-central'||linkCuradoria()))root.scrollIntoView();
}
