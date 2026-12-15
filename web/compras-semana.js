// Grupos e lista de compras usam o mesmo catálogo autenticado da nova cotação.
const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))
const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ')
const qtd=v=>Number(v).toLocaleString('pt-BR',{maximumFractionDigits:6})
const cat=p=>p.categoria?.split(': ').at(-1)||'Sem categoria'
const dia=d=>new Date(d).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'})
const botao=(k,t,css='',attr='')=>'<button type="button" data-semana="'+esc(k)+'" class="'+css+'" '+attr+'>'+t+'</button>'
const buscaF=f=>[f.nome,...f.apelidos,f.categoria].join(' ')
const plural=(n,s,p)=>n+' '+(n===1?s:p)
const porNome=(a,b)=>a.nome.localeCompare(b.nome,'pt-BR')
const fontes=f=>f.origens.map(x=>'<span class="su-tag">'+esc(x==='Portal'?'Cadastro':x)+'</span>').join('')
const alerta=c=>c.falhas?.length?'<p class="su-erro">Fontes indisponíveis · '+esc(c.falhas.join(', '))+'. Atualize a tela para tentar novamente.</p>':Object.values(c.parcial||{}).some(Boolean)?'<p class="su-erro">Exibindo parte do catálogo. Limite de consulta atingido.</p>':''
export function gruposDeCompra(c,{modo='categoria',filtro='todos',busca='',selecionados=new Map()}={}){
 const achar=norm(busca)
 const grupos=new Map(),links=new Map(),ids=new Set()
 for(const f of c.fornecedores){
  for(const v of f.vinculos){
   const map=links.get(v.catalog_id)??new Map()
   if(!map.has(f.ref))map.set(f.ref,{f,evidencias:new Set()})
   map.get(f.ref).evidencias.add(v.fonte)
   links.set(v.catalog_id,map)
  }
 }
 function agrupar(id,nome,p,f,ev,contatos){
  const g=grupos.get(id)??{id,nome,f,itens:[]}
  g.itens.push({p,ev,contatos});grupos.set(id,g);ids.add(p.catalog_id)
 }
 for(const p of c.produtos){
  if(filtro==='lista'){if(!selecionados.has(p.catalog_id))continue}
  else if(p.tipo!==(filtro==='preparo'?'intermediary':'input'))continue
  if(filtro==='zerado'&&(p.saldo==null||Number(p.saldo)!==0))continue
  if(filtro==='negativo'&&!(Number(p.saldo)<0))continue
  if(filtro==='sugerido'&&!(Number(p.sugerido)>0))continue
  const contatos=[...links.get(p.catalog_id)?.values()??[]]
  const corresponde=norm([p.nome,p.categoria].join(' ')).includes(achar)
  const matches=corresponde?contatos:contatos.filter(x=>norm(buscaF(x.f)).includes(achar))
  if(!corresponde&&!matches.length)continue
  if(modo==='fornecedor'){
   for(const {f,evidencias} of matches)agrupar(f.ref,f.nome,p,f,[...evidencias],contatos)
   if(!contatos.length)agrupar('sem','Sem histórico vinculado',p,null,[],contatos)
  }else agrupar(cat(p),cat(p),p,null,[],contatos)
 }
 return {grupos:[...grupos.values()].sort((a,b)=>Number(a.id==='sem'||a.id==='Sem categoria')-Number(b.id==='sem'||b.id==='Sem categoria')||porNome(a,b)),total:ids.size}
}
export function montarSemana(root,c,{selecionados,abrir,ativa,estoque}){
 const produtos=c.produtos.filter(p=>p.tipo==='input'),leituras=produtos.filter(p=>p.fonte_saldo==='takeat'&&p.fetched_at).map(p=>p.fetched_at).sort()
 const zerados=produtos.filter(p=>p.saldo!=null&&Number(p.saldo)===0).length,negativos=produtos.filter(p=>Number(p.saldo)<0).length
 const stamp=leituras.length?'Takeat · '+(leituras[0]===leituras.at(-1)?dia(leituras[0]):dia(leituras[0])+' a '+dia(leituras.at(-1))):'Sem leitura da Takeat para os insumos'
 const st={modo:'categoria',filtro:'todos',busca:'',selecionados}
 const $=s=>root.querySelector(s)
 const porId=new Map(c.produtos.map(p=>[p.catalog_id,p]))
 const abertos=new Set()
 let limite=6
 const filtros=[['todos','Insumos · '+produtos.length],['zerado','Zerados · '+zerados],['negativo','Negativos · '+negativos]]
 if(produtos.some(p=>Number(p.sugerido)>0))filtros.push(['sugerido','Reposição sugerida'])
 if(c.produtos.some(p=>p.tipo==='intermediary'))filtros.push(['preparo','Intermediários'])
 root.classList.add('su')
 root.innerHTML='<div class="su-head"><b>Estoque da unidade</b><small>'+esc(stamp)+'</small></div>'+alerta(c)+
  '<div class="su-switch">'+botao('categoria','Por categoria')+botao('fornecedor','Por fornecedor')+'</div>'+
  '<input type="search" data-busca placeholder="Buscar produto ou fornecedor" aria-label="Buscar produto ou fornecedor na semana">'+
  '<div class="su-chip">'+filtros.map(([k,v])=>botao('f-'+k,v)).join('')+botao('f-lista','Minha lista')+'</div>'+
  '<div class="su-head"><small data-total role="status"></small><a href="'+esc(estoque)+'">Ver estoque ↗</a></div>'+
  '<div data-grupos></div><div class="su-fim" data-fim></div>'
 function rodape(){
  const n=selecionados.size
  $('[data-fim]').innerHTML='<strong>'+plural(n,'item','itens')+'</strong>'+botao('simular','Simular')+(ativa?botao('cotar',n?'Cotar seleção':'Nova cotação','primary'):'')
  $('[data-semana="f-lista"]').textContent='Minha lista · '+n
 }
 function linha({p,ev,contatos}){
  const id=p.catalog_id,v=selecionados.get(id)
  const fonte=p.fonte_saldo==='local'?'Contagem local':'Saldo'
  const saldo=p.saldo==null?'Sem saldo informado':fonte+' '+qtd(p.saldo)+' '+esc(p.unidade)
  const obs=Number(p.saldo)<0?' · conferir contagem':p.saldo!=null&&!Number(p.saldo)?' · zerado':''
  const links=ev.length?ev.join(' + '):contatos.length?plural(contatos.length,'fornecedor com histórico','fornecedores com histórico'):'Sem histórico'
  const acao=!v?botao('add-'+id,'+ Adicionar','','aria-label="Adicionar '+esc(p.nome)+' à lista"'):
   '<div class="su-q"><label>Quantidade<input data-q="'+esc(id)+'" aria-label="Quantidade de '+esc(p.nome)+'" type="text" inputmode="decimal" maxlength="15" value="'+esc(v.quantidade)+'" placeholder="Qtd."></label><span>'+esc(v.unidade)+'</span>'+botao('rem-'+id,'×','','aria-label="Retirar '+esc(p.nome)+' da lista"')+'</div>'
  return '<div class="su-item"><div><b>'+esc(p.nome)+'</b><small>'+saldo+obs+(Number(p.pendente)>0?' · pendente '+qtd(p.pendente)+' '+esc(p.unidade):'')+'</small><small>'+esc(links)+'</small></div>'+acao+'</div>'
 }
 function render(){
  const {grupos,total}=gruposDeCompra(c,st)
  const limiteAtual=st.busca||st.filtro==='lista'?grupos.length:limite
  for(const b of root.querySelectorAll('.su-switch button,.su-chip button'))b.setAttribute('aria-pressed',String([st.modo,'f-'+st.filtro].includes(b.dataset.semana)))
  $('[data-total]').textContent=plural(total,'produto','produtos')+' · '+plural(grupos.length,'grupo','grupos')
  $('[data-grupos]').innerHTML=grupos.slice(0,limiteAtual).map(g=>{
   const marcados=g.itens.filter(x=>selecionados.has(x.p.catalog_id)).length
   const aberto=abertos.has(g.id)||st.busca&&grupos.length<5||st.filtro==='lista'||grupos.length===1
   return '<details data-grupo="'+esc(g.id)+'" '+(aberto?'open':'')+'><summary><span><b>'+esc(g.nome)+'</b>'+(g.f?'<small>'+esc(g.f.canal)+(g.f.cadastro?'':' · revisar cadastro')+'</small>':'')+'</span><small>'+(marcados?marcados+' de ':'')+plural(g.itens.length,'item','itens')+'</small></summary>'+g.itens.map(linha).join('')+'</details>'
  }).join('')+(grupos.length>limiteAtual?botao('mais','Ver todos os grupos ('+grupos.length+')','su-mais'):'')+
   (!total?'<p class="su-vazio">'+(st.filtro==='lista'?'Adicione produtos à lista.':'Nenhum produto encontrado com estes filtros.')+'</p>':'')
  rodape()
 }
 root.oninput=e=>{
  const x=e.target
  if(x.hasAttribute('data-busca')){st.busca=x.value;render()}
  if(x.dataset.q){
   const v=selecionados.get(x.dataset.q);v.quantidade=x.value.trim().replace(',','.')
   for(const outro of root.querySelectorAll('[data-q]'))if(outro!==x&&outro.dataset.q===x.dataset.q)outro.value=x.value
  }
 }
 root.onclick=e=>{
  const k=e.target.closest('[data-semana]')?.dataset.semana
  if(!k)return
  if(k==='cotar'||k==='simular')return abrir(k==='simular',[...selecionados.values()])
  const grupo=e.target.closest('[data-grupo]')?.dataset.grupo
  abertos.clear()
  root.querySelectorAll('[data-grupo][open]').forEach(x=>abertos.add(x.dataset.grupo))
  if(k==='mais')limite=Infinity
  if(k==='categoria'||k==='fornecedor'){st.modo=k;limite=6;abertos.clear()}
  if(k.startsWith('f-')){st.filtro=k.slice(2);limite=6;st.busca='';$('[data-busca]').value=''}
  const id=k.slice(4)
  if(k.startsWith('rem-'))selecionados.delete(id)
  if(k.startsWith('add-')){
   const p=porId.get(id)
   selecionados.set(id,{catalog_id:id,unidade:p.unidade_compra||p.unidade||'',quantidade:Number(p.sugerido)>0?String(p.sugerido):''})
  }
  render()
  if(k.startsWith('add-')){
   const box=[...root.querySelectorAll('[data-grupo]')].find(x=>x.dataset.grupo===grupo)
   const input=[...box.querySelectorAll('[data-q]')].find(x=>x.dataset.q===id)
   input?.focus({preventScroll:true});input?.select()
  }
 }
 render()
}

