import {simularRodada} from './compras-simulacao.js?v=20261215f'
const esc = v => String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const norm = s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ')
const num = s=>Number(s).toLocaleString('pt-BR',{maximumFractionDigits:6})
const stamp = x=>x?new Date(x).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'sem data'
const quantidade = v=>/^\d{1,7}(?:\.\d{1,6})?$/.test(String(v))&&Number(v)>0&&Number(v)<=1000000
const botoes = (key,titulo,css='',outros='')=>'<button type="button" data-nc="'+key+'" class="'+css+'" '+outros+'>'+titulo+'</button>'
const opt=(valor,rotulo,atual)=>'<option value="'+esc(valor)+'" '+(valor===atual?'selected':'')+'>'+esc(rotulo)+'</option>'
const nomeCanal=f=>/\b(brf|minerva|pama|spal|coca[ -]*cola)\b/i.test(f.nome)?'Portal':f.canal||'A confirmar'
const identidade = i=>[norm(i.descricao),norm(i.unidade),norm(i.especificacao)]
const chave = itens=>JSON.stringify(itens.map(i=>[...identidade(i),Number(i.quantidade)]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))))
const complemento = i=>i.especificacao?.trim()?'<small>'+esc(i.especificacao.trim())+'</small>':''
function validarDetalhe(v,nome){
 if(v!=null&&(typeof v!=='string'||v.length>240))throw Error('Use até 240 caracteres no detalhe de '+nome+'.')
}
export function validarRodada(rodada,hoje){
 if(rodada.nome.trim().length<2||rodada.nome.length>80)throw Error('Dê um nome à cotação com até 80 caracteres.')
 if(!/^\d{4}-\d{2}-\d{2}$/.test(rodada.prazo)||!Number.isFinite(Date.parse(rodada.prazo))||new Date(rodada.prazo).toISOString().slice(0,10)!==rodada.prazo||rodada.prazo<hoje)throw Error('Informe um prazo a partir de hoje.')
 if(!rodada.fornecedores.length)throw Error('Escolha um fornecedor.')
 const unicos=new Set()
 for(const f of rodada.fornecedores){
  if(unicos.has(f.ref))throw Error('O mesmo fornecedor foi selecionado duas vezes.')
  unicos.add(f.ref)
  if(!f.itens.length||f.itens.length>30)throw Error('Escolha de 1 a 30 itens para '+f.nome+'.')
  const ids=new Set()
  for(const i of f.itens){
   if(i.descricao.length<2||i.descricao.length>180||!i.unidade.trim()||i.unidade.length>20||!quantidade(i.quantidade))throw Error('Confira a quantidade e a unidade de '+i.descricao+'.')
   validarDetalhe(i.especificacao,i.descricao)
   const id=JSON.stringify(identidade(i))
   if(ids.has(id))throw Error('Há dois itens com o mesmo nome, unidade e detalhe em '+f.nome+'. Confira a especificação.')
   ids.add(id)
  }
 }
}
export function prepararRascunhos(rodada,existentes,hoje,gerar=()=>crypto.randomUUID()){
 validarRodada(rodada,hoje)
 const pendente=rodada.fornecedores.find(f=>f.cadastro===false)
 if(pendente)throw Error('Revise o cadastro de '+pendente.nome+' antes de salvar os rascunhos.')
 return rodada.fornecedores.map(f=>{
  const dados={fornecedor_id:f.ref,ciclo:rodada.nome.trim(),estado:'rascunho',prazo_resposta:rodada.prazo,validade:null,frete:null,desconto:null,condicoes:'',itens:f.itens.map(({catalog_id,descricao,especificacao,unidade,quantidade})=>({
   catalog_id:catalog_id??null,descricao,especificacao:especificacao?.trim()||'',unidade,quantidade,preco:null
  }))}
  if(existentes.some(q=>norm(q.dados.ciclo)===norm(dados.ciclo)&&q.dados.fornecedor_id===f.ref&&chave(q.dados.itens)===chave(dados.itens)))throw Error('Já existe uma cotação dessa lista para '+f.nome+' nessa rodada. Mude o nome da rodada ou revise a existente.')
  return {nome:f.nome,ok:false,payload:{entidade:'cotacao',ref:gerar(),anterior:null,requisicao:gerar(),motivo:'Preparar nova rodada de compras',dados}}
 })
}
// Uma resposta perdida não autoriza gerar outros IDs. A repetição usa o mesmo corpo.
export async function salvarPendentes(tarefas,salvar){
 for(const t of tarefas){
  if(t.ok)continue
  await salvar(t.payload)
  t.ok=true
 }
}
export function indicaSaldo(p,tipo){
 if(tipo==='sugerido')return Number(p.sugerido)>0
 if(tipo==='negativo'||tipo==='zerado'){
  if(p.tipo!=='input'||p.saldo==null||String(p.saldo).trim()==='')return false
  return tipo==='negativo'?Number(p.saldo)<0:Number(p.saldo)===0
 }
 return !tipo||tipo===p.tipo
}
// Uma ou mais fontes podem indicar o mesmo produto. Conta-se uma vez,
// usando o maior peso para o desempate e preservando cada justificativa.
export function sugestoesRodada(catalogo,indices,exemplo=false){
 const {produtos,fornecedores}=catalogo
 const ids=new Map(indices.map(i=>[String(produtos[i].catalog_id),i]))
 const porCategoria=new Map()
 for(const k of indices){
  const opcoes=produtos[k].possiveis
  if(!Array.isArray(opcoes))continue
  for(const v of opcoes.slice(0,3)){
   if(!v?.ref)continue
   if(!porCategoria.has(v.ref))porCategoria.set(v.ref,new Map())
   porCategoria.get(v.ref).set(k,v.detalhe||'')
  }
 }
 return fornecedores.map((f,i)=>{
  const motivos=new Map()
  function indicar(k,fonte,detalhe,peso){
   if(k==null||!fonte)return
   const evidencias=motivos.get(k)||[]
   const mesma=evidencias.find(e=>e.fonte===fonte&&e.detalhe===detalhe)
   if(mesma)mesma.peso=Math.max(mesma.peso,peso)
   else evidencias.push({fonte,detalhe,peso})
   motivos.set(k,evidencias)
  }
  for(const v of f.vinculos||[]){
   if(v.catalog_id==null)continue
   const peso=Number(v.peso)||(['NF-e','Indicação da Feitoria'].includes(v.fonte)?96:0)
   indicar(ids.get(String(v.catalog_id)),v.fonte,v.detalhe,peso)
  }
  if(!catalogo.unificado){
   const categorias=norm(f.categoria).split(/\s*(?:,|\/| e )\s*/)
   for(const k of indices){
    const p=produtos[k]
    if(p.fornecedor&&norm(p.fornecedor)===norm(f.nome))indicar(k,'Regra de estoque','Fornecedor indicado na reposição',1)
    else if(exemplo&&p.categoria&&categorias.includes(norm(p.categoria)))indicar(k,'Categoria de exemplo',p.categoria,0)
   }
  }
  let pontos=0
  for(const ev of motivos.values()){
   ev.sort((a,b)=>b.peso-a.peso)
   pontos+=ev[0].peso
  }
  // Uma aproximação pela categoria nunca soma pontos nem substitui evidência do produto.
  const possiveis=new Map(porCategoria.get(f.ref))
  for(const k of motivos.keys())possiveis.delete(k)
  return {i,f,motivos,pontos,possiveis}
 }).sort((a,b)=>b.motivos.size-a.motivos.size||b.pontos-a.pontos||
   (!a.motivos.size?b.possiveis.size-a.possiveis.size:0)||
   Number(a.f.cadastro===false)-Number(b.f.cadastro===false)||a.f.nome.localeCompare(b.f.nome,'pt-BR'))
}
export function novaCotacao({catalogo,unidade,hoje,simular=true,autenticada=false,existentes=[],salvar,cadastrar,concluir,fechar,inicial=[]}){
 const d=document.createElement('dialog')
 d.className='nc';d.setAttribute('aria-label',simular?'Nova cotação simulada':'Nova cotação')
 document.body.appendChild(d)
 const $=s=>d.querySelector(s)
 catalogo={...catalogo,produtos:[...catalogo.produtos],manifesto:structuredClone(catalogo.manifesto||[]),fornecedores:structuredClone(catalogo.fornecedores)}
 const produtos=catalogo.produtos,fornecedores=catalogo.fornecedores
 const itens=new Map(),selecionados=new Map(),incorporados=new Set()
 let filtroFornecedor='todos',sugestoes=[]
 const saldos=[['zerado','Zerados'],['negativo','Negativos']].map(([f,t])=>[f,t,produtos.filter(p=>indicaSaldo(p,f)).length]).filter(([, ,n])=>n>0)
 const opcoesEstoque=[['input','Insumos'],...saldos.map(([f,t,n])=>[f,t+' ('+n+')']),...(produtos.some(p=>indicaSaldo(p,'sugerido'))?[['sugerido','Reposição sugerida']]:[]),['intermediary','Intermediários'],['','Todos os itens']]
 const categorias=[...new Set(produtos.map(p=>p.categoria).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR'))
 let tipo=produtos.some(p=>p.tipo==='input')?'input':'',categoria='',busca='',apenas=false,limite=30,etapa=0,busy=false,lote=null,pronto=false
 const avisosIniciais=[]
 function escolherProduto(i,s={}){
  const p=produtos[i]
  const valor=String(s.quantidade??'').trim().replace(',','.')
  itens.set(i,{catalog_id:p.catalog_id??null,quantidade:quantidade(valor)?valor:'',
   unidade:s.unidade?.trim()||p.unidade_compra||p.unidade||'',
   especificacao:String(p.especificacao??'').replace(/[\r\n]+/g,' ')})
 }
 if(inicial.length){
  const mapa=new Map()
  produtos.forEach((p,k)=>{
   const id=String(p.catalog_id)
   if(p.catalog_id!=null)mapa.set(id,mapa.has(id)?null:k)
  })
  for(const s of inicial){
   const i=mapa.get(String(s.catalog_id))
   if(i==null||itens.has(i))continue
   escolherProduto(i,s)
  }
  if(itens.size){tipo='';apenas=true}
  if(itens.size!==inicial.length)avisosIniciais.push('Há itens repetidos ou ausentes no catálogo da unidade. Confira a lista da semana.')
 }
 let prazo=new Date(Date.parse(hoje)+86400000).toISOString().slice(0,10)
 let nome='Cotação '+hoje.split('-').reverse().slice(0,2).join('/')+' · '+new Date().toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
 const leituras=produtos.filter(p=>p.fonte_saldo==='takeat'&&p.fetched_at).map(p=>p.fetched_at).sort()
 const estoque=!autenticada?'Catálogo de exemplo · dados fictícios':leituras.length?'Estoque Takeat · '+(leituras[0]===leituras.at(-1)?'leitura em '+stamp(leituras[0]):'leituras de '+stamp(leituras[0])+' a '+stamp(leituras.at(-1))):'Estoque da unidade · confira a origem em cada item'
 const titulo=()=>'<div class="nc-top"><div><h1>Nova <span>cotação</span></h1><small>'+esc(unidade)+' · '+(simular?'Simulação sem gravação':'Rascunhos internos')+'</small></div>'+botoes('sair','Fechar','nc-plain')+'</div>'
 function encerrar(){
  if(busy)return
  if(!pronto&&(itens.size||lote)&&!confirm(lote?'Os rascunhos já registrados continuarão na gestão. Fechar esta tela?':'Sair da cotação e descartar a seleção desta tela?'))return
  d.close();d.remove()
  if(lote?.some(t=>t.ok))concluir(nome)
  else fechar?.()
 }
 d.oncancel=e=>{e.preventDefault();encerrar()}
 function avisar(m){
  const a=$('[data-aviso]');if(!a)return
  a.textContent=m;a.focus({preventScroll:true});a.scrollIntoView({block:'nearest'})
 }
 const sel=(i)=>itens.get(i)
 const contar=()=>itens.size+' '+(itens.size===1?'item':'itens')+' · '+selecionados.size+' '+(selecionados.size===1?'fornecedor':'fornecedores')
 function quant(p,i){
  const v=sel(i)
  if(!v)return botoes('add-'+i,'+ Adicionar','','aria-label="Adicionar '+esc(p.nome)+'"')
  return '<div class="nc-amt"><input type="number" class="nc-qty" data-q="'+i+'" aria-label="Quantidade de '+esc(p.nome)+'" min="0.000001" max="1000000" step="any" inputmode="decimal" value="'+esc(v.quantidade)+'" placeholder="Qtd."><input class="nc-unit" data-u="'+i+'" aria-label="Unidade de compra de '+esc(p.nome)+'" value="'+esc(v.unidade)+'" maxlength="20" placeholder="Un.">'+botoes('rem-'+i,'×','nc-plain','aria-label="Retirar '+esc(p.nome)+'"')+'</div>'
 }
 function detalhe(p,i){
  if(!sel(i))return ''
  const exemplos=Array.isArray(p.detalhes_historicos)?p.detalhes_historicos.filter(t=>typeof t==='string'&&t.trim()):[]
  return '<div style="flex:1 0 100%"><label>Detalhe para o fornecedor (opcional)'+
   '<input data-especificacao="'+i+'" aria-label="Detalhe de '+esc(p.nome)+'" maxlength="240" placeholder="Marca, corte ou embalagem" style="font-size:16px;font-weight:400" value="'+esc(sel(i).especificacao)+'"></label>'+
   (exemplos.length?'<small>Exemplo do histórico, só para consulta · '+esc(exemplos[0])+'</small>':'')+'</div>'
 }
 function item(p,i){
  const alerta=indicaSaldo(p,'negativo')?' · conferir contagem':indicaSaldo(p,'zerado')?' · zerado':''
  const origem=p.fonte_saldo==='local'?' · contagem '+stamp(p.contado_em):''
  const saldo=p.saldo==null?'Sem saldo informado':'Estoque '+num(p.saldo)+' '+(p.unidade||'')
  const sugestao=Number(p.sugerido)>0?'<small class="nc-new">Sugestão de compra · '+num(p.sugerido)+' '+esc(p.unidade_compra)+'</small>':''
  return '<div class="nc-row '+(sel(i)?'nc-selected':'')+'"><div class="nc-pick"><b>'+esc(p.nome)+'</b><small>'+esc(saldo+origem+alerta)+(p.categoria?' · '+esc(p.categoria):'')+(Number(p.pendente)>0?' · pendente '+num(p.pendente)+' '+esc(p.unidade):'')+'</small>'+sugestao+'</div>'+quant(p,i)+detalhe(p,i)+'</div>'
 }
 function fornecedor({f,i,motivos,possiveis}){
  const porCategoria=possiveis.size&&filtroFornecedor!=='sugeridos'
  const aproximacoes=porCategoria?'<div class="nc-alert"><b>Possíveis por categoria</b><small>Confirme se vende estes itens antes de cotar.</small>'+
   [...possiveis].map(([k,t])=>'<small><b>'+esc(produtos[k].nome)+'</b>'+(t?' · '+esc(t):'')+'</small>').join('')+'</div>':''
  const escolhidos=selecionados.get(i)
  const pendente=f.cadastro===false,habilitado=!pendente||simular
  const resumo=[...motivos].map(([k,ev])=>esc(produtos[k].nome)+' · '+esc(ev[0].fonte))
  const motivosHtml=motivos.size?'<div class="nc-evidencias"><b>'+motivos.size+' de '+itens.size+' com indicação</b><small>'+resumo.slice(0,2).join(' • ')+(resumo.length>2?' · +'+(resumo.length-2):'')+'</small>'+
   '<details><summary>Por que sugerimos?</summary>'+[...motivos].map(([k,ev])=>'<div class="nc-fonte"><b>'+esc(produtos[k].nome)+'</b>'+ev.map(v=>'<small>'+esc(v.fonte)+(v.detalhe?' · '+esc(v.detalhe):'')+'</small>').join('')+'</div>').join('')+'</details></div>':''
  const origem=f.origens?.length?'<small>Fontes · '+esc([...new Set(f.origens)].join(' · '))+'</small>':''
  const status=pendente?'Revisar cadastro':nomeCanal(f)==='A confirmar'?'Confirmar canal':f.cadastro===true?'Cadastrado':''
  const controle=habilitado?'<input type="checkbox" data-forn="'+i+'" '+(escolhidos?'checked':'')+' aria-label="Selecionar '+esc(f.nome)+'">':''
  const cadastro=pendente&&!simular?(cadastrar?botoes('ficha-'+i,'Revisar e cadastrar','nc-registro'):'<small>O dono precisa conferir o cadastro antes da cotação.</small>'):''
  const lista=escolhidos?'<details data-itens-forn="'+i+'"><summary>Itens desta cotação · '+escolhidos.size+' de '+itens.size+' ▾</summary><div class="nc-choice">'+
   '<div class="nc-actions">'+botoes('todos-'+i,'Todos os itens')+(motivos.size?botoes('indicados-'+i,'Só os indicados'):'')+(porCategoria?botoes('categoria-'+i,'Só os possíveis'):'')+'</div>'+
   [...itens.keys()].map(k=>'<label class="nc-check"><input type="checkbox" data-convite="'+i+'-'+k+'" '+(escolhidos.has(k)?'checked':'')+'><span>'+esc(produtos[k].nome)+' · '+num(sel(k).quantidade)+' '+esc(sel(k).unidade)+complemento(sel(k))+'<small>'+esc(motivos.get(k)?.[0]?.fonte||(possiveis.has(k)?'Só pela categoria · confirme se vende':'Escolha manual'))+'</small></span></label>').join('')+'</div></details>':''
  return '<section class="nc-vendedor'+(escolhidos?' nc-marcado':'')+'"><label class="nc-check">'+controle+'<span class="nc-pick"><b>'+esc(f.nome)+'</b>'+(f.categoria?'<small>'+esc(f.categoria)+'</small>':'')+'</span><span class="nc-pill">'+esc(nomeCanal(f))+'</span></label>'+
    (status?'<small class="'+(pendente?'nc-pendente':'')+'">'+status+(pendente&&simular?' · disponível apenas para simulação':'')+'</small>':'')+origem+(filtroFornecedor==='possiveis'?'':motivosHtml)+aproximacoes+cadastro+lista+'</section>'
 }
 function prepararSugestoes(){
  sugestoes=sugestoesRodada(catalogo,[...itens.keys()],!autenticada).filter(x=>!incorporados.has(x.i))
 }
 function filtrosFornecedor(){
  const nPossiveis=sugestoes.filter(x=>x.possiveis.size).length
  return '<div class="nc-filtros" role="group" aria-label="Mostrar fornecedores">'+
   [['todos','Todos',sugestoes.length],['sugeridos','Sugeridos',sugestoes.filter(x=>x.motivos.size).length],
    ...(nPossiveis?[['possiveis','Possíveis por categoria',nPossiveis]]:[]),
    ['pendentes','Revisar cadastro',sugestoes.filter(x=>x.f.cadastro===false).length]]
    .filter(([k,,n])=>k!=='pendentes'||n).map(([k,t,n])=>botoes('ver-'+k,t+' · '+n,'','aria-pressed="'+(filtroFornecedor===k)+'"')).join('')+'</div><div data-cobertura aria-live="polite"></div>'
 }
 function lista(){
  let ids=[]
  const procurar=norm(busca)
  if(etapa===0){
   produtos.forEach((p,i)=>{
    if(indicaSaldo(p,tipo)&&(!categoria||categoria===p.categoria)&&(!apenas||sel(i))&&norm([p.nome,p.categoria,p.fornecedor].join(' ')).includes(procurar))ids.push(i)
   })
   if(tipo==='sugerido')ids.sort((a,b)=>Number(produtos[b].sugerido)-Number(produtos[a].sugerido))
  }else{
   ids=sugestoes.filter(({i,f,motivos,possiveis})=>{
    if(apenas&&!selecionados.has(i))return false
    if(filtroFornecedor==='sugeridos'&&!motivos.size||filtroFornecedor==='pendentes'&&f.cadastro!==false)return false
    if(filtroFornecedor==='possiveis'&&!possiveis.size)return false
    const relacionados=filtroFornecedor==='possiveis'?[...possiveis.keys()]:filtroFornecedor==='sugeridos'?[...motivos.keys()]:[...motivos.keys(),...possiveis.keys()]
    return !procurar||norm([f.nome,f.categoria,nomeCanal(f),...(f.apelidos||[]),...(f.origens||[]),...relacionados.map(k=>produtos[k].nome)].join(' ')).includes(procurar)
   })
  }
  $('[data-achados]').textContent=ids.length+(ids.length===1?' resultado':' resultados')
  $('[data-lista]').innerHTML=ids.slice(0,limite).map(i=>etapa?fornecedor(i):item(produtos[i],i)).join('')+(ids.length>limite?botoes('mais','Ver mais '+Math.min(ids.length-limite,30)):'')+(ids.length?'':'<p class="nc-hint">Nada encontrado. Altere a busca ou os filtros.</p>'+(etapa?botoes('limpar','Mostrar todos os fornecedores','nc-plain'):''))
  if(etapa&&$('[data-manifesto]')){
   $('[data-notas]').hidden=apenas||filtroFornecedor!=='todos'
   if(procurar&&catalogo.manifesto.some(f=>norm(f.nome).includes(procurar)))$('[data-notas]').open=true
   $('[data-manifesto]').innerHTML=catalogo.manifesto.map((f,j)=>norm(f.nome).includes(procurar)?'<div class="nc-row"><div class="nc-pick">'+esc(f.nome)+'</div>'+botoes('cad-'+j,simular?'Incluir no teste':'Revisar cadastro')+'</div>':'').join('')||'<p class="nc-hint">Sem novos nomes para essa busca.</p>'
  }
  atualizar()
 }
 function atualizar(){
  if(!$('[data-resumo]'))return
  $('[data-contar]').textContent=contar()
  if(etapa===1){
   const sem=[...itens.keys()].filter(k=>![...selecionados.values()].some(v=>v.has(k)))
   const vazios=[...selecionados].filter(([,set])=>!set.size)
   const cobertos=itens.size-sem.length
   $('[data-cobertura]').innerHTML='<p class="'+(sem.length||vazios.length?'nc-alert':'nc-ok')+'"><strong>'+cobertos+' de '+itens.size+' com fornecedor selecionado</strong>'+
    (sem.length?'<br>Falta escolher para '+esc(sem.slice(0,3).map(k=>produtos[k].nome).join(', '))+(sem.length>3?' e mais '+(sem.length-3):'')+'.':'')+
    (vazios.length?'<br>Escolha itens ou desmarque '+esc(vazios.map(([i])=>fornecedores[i].nome).join(', '))+'.':'')+'</p>'
  }
  $('[data-resumo]').innerHTML='<h3>Minha lista</h3>'+(itens.size?[...itens.entries()].map(([i,v])=>'<div class="nc-result"><span>'+esc(produtos[i].nome)+complemento(v)+'</span><b>'+(!quantidade(v.quantidade)?'Qtd. pendente':num(v.quantidade)+' '+esc(v.unidade))+'</b></div>').join(''):'<p class="nc-hint">Escolha os produtos e informe o quanto precisa comprar.</p>')+(selecionados.size?'<h3 style="margin-top:14px">Fornecedores</h3>'+[...selecionados.entries()].map(([i,set])=>'<div class="nc-result"><span>'+esc(fornecedores[i].nome)+'</span><b>'+set.size+'/'+itens.size+'</b></div>').join(''):'')
 }
 function validarItens(){
  if(!itens.size)throw Error('Adicione pelo menos um produto.')
  for(const [k,v] of itens){
   if(!quantidade(v.quantidade)||!v.unidade.trim())throw Error('Informe a quantidade positiva e a unidade de '+produtos[k].nome+'.')
   validarDetalhe(v.especificacao,produtos[k].nome)
  }
 }
 function montar(revisar=false){
  validarItens()
  const r={unidade,nome:nome.trim(),prazo,fornecedores:[...selecionados].map(([i,set])=>{
   const f=fornecedores[i]
   return {nome:f.nome,ref:f.ref,cadastro:f.cadastro,canal:nomeCanal(f),itens:[...set].map(k=>({
    catalog_id:sel(k).catalog_id,descricao:produtos[k].nome,especificacao:sel(k).especificacao.trim(),
    quantidade:sel(k).quantidade,unidade:sel(k).unidade.trim()
   }))}
  })}
  validarRodada(revisar?{...r,nome:'Revisão',prazo:hoje}:r,hoje)
  for(const k of itens.keys())if(![...selecionados.values()].some(set=>set.has(k)))throw Error('Selecione ao menos um fornecedor para '+produtos[k].nome+'.')
  return r
 }
 function revisao(){
  const r=montar(true)
  return '<div class="nc-card"><h2>Confira a rodada</h2><div class="nc-field"><label>Nome da cotação<input data-nome maxlength="80" value="'+esc(nome)+'"></label><label>Responder até<input type="date" min="'+hoje+'" data-prazo value="'+esc(prazo)+'"></label></div><div class="nc-ok">'+(simular?'A simulação fica nesta tela. Nada será enviado ou gravado.':'Será salvo um rascunho por fornecedor. O envio pelo Malta está pausado.')+'</div>'+
   r.fornecedores.map(f=>'<div class="nc-row"><div class="nc-pick"><b>'+esc(f.nome)+'</b> <span class="nc-pill">'+esc(f.canal)+'</span>'+f.itens.map(x=>'<small>'+esc(x.descricao)+' · '+num(x.quantidade)+' '+esc(x.unidade)+(x.especificacao?' · '+esc(x.especificacao):'')+'</small>').join('')+'</div></div>').join('')+
   (new Set(r.fornecedores.map(f=>chave(f.itens))).size>1?'<p class="nc-alert">As listas são diferentes. Só propostas com os mesmos itens, detalhes e quantidades serão comparadas diretamente.</p>':'')+'</div>'
 }
 function render(){
  if(etapa===1)prepararSugestoes()
  const filtros=etapa?'':'<select data-tipo aria-label="Tipo de produto">'+opcoesEstoque.map(([v,t])=>opt(v,t,tipo)).join('')+'</select><select data-cat aria-label="Categoria">'+opt('','Categorias',categoria)+categorias.map(x=>opt(x,x,categoria)).join('')+'</select>'
  const manifesto=etapa&&!catalogo.unificado&&catalogo.manifesto_permitido&&(simular||cadastrar)?'<details data-notas style="border-block:1px solid var(--borda);margin:8px 0"><summary>Fornecedores das notas · '+catalogo.manifesto.length+' sugestões ▾</summary><p class="nc-hint">'+(catalogo.manifesto_disponivel?'Confira se a razão social já existe com outro nome antes de cadastrar.':'A consulta do manifesto está indisponível.')+'</p><div data-manifesto></div></details>':''
  const destaque=!etapa&&saldos.length?'<div class="nc-actions" style="margin-top:9px;gap:6px">'+saldos.map(([f,t,n])=>botoes('saldo-'+f,t+' · '+n,'','aria-pressed="'+(tipo===f)+'" style="font-size:13px;min-height:36px;padding:6px 10px;'+(tipo===f?'color:white;background:#08664e':'')+'"')).join('')+'</div>':''
  const avisoParcial=Object.values(catalogo.parcial||{}).some(Boolean)?'<p class="nc-alert">Lista parcial. O catálogo atingiu o limite de consulta.</p>':''
  const semana=!etapa&&inicial.length?'<p class="nc-hint">Lista da semana · Ajuste as quantidades. Desmarque “Só selecionados” para incluir outros produtos.</p>'+avisosIniciais.map(t=>'<p class="nc-alert">'+esc(t)+'</p>').join(''):''
  const orientacao=filtroFornecedor==='possiveis'?'Confirme se o fornecedor vende o produto. Ao marcar, entram só os itens possíveis por categoria.':
   sugestoes.some(x=>x.possiveis.size)?'Ao marcar, entram primeiro os itens com indicação direta. Sem indicação direta, entram os possíveis por categoria ou, na falta deles, a lista toda. Confira em “Itens desta cotação”.':
    'Ao marcar um fornecedor, entram os itens indicados para ele. Sem indicação, entra a lista toda. Ajuste em “Itens desta cotação”.'
  const buscaHtml='<div class="nc-card"><h2>'+(etapa?'Quem vai cotar?':'O que comprar?')+'</h2><p class="nc-hint">'+(etapa?orientacao:esc(estoque)+(!autenticada?' · <a href="assistente-compras.html#simular">Usar cadastros da Feitoria</a>':''))+'</p>'+semana+avisoParcial+destaque+
    (etapa===1?filtrosFornecedor():'')+'<div class="nc-find"><input type="search" data-search value="'+esc(busca)+'" aria-label="Buscar '+(etapa?'fornecedor':'produto')+'" placeholder="'+(etapa?'Fornecedor, apelido ou produto':'Buscar no estoque')+'">'+filtros+'</div><div class="nc-actions" style="justify-content:space-between"><small data-achados></small><label class="nc-check" style="flex:none"><input type="checkbox" data-only '+(apenas?'checked':'')+'>Só selecionados</label></div>'+(etapa&&!simular&&cadastrar?botoes('novo','+ Cadastrar fornecedor','nc-plain'):'')+manifesto+'<div data-lista></div></div>'
  d.innerHTML=titulo()+'<div class="nc-pad"><div class="nc-tabs">'+['Produtos','Fornecedores','Revisão'].map((x,k)=>botoes('tab-'+k,'<i>'+(k<etapa?'✓':k+1)+'</i>'+x,'',k===etapa?'aria-current="step"':'')).join('')+'</div><div class="nc-grid"><div>'+(etapa===2?revisao():buscaHtml)+'</div><div class="nc-card nc-side" data-resumo></div></div><p tabindex="-1" role="alert" class="nc-alert" data-aviso></p></div><div class="nc-rail">'+(etapa?botoes('voltar','← Voltar'):'')+'<span data-contar></span>'+botoes('avancar',etapa===0?'Fornecedores →':etapa===1?'Revisar →':simular?'Simular cotação →':'Salvar rascunhos','primary')+'</div>'
  if(etapa<2)lista()
  else atualizar()
  d.scrollTop=0
 }
 function ir(k){
  if(k===etapa)return
  if(k>etapa&&k===1)validarItens()
  if(k>etapa&&k===2)montar(true)
  etapa=k;busca='';apenas=false;filtroFornecedor='todos';limite=30;render()
 }

 function incluir(f,j,pendente=null){
  if(!f?.ref||!f.nome||f.cadastro===false)return avisar('Confirme o cadastro antes de usar este fornecedor.')
  if(j!=null)catalogo.manifesto.splice(j,1)
  let i=fornecedores.findIndex((x,k)=>!incorporados.has(k)&&x.cadastro!==false&&(x.ref===f.ref||!catalogo.unificado&&norm(x.nome)===norm(f.nome)))
  if(i<0)i=pendente??fornecedores.length
  const antes=fornecedores[i],origem=pendente!=null?fornecedores[pendente]:null
  const fontes=[antes,origem,f].filter(Boolean)
  const combinar=campo=>[...new Set(fontes.flatMap(x=>x[campo]||[]))]
  fornecedores[i]={...antes,...f,cadastro:true,apelidos:[...new Set([...combinar('apelidos'),...fontes.map(x=>x.nome)])],
    origens:combinar('origens'),vinculos:combinar('vinculos')}
  if(pendente!=null&&pendente!==i)incorporados.add(pendente)
  if(origem&&origem.ref!==f.ref)produtos.forEach((p,k)=>{
   if(Array.isArray(p.possiveis)&&p.possiveis.some(v=>v?.ref===origem.ref)){
    produtos[k]={...p,possiveis:p.possiveis.map(v=>v?.ref===origem.ref?{...v,ref:f.ref}:v)}
   }
  })
  busca=fornecedores[i].nome;apenas=false;filtroFornecedor='todos';limite=30;render()
  $('[data-forn="'+i+'"]')?.focus()
 }
 d.oninput=e=>{
  const x=e.target,a=x.dataset
  if(a.search!=null){busca=x.value;limite=30;lista()}
  if(a.q!=null){sel(+a.q).quantidade=x.value;atualizar()}
  if(a.u!=null){sel(+a.u).unidade=x.value;atualizar()}
  if(a.especificacao!=null){sel(+a.especificacao).especificacao=x.value;atualizar()}
  if(a.nome!=null)nome=x.value
  if(a.prazo!=null)prazo=x.value
  if($('[data-aviso]'))$('[data-aviso]').textContent=''
 }
 d.onchange=e=>{
  const x=e.target,a=x.dataset
  if(a.tipo!=null||a.cat!=null||a.only!=null){
   if(a.tipo!=null){tipo=x.value;categoria='';limite=30;render();return}
   if(a.cat!=null)categoria=x.value
   if(a.only!=null)apenas=x.checked
   if(apenas&&etapa===0){tipo='';categoria='';busca='';render();return}
   limite=30;lista()
  }
  if(a.forn!=null){
   const ficha=sugestoes.find(x=>x.i===+a.forn)
   if(!ficha||(!simular&&ficha.f.cadastro===false))return
   const sugeridos=filtroFornecedor==='possiveis'||!ficha.motivos.size?ficha.possiveis:ficha.motivos
   if(x.checked)selecionados.set(+a.forn,new Set(sugeridos.size?sugeridos.keys():itens.keys()))
   else selecionados.delete(+a.forn)
   lista()
   if(x.checked)abrirItens(+a.forn)
   $('[data-forn="'+a.forn+'"]')?.focus({preventScroll:true})
  }
  if(a.convite!=null){
   const [i,k]=a.convite.split('-').map(Number),set=selecionados.get(i)
   if(!set||!itens.has(k))return
   if(x.checked)set.add(k);else set.delete(k)
   x.closest('details').querySelector('summary').textContent='Itens desta cotação · '+set.size+' de '+itens.size+' ▾'
   atualizar()
  }
 }
 function abrirItens(i){
  const painel=$('[data-itens-forn="'+i+'"]')
  if(painel)painel.open=true
 }
 async function gravar(){
  busy=true
  d.innerHTML=titulo()+'<div class="nc-pad"><div class="nc-card"><h2>Rascunhos da rodada</h2><p role="status">Salvando…</p><p tabindex="-1" data-aviso class="nc-alert" role="alert"></p><div data-repetir></div></div></div>'
  try{
   await salvarPendentes(lote,salvar)
   pronto=true
  }catch(e){
   $('[role="status"]').textContent=lote.filter(t=>t.ok).length+' de '+lote.length+' rascunhos confirmados. O envio continua pausado.'
   $('[data-repetir]').innerHTML=botoes('repetir','Tentar os pendentes','primary')
   avisar(e.message)
  }finally{busy=false}
  if(pronto)encerrar()
 }
 d.onclick=async e=>{
  const key=e.target.closest('[data-nc]')?.dataset.nc
  if(!key||busy)return
  try{
   if(key==='sair')return encerrar()
   if(key==='repetir')return await gravar()
   if(key==='mais'){limite+=30;lista();return}
   const [acao,pos]=key.split('-'),i=Number(pos)
   if(acao==='ver'||key==='limpar'){
    filtroFornecedor=key==='limpar'?'todos':pos
    if(filtroFornecedor==='todos')busca=''
    apenas=false;limite=30;render();return
   }
   if(acao==='todos'||acao==='indicados'||acao==='categoria'){
    const ficha=sugestoes.find(x=>x.i===i)
    if(!ficha||!selecionados.has(i))return
    selecionados.set(i,new Set(acao==='todos'?itens.keys():acao==='categoria'?ficha.possiveis.keys():ficha.motivos.keys()))
    lista();abrirItens(i);return
   }
   if(acao==='ficha'){
    const f=fornecedores[i]
    if(!simular&&cadastrar&&f?.cadastro===false&&!incorporados.has(i))cadastrar(f.nome,x=>incluir(x,null,i),f)
    return
   }
   if(acao==='saldo'){
    tipo=tipo===pos?'input':pos;categoria='';busca='';apenas=false;limite=30;render();return
   }
   if(acao==='add'){
    const p=produtos[i]
    escolherProduto(i,{quantidade:p.sugerido})
    lista();const x=$('[data-q="'+i+'"]');x.focus();x.select()
   }
   if(acao==='rem'){
    itens.delete(i)
    for(const set of selecionados.values())set.delete(i)
    lista()
   }
   if(acao==='tab')ir(i)
   if(key==='voltar')ir(etapa-1)
   if(acao==='cad'||key==='novo'){
    const j=acao==='cad'?i:null
    const nomeNovo=j==null?'':catalogo.manifesto[j].nome
    if(simular)incluir({ref:'sim-'+crypto.randomUUID(),nome:nomeNovo,categoria:'Emitente da nota'},j)
    else cadastrar(nomeNovo,f=>incluir(f,j))
   }
   if(key==='avancar'){
    if(etapa<2)return ir(etapa+1)
    const r=montar()
    if(simular){
     d.innerHTML=titulo()+'<div class="nc-sim" data-simulador></div>'
     d.scrollTop=0
     simularRodada($('[data-simulador]'),r,()=>render())
     return
    }
    lote=prepararRascunhos(r,existentes,hoje)
    await gravar()
   }
  }catch(e){avisar(e.message)}
 }
 render()
 d.showModal()
 return d
}
