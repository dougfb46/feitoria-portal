// Auxílio local: não envia o documento nem decide fornecedor, pedido ou pagamento.
const cdn = "https://cdn.jsdelivr.net/npm/";
const normal = (s) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const unidades = {
  quilo: "kg",
  quilos: "kg",
  kgs: "kg",
  litro: "l",
  litros: "l",
  lt: "l",
  unidade: "un",
  unidades: "un",
  und: "un",
  caixa: "cx",
  caixas: "cx",
  pacote: "pct",
  pacotes: "pct",
};
const unit = (s) => unidades[s] || s;

// Só considera as duas últimas colunas quando o total fecha até o centavo.
function tabela(linha, itens) {
  const s = linha.replace(/R\$/gi, " ").replace(/[|;\t]/g, " ").replace(/\s+/g, " ").trim();
  const m = /^(.+?)\s+(\d{1,6}[,.]\d{2})\s+(\d{1,9}[,.]\d{2})$/.exec(s);
  if (!m) return null;
  const cents = BigInt(m[2].replace(/[,.]/, ""));
  if (!cents) return null;
  const total = BigInt(m[3].replace(/[,.]/, ""));
  const partes = m[1].split(" ");
  const pos = [0, partes.length - 2, partes.length - 1];
  const ok = new Set();
  for (const k of new Set(pos)) {
    if (!/^\d{1,7}(?:,\d{1,6})?$/.test(partes[k])) continue;
    const qtd = Number(partes[k].replace(",", "."));
    if (qtd <= 0 || (BigInt(Math.round(qtd * 1e6)) * cents + 500000n) / 1000000n !== total) continue;
    const resto = partes.filter((_, i) => i !== k);
    itens.forEach((item, i) => {
      const nome = normal(item.nome), u = unit(normal(item.unidade));
      if (nome.length < 2 || !u || Number(item.quantidade) !== qtd) return;
      if (
        (unit(normal(resto.at(-1))) === u && normal(resto.slice(0, -1).join(" ")) === nome) ||
        (unit(normal(resto[0])) === u && normal(resto.slice(1).join(" ")) === nome)
      ) ok.add(i);
    });
  }
  return ok.size === 1 ? { i: [...ok][0], preco: (Number(cents) / 100).toFixed(2) } : null;
}

export function sugestoes(texto, itens) {
  const candidatos = itens.map(() => []);
  for (const original of texto.slice(0, 50000).split(/\r?\n/)) {
    const linha = original.trim();
    if (
      !linha || linha.length > 260 || /[-−]\s*(R\$\s*)?\d/.test(linha) ||
      /\b(total|subtotal|frete|desconto|pix|cpf|cnpj|boleto|saldo|indispon[ií]vel|esgotad[ao]|falta|cancelad[oa]|sem estoque|a partir|pedido m[ií]nimo)\b/i
        .test(linha)
    ) continue;
    const precos = [...linha.matchAll(/(?<![\d.,/-])(\d{1,6})[.,](\d{2})(?![\d.,-])/g)];
    if (precos.length !== 1) {
      const t = tabela(linha, itens);
      if (t) candidatos[t.i].push({ linha, preco: t.preco });
      continue;
    }
    const [trecho, real, cent] = precos[0];
    const cents = Number(real) * 100 + Number(cent);
    if (!cents) continue;
    const descricao = normal(linha.replace(trecho, " ").replace(/R\$/gi, " ").replace(/[•*]/g, " "));
    const matches = itens.map(({ nome, unidade }, index) => {
      const produto = normal(nome), u = unit(normal(unidade));
      if (produto.length < 2 || !u || !descricao.startsWith(produto + " ")) return -1;
      const resto = descricao.slice(produto.length).trim().replace(/^por /, "");
      return unit(resto) === u ? index : -1;
    }).filter((i) => i >= 0);
    if (matches.length === 1) candidatos[matches[0]].push({ linha, preco: (cents / 100).toFixed(2) });
  }
  return candidatos.map((xs) => xs.length === 1 ? xs[0] : null);
}

export function linhasPDF(items) {
  const linhas = [];
  const partes = items.filter((t) => t.str?.trim()).sort((a, b) => b.transform[5] - a.transform[5]);
  for (const t of partes) {
    const y = t.transform[5];
    let grupo = linhas.at(-1);
    if (!grupo || Math.abs(grupo.y - y) > 2) {
      grupo = { y, partes: [] };
      linhas.push(grupo);
    }
    grupo.partes.push(t);
  }
  return linhas.map((g) =>
    g.partes.sort((a, b) => a.transform[4] - b.transform[4]).map((t) => t.str.trim()).join(" ")
  ).join("\n");
}

