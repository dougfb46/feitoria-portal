// Toda a rodada vive no diálogo. Nenhum contato, envio ou lançamento externo.
const esc = valor => String(valor ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[c])
const normal = x => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/\s+/g, ' ')
const dinheiro = n => 'R$ ' + (n / 100n).toLocaleString('pt-BR') + ',' + String(n % 100n).padStart(2, '0')
const decimal = (n, casas) => {
  const s = String(n).padStart(casas + 1, '0')
  return s.slice(0, -casas) + ',' + s.slice(-casas)
}
const quantidade = n => decimal(n, 6).replace(/0+$/, '').replace(/,$/, '')
const escala = (x, casas) => {
  const s = String(x ?? '').trim().replace(',', '.')
  if (!/^\d{1,15}(?:\.\d+)?$/.test(s)) return null
  const [parte, fracao = ''] = s.split('.')
  return fracao.length > casas ? null : BigInt(parte + fracao.padEnd(casas, '0'))
}
const soma = lista => lista.reduce((a, b) => a + b, 0n)
const subtotal = (q, centavos) => (q * centavos + 500000n) / 1000000n
const botao = (id, rotulo, principal = false) => '<button type="button" data-sim="' + id + '"' +
  (principal ? ' class="primary"' : '') + '>' + esc(rotulo) + '</button>'
const acoes = (...b) => '<div class="nc-actions">' + b.join('') + '</div>'
const aviso = msg => '<p class="nc-alert">' + esc(msg) + '</p>'
const linha = (chave, valor) => '<div class="sc-linha"><span>' + esc(chave) + '</span><b>' + esc(valor) + '</b></div>'
const campo = (id, titulo, valor = '', tipo = 'decimal') =>
  '<label>' + esc(titulo) + '<input data-sc="' + id + '" type="text" autocomplete="off" inputmode="' +
  tipo + '" maxlength="' + (tipo === 'text' ? 40 : 18) + '" value="' + esc(valor) + '"></label>'
const autorizacao = texto => '<label class="sc-check"><input data-sc="confirmo" type="checkbox">' + esc(texto) + '</label>'
const estilo = '<style>' +
  '.sc-rodada{font-variant-numeric:tabular-nums;overflow-wrap:anywhere;color:#142b35}' +
  '.sc-rodada .sc-linha,.sc-rodada .sc-check{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 0}' +
  '.sc-rodada .sc-check{justify-content:flex-start;cursor:pointer}.sc-rodada .sc-check input{width:20px;height:20px;min-height:0;flex:none;accent-color:#08664e}' +
  '.sc-rodada .sc-linha b{flex:none;text-align:right}.sc-rodada .sc-campos{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,175px),1fr));gap:12px}' +
  '.sc-rodada .sc-faixa{background:#e9f7f0;color:#075841;padding:10px 14px;border-radius:12px;margin:12px 0}' +
  '.sc-rodada .sc-tabela{overflow-x:auto;margin-bottom:12px}.sc-rodada table{width:100%;font-size:14px;border-collapse:collapse}' +
  '.sc-rodada th,.sc-rodada td{min-width:95px;padding:10px 6px;text-align:right;border-bottom:1px solid #dde6e7;white-space:normal}' +
  '.sc-rodada th:first-child{position:sticky;left:0;background:white;text-align:left;max-width:165px}.sc-rodada .sc-menor{background:#e9f7f0;color:#08664e;font-weight:700}' +
  '.sc-rodada progress,.sc-rodada select{width:100%;accent-color:#08664e}.sc-rodada select{padding:10px;min-height:44px;min-width:0;border:1px solid #c8d7d6;border-radius:9px;color:inherit;background:white}' +
  '.sc-rodada details{margin:12px 0}.sc-rodada summary{cursor:pointer}.sc-rodada h2:focus{outline:none}' +
  '.sc-rodada [role=alert]:empty{display:none}.sc-rodada [role=alert]{color:#942b0d;background:#fff0dc;border-radius:10px;padding:10px;margin:10px 0}' +
  '</style>'

