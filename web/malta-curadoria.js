export function montarCuradoria(grid,d,esc,caixa){
 const produtos=[...d.produtos].sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'))
 const opcoes=produtos.map((p,i)=>'<option value="'+i+'">'+esc(p.nome)+' · '+esc(p.categoria)+' · '+esc(p.ficha?.estado||'sem ficha')+'</option>').join('')
 grid.innerHTML=caixa('Fichas de chope',produtos.length?`<form id="mc-ficha">
 <label>Produto da Takeat<select name="produto">${opcoes}</select></label>
 <small id="mc-revisao"></small>
 <label>Estilo<input name="estilo" maxlength="80" placeholder="Ex. American IPA"></label>
 <div class="mc-linha"><label>ABV (%)<input name="abv" type="number" min="0" max="100" step="0.01"></label><label>IBU<input name="ibu" type="number" min="0" max="1000" step="0.01"></label></div>
 <label>Aroma, sabor e corpo<textarea name="notas" maxlength="480"></textarea></label>
 <label>Harmonização<textarea name="harmonizacao" maxlength="320"></textarea></label>
 <label>Fonte da ficha<input name="fonte" maxlength="180"></label>
 <small>Deixe em branco o que não estiver confirmado. Rascunhos preservam a última publicação. A ficha não autoriza afirmações sobre alergênicos.</small>
 <div class="mc-linha"><button value="rascunho">Salvar rascunho</button><button value="publicado">Publicar para o Malta</button><button value="retirado">Retirar publicação</button></div></form>`:'Nenhum chope no catálogo.')+
 caixa('Revisão de conversas · '+d.sinais.length,'<p>Até 50 sugestões e dificuldades recentes. Só o conteúdo revisado da ficha será publicado.</p>'+d.sinais.map((s,i)=>'<section><strong>'+esc(s.tema)+'</strong><p>'+esc(s.resumo)+'</p><small>'+esc(s.motivo)+' · '+esc(s.ocorrencias)+' ocorrência(s)</small><button type="button" data-arquivar="'+i+'">Arquivar com motivo</button></section>').join(''))
 const form=grid.querySelector('#mc-ficha')
 if(!form)return
 const carregar=()=>{
 const p=produtos[form.elements.produto.value],f=p.ficha||{}
 form.dataset.produto=p.id;form.dataset.revisao=f.revisao||0
 grid.querySelector('#mc-revisao').textContent=f.revisao?'Versão '+f.revisao+' · '+f.estado:'Nova ficha'
 for(const campo of ['estilo','abv','ibu','notas','harmonizacao','fonte'])form.elements[campo].value=f[campo]??''
 form.querySelector('[value="retirado"]').disabled=!f.revisao
 }
 form.elements.produto.onchange=carregar;carregar()
}
