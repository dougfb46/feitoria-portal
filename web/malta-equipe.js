// Conversa com o Malta dentro do Meu portal (etapa 7 da trilha, 12/12/2026).
// Não pede PIN: usa a função `chamar` do portal, que já leva a identificação
// feita na entrada (PIN + nascimento + aparelho). A pessoa e a unidade são
// decididas no servidor; esta tela só manda a pergunta e busca a resposta.
// A conversa fica só na memória desta aba e some ao sair do portal.
(function () {
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const novoId = () => crypto.randomUUID ? crypto.randomUUID()
    : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
      (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  let historico = [];
  let dono = null;
  let ocupado = false;
  let redesenhar = () => {};

  function estilo() {
    if (document.getElementById("malta-estilo")) return;
    const s = document.createElement("style");
    s.id = "malta-estilo";
    s.textContent = `
      .malta-msgs{display:flex;flex-direction:column;gap:8px;margin:12px 0;max-height:55dvh;overflow-y:auto}
      .malta-msg{padding:10px 12px;border-radius:12px;line-height:1.45;font-size:15px;white-space:pre-wrap;overflow-wrap:anywhere}
      .malta-msg.eu{align-self:flex-end;background:var(--verde,#1f4d3a);color:#fff;max-width:85%}
      .malta-msg.ele{align-self:flex-start;background:#f2efe7;color:var(--texto,#23261f);max-width:92%}
      .malta-msg.erro{align-self:stretch;background:#fdf3f1;color:var(--erro,#a3341f);font-size:14px}
      .malta-msg.pensando{opacity:.7;font-style:italic}
      .malta-form textarea{width:100%;min-height:72px;padding:12px;border:1px solid var(--borda,#e2ded4);border-radius:10px;font:inherit;resize:vertical}
      .malta-form button{margin-top:8px}`;
    document.head.append(s);
  }

  function montar(card, ctx) {
    // ctx: { chamar(payload), ativo() -> boolean, chave } ; chave muda a cada entrada no portal.
    if (dono !== ctx.chave) { historico = []; dono = ctx.chave; }
    estilo();
    card.innerHTML = `
      <h2>Converse com o Malta</h2>
      <p class="sub">O Malta é a inteligência artificial da Feitoria. Ele responde com o que estiver no sistema da sua unidade.
      Por aqui ele só consulta: nada é registrado no seu nome. Confira com o responsável antes de agir em algo sério.</p>
      <div class="malta-msgs" id="malta-msgs" aria-live="polite"></div>
      <form class="malta-form" id="malta-form">
        <label for="malta-pergunta">Sua pergunta</label>
        <textarea id="malta-pergunta" maxlength="1000" placeholder="Ex.: qual o primeiro item do checklist de abertura?"></textarea>
        <button id="malta-enviar" type="submit">Enviar</button>
      </form>`;
    const caixa = card.querySelector("#malta-msgs");
    const campo = card.querySelector("#malta-pergunta");
    const botao = card.querySelector("#malta-enviar");
    const desenhar = redesenhar = () => {
      botao.disabled = ocupado;
      caixa.innerHTML = historico.length ? historico.map((m) =>
        `<div class="malta-msg ${m.tipo}">${esc(m.texto)}</div>`).join("")
        : `<p class="vazio">Pergunte sobre rotina, checklist, escala publicada ou regras da casa.</p>`;
      caixa.scrollTop = caixa.scrollHeight;
    };
    desenhar();

    card.querySelector("#malta-form").onsubmit = async (ev) => {
      ev.preventDefault();
      const pergunta = campo.value.replace(/\s+/g, " ").trim();
      if (pergunta.length < 2 || ocupado) return;
      const requisicao = novoId();
      historico.push({ tipo: "eu", texto: pergunta });
      const pensando = { tipo: "ele pensando", texto: "O Malta está pensando…" };
      historico.push(pensando);
      campo.value = ""; ocupado = true; redesenhar();
      const trocar = (m) => { const i = historico.indexOf(pensando); if (i >= 0) historico[i] = m; else historico.push(m); };
      try {
        // Reenvio da mesma requisição é seguro: o servidor não duplica.
        let enviado = false;
        for (let t = 0; t < 2 && !enviado; t++) {
          try { await ctx.chamar({ action: "malte_perguntar", requisicao, pergunta }); enviado = true; }
          catch (e) { if (t === 1 || (e.status && e.status !== 503) || e.message.includes("fora do ar")) throw e; await espera(2000); }
        }
        const limite = Date.now() + 150000;
        let intervalo = 2000;
        while (Date.now() < limite) {
          await espera(intervalo);
          if (!ctx.ativo()) return; // saiu do portal: para de perguntar ao servidor
          intervalo = Math.min(intervalo + 1000, 6000);
          let d;
          try { d = await ctx.chamar({ action: "malte_resposta", requisicao }); }
          catch (e) { if (e.status === 503) continue; throw e; }
          if (d.situacao === "respondida") { trocar({ tipo: "ele", texto: d.resposta }); return; }
          if (d.situacao === "expirada") throw new Error(d.error || "O Malta não respondeu a tempo.");
        }
        throw new Error("O Malta não respondeu a tempo. Tente de novo daqui a pouco.");
      } catch (e) {
        trocar({ tipo: "erro", texto: e.message || "Não foi possível falar com o Malta." });
      } finally {
        ocupado = false;
        if (ctx.ativo()) redesenhar();
      }
    };
  }

  window.MaltaEquipe = { montar, limpar() { historico = []; dono = null; ocupado = false; redesenhar = () => {}; } };
})();