function preparar(lista) {
  const refs = new Set(), grupos = new Map(), produtos = new Map()
  if (!Array.isArray(lista) || !lista.length) throw Error('Escolha ao menos um fornecedor.')
  const fornecedores = lista.map((f, id) => {
    if (!f.ref || refs.has(f.ref)) throw Error('Revise os fornecedores repetidos na rodada.')
    refs.add(f.ref)
    if (!f.itens?.length || f.itens.length > 30) throw Error('Cada fornecedor precisa de 1 a 30 itens.')
    const cesta = new Map()
    for (const i of f.itens) {
      const q = escala(i.quantidade, 6)
      if (!q || q > 1000000000000n || !i.descricao?.trim() || !i.unidade?.trim()) throw Error('Revise os itens e as quantidades da lista.')
      if (i.especificacao != null && (typeof i.especificacao !== 'string' || i.especificacao.length > 240)) throw Error('Use até 240 caracteres no detalhe de ' + i.descricao + '.')
      const especificacao = i.especificacao?.trim() || ''
      const nome = i.descricao + (especificacao ? ' · ' + especificacao : '')
      const chave = JSON.stringify([normal(i.descricao), normal(i.unidade), normal(especificacao)])
      if (cesta.has(chave)) throw Error('Junte as linhas repetidas de ' + nome + ' antes de simular.')
      if (produtos.has(chave) && produtos.get(chave).q !== q) throw Error('As quantidades de ' + nome + ' diferem entre fornecedores. Confira a lista antes de comparar.')
      const item = { chave, catalog_id: i.catalog_id ?? null, descricao: i.descricao, especificacao, nome, un: i.unidade, q, rotulo: nome + ' · ' + quantidade(q) + ' ' + i.unidade }
      cesta.set(chave, item)
      produtos.set(chave, item)
    }
    const assinatura = JSON.stringify([...cesta.keys()].sort())
    const fornecedor = { id, nome: f.nome, canal: f.canal, cesta, itens: [...cesta.values()], enviado: false, oferta: null }
    if (!grupos.has(assinatura)) grupos.set(assinatura, { itens: fornecedor.itens, opcoes: [], escolha: '' })
    grupos.get(assinatura).opcoes.push(fornecedor)
    return fornecedor
  })
  return { fornecedores, grupos: [...grupos.values()], produtos }
}