export function instalarLeitor(form) {
  const area = document.createElement("details");
  area.style.cssText = "padding:12px;background:#f4f7f2;border-radius:12px;margin:12px 0";
  area.innerHTML =
    '<summary style="cursor:pointer;font-weight:bold">Ler resposta do fornecedor · WhatsApp, foto ou PDF</summary>' +
    "<p>Preencha os produtos e unidades acima. Cole a mensagem ou abra uma página da proposta. A leitura acontece neste aparelho. Os recursos de leitura são baixados pela internet.</p>" +
    '<label>Foto ou PDF · até 12 MB<input type="file" accept="image/png,image/jpeg,image/webp,application/pdf"></label>' +
    '<div data-paginas hidden><button type="button" data-voltar>Anterior</button> <span></span> <button type="button" data-proxima>Próxima</button></div>' +
    '<canvas hidden style="max-width:100%;height:auto;margin-top:10px"></canvas>' +
    '<button type="button" hidden data-ocr>Ler imagem novamente</button>' +
    '<label>Resposta para revisar<textarea rows="5" maxlength="50000" placeholder="Tomate R$ 5,80/kg&#10;Cebola kg 4,30"></textarea></label>' +
    '<button type="button" data-analisar>Conferir preços</button><p role="status"></p><div data-resultados></div>';
  form.querySelector("[data-adicionar]").after(area);
  const el = (q) => area.querySelector(q),
    arquivo = el("input"),
    canvas = el("canvas"),
    paginas = el("[data-paginas]"),
    texto = el("textarea"),
    status = el("[role=status]"),
    resultados = el("[data-resultados]");
  const fornecedor = form.elements.fornecedor_id;
  let pdf = null, tarefa = null, worker = null, pagina = 1, ativo = true, ocupado = false;
  function limpar() {
    resultados.replaceChildren();
    status.textContent = "";
  }
  let leitura = 0;
  function reset() {
    leitura++;
    limpar();
    texto.value = "";
    arquivo.value = "";
    paginas.hidden = true;
    canvas.hidden = true;
    canvas.width = 0;
    el("[data-ocr]").hidden = true;
    worker?.terminate();
    worker = null;
    tarefa?.destroy().catch(() => {});
    tarefa = null;
    pdf = null;
  }
  form.closest("dialog").addEventListener("close", () => {
    ativo = false;
    reset();
  }, { once: true });
  fornecedor.addEventListener("change", reset);
  texto.oninput = limpar;
  form.querySelector("[data-cesta]").addEventListener("input", limpar);
  function travar(valor) {
    ocupado = valor;
    for (const b of area.querySelectorAll("button,input,textarea")) b.disabled = valor;
    fornecedor.disabled = valor;
    form.querySelector("[type=submit]").disabled = valor;
    el("[data-voltar]").disabled = valor || pagina <= 1;
    el("[data-proxima]").disabled = valor || !pdf || pagina >= pdf.numPages;
  }
  form.addEventListener("submit", (e) => {
    if (ocupado) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);
  async function ler(fn) {
    if (ocupado) return;
    const id = ++leitura;
    let timer;
    travar(true);
    limpar();
    texto.value = "";
    try {
      const resposta = await Promise.race([
        fn(id),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(Error("tempo")), 60000);
        }),
      ]);
      if (!ativo || leitura !== id) return;
      texto.value = resposta.slice(0, 50000);
      status.textContent = resposta.length > 50000
        ? "Trecho limitado. Confira o documento."
        : texto.value.trim()
        ? "Revise a leitura e clique em Conferir preços."
        : "Sem texto legível. Cole a proposta ou digite os preços.";
    } catch {
      if (ativo) {
        reset();
        status.textContent =
          "Não consegui ler. Confira se o arquivo abre sem senha e há internet para carregar o leitor. Você também pode colar a mensagem.";
      }
    } finally {
      clearTimeout(timer);
      if (ativo) travar(false);
    }
  }
  async function ocr(id) {
    status.textContent = "Lendo a imagem em português…";
    const { default: lib } = await import(cdn + "tesseract.js@5.1.1/dist/tesseract.esm.min.js");
    if (!ativo || leitura !== id) return "";
    const w = await lib.createWorker("por", 1, {
      workerPath: cdn + "tesseract.js@5.1.1/dist/worker.min.js",
      corePath: cdn + "tesseract.js-core@5.1.1",
      langPath: cdn + "@tesseract.js-data/por@1.0.0/4.0.0_best_int",
      errorHandler: () => {},
    });
    if (!ativo || leitura !== id) {
      await w.terminate();
      return "";
    }
    worker = w;
    try {
      return (await w.recognize(canvas)).data.text;
    } finally {
      if (worker === w) {
        worker = null;
        await w.terminate();
      }
    }
  }
  async function exibir(n, id) {
    status.textContent = "Abrindo página…";
    canvas.hidden = true;
    el("[data-ocr]").hidden = true;
    const page = await pdf.getPage(n);
    if (leitura !== id) return "";
    const original = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({
      scale: Math.min(2.5, 2150 / Math.max(original.width, original.height)),
    });
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
    if (!ativo || leitura !== id) return "";
    pagina = n;
    paginas.hidden = pdf.numPages === 1;
    el("[data-paginas] span").textContent = n + " de " + pdf.numPages;
    canvas.hidden = false;
    el("[data-ocr]").hidden = false;
    const t = linhasPDF((await page.getTextContent()).items);
    page.cleanup();
    if (leitura !== id) return "";
    return /\d[.,]\d{2}/.test(t) ? t : ocr(id);
  }
  el("[data-voltar]").onclick = () => ler((id) => exibir(pagina - 1, id));
  el("[data-proxima]").onclick = () => ler((id) => exibir(pagina + 1, id));
  el("[data-ocr]").onclick = () => ler(ocr);
  arquivo.onchange = () => {
    const f = arquivo.files[0];
    if (!f) return;
    reset();
    if (
      f.size > 12 * 1024 * 1024 ||
      !["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(f.type)
    ) {
      status.textContent = "Use PDF, JPG, PNG ou WebP de até 12 MB.";
      return;
    }
    ler(async (id) => {
      status.textContent = "Abrindo proposta…";
      if (f.type === "application/pdf") {
        const js = await import(cdn + "pdfjs-dist@4.6.82/build/pdf.min.mjs");
        js.GlobalWorkerOptions.workerSrc = cdn + "pdfjs-dist@4.6.82/build/pdf.worker.min.mjs";
        const data = await f.arrayBuffer();
        if (!ativo || leitura !== id) return "";
        tarefa = js.getDocument({ data, isEvalSupported: false, enableXfa: false, maxImageSize: 20000000 });
        tarefa.onPassword = () => {
          if (leitura !== id) return;
          tarefa?.destroy().catch(() => {});
        };
        const aberto = await tarefa.promise;
        if (leitura !== id) return "";
        pdf = aberto;
        return exibir(1, id);
      }
      const img = await createImageBitmap(f);
      try {
        if (!ativo || leitura !== id) return "";
        const fator = Math.min(2, 2150 / Math.max(img.width, img.height));
        canvas.width = Math.ceil(img.width * fator);
        canvas.height = Math.ceil(img.height * fator);
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      } finally {
        img.close();
      }
      canvas.hidden = false;
      el("[data-ocr]").hidden = false;
      return ocr(id);
    });
  };
  new MutationObserver(limpar).observe(form.querySelector("[data-cesta]"), { childList: true });
  function cesta() {
    return [...form.querySelectorAll(".cesta-item")].map((r) => {
      const campo = (k) => r.querySelector('[data-campo="' + k + '"]');
      return {
        nome: campo("descricao").value,
        quantidade: campo("quantidade").value,
        unidade: campo("unidade").value,
        preco: campo("preco"),
      };
    });
  }
  el("[data-analisar]").onclick = () => {
    limpar();
    if (!fornecedor.value) {
      status.textContent = "Escolha primeiro o fornecedor.";
      return;
    }
    const itens = cesta(), opcoes = [];
    sugestoes(texto.value, itens).forEach((v, i) => {
      if (!v || itens[i].preco.value) return;
      const label = document.createElement("label"), box = document.createElement("input");
      box.type = "checkbox";
      box.style.width = "auto";
      label.append(
        box,
        " " + itens[i].nome + " · R$ " + v.preco.replace(".", ",") + "/" + itens[i].unidade + " — " + v.linha,
      );
      resultados.append(label);
      opcoes.push({ box, campo: itens[i].preco, valor: v.preco });
    });
    status.textContent = opcoes.length + " de " + itens.length +
      " itens com sugestão. Marque só os conferidos. Preços preenchidos são preservados. Para os demais, confira nome, unidade e preço diretamente na proposta.";
    if (!opcoes.length) return;
    const aplicar = document.createElement("button");
    aplicar.type = "button";
    aplicar.textContent = "Preencher preços marcados";
    aplicar.onclick = () => {
      let n = 0;
      for (const o of opcoes) {
        if (o.box.checked && o.campo.isConnected && !o.campo.value) {
          o.campo.value = o.valor;
          n++;
        }
      }
      if (!n) {
        status.textContent = "Marque os preços conferidos.";
        return;
      }
      limpar();
      status.textContent = n +
        " preço(s) preenchido(s). Confira frete, desconto, validade e situação antes de salvar.";
    };
    resultados.append(aplicar);
  };
}
