// Tela Evento: marca quem vai, quantas diárias, digita o valor do evento e vê o CMO.
(function () {
  const R = window.Regras;
  const { esc } = App;
  let st = null; // { nome, valor, marcadas: { id: qtd } }

  const ativos = () => App.estado.pessoas.filter(p => p.ativo);
  function carregarEstado() {
    const salvo = App.lembrado('evento') || {};
    const comDiaria = ativos().filter(R.temDiaria);
    st = { nome: salvo.nome || '', valor: salvo.valor || '', marcadas: R.limparMarcacoes(salvo.marcadas, comDiaria) };
  }
  const guardar = () => App.lembrar('evento', st);

  function calcular() {
    const porId = new Map(ativos().map(p => [p.id, p]));
    const linhas = Object.entries(st.marcadas).filter(([id]) => porId.has(id)).map(([id, qtd]) => ({ pessoa: porId.get(id), qtd }));
    return R.calcularEvento({ linhas, valor: R.lerNumero(st.valor), config: App.estado.config });
  }

  function linhaHtml(p) {
    if (!R.temDiaria(p)) return `<div class="linha-pessoa desabilitada" data-id="${esc(p.id)}">
      <input type="checkbox" class="marca" disabled><div class="nome"><b>${esc(p.nome)}</b><span class="aviso-linha">sem diária — cadastre em Pessoas</span></div><span></span><span class="custo">—</span></div>`;
    const marcada = st.marcadas[p.id] != null;
    return `<div class="linha-pessoa" data-id="${esc(p.id)}">
      <input type="checkbox" class="marca" ${marcada ? 'checked' : ''} aria-label="Vai no evento">
      <div class="nome"><b>${esc(p.nome)}</b><span class="sub">${p.funcao ? esc(p.funcao) + ' · ' : ''}diária ${R.moeda(p.diaria)}</span></div>
      <label class="qtd-cel sub"><input class="qtd" inputmode="numeric" value="${marcada ? st.marcadas[p.id] : 1}"> diária(s)</label>
      <span class="custo">—</span>
    </div>`;
  }

  function atualizar() {
    const tela = document.querySelector('[data-tela=evento]');
    if (!tela) return;
    const r = calcular();
    const custos = new Map(r.linhas.map(l => [l.id, l.custo]));
    tela.querySelectorAll('.linha-pessoa:not(.desabilitada)').forEach(el => {
      el.querySelector('.custo').textContent = custos.has(el.dataset.id) ? R.moeda(custos.get(el.dataset.id)) : '—';
    });
    const res = r.resultado, meta = App.estado.config.meta_pct;
    document.getElementById('r-total').textContent = R.moeda(res.custo);
    document.getElementById('r-pct').textContent = R.porcento(res.pct);
    document.getElementById('r-selo-caixa').innerHTML = Imprimir.seloHtml(res, meta, 'r-selo');
    document.getElementById('r-pessoas').textContent = `${r.linhas.length} pessoa(s) · meta ${Imprimir.metaTexto(meta)}`;
  }

  function desenhar(tela) {
    carregarEstado();
    const lista = ativos();
    tela.innerHTML = `<section data-tela="evento">
      <div class="tela-cabeca"><div><h1>Evento</h1><p>Marque quem vai, quantas diárias, e digite o valor do evento.</p></div></div>
      <div class="calc">
        <div class="cartao">
          <div class="calc-valores">
            <label class="campo"><span>Valor do evento (R$)</span><input id="ev-valor" inputmode="decimal" value="${esc(st.valor)}" placeholder="0,00"></label>
            <label class="campo"><span>Nome do evento (opcional, só para imprimir)</span><input id="ev-nome" value="${esc(st.nome)}"></label>
          </div>
          ${lista.length ? lista.map(linhaHtml).join('') : `<p class="sub">Ninguém ativo cadastrado. Cadastre em Pessoas.</p>`}
        </div>
        <aside class="resumo">
          <h3>CMO do evento</h3>
          <div id="r-total" class="total"></div>
          <div id="r-pct" class="pct"></div>
          <div id="r-selo-caixa"></div>
          <div id="r-pessoas" class="sub" style="color:#CFC3B0"></div>
          <hr>
          <div class="acoes">
            <button class="btn primario" data-acao="imprimir-evento">Imprimir</button>
            <button class="btn" data-acao="limpar-evento">Limpar</button>
          </div>
        </aside>
      </div>
    </section>`;
    atualizar();
  }

  function aoMudar(e) {
    if (!document.querySelector('[data-tela=evento]') || !e.target.closest('[data-tela=evento]')) return;
    const t = e.target;
    if (t.id === 'ev-valor') st.valor = t.value;
    else if (t.id === 'ev-nome') st.nome = t.value;
    else {
      const linha = t.closest('.linha-pessoa');
      if (!linha) return;
      const id = linha.dataset.id;
      const qtd = Math.max(1, Math.floor(R.lerNumero(linha.querySelector('.qtd').value)) || 1);
      if (linha.querySelector('.marca').checked) st.marcadas[id] = qtd; else delete st.marcadas[id];
    }
    guardar();
    atualizar();
  }
  document.addEventListener('input', aoMudar);
  document.addEventListener('change', aoMudar);

  function imprimir() {
    const r = calcular();
    const porId = new Map(App.estado.pessoas.map(p => [p.id, p]));
    const valor = R.lerNumero(st.valor);
    Imprimir.mostrar({
      titulo: st.nome.trim() ? `CMO do evento: ${st.nome.trim()}` : 'CMO do evento',
      colunas: ['Pessoa', 'Diárias', 'Custo'],
      linhas: r.linhas.map(l => {
        const p = porId.get(l.id), q = st.marcadas[l.id];
        return [p.nome, `${q} ${q === 1 ? 'diária' : 'diárias'} × ${R.moeda(p.diaria)}`, R.moeda(l.custo)];
      }),
      rodape: [Imprimir.linhaResultado('CMO', r.resultado, valor, App.estado.config.meta_pct)],
    });
  }

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-acao]');
    if (!b) return;
    if (b.dataset.acao === 'imprimir-evento') imprimir();
    if (b.dataset.acao === 'limpar-evento') { App.lembrar('evento', {}); App.ir('evento').catch(App.erro); }
  });

  App.registrarTela('evento', async tela => desenhar(tela));
})();