export function simularRodada(root, rodada, voltar) {
  let dados
  try { dados = preparar(rodada.fornecedores) }
  catch (erro) {
    root.innerHTML = aviso(erro.message) + botao('editar', 'Revisar lista')
    root.querySelector('[data-sim]').onclick = () => voltar()
    return
  }
  const { fornecedores, grupos, produtos } = dados
  const eventos = [], pedidos = []
  const prazo = String(rodada.prazo).split('-').reverse().join('/')
  const unidade = String(rodada.unidade)
  const ler = id => root.querySelector('[data-sc="' + id + '"]')
  const problema = texto => {
    const alvo = root.querySelector('[role=alert]')
    alvo.textContent = texto
    alvo.focus()
  }
  function tela(titulo, conteudo, cliques, privado = false) {
    const historico = !privado && eventos.length ? '<details><summary>Histórico da rodada · ' + eventos.length +
      '</summary><ol>' + eventos.map(e => '<li>' + esc(e) + '</li>').join('') + '</ol></details>' : ''
    root.innerHTML = estilo + '<div class="sc-rodada"><small>SIMULAÇÃO · ' + esc(unidade) + '</small>' +
      '<h2 tabindex="-1">' + esc(titulo) + '</h2><p class="nc-hint">' + esc(rodada.nome) +
      ' · Sem envios ou lançamentos reais. Ao fechar, a simulação termina.</p>' + conteudo +
      '<div tabindex="-1" role="alert"></div>' + historico + '</div>'
    for (const b of root.querySelectorAll('[data-sim]')) b.onclick = () => cliques[b.dataset.sim]()
    for (const c of root.querySelectorAll('[data-sc]')) c.onkeydown = e => { if (e.key === 'Enter') e.preventDefault() }
    const topo = root.querySelector('h2')
    topo.focus({ preventScroll: true })
    topo.scrollIntoView({ block: 'nearest' })
  }
  function inicio() {
    const n = fornecedores.filter(f => f.oferta).length
    const cliques = { comparar, editar: () => eventos.length
      ? tela('Editar a lista?', aviso('As respostas desta simulação serão descartadas.') +
        acoes(botao('ficar', 'Continuar simulação'), botao('sair', 'Descartar e editar')), { ficar: inicio, sair: voltar })
      : voltar() }
    const cards = fornecedores.map(f => {
      cliques['abrir' + f.id] = () => convite(f)
      const link = f.canal === 'WhatsApp'
      const status = f.oferta ? 'Proposta registrada' : f.enviado ? 'Aguardando resposta' : 'Rascunho'
      const acao = f.oferta ? 'Revisar preços' : f.canal === 'Portal' ? 'Consultar portal' : link ? (f.enviado ? 'Abrir link simulado' : 'Ver convite do Malta') : 'Revisar cotação'
      return '<section class="nc-card"><h3>' + esc(f.nome) + '</h3><small>' + esc(f.canal) + ' · ' + status + '</small>' +
        linha(f.itens.length === 1 ? '1 item' : f.itens.length + ' itens', f.oferta ? dinheiro(f.oferta.total) : 'Sem preço') +
        botao('abrir' + f.id, acao) + '</section>'
    }).join('')
    tela('Acompanhar cotações', '<div class="sc-faixa">' + linha('Fornecedores que responderam', n + ' de ' + fornecedores.length) +
      '<progress aria-label="Respostas" value="' + n + '" max="' + fornecedores.length + '"></progress>Prazo até ' + esc(prazo) +
      '</div>' + cards + acoes(botao('editar', 'Editar lista'), n ? botao('comparar', 'Comparar propostas', true) : ''), cliques)
  }
  function convite(f) {
    if (f.enviado || f.oferta) return responder(f)
    const link = f.canal === 'WhatsApp', portal = f.canal === 'Portal'
    const cabecalho = link ? 'Oi! Aqui é o Malta da Feitoria. Pode me passar os preços para ' + unidade + ' até ' + prazo + '?' :
      portal ? 'Consulte o carrinho de ' + f.nome + ' e registre os preços. O portal do fornecedor não será acessado.' :
      'Registre os valores manualmente.' + (f.canal === 'A confirmar' ? ' Você também pode testar o convite por WhatsApp sem alterar o cadastro.' : '')
    tela(f.nome, '<section class="nc-card"><h3>' + (link ? 'WhatsApp · Rascunho do Malta' : portal ? 'Compra por portal' : 'Consulta manual') +
      '</h3><p>' + esc(cabecalho) + '</p><ul>' + f.itens.map(i => '<li>' + esc(i.rotulo) + '</li>').join('') + '</ul>' +
      (link ? '<p>Inclua também o frete e o desconto. É só uma cotação. Obrigado!</p>' : '') + '</section>' +
      acoes(botao('voltar', 'Voltar'), f.canal === 'A confirmar' ? botao('testar', 'Testar convite do Malta') : '',
        botao('abrir', link ? 'Simular envio pelo WhatsApp' : 'Registrar preços', true)), {
        voltar: inicio,
        testar() {
          if (f.canal !== 'A confirmar') return
          f.canal = 'WhatsApp'
          convite(f)
        },
        abrir() {
          if (!link) return responder(f)
          f.enviado = true
          eventos.push('Convite simulado para ' + f.nome)
          tela('Convite enviado na simulação', '<p>Agora você pode responder como ' + esc(f.nome) + '.</p>' +
            acoes(botao('voltar', 'Ver rodada'), botao('link', 'Abrir link simulado', true)), { voltar: inicio, link: () => responder(f) }, true)
        }
      }, true)
  }
  function responder(f) {
    const anterior = f.oferta
    const campos = f.itens.map((i, j) => campo('p' + j, i.rotulo + ' · R$/' + i.un, anterior ? decimal(anterior.precos.get(i.chave), 2) : '')).join('')
    function proposta() {
      const precos = new Map()
      for (const [j, i] of f.itens.entries()) {
        const valor = escala(ler('p' + j).value, 2)
        if (!valor || valor > 100000000n) return null
        precos.set(i.chave, valor)
      }
      const frete = escala(ler('frete').value, 2), desconto = escala(ler('desconto').value, 2)
      if ([frete, desconto].some(x => x === null || x > 100000000n)) return null
      const total = soma(f.itens.map(i => subtotal(i.q, precos.get(i.chave)))) + frete - desconto
      return total > 0n ? { precos, frete, desconto, total } : null
    }
    function atualizar() {
      const v = proposta()
      ler('total').textContent = v ? dinheiro(v.total) : 'Preencha os valores'
    }
    tela(f.nome, '<p class="nc-hint">' + (f.enviado ? 'Link individual · Responda como fornecedor' : 'Preços informados pela Feitoria') +
      ' · Valor unitário em reais</p>' + botao('exemplo', 'Usar exemplo nos campos vazios') +
      '<div class="sc-campos">' + campos + campo('frete', 'Frete (R$)', anterior ? decimal(anterior.frete, 2) : '0,00') +
      campo('desconto', 'Desconto (R$)', anterior ? decimal(anterior.desconto, 2) : '0,00') + '</div>' +
      '<div class="sc-faixa sc-linha"><span>Total entregue</span><b aria-live="polite" data-sc="total"></b></div>' +
      acoes(botao('voltar', 'Voltar sem salvar'), botao('confirmar', 'Confirmar proposta', true)), {
        voltar: inicio,
        exemplo() {
          f.itens.forEach((_, j) => {
            const input = ler('p' + j)
            if (!input.value.trim()) input.value = decimal(BigInt(430 + (j * 173 + f.id * 83) % 640), 2)
          })
          atualizar()
        },
        confirmar() {
          const oferta = proposta()
          if (!oferta) return problema('Informe todos os preços, frete e desconto com até duas casas decimais. Preços e total devem ser positivos.')
          f.oferta = oferta
          eventos.push(f.nome + (anterior ? ' · Revisão de ' + dinheiro(anterior.total) + ' para ' : ' · Proposta de ') + dinheiro(oferta.total))
          inicio()
        }
      }, true)
    for (const c of root.querySelectorAll('input[data-sc]')) c.oninput = atualizar
    atualizar()
  }
  function comparar() {
    const tabelas = grupos.map((g, k) => {
      const classificadas = g.opcoes.filter(f => f.oferta).sort((a, b) => Number(a.oferta.total - b.oferta.total))
      const pendentes = g.opcoes.filter(f => !f.oferta)
      const linhaTabela = (rotulo, obter, realcar = false) => {
        const valores = classificadas.map(f => obter(f.oferta))
        const menor = valores.reduce((a, b) => a < b ? a : b)
        return '<tr><th scope="row">' + esc(rotulo) + '</th>' + valores.map(v =>
          '<td' + (realcar && v === menor && valores.some(x => x > v) ? ' class="sc-menor"' : '') + '>' + dinheiro(v) + '</td>').join('') + '</tr>'
      }
      const tabela = classificadas.length ? '<div class="sc-tabela" role="region" tabindex="0" aria-label="Comparativo da cesta ' + (k + 1) +
        '"><table><thead><tr><th>Por unidade</th>' + classificadas.map(f => '<th scope="col">' + esc(f.nome) + '</th>').join('') +
        '</tr></thead><tbody>' + g.itens.map(i => linhaTabela(i.rotulo, o => o.precos.get(i.chave), true)).join('') +
        linhaTabela('Frete', o => o.frete) + linhaTabela('Desconto', o => o.desconto) + linhaTabela('Total entregue', o => o.total, true) +
        '</tbody></table></div><label>Fornecedor da cesta<select data-sc="cesta' + k + '"><option value="">Sem seleção</option>' +
        classificadas.map(f => '<option value="' + f.id + '"' + (String(f.id) === g.escolha ? ' selected' : '') + '>' + esc(f.nome) +
          ' · ' + dinheiro(f.oferta.total) + '</option>').join('') + '</select></label>' : '<p>' + esc(g.itens.map(i => i.rotulo).join(', ')) + '</p>'
      return '<section class="nc-card"><h3>Cesta ' + (k + 1) + '</h3>' + tabela +
        (pendentes.length ? '<p class="nc-hint">Sem resposta · ' + esc(pendentes.map(f => f.nome).join(', ')) + '</p>' : '') + '</section>'
    }).join('')
    const selecao = () => {
      const usados = new Set(), escolhidos = []
      for (const [k, g] of grupos.entries()) {
        g.escolha = ler('cesta' + k)?.value ?? ''
        const f = g.opcoes.find(x => String(x.id) === g.escolha && x.oferta)
        if (!f) continue
        for (const i of f.itens) {
          if (usados.has(i.chave)) return { erro: i.nome + ' aparece em duas cestas escolhidas. Retire uma seleção para evitar compra em dobro.' }
          usados.add(i.chave)
        }
        escolhidos.push(f)
      }
      const falta = [...produtos.values()].find(i => !usados.has(i.chave))
      return falta ? { erro: 'Falta escolher uma proposta para ' + falta.nome + '. Se necessário, volte à rodada para completar as respostas.' } : { escolhidos }
    }
    tela('Comparar propostas', '<p class="nc-hint">Cada cesta reúne itens com os mesmos detalhes, unidades e quantidades. Escolha um fornecedor por cesta. O menor preço aparece em verde. Confira o total com frete e desconto.</p>' +
      tabelas + acoes(botao('voltar', 'Ver rodada'), botao('revisar', 'Revisar compra', true)), {
        voltar: inicio,
        revisar() {
          const { erro, escolhidos } = selecao()
          if (erro) return problema(erro)
          aprovar(escolhidos)
        }
      })
  }
  function aprovar(escolhidos) {
    const total = soma(escolhidos.map(f => f.oferta.total))
    const resumo = escolhidos.map(f => '<section class="nc-card"><h3>' + esc(f.nome) + '</h3>' +
      f.itens.map(i => linha(i.rotulo, dinheiro(subtotal(i.q, f.oferta.precos.get(i.chave))))).join('') +
      linha('Frete', dinheiro(f.oferta.frete)) + linha('Desconto', dinheiro(f.oferta.desconto)) + linha('Total entregue', dinheiro(f.oferta.total)) + '</section>').join('')
    tela('Aprovação no portal', resumo + '<div class="sc-faixa">' + linha('Total da compra', dinheiro(total)) + '</div>' +
      autorizacao('Conferi fornecedores, itens e valores. Autorizo a compra simulada.') +
      acoes(botao('voltar', 'Rever seleção'), botao('aprovar', 'Aprovar na simulação', true)), {
        voltar: comparar,
        aprovar() {
          if (!ler('confirmo').checked) return problema('Confirme a revisão antes de aprovar.')
          if (pedidos.length) return acompanhar()
          for (const f of escolhidos) pedidos.push({ f, saldo: f.itens.map(i => i.q), nota: null })
          eventos.push('Aprovação simulada no portal · ' + dinheiro(total))
          acompanhar()
        }
      })
  }
  function acompanhar() {
    const cliques = {}, lancados = pedidos.filter(p => p.nota)
    const cards = pedidos.map((p, j) => {
      const pendente = p.saldo.some(q => q > 0n)
      cliques['pedido' + j] = () => pendente ? conferir(p) : faturar(p)
      return '<section class="nc-card"><h3>' + esc(p.f.nome) + '</h3>' + linha('Valor aprovado', dinheiro(p.f.oferta.total)) +
        (p.nota ? linha('NF ' + p.nota + ' · A pagar', dinheiro(p.f.oferta.total)) + linha('Vencimento', p.vencimento) :
          pendente ? '<p>Falta receber ' + esc(p.f.itens.flatMap((i,k) => p.saldo[k] ? [quantidade(p.saldo[k]) + ' ' + i.un + ' de ' + i.nome] : []).join(', ')) + '.</p>' +
            botao('pedido' + j, 'Conferir entrega', true) : botao('pedido' + j, 'Conferir nota', true)) + '</section>'
    }).join('')
    const fim = lancados.length === pedidos.length
    tela(fim ? 'Simulação concluída' : 'Recebimento e notas', cards + '<div class="sc-faixa">' +
      linha('Notas conferidas', lancados.length + ' de ' + pedidos.length) +
      linha('A pagar na simulação', dinheiro(soma(lancados.map(p => p.f.oferta.total)))) + '</div>' +
      '<p class="nc-hint">Cada nota gera uma conta simulada em aberto. Nenhum pagamento foi feito.</p>' +
      (fim ? botao('nova', 'Voltar à lista') : ''), { ...cliques, nova: voltar })
  }
  function conferir(p) {
    const campos = p.f.itens.map((i,k) => p.saldo[k] ? campo('q' + k, i.nome + ' · faltam ' + quantidade(p.saldo[k]) + ' ' + i.un) : '').join('')
    tela('Receber de ' + p.f.nome, '<p>Informe apenas o que foi aceito nesta entrega. Campos vazios ficam pendentes.</p>' +
      botao('saldo', 'Preencher saldo total') + '<div class="sc-campos">' + campos + '</div>' +
      autorizacao('Conferi as quantidades e as condições da entrega simulada.') +
      acoes(botao('voltar', 'Voltar'), botao('receber', 'Registrar recebimento', true)), {
        voltar: acompanhar,
        saldo: () => p.saldo.forEach((q,k) => { if (q) ler('q' + k).value = quantidade(q) }),
        receber() {
          const qtd = p.saldo.map((q,k) => q ? escala(ler('q' + k).value.trim() || '0', 6) : 0n)
          if (qtd.some((q,k) => q === null || q > p.saldo[k]) || !qtd.some(Boolean)) return problema('Informe quantidades válidas dentro do saldo de cada item.')
          if (!ler('confirmo').checked) return problema('Confirme a conferência da entrega.')
          p.saldo = p.saldo.map((q,k) => q - qtd[k])
          eventos.push(p.f.nome + ' · Recebimento ' + (p.saldo.some(Boolean) ? 'parcial' : 'concluído') + ' · ' +
            p.f.itens.flatMap((i,k) => qtd[k] ? [i.nome + ' ' + quantidade(qtd[k]) + ' ' + i.un] : []).join(', '))
          acompanhar()
        }
      })
  }
  function faturar(p) {
    const total = p.f.oferta.total
    tela('Nota de ' + p.f.nome, '<section class="nc-card">' + linha('Destino', unidade) +
      p.f.itens.map(i => linha(i.rotulo, dinheiro(subtotal(i.q, p.f.oferta.precos.get(i.chave))))).join('') +
      linha('Frete', dinheiro(p.f.oferta.frete)) + linha('Desconto', dinheiro(p.f.oferta.desconto)) + linha('Total aprovado', dinheiro(total)) +
      '</section><div class="sc-campos">' + campo('nf', 'Número da nota fictícia (até 9 dígitos)', '', 'numeric') + campo('valor', 'Total da nota (R$)') +
      '<label>Vencimento da conta<input data-sc="vencimento" type="date" required></label>' +
      '</div>' + autorizacao('Conferi o destinatário, fornecedor, produtos e valores da nota simulada.') +
      acoes(botao('voltar', 'Voltar'), botao('lancar', 'Lançar nota na simulação', true)), {
        voltar: acompanhar,
        lancar() {
          const numero = ler('nf').value.trim()
          if (!/^\d{1,9}$/.test(numero) || !Number(numero)) return problema('Informe o número fictício da nota, com até nove dígitos.')
          if (escala(ler('valor').value, 2) !== total) return problema('Lançamento bloqueado. O valor da nota precisa conferir com ' + dinheiro(total) + '.')
          const vencimento = ler('vencimento').value
          if (!/^\d{4}-\d{2}-\d{2}$/.test(vencimento) || !Number.isFinite(Date.parse(vencimento)) ||
              new Date(vencimento).toISOString().slice(0,10) !== vencimento) return problema('Informe o vencimento da conta.')
          if (!ler('confirmo').checked) return problema('Confirme a conferência da nota.')
          if (p.nota || p.saldo.some(Boolean)) return acompanhar()
          p.nota = numero
          p.vencimento = vencimento.split('-').reverse().join('/')
          eventos.push(p.f.nome + ' · Nota ' + numero + ' conferida · A pagar ' + dinheiro(total))
          acompanhar()
        }
      })
  }
  inicio()
}
