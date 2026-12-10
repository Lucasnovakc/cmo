// Aba Salvos: pastas com as simulações de evento guardadas (abrir, mover, excluir; criar/renomear/excluir pasta).
(function () {
  const R = window.Regras;
  const { esc } = App;
  let selecionada = null; // id da pasta aberta

  const dataBR = d => (d ? d.split('-').reverse().join('/') : 'sem data');
  const doPasta = id => App.estado.salvos.eventos.filter(e => e.pasta_id === id);

  function salvoHtml(e, meta) {
    const res = R.avaliar(R.totalItens(e.itens), e.valor, meta);
    return `<div class="salvo" data-id="${esc(e.id)}">
      <div class="salvo-info"><b class="salvo-nome">${esc(e.nome)}</b><span class="sub salvo-data">${dataBR(e.data)}</span></div>
      <span class="salvo-valor">${R.moeda(e.valor)}</span>
      <span class="salvo-cmo"><span class="salvo-pct">CMO ${R.porcento(res.pct)}</span> ${Imprimir.seloHtml(res, meta)}</span>
      <span class="acoes">
        <button class="btn mini primario" data-acao="abrir-salvo" data-id="${esc(e.id)}">Abrir</button>
        <button class="btn mini" data-acao="mover-salvo" data-id="${esc(e.id)}">Mover</button>
        <button class="btn mini perigo" data-acao="excluir-salvo" data-id="${esc(e.id)}">Excluir</button>
      </span>
    </div>`;
  }

  function desenhar(tela) {
    const { pastas } = App.estado.salvos;
    if (!pastas.some(p => p.id === selecionada)) selecionada = pastas[0] ? pastas[0].id : null;
    const atual = pastas.find(p => p.id === selecionada);
    const meta = App.estado.config.meta_pct;
    tela.innerHTML = `<section data-tela="salvos">
      <div class="tela-cabeca">
        <div><h1>Salvos</h1><p>Simulações de evento guardadas, separadas em pastas. Abra para conferir ou refazer as contas.</p></div>
        <button class="btn primario" data-acao="nova-pasta">+ Nova pasta</button>
      </div>
      ${pastas.length ? `<div class="pastas">${pastas.map(p => `<button class="pasta ${p.id === selecionada ? 'ativa' : ''}" data-id="${esc(p.id)}">
          <span>📁</span><b class="pasta-nome">${esc(p.nome)}</b><span class="pasta-conta">${doPasta(p.id).length}</span></button>`).join('')}</div>`
        : `<div class="cartao"><p class="sub">Nenhuma pasta ainda. Crie uma ou salve uma simulação na tela Evento.</p></div>`}
      ${atual ? `<div class="cartao" style="margin-top:16px">
        <div class="tela-cabeca" style="margin-bottom:8px"><h2>📁 ${esc(atual.nome)}</h2>
          <div class="acoes"><button class="btn mini" data-acao="renomear-pasta">Renomear</button>
          <button class="btn mini perigo" data-acao="excluir-pasta">Excluir pasta</button></div></div>
        ${doPasta(atual.id).length ? R.ordenarEventos(doPasta(atual.id)).map(e => salvoHtml(e, meta)).join('')
          : `<p class="sub">Pasta vazia. Salve uma simulação na tela Evento.</p>`}
      </div>` : ''}
    </section>`;
  }

  // ---- pastas ----
  function abrirFormPasta(pasta) {
    const f = document.getElementById('formulario');
    f.innerHTML = `<form class="form" data-id="${esc(pasta ? pasta.id : '')}">
      <h2>${pasta ? 'Renomear pasta' : 'Nova pasta'}</h2>
      <label class="campo"><span>Nome da pasta</span><input id="pa-nome" value="${esc(pasta ? pasta.nome : '')}" placeholder="Ex.: Almoço, Jantar, Casamentos"></label>
      <p id="pa-erro" class="form-erro" role="alert"></p>
      <div class="dialogo-botoes">
        <button type="button" class="btn" data-acao="cancelar">Cancelar</button>
        <button type="button" class="btn primario" data-acao="confirmar-pasta">Salvar</button>
      </div>
    </form>`;
    f.showModal();
    document.getElementById('pa-nome').focus();
  }

  async function confirmarPasta(botao) {
    const erro = document.getElementById('pa-erro');
    const nome = document.getElementById('pa-nome').value.trim();
    if (!nome) { erro.textContent = 'Dê um nome para a pasta.'; return; }
    const id = botao.closest('form').dataset.id || App.novoId();
    botao.disabled = true;
    try {
      await Nuvem.salvarPasta({ id, nome });
      selecionada = id;
      document.getElementById('formulario').close();
      await App.recarregar();
    } catch (err) {
      if (err.sessao) { document.getElementById('formulario').close(); return; }
      erro.textContent = err.message;
    } finally { botao.disabled = false; }
  }

  const outrasPastas = id => App.estado.salvos.pastas.filter(p => p.id !== id).map(p => [p.id, p.nome]);

  async function excluirPasta() {
    const pasta = App.estado.salvos.pastas.find(p => p.id === selecionada);
    if (!pasta) return;
    const dentro = doPasta(pasta.id);
    if (!dentro.length) {
      if (await App.escolher(`Excluir a pasta "${pasta.nome}"?`, [['sim', 'Excluir', 'primario'], ['', 'Cancelar']]) !== 'sim') return;
    } else {
      const outras = outrasPastas(pasta.id);
      const opcoes = [['apagar', 'Apagar tudo', 'perigo']];
      if (outras.length) opcoes.push(['mover', 'Mover para outra pasta', 'primario']);
      opcoes.push(['', 'Cancelar']);
      const r = await App.escolher(`A pasta "${pasta.nome}" tem ${dentro.length} simulação(ões). O que fazer?`, opcoes);
      if (!r) return;
      if (r === 'mover') {
        const destino = await App.escolher('Mover as simulações para qual pasta?', [...outras, ['', 'Cancelar']]);
        if (!destino) return;
        await Nuvem.moverEventos(pasta.id, destino);
        selecionada = destino;
      } else {
        for (const e of dentro) { await Nuvem.excluirEvento(e.id); Evento.fecharSalvo(e.id); }
      }
    }
    await Nuvem.excluirPasta(pasta.id);
    await App.recarregar();
  }

  // ---- simulações ----
  async function moverSalvo(id) {
    const e = App.estado.salvos.eventos.find(x => x.id === id);
    if (!e) return;
    const outras = outrasPastas(e.pasta_id);
    if (!outras.length) { App.toast('Crie outra pasta para poder mover.'); return; }
    const destino = await App.escolher(`Mover "${e.nome}" para qual pasta?`, [...outras, ['', 'Cancelar']]);
    if (!destino) return;
    await Nuvem.moverEvento(id, destino);
    await App.recarregar();
  }

  async function excluirSalvo(id) {
    const e = App.estado.salvos.eventos.find(x => x.id === id);
    if (!e) return;
    if (await App.escolher(`Excluir a simulação "${e.nome}"?`, [['sim', 'Excluir', 'primario'], ['', 'Cancelar']]) !== 'sim') return;
    await Nuvem.excluirEvento(id);
    Evento.fecharSalvo(id);
    await App.recarregar();
  }

  document.addEventListener('click', e => {
    if (!document.querySelector('[data-tela=salvos]') && !e.target.closest('#formulario')) return;
    const pasta = e.target.closest('.pasta[data-id]');
    if (pasta) { selecionada = pasta.dataset.id; App.ir('salvos').catch(App.erro); return; }
    const b = e.target.closest('[data-acao]');
    if (!b) return;
    const acao = b.dataset.acao;
    if (acao === 'nova-pasta') abrirFormPasta(null);
    else if (acao === 'renomear-pasta') abrirFormPasta(App.estado.salvos.pastas.find(p => p.id === selecionada));
    else if (acao === 'confirmar-pasta') confirmarPasta(b).catch(App.erro);
    else if (acao === 'excluir-pasta') excluirPasta().catch(App.erro);
    else if (acao === 'abrir-salvo') Evento.abrirSalvo(b.dataset.id).catch(App.erro);
    else if (acao === 'mover-salvo') moverSalvo(b.dataset.id).catch(App.erro);
    else if (acao === 'excluir-salvo') excluirSalvo(b.dataset.id).catch(App.erro);
  });

  App.registrarTela('salvos', async tela => desenhar(tela));
})();
