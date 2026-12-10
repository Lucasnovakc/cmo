// Tela Mês: equipe do mês + faturamento → CMO; com simulação de contratação para ver se ainda cabe na meta.
(function () {
  const R = window.Regras;
  const { esc } = App;
  let st = null; // { faturamento, marcadas: { id: true }, dias: { id: '22' }, simulacoes: [{ registrado, salario }] }

  const ativos = () => App.estado.pessoas.filter(p => p.ativo);
  const conta = p => R.temSalario(p) || R.temDiaria(p);
  function carregarEstado() {
    const salvo = App.lembrado('mes');
    const validos = ativos().filter(conta);
    if (!salvo || !salvo.marcadas) {
      st = { faturamento: '', marcadas: Object.fromEntries(validos.filter(R.temSalario).map(p => [p.id, true])), dias: {}, simulacoes: [] };
      return;
    }
    st = { faturamento: salvo.faturamento || '', marcadas: R.limparMarcacoes(salvo.marcadas, validos),
      dias: R.limparMarcacoes(salvo.dias, validos), simulacoes: Array.isArray(salvo.simulacoes) ? salvo.simulacoes : [] };
  }
  const guardar = () => App.lembrar('mes', st);

  function calcular() {
    const porId = new Map(ativos().map(p => [p.id, p]));
    const linhas = Object.keys(st.marcadas).filter(id => porId.has(id)).map(id => ({ pessoa: porId.get(id), dias: R.lerNumero(st.dias[id]) }));
    const simulacoes = st.simulacoes.map(s => ({ registrado: !!s.registrado, salario: R.lerNumero(s.salario) }));
    return R.calcularMes({ linhas, simulacoes, faturamento: R.lerNumero(st.faturamento), config: App.estado.config });
  }

  // Texto que explica o custo da linha (tela e impressão).
  function detalhe(p) {
    if (R.temSalario(p)) return `${p.registrado ? 'Registrado' : 'Sem registro'} · salário ${R.moeda(p.salario)}${p.registrado ? ' + encargos' : ''}`;
    const d = R.lerNumero(st.dias[p.id]);
    return `${p.registrado ? 'Registrado' : 'Sem registro'} · ${d} dias × ${R.moeda(p.diaria)}${p.registrado ? ' + encargos' : ''}`;
  }

  function linhaHtml(p) {
    if (!conta(p)) return `<div class="linha-pessoa desabilitada" data-id="${esc(p.id)}">
      <input type="checkbox" class="marca" disabled><div class="nome"><b>${esc(p.nome)}</b><span class="aviso-linha">sem salário nem diária — cadastre em Pessoas</span></div><span></span><span class="custo">—</span></div>`;
    const marcada = !!st.marcadas[p.id];
    const info = R.temSalario(p)
      ? `${p.registrado ? 'registrado' : 'sem registro'} · salário ${R.moeda(p.salario)}${p.registrado ? ' + encargos' : ''}`
      : `${p.registrado ? 'registrado' : 'sem registro'} · diária ${R.moeda(p.diaria)}`;
    const dias = R.temSalario(p) ? '<span></span>'
      : `<label class="qtd-cel sub"><input class="qtd dias" inputmode="numeric" value="${esc(st.dias[p.id] || '')}" placeholder="0"> dias no mês</label>`;
    return `<div class="linha-pessoa" data-id="${esc(p.id)}">
      <input type="checkbox" class="marca" ${marcada ? 'checked' : ''} aria-label="Entra no mês">
      <div class="nome"><b>${esc(p.nome)}</b><span class="sub">${p.funcao ? esc(p.funcao) + ' · ' : ''}${info}</span></div>
      ${dias}
      <span class="custo">—</span>
    </div>`;
  }

  function simulacaoHtml(s, i) {
    return `<div class="simulacao" data-sim="${i}">
      <select class="sim-tipo"><option value="sem" ${s.registrado ? '' : 'selected'}>Sem registro</option><option value="registrado" ${s.registrado ? 'selected' : ''}>Registrado</option></select>
      <input class="sim-salario" inputmode="decimal" placeholder="Salário mensal (R$)" value="${esc(s.salario || '')}">
      <button class="btn mini perigo" data-acao="rem-sim" title="Remover">✕</button>
    </div>`;
  }

  function atualizar() {
    const tela = document.querySelector('[data-tela=mes]');
    if (!tela) return;
    const r = calcular();
    const custos = new Map(r.linhas.map(l => [l.id, l.custo]));
    tela.querySelectorAll('.linha-pessoa:not(.desabilitada)').forEach(el => {
      el.querySelector('.custo').textContent = custos.has(el.dataset.id) ? R.moeda(custos.get(el.dataset.id)) : '—';
    });
    const meta = App.estado.config.meta_pct;
    document.getElementById('r-total').textContent = R.moeda(r.sem.custo);
    document.getElementById('r-pct').textContent = R.porcento(r.sem.pct);
    document.getElementById('r-selo-caixa').innerHTML = Imprimir.seloHtml(r.sem, meta, 'r-selo');
    document.getElementById('r-pessoas').textContent = `${r.linhas.length} pessoa(s) · meta ${Imprimir.metaTexto(meta)}`;
    const com = document.getElementById('r-com');
    com.hidden = !r.com;
    if (r.com) {
      document.getElementById('r-com-total').textContent = R.moeda(r.com.custo);
      document.getElementById('r-com-pct').textContent = R.porcento(r.com.pct);
      document.getElementById('r-com-selo-caixa').innerHTML = Imprimir.seloHtml(r.com, meta, 'r-com-selo');
    }
  }

  function desenhar(tela) {
    carregarEstado();
    const lista = ativos();
    tela.innerHTML = `<section data-tela="mes">
      <div class="tela-cabeca"><div><h1>Mês</h1><p>Marque a equipe do mês e digite o faturamento. Simule uma contratação para ver se cabe na meta.</p></div></div>
      <div class="calc">
        <div>
          <div class="cartao">
            <div class="calc-valores">
              <label class="campo"><span>Faturamento do mês (R$)</span><input id="mes-fat" inputmode="decimal" value="${esc(st.faturamento)}" placeholder="0,00"></label>
            </div>
            ${lista.length ? lista.map(linhaHtml).join('') : `<p class="sub">Ninguém ativo cadastrado. Cadastre em Pessoas.</p>`}
          </div>
          <div class="cartao" style="margin-top:16px">
            <h3>Simular contratação</h3>
            <p class="sub">Não fica cadastrado — só entra nesta conta.</p>
            <div id="simulacoes">${st.simulacoes.map(simulacaoHtml).join('')}</div>
            <button class="btn" data-acao="add-sim" style="margin-top:12px">+ Simular contratação</button>
          </div>
        </div>
        <aside class="resumo">
          <h3>CMO do mês</h3>
          <div id="r-total" class="total"></div>
          <div id="r-pct" class="pct"></div>
          <div id="r-selo-caixa"></div>
          <div id="r-pessoas" class="sub" style="color:#CFC3B0"></div>
          <div id="r-com" hidden>
            <hr>
            <h3>Com a contratação</h3>
            <div id="r-com-total" class="total"></div>
            <div id="r-com-pct" class="pct"></div>
            <div id="r-com-selo-caixa"></div>
          </div>
          <hr>
          <div class="acoes"><button class="btn primario" data-acao="imprimir-mes">Imprimir</button></div>
        </aside>
      </div>
    </section>`;
    atualizar();
  }

  function aoMudar(e) {
    if (!e.target.closest || !e.target.closest('[data-tela=mes]')) return;
    const t = e.target;
    if (t.id === 'mes-fat') st.faturamento = t.value;
    else if (t.closest('.simulacao')) {
      const i = Number(t.closest('.simulacao').dataset.sim);
      if (t.classList.contains('sim-tipo')) st.simulacoes[i].registrado = t.value === 'registrado';
      if (t.classList.contains('sim-salario')) st.simulacoes[i].salario = t.value;
    } else {
      const linha = t.closest('.linha-pessoa');
      if (!linha) return;
      const id = linha.dataset.id;
      if (t.classList.contains('dias')) st.dias[id] = t.value;
      if (linha.querySelector('.marca').checked) st.marcadas[id] = true; else delete st.marcadas[id];
    }
    guardar();
    atualizar();
  }
  document.addEventListener('input', aoMudar);
  document.addEventListener('change', aoMudar);

  function imprimir() {
    const r = calcular();
    const porId = new Map(App.estado.pessoas.map(p => [p.id, p]));
    const fat = R.lerNumero(st.faturamento), meta = App.estado.config.meta_pct;
    const linhas = r.linhas.map(l => { const p = porId.get(l.id); return [p.nome, detalhe(p), R.moeda(l.custo)]; });
    for (const s of st.simulacoes) {
      const salario = R.lerNumero(s.salario);
      if (salario <= 0) continue;
      linhas.push([`Contratação simulada (${s.registrado ? 'registrado' : 'sem registro'})`, `salário ${R.moeda(salario)}${s.registrado ? ' + encargos' : ''}`,
        R.moeda(R.custoMensal({ registrado: !!s.registrado, salario }, App.estado.config, 0))]);
    }
    const rodape = [Imprimir.linhaResultado(r.com ? 'CMO atual' : 'CMO', r.sem, fat, meta)];
    if (r.com) rodape.push(Imprimir.linhaResultado('Com a contratação', r.com, fat, meta));
    Imprimir.mostrar({ titulo: 'CMO do mês', colunas: ['Pessoa', 'Como conta', 'Custo no mês'], linhas, rodape });
  }

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-acao]');
    if (!b || !document.querySelector('[data-tela=mes]')) return;
    if (b.dataset.acao === 'add-sim') { st.simulacoes.push({ registrado: false, salario: '' }); guardar(); App.ir('mes').catch(App.erro); }
    if (b.dataset.acao === 'rem-sim') { st.simulacoes.splice(Number(b.closest('.simulacao').dataset.sim), 1); guardar(); App.ir('mes').catch(App.erro); }
    if (b.dataset.acao === 'imprimir-mes') imprimir();
  });

  App.registrarTela('mes', async tela => desenhar(tela));
})();
