const faixas = {prontas:'Com base para aprovar',ajustes:'Para ajustar',conferir:'Para conferir',outras:'Sem recomendação'}
const faixa = r => ['prontas','ajustes','conferir'].includes(r?.situacao) ? r.situacao : 'outras'
const disponivel = v => typeof v==='string' && v.trim().length>0
const podeUsar = r => ['prontas','ajustes'].includes(faixa(r)) && r.confirmado===true &&
 [r.titulo,r.proposta,r.fonte].every(disponivel)

function recomendacao(r,i,esc){
 const situacao=faixa(r)
 if(situacao==='outras')return ''
 return `<details class="mc-sugestao">
  <summary><span class="mc-faixa mc-${situacao}">${faixas[situacao]}</span> ${esc(r.titulo)}</summary>
  <p>${esc(r.porque)}</p>
  <small><b>Fonte</b> · ${esc(r.fonte)}</small>
  ${disponivel(r.proposta)?'<div class="mc-texto-sugerido"><b>Texto sugerido</b><p>'+esc(r.proposta)+'</p></div>':''}
  ${podeUsar(r)?'<button type="button" data-usar-sugestao="'+i+'">Usar sugestão</button><small>Preenche o rascunho. Confira o texto e a visibilidade antes de aprovar.</small>':'<p class="mc-pendente">Confira a fonte antes de redigir uma referência.</p>'}
 </details>`
}

function conversas(sinais,esc){
 const total=sinais.length
 const contagem={prontas:0,ajustes:0,conferir:0,outras:0}
 for(const s of sinais)contagem[faixa(s.revisao)]++
 const filtro=contagem.outras===total?'':`<label>Filtrar revisão
  <select id="mc-filtro-revisao"><option value="">Todas (${total})</option>
  ${Object.keys(faixas).filter(k=>k!=='outras'||contagem[k]).map(k=>'<option value="'+k+'">'+faixas[k]+' ('+contagem[k]+')</option>').join('')}
  </select></label><small id="mc-resultado-revisao" role="status" aria-live="polite">Exibindo ${total} de ${total}.</small>`
 return '<p>Até 50 sugestões e dificuldades recentes. Revise o texto e confirme a fonte antes de publicar.</p>'+filtro+sinais.map((s,i)=>`
  <section class="mc-sinal" data-item-sinal="${i}">
   <strong>${esc(s.tema)}</strong><p>${esc(s.resumo)}</p>
   <small>${esc(s.motivo)} · ${esc(s.ocorrencias)} ${s.ocorrencias===1?'ocorrência':'ocorrências'}</small>
   ${recomendacao(s.revisao,i,esc)}
   <details class="mc-editor">
    <summary>Redigir referência</summary>
    <form data-sinal="${i}" autocomplete="off">
     <label>Título<input required name="titulo" minlength="3" maxlength="140"></label>
     <label>Orientação revisada<textarea required name="conteudo" minlength="5" maxlength="5000"></textarea></label>
     <label>Fonte verificada<input required name="fonte" minlength="3" maxlength="300"></label>
     <label>Visibilidade<select name="acesso"><option value="dono">Somente donos</option>${s.tema==='financeiro'?'':'<option value="equipe">Equipe e donos</option>'}</select></label>
     <small>Não copie conversas privadas ou dados pessoais.</small>
     <button type="submit">Aprovar referência</button>
    </form>
   </details>
   <button type="button" data-arquivar="${i}">Arquivar com motivo</button>
  </section>`).join('')
}

function ativarRevisao(grid,sinais){
 const filtro=grid.querySelector('#mc-filtro-revisao')
 if(!filtro)return
 // Filtrar só altera a visibilidade. Os índices da consulta e os rascunhos permanecem intactos.
 const itens=sinais.map((s,i)=>grid.querySelector('[data-item-sinal="'+i+'"]'))
 filtro.onchange=()=>{
  let n=0
  itens.forEach((item,i)=>{
   item.hidden=!!filtro.value && faixa(sinais[i].revisao)!==filtro.value
   if(!item.hidden)n++
  })
  grid.querySelector('#mc-resultado-revisao').textContent=n?'Exibindo '+n+' de '+itens.length+'.':'Nenhuma sugestão neste filtro.'
 }
 sinais.forEach(({revisao:r},i)=>{
  if(!podeUsar(r))return
  const item=itens[i]
  item.querySelector('[data-usar-sugestao]').onclick=()=>{
   const editor=item.querySelector('.mc-editor')
   const campos=editor.querySelector('form').elements
   const substituir=['titulo','conteudo','fonte'].some(k=>campos[k].value!=='')||campos.acesso.value!=='dono'
   if(substituir&&!confirm('Substituir o rascunho pela sugestão e voltar para “Somente donos”?'))return
   campos.acesso.value='dono'
   campos.titulo.value=r.titulo
   campos.conteudo.value=r.proposta
   campos.fonte.value=r.fonte
   editor.open=true
   campos.titulo.focus()
  }
 })
}

