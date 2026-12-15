// Três etapas separadas. Somente o clique final, depois da prévia assinada, pode lançar.
const criterios = new Map([
  ['last_purchase', 'Preço da última compra'],
  ['weighted_average', 'Custo médio ponderado'],
])
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[c])
const unidade = s => String(s ?? '').trim().replace(/\s+/g, ' ').toUpperCase()
const id = n => Number.isSafeInteger(n) && n > 0
const numero = s => String(s).replace('.', ',')
const data = s => /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s
function centavos(v) {
  if (typeof v !== 'string' || !/^\d{1,14}(?:\.\d{1,2})?$/.test(v)) return null
  const [inteiro, fracao = ''] = v.split('.')
  const n = Number(inteiro + fracao.padEnd(2, '0'))
  return id(n) ? n : null
}
const reais = n => 'R$ ' + Math.trunc(n / 100).toLocaleString('pt-BR') + ',' + String(n % 100).padStart(2, '0')
const alerta = 'Confira o estoque e o financeiro na Takeat antes de qualquer outra ação. Não reenvie esta entrada.'
// Barreira local adicional ao controle de duplicidade do servidor, inclusive ao reabrir o pedido.
const tentativas = new Map()

function conferirPrevia(r, nota, itens, selecionados, vencimento) {
  return /^[0-9a-f]{64}$/.test(r?.assinatura) && r.loja?.trim() &&
    String(r.numero) === String(nota.numero) && r.fornecedor === nota.fornecedor &&
    r.vencimento === vencimento && id(r.total_centavos) && r.total_centavos === centavos(nota.total) &&
    Array.isArray(r.itens) && r.itens.length === itens.length &&
    r.itens.every((x, i) => (x.descricao ?? itens[i].descricao) === itens[i].descricao &&
      x.nome === selecionados[i].nome && unidade(x.unidade) === unidade(itens[i].unidade) &&
      Number(x.quantidade) > 0 && Number(x.quantidade) === Number(itens[i].quantidade) && centavos(x.total)) &&
    r.itens.reduce((s, x) => s + centavos(x.total), 0) === r.total_centavos
}