// O diretório é uma visão da unidade. Só a ficha comercial confirmada pode gerar um rascunho real.
export function montarDiretorio(root,c,{dados,editar,revisar,cotar,abrirCanal}){
 const registros=new Map(dados.fornecedores.map(f=>[f.ref,f]))
 const produtos=new Map(c.produtos.map(p=>[p.catalog_id,p.nome]))
 const base=c.fornecedores.slice().sort((a,b)=>Number(b.cadastro)-Number(a.cadastro)||porNome(a,b))
 const contagem=f=>base.filter(f).length
 const selecoes=[['todos','Todos',base.length],['cad','Cadastrados',contagem(f=>f.cadastro)],['pend','Revisar',contagem(f=>!f.cadastro)]]
 for(const canal of ['NF-e','WhatsApp','Pedido','Cotação'])if(contagem(f=>f.origens.includes(canal)))selecoes.push([canal,canal,contagem(f=>f.origens.includes(canal))])
 let origem='todos',limite=15
 root.classList.add('su')
 root.innerHTML='<div class="su-head"><h2>Fornecedores</h2><small>'+base.length+' fichas na base</small></div>'+alerta(c)+
  '<p class="su-explica">Procure por produto, empresa ou vendedor. Confira a identidade de quem apareceu só nas notas ou nas conversas antes de cadastrar.</p>'+
  '<div class="su-busca"><input type="search" data-nome placeholder="Ex. tomate, cerveja, Berna" aria-label="Buscar fornecedor, vendedor ou produto"><select aria-label="Canal de compra" data-canal><option value="">Todos os canais</option><option>Portal</option><option>WhatsApp</option><option>Intermediário</option><option>A confirmar</option></select></div>'+
  '<div class="su-chip">'+selecoes.map(([k,t,n])=>botao(k,esc(t)+' · '+n)).join('')+'</div><small data-n role="status"></small><div data-lista></div>'
 const $=s=>root.querySelector(s)
 function render(){
  for(const b of root.querySelectorAll('.su-chip button'))b.setAttribute('aria-pressed',String(b.dataset.semana===origem))
  const busca=norm($('[data-nome]').value),canal=$('[data-canal]').value
  const lista=[]
  base.forEach((f,i)=>{
   if(canal&&f.canal!==canal)return
   if(origem==='cad'?!f.cadastro:origem==='pend'?f.cadastro:origem!=='todos'&&!f.origens.includes(origem))return
   const d=registros.get(f.ref)?.dados
   const match=norm([buscaF(f),d?.contato,d?.whatsapp].join(' ')).includes(busca)
   const vs=f.vinculos.filter(v=>match||norm(produtos.get(v.catalog_id)).includes(busca))
   if(!match&&!vs.length)return
   lista.push({f,i,vs,d})
  })
  $('[data-n]').textContent=plural(lista.length,'resultado','resultados')
  $('[data-lista]').innerHTML=lista.slice(0,limite).map(({f,i,vs,d})=>{
   const n=new Set(vs.map(x=>x.catalog_id)).size
   const fontesExtras=f.referencias.length?'<p class="su-explica">WhatsApp · '+esc(f.referencias.join(', '))+' · unidade não confirmada. Use como referência comercial.</p>':''
   return '<details><summary><span><b>'+esc(f.nome)+'</b>'+(f.apelidos.length?'<small>'+esc(f.apelidos.join(' · '))+'</small>':'')+'<small>'+esc(f.canal)+' · '+plural(n,'produto','produtos')+'</small><span class="su-fontes">'+fontes(f)+'</span></span><small>'+(f.cadastro?'Cadastrado':'Revisar')+'</small></summary><div class="su-ficha">'+
    (d?.contato?'<p>'+esc(d.contato)+'</p>':'')+(f.categoria?'<p>'+esc(f.categoria)+'</p>':'')+
    (f.notas?'<p>'+plural(f.notas,'nota autorizada','notas autorizadas')+' na unidade</p>':'')+fontesExtras+
    f.alertas.map(a=>'<p>'+esc(a)+'</p>').join('')+
    '<div class="su-acoes">'+(d?(dados.ativa?botao('cotar-'+i,'Cotar com este fornecedor'):'')+(dados.ativa&&dados.dono?botao('editar-'+i,'Editar cadastro'):'')+abrirCanal(d,f.canal):
    dados.ativa&&dados.dono?botao('revisar-'+i,'Revisar e vincular','primary'):'')+'</div>'+
    vs.map(v=>'<div class="su-linha"><b>'+esc(produtos.get(v.catalog_id))+'</b><small>'+esc(v.fonte+' · '+v.detalhe)+'</small></div>').join('')+
    (vs.length?'':'<p class="su-explica">Sem item do estoque identificado com segurança.</p>')+'</div></details>'
  }).join('')+(lista.length>limite?botao('mais','Mostrar mais','su-mais'):'')+(lista.length?'':'<p>Não há resultados para estes filtros.</p>')
 }
 root.onclick=e=>{
  const k=e.target.closest('[data-semana]')?.dataset.semana
  if(!k)return
  const i=Number(k.split('-').at(-1)),f=base[i]
  if(k.startsWith('cotar-'))return cotar(f.ref)
  if(k.startsWith('editar-'))return editar(registros.get(f.ref))
  if(k.startsWith('revisar-'))return revisar(f)
  if(k==='mais')limite+=15;else{origem=k;limite=15}
  render()
 }
 $('[data-nome]').oninput=$('[data-canal]').onchange=()=>{limite=15;render()}
 render()
}
