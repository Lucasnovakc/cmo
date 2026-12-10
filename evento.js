// Tela Evento: marca quem vai, quantas diárias, digita o valor do evento e vê o CMO.
// Pode salvar a simulação numa pasta e reabrir depois (a diária fica como estava no dia em que salvou).
(function () {
  const R = window.Regras;
  const { esc } = App;
  // { nome, valor, marcadas: { id: qtd }, aberto: null | { id, pasta_id, nome, data, itens } }
  let st = null;

  const ativos = () => App.estado.pessoas.filter(p => p.ativo);
  const vazio = () => ({ nome: '', valor: '', marcadas: {}, aberto: null });
  const valorTexto = n => (Number(n) ? Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) : '');

  function carregarEstado() {
    const salvo = App.lembrado('evento') || {};
    let aberto = salvo.aberto && salvo.aberto.id ? salvo.aberto : null;
    if (aberto) {
      const daNuvem = App.estado.salvos.eventos.find(e => e.id === aberto.id);
      // A simulação aberta foi excluída (em Salvos ou em outro aparelho): volta para uma nova.
      if (!daNuvem) { st = vazio(); guardar(); return; }
      // Pasta, data, nome e fotografia das diárias valem o que está na nuvem (pode ter sido movida em Salvos).
      aberto = { id: daNuvem.id, pasta_id: daNuvem.pasta_id, nome: daNuvem.nome, data: daNuvem.data, itens: daNuvem.itens };
    }
    const permitidas = ativos().filter(R.temDiaria).map(p => ({ id: p.id, ativo: true }))
      .concat((aberto ? aberto.itens : []).map(i => ({ id: i.pessoa_id, ativo: true })));
    st = { nome: salvo.nome || '', valor: salvo.valor || '', marcadas: R.limparMarcacoes(salvo.marcadas, permitidas), aberto };
    guardar();
  }
  function guardar() { App.lembrar('evento', st); }

  const itensSalvos = () => (st.aberto ? st.aberto.itens : []);
  const itensAtuais = () => R.montarItens(st.marcadas, ativos(), itensSalvos());

  function calcular() {
    const itens = itensAtuais();
    return { itens, resultado: R.avaliar(R.totalItens(itens), R.lerNumero(st.valor), App.estado.config.meta_pct) };
  }

  // Linhas: pessoas ativas + quem está na simulação aberta e não está mais ativo no cadastro.
  function linhasDaTela() {
    const salvos = new Map(itensSalvos().map(i => [i.pessoa_id, i]));
    const lista = ativos().map(p => {
      const s = salvos.get(p.id);
      return { id: p.id, nome: p.nome, funcao: p.funcao, diaria: s ? s.diaria : p.diaria, temDiaria: !!s || R.temDiaria(p), foraDoCadastro: false };
    });
    const ids = new Set(lista.map(l => l.id));
    for (const i of itensSalvos()) if (!ids.has(i.pessoa_id)) lista.push({ id: i.pessoa_id, nome: i.nome, funcao: null, diaria: i.diaria, temDiaria: true, foraDoCadastro: true });
    return lista.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }

  function linhaHtml(l) {
    if (!l.temDiaria) return `<div class="linha-pessoa desabilitada" data-id="${esc(l.id)}">
      <input type="checkbox" class="marca" disabled><div class="nome"><b>${esc(l.nome)}</b><span class="aviso-linha">sem diária — cadastre em Pessoas</span></div><span></span><span class="custo">—</span></div>`;
    const marcada = st.marcadas[l.id] != null;
    const sub = l.foraDoCadastro ? `não está mais no cadastro · diária ${R.moeda(l.diaria)}` : `${l.funcao ? esc(l.funcao) + ' · ' : ''}diária ${R.moeda(l.diaria)}`;
    return `<div class="linha-pessoa" data-id="${esc(l.id)}">
      <input type="checkbox" class="marca" ${marcada ? 'checked' : ''} aria-label="Vai no evento">
      <div class="nome"><b>${esc(l.nome)}</b><span class="sub">${sub}</span></div>
      <label class="qtd-cel sub"><input class="qtd" inputmode="numeric" value="${esc(marcada ? st.marcadas[l.id] : 1)}"> diária(s)</label>
      <span class="custo">—</span>
    </div>`;
  }

  function atualizar() {
    const tela = document.querySelector('[data-tela=evento]');
    if (!tela) return;
    const r = calcular();
    const custos = new Map(r.itens.map(i => [i.pessoa_id, R.custoEvento(R.pessoaDoItem(i), i.qtd)]));
    tela.querySelectorAll('.linha-pessoa:not(.desabilitada)').forEach(el => {
      el.querySelector('.custo').textContent = custos.has(el.dataset.id) ? R.moeda(custos.get(el.dataset.id)) : '—';
    });
    const res = r.resultado, meta = App.estado.config.meta_pct;
    document.getElementById('r-total').textContent = R.moeda(res.custo);
    document.getElementById('r-pct').textContent = R.porcento(res.pct);
    document.getElementById('r-selo-caixa').innerHTML = Imprimir.seloHtml(res, meta, 'r-selo');
    document.getElementById('r-pessoas').textContent = `${r.itens.length} pessoa(s) · meta ${Imprimir.metaTexto(meta)}`;
  }

  const nomePasta = id => { const p = App.estado.salvos.pastas.find(x => x.id === id); return p ? p.nome : '?'; };

  function desenhar(tela) {
    carregarEstado();
    const linhas = linhasDaTela();
    const a = st.aberto;
    const botoes = a
      ? `<button class="btn primario" data-acao="salvar-alteracoes">Salvar alterações</button>
         <button class="btn" data-acao="salvar-copia">Salvar como cópia</button>
         <button class="btn" data-acao="novo-evento">Novo</button>
         <button class="btn" data-acao="imprimir-evento">Imprimir</button>`
      : `<button class="btn primario" data-acao="salvar-evento">Salvar</button>
         <button class="btn" data-acao="imprimir-evento">Imprimir</button>
         <button class="btn" data-acao="limpar-evento">Limpar</button>`;
    tela.innerHTML = `<section data-tela="evento">
      <div class="tela-cabeca"><div>
        ${a ? `<div id="ev-aberto" class="aberto-caminho">📁 ${esc(nomePasta(a.pasta_id))} › ${esc(a.nome)}</div>` : ''}
        <h1>Evento</h1><p>Marque quem vai, quantas diárias, e digite o valor do evento.</p></div></div>
      <div class="calc">
        <div class="cartao">
          <div class="calc-valores">
            <label class="campo"><span>Valor do evento (R$)</span><input id="ev-valor" inputmode="decimal" value="${esc(st.valor)}" placeholder="0,00"></label>
            <label class="campo"><span>Nome do evento</span><input id="ev-nome" value="${esc(st.nome)}"></label>
          </div>
          ${linhas.length ? linhas.map(linhaHtml).join('') : `<p class="sub">Ninguém ativo cadastrado. Cadastre em Pessoas.</p>`}
        </div>
        <aside class="resumo">
          <h3>CMO do evento</h3>
          <div id="r-total" class="total"></div>
          <div id="r-pct" class="pct"></div>
          <div id="r-selo-caixa"></div>
          <div id="r-pessoas" class="sub" style="color:#CFC3B0"></div>
          <hr>
          <div class="acoes">${botoes}</div>
        </aside>
      </div>
    </section>`;
    atualizar();
  }

  function aoMudar(e) {
    if (!e.target.closest || !e.target.closest('[data-tela=evento]')) return;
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
    const valor = R.lerNumero(st.valor);
    const nome = st.nome.trim();
    Imprimir.mostrar({
      titulo: nome ? `CMO do evento: ${nome}` : 'CMO do evento',
      colunas: ['Pessoa', 'Diárias', 'Custo'],
      linhas: r.itens.map(i => [i.nome, `${i.qtd} ${i.qtd === 1 ? 'diária' : 'diárias'} × ${R.moeda(i.diaria)}`, R.moeda(R.custoEvento(R.pessoaDoItem(i), i.qtd))]),
      rodape: [Imprimir.linhaResultado('CMO', r.resultado, valor, App.estado.config.meta_pct)],
    });
  }

  // ---- salvar ----
  function abrirFormSalvar(copia) {
    const f = document.getElementById('formulario');
    const pastas = App.estado.salvos.pastas;
    const pastaAtual = st.aberto ? st.aberto.pasta_id : (pastas[0] && pastas[0].id);
    const nomeInicial = copia && st.aberto ? `${st.nome.trim() || st.aberto.nome} (cópia)` : st.nome.trim();
    f.innerHTML = `<form class="form" data-copia="${copia ? '1' : ''}">
      <h2>${copia ? 'Salvar como cópia' : 'Salvar simulação'}</h2>
      <label class="campo"><span>Nome</span><input id="s-nome" value="${esc(nomeInicial)}" placeholder="Ex.: Almoço sexta 12/12"></label>
      <label class="campo"><span>Pasta</span><select id="s-pasta">
        ${pastas.map(p => `<option value="${esc(p.id)}" ${p.id === pastaAtual ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}
        <option value="__nova" ${pastas.length ? '' : 'selected'}>+ Nova pasta…</option>
      </select></label>
      <label class="campo" id="s-pasta-nova-campo" ${pastas.length ? 'hidden' : ''}><span>Nome da pasta nova</span><input id="s-pasta-nova" placeholder="Ex.: Almoço"></label>
      <label class="campo"><span>Data (opcional)</span><input id="s-data" type="date" value="${esc(st.aberto && !copia ? st.aberto.data || '' : '')}"></label>
      <p id="s-erro" class="form-erro" role="alert"></p>
      <div class="dialogo-botoes">
        <button type="button" class="btn" data-acao="cancelar">Cancelar</button>
        <button type="button" class="btn primario" data-acao="confirmar-salvar">Salvar</button>
      </div>
    </form>`;
    f.showModal();
    document.getElementById('s-nome').focus();
  }
  document.addEventListener('change', e => {
    if (e.target.id === 's-pasta') document.getElementById('s-pasta-nova-campo').hidden = e.target.value !== '__nova';
  });

  async function confirmarSalvar(botao) {
    const erro = document.getElementById('s-erro');
    const nome = document.getElementById('s-nome').value.trim();
    const escolha = document.getElementById('s-pasta').value;
    const nomePastaNova = document.getElementById('s-pasta-nova').value.trim();
    const data = document.getElementById('s-data').value || null;
    if (!nome) { erro.textContent = 'Dê um nome para a simulação.'; return; }
    if (escolha === '__nova' && !nomePastaNova) { erro.textContent = 'Dê um nome para a pasta.'; return; }
    botao.disabled = true;
    erro.textContent = '';
    try {
      let pasta_id = escolha;
      if (escolha === '__nova') {
        // Se a pasta já foi criada numa tentativa anterior que falhou, reaproveita (não duplica).
        const form = botao.closest('form');
        pasta_id = form.dataset.pastaCriada || App.novoId();
        await Nuvem.salvarPasta({ id: pasta_id, nome: nomePastaNova });
        form.dataset.pastaCriada = pasta_id;
      }
      const ev = { id: App.novoId(), pasta_id, nome, data, valor: R.lerNumero(st.valor), itens: itensAtuais() };
      await Nuvem.salvarEvento(ev);
      st.nome = nome;
      st.aberto = { id: ev.id, pasta_id, nome, data, itens: ev.itens };
      guardar();
      document.getElementById('formulario').close();
      App.toast('Simulação salva.');
      await App.recarregar();
    } catch (err) {
      if (err.sessao) { document.getElementById('formulario').close(); return; }
      erro.textContent = err.message;
    } finally { botao.disabled = false; }
  }

  async function salvarAlteracoes(botao) {
    const a = st.aberto;
    const nome = st.nome.trim() || a.nome;
    const ev = { id: a.id, nome, valor: R.lerNumero(st.valor), itens: itensAtuais() };
    botao.disabled = true;
    try {
      if (!(await Nuvem.atualizarEvento(ev))) {
        st = vazio(); guardar();
        App.toast('Essa simulação foi excluída em outro aparelho.', 'erro');
        await App.recarregar();
        return;
      }
      st.nome = nome;
      st.aberto = { ...a, nome, itens: ev.itens };
      guardar();
      App.toast('Simulação salva.');
      await App.recarregar();
    } catch (err) {
      if (!err.sessao) App.toast(err.message, 'erro');
    } finally { botao.disabled = false; }
  }

  function novo() { st = vazio(); guardar(); return App.ir('evento'); }

  // Chamado pela aba Salvos.
  async function abrirSalvo(id) {
    const e = App.estado.salvos.eventos.find(x => x.id === id);
    if (!e) return;
    st = { nome: e.nome, valor: valorTexto(e.valor), marcadas: Object.fromEntries(e.itens.map(i => [i.pessoa_id, i.qtd])),
      aberto: { id: e.id, pasta_id: e.pasta_id, nome: e.nome, data: e.data, itens: e.itens } };
    guardar();
    await App.ir('evento');
  }
  // A simulação foi excluída: se era a aberta, a tela Evento volta para uma nova.
  function fecharSalvo(id) {
    const salvo = App.lembrado('evento') || {};
    if (salvo.aberto && salvo.aberto.id === id) App.lembrar('evento', vazio());
    if (st && st.aberto && st.aberto.id === id) st = vazio();
  }

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-acao]');
    if (!b) return;
    const acao = b.dataset.acao;
    if (acao === 'imprimir-evento') imprimir();
    else if (acao === 'limpar-evento' || acao === 'novo-evento') novo().catch(App.erro);
    else if (acao === 'salvar-evento') abrirFormSalvar(false);
    else if (acao === 'salvar-copia') abrirFormSalvar(true);
    else if (acao === 'confirmar-salvar') confirmarSalvar(b).catch(App.erro);
    else if (acao === 'salvar-alteracoes') salvarAlteracoes(b).catch(App.erro);
  });

  window.Evento = { abrirSalvo, fecharSalvo };
  App.registrarTela('evento', async tela => desenhar(tela));
})();