export function montarCuradoria(grid,d,esc,caixa){
 const produtos=[...d.produtos].sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'))
 const opcoes=produtos.map((p,i)=>'<option value="'+i+'">'+esc(p.nome)+' · '+esc(p.categoria)+' · '+esc(p.ficha?.estado||'sem ficha')+'</option>').join('')
 grid.innerHTML=caixa('Fichas de chope',produtos.length?`<div class="mc-linha">
 <label>Buscar por nome<input id="mc-busca-ficha" type="search" autocomplete="off" placeholder="Ex. Pilsen"></label>
 <label>Estado da ficha<select id="mc-estado-ficha"><option value="">Todos</option><option value="sem ficha">Sem ficha</option><option value="rascunho">Rascunhos</option><option value="revisar fonte">Revisar fonte</option><option value="publicado">Publicadas</option><option value="retirado">Retiradas</option></select></label></div>
 <small id="mc-contagem-ficha" role="status" aria-live="polite"></small>
 <form id="mc-ficha">
 <label>Produto da Takeat<select name="produto">${opcoes}</select></label>
 <small id="mc-revisao"></small>
 <label>Estilo<input name="estilo" maxlength="80" placeholder="Ex. American IPA"></label>
 <div class="mc-linha"><label>ABV (%)<input name="abv" type="number" min="0" max="100" step="0.01"></label><label>IBU<input name="ibu" type="number" min="0" max="1000" step="0.01"></label></div>
 <label>Aroma, sabor e corpo<textarea name="notas" maxlength="480"></textarea></label>
 <label>Harmonização<textarea name="harmonizacao" maxlength="320"></textarea></label>
 <label>Fonte da ficha<input name="fonte" maxlength="180"></label>
 <small>Deixe em branco o que não estiver confirmado. Rascunhos preservam a última publicação. A ficha não autoriza afirmações sobre alergênicos.</small>
 <div class="mc-linha"><button value="rascunho">Salvar rascunho</button><button value="publicado">Publicar para o Malta</button><button value="retirado">Retirar publicação</button></div></form>`:'Nenhum chope no catálogo.')+
 caixa('Revisão de conversas · '+d.sinais.length,conversas(d.sinais,esc))
 ativarRevisao(grid,d.sinais)
 const form=grid.querySelector('#mc-ficha')
 if(!form)return
 const busca=grid.querySelector('#mc-busca-ficha'),estado=grid.querySelector('#mc-estado-ficha')
 const aviso=grid.querySelector('#mc-contagem-ficha'),seletor=form.elements.produto
 // Cada opção mantém o índice da lista original, mesmo quando a lista visível muda.
 const todas=[...seletor.options],campos=['estilo','abv','ibu','notas','harmonizacao','fonte']
 const normalizar=x=>String(x).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim()
 const nomes=produtos.map(p=>normalizar(p.nome))
 let atual=-1,iniciais=[]
 const editada=()=>atual>=0&&campos.some((k,i)=>form.elements[k].validity?.badInput||form.elements[k].value!==iniciais[i])
 const carregar=i=>{
  const p=produtos[i],f=p.ficha||{}
  atual=i
  form.dataset.produto=p.id;form.dataset.revisao=f.revisao||0
  grid.querySelector('#mc-revisao').textContent=f.revisao?'Versão '+f.revisao+' · '+f.estado:'Nova ficha'
  for(const campo of campos)form.elements[campo].value=f[campo]??''
  iniciais=campos.map(k=>form.elements[k].value)
  form.querySelector('[value="retirado"]').disabled=!f.revisao
 }
 function filtrar(){
  const termo=normalizar(busca.value)
  const atende=i=>nomes[i].includes(termo)&&(!estado.value||(produtos[i].ficha?.estado||'sem ficha')===estado.value)
  const fixada=editada()&&!atende(atual)
  const visiveis=todas.filter((_,i)=>(fixada&&i===atual)||atende(i))
  const n=visiveis.length-Number(fixada)
  aviso.textContent=(n?n+' de '+produtos.length+' chopes.':'Nenhum chope encontrado.')+(fixada?' A ficha em edição continua selecionada fora do filtro.':'')
  seletor.replaceChildren(...visiveis)
  form.hidden=!visiveis.length
  if(form.hidden)return
  if(atual<0||(!fixada&&!atende(atual)))carregar(Number(visiveis[0].value))
  seletor.value=String(atual)
 }
 busca.oninput=filtrar;estado.onchange=filtrar
 seletor.onchange=()=>{
  const i=Number(seletor.value)
  if(seletor.value===''||!produtos[i]||i===atual)return
  if(editada()&&!confirm('Descartar as alterações ainda não salvas de '+produtos[atual].nome+' para trocar de chope?')){
   seletor.value=String(atual);return
  }
  carregar(i);filtrar()
 }
 form.addEventListener('submit',e=>{
  const p=produtos[atual]
  if(!form.hidden&&p&&seletor.value===String(atual)&&String(p.id)===form.dataset.produto&&String(p.ficha?.revisao||0)===form.dataset.revisao)return
  e.preventDefault();e.stopImmediatePropagation()
  aviso.textContent='Confira o produto selecionado antes de salvar. Nenhuma alteração foi enviada.'
 })
 filtrar()
}