export function instalarEntrada({ host, pedido, dono, ativa, call, dialogo }) {
  const nf = pedido?.dados?.nota
  if (dono !== true || ativa !== true || pedido?.estado !== 'conferida' || !id(nf?.id) ||
      !pedido.pedido_id || !pedido.id) return
  const base = { pedido_id: pedido.pedido_id, anterior: pedido.id }
  const chave = pedido.restaurant_id + ':' + nf.id
  const titulo = '<h2>Entrada na Takeat</h2>'
  const informar = texto => { host.innerHTML = titulo + '<p role="status">' + esc(texto) + '</p>' }
  if (tentativas.has(chave)) return informar(tentativas.get(chave))
  host.innerHTML = titulo + '<p>Confira a NF-e e vincule cada produto ao estoque. Você poderá revisar antes de lançar.</p>' +
    '<button type="button" data-preparar-entrada>Preparar entrada na Takeat</button>'
  const preparar = host.querySelector('[data-preparar-entrada]')
  preparar.onclick = async () => {
    if (preparar.disabled || tentativas.has(chave)) return
    preparar.disabled = true
    const d = dialogo('Entrada na Takeat', '<div data-entrada style="overflow-wrap:anywhere">Conferindo a NF-e e o estoque…</div>')
    const area = d.querySelector('[data-entrada]')
    const fechar = d.querySelector('[data-fechar]')
    const erro = d.querySelector('.erro')
    const campo = nome => area.querySelector('[data-' + nome + ']')
    let etapa = 'carregando'
    d.oncancel = e => { if (etapa === 'enviando') e.preventDefault() }
    d.addEventListener('close', () => {
      etapa = 'encerrada'
      if (!tentativas.has(chave)) preparar.disabled = false
    }, { once: true })
    const mostrar = (html, estado) => {
      etapa = estado
      area.innerHTML = html
      erro.textContent = ''
      d.scrollTop = 0
    }
    const falha = texto => {
      erro.textContent = texto
      erro.tabIndex = -1
      erro.focus()
    }
    try {
      const { nota, itens, opcoes, bloqueios } = await call('preparar_entrada', base)
      if (!d.open) return
      if (!Array.isArray(bloqueios) || nota?.id !== nf.id) throw Error('Não foi possível validar esta NF-e. Reabra o pedido.')
      const pendencias = [...bloqueios]
      if (!centavos(nota.total) || !nota.numero || !nota.fornecedor || !Array.isArray(itens) ||
          !itens.length || itens.length > 100 || !Array.isArray(opcoes)) {
        pendencias.push('Confira os dados da nota e os itens recebidos.')
      }
      const catalogo = new Map()
      const repetidos = new Set()
      if (!pendencias.length) {
        for (const o of opcoes) {
          if (!id(o?.id) || !o.nome || !unidade(o.unidade)) continue
          if (catalogo.has(o.id)) repetidos.add(o.id)
          catalogo.set(o.id, o)
        }
        for (const numero of repetidos) catalogo.delete(numero)
        const unidades = new Set([...catalogo.values()].map(o => unidade(o.unidade)))
        for (const i of itens) {
          if (!unidades.has(unidade(i.unidade))) pendencias.push('Sem insumo em ' + i.unidade + ' para ' + i.descricao + '. Confira o cadastro na Takeat.')
        }
      }
      if (pendencias.length) {
        mostrar('<h3>Entrada bloqueada</h3><ul>' + pendencias.map(p => '<li>' + esc(p) + '</li>').join('') +
          '</ul><p>Esta consulta não enviou uma entrada à Takeat.</p>', 'bloqueada')
        return
      }
      const cabecalho = '<p>NF-e ' + esc(nota.numero) + ' · ' + esc(nota.fornecedor) + '<br><strong>' + reais(centavos(nota.total)) + '</strong></p>'
      const vinculos = itens.map((i, k) => {
        const opcoesUnidade = [...catalogo.values()].filter(o => unidade(o.unidade) === unidade(i.unidade))
        return '<label><strong>' + esc(i.descricao) + '</strong> · ' + esc(numero(i.quantidade)) + ' ' +
          esc(i.unidade) + ' × R$ ' + esc(numero(i.preco_unitario)) +
          '<select data-insumo-' + k + '><option value="">Selecione o insumo na Takeat</option>' +
          opcoesUnidade.map(o => '<option value="' + o.id + '">' + esc(o.nome) + ' · ' + esc(o.unidade) +
            ' · ID ' + o.id + '</option>').join('') + '</select></label>'
      }).join('')
      function editar(anterior) {
        mostrar('<span class="badge">1 de 2 · Vincular insumos</span>' + cabecalho +
          '<p class="sub">Selecione um insumo diferente para cada linha. Só aparecem opções com a mesma unidade de medida.</p>' +
          vinculos + '<div class="linha"><label>Vencimento da conta<input type="date" data-vencimento></label>' +
          '<label>Atualização do custo<select data-custo><option value="">Escolha o critério</option>' +
          [...criterios].map(([v, t]) => '<option value="' + v + '">' + t + '</option>').join('') + '</select></label></div>' +
          '<p class="sub">A revisão consulta a Takeat sem alterar o estoque ou o financeiro.</p>' +
          '<button type="button" class="primary" data-revisar>Revisar entrada</button>', 'edicao')
        if (anterior) {
          anterior.itens.forEach((i, k) => { campo('insumo-' + k).value = String(i.id) })
          campo('custo').value = anterior.price_mode
          campo('vencimento').value = anterior.due_date
        }
        campo('revisar').onclick = async () => {
          if (etapa !== 'edicao' || !d.open) return
          const due_date = campo('vencimento').value, price_mode = campo('custo').value
          const selecao = itens.map((_, k) => catalogo.get(Number(campo('insumo-' + k).value)))
          if (selecao.some((o, k) => !o || unidade(o.unidade) !== unidade(itens[k].unidade))) {
            return falha('Vincule todos os produtos a insumos com a mesma unidade.')
          }
          if (new Set(selecao.map(x => x.id)).size !== itens.length) return falha('Cada insumo só pode ser selecionado uma vez.')
          if (!data(due_date)) return falha('Informe o vencimento da conta a pagar.')
          if (!criterios.has(price_mode)) return falha('Escolha o critério de atualização do custo na Takeat.')
          const dados = { ...base, due_date, price_mode, itens: itens.map((i, k) => ({ item_id: i.item_id, id: selecao[k].id })) }
          mostrar('<p role="status">Validando a prévia com a Takeat…</p>', 'revisando')
          try {
            const r = await call('revisar_entrada', dados)
            if (!d.open) return
            if (!conferirPrevia(r, nota, itens, selecao, due_date)) throw Error('A prévia não confere com a nota e os vínculos. Verifique o pedido.')
            revisar(r, dados)
          } catch (e) {
            if (!d.open) return
            editar(dados)
            falha(e.message || 'Não foi possível validar a prévia.')
          }
        }
      }
      function revisar(r, dados) {
        const pares = r.itens.map((i,k) => {
          const produto = i.descricao ?? itens[k].descricao
          const diferente = unidade(produto) !== unidade(i.nome)
          return '<tr><td>' + esc(produto) + '<br>→ <strong>' + esc(i.nome) + '</strong> · ID ' +
            dados.itens[k].id + (diferente ? '<br><strong class="erro">Nomes diferentes. Confira o vínculo.</strong>' : '') +
            '</td><td>' + esc(numero(i.quantidade)) + ' ' + esc(i.unidade) + '</td><td>' +
            reais(centavos(i.total)) + '</td></tr>'
        }).join('')
        mostrar('<span class="badge">2 de 2 · Conferência final</span><h3>' + esc(r.loja) + '</h3>' + cabecalho +
          '<div class="scroll"><table><thead><tr><th>Produto → Insumo</th><th>Entrada</th><th>Total</th></tr></thead><tbody>' +
          pares + '</tbody></table></div>' +
          '<p>Custo atualizado pelo critério <strong>' + criterios.get(dados.price_mode) + '</strong>.</p>' +
          '<div class="aviso"><strong>Lançamento real na Takeat</strong><p>Esta ação adiciona os itens ao estoque e abre uma conta a pagar de ' +
          reais(r.total_centavos) + ' com vencimento em ' + r.vencimento.split('-').reverse().join('/') +
          '. Nenhum pagamento será realizado.</p><label><input type="checkbox" style="width:auto" data-autorizar> Conferi a loja, a nota, os insumos e o vencimento. Autorizo a entrada e a criação da conta.</label></div>' +
          '<div class="linha"><button type="button" data-editar>Corrigir dados</button>' +
          '<button type="button" class="primary" disabled data-confirmar>Lançar estoque e abrir conta na Takeat</button></div>', 'previa')
        const autorizacao = campo('autorizar'), confirmar = campo('confirmar')
        autorizacao.onchange = () => { confirmar.disabled = !autorizacao.checked }
        campo('editar').onclick = () => { if (etapa === 'previa') editar(dados) }
        confirmar.onclick = async () => {
          if (etapa !== 'previa' || !d.open || !autorizacao.checked || confirmar.disabled || tentativas.has(chave)) return
          tentativas.set(chave, alerta)
          fechar.disabled = true
          mostrar('<p role="status">Enviando à Takeat. Aguarde sem fechar ou atualizar a página.</p>', 'enviando')
          let resposta
          try {
            resposta = await call('confirmar_entrada', { ...dados, assinatura: r.assinatura, confirmar: true })
          } catch {
            // Uma conexão interrompida pode ocultar uma escrita já aceita. Não repetir.
          }
          const ok = resposta?.ok === true && resposta.estado === 'confirmado'
          const mensagem = ok ? 'Estoque atualizado e conta a pagar em aberto na Takeat. Nenhum pagamento foi realizado.' :
            (resposta?.estado === 'verificar' && resposta.mensagem ? resposta.mensagem : 'Lançamento sem confirmação. ' + alerta)
          tentativas.set(chave, mensagem)
          informar(mensagem)
          fechar.disabled = false
          mostrar('<h3>' + (ok ? 'Entrada confirmada' : 'Verificação necessária') + '</h3>' +
            cabecalho + '<p role="status" class="' + (ok ? 'panel' : 'aviso') + '">' + esc(mensagem) + '</p>', 'fim')
          fechar.focus()
        }
      }
      editar()
    } catch (e) {
      if (d.open) {
        mostrar('<p>Não foi possível preparar a entrada.</p>', 'bloqueada')
        falha(e.message || 'Confira o pedido e a NF-e.')
      }
    }
  }
}
