// Tela Configuração: encargos dos registrados, VT/refeição e meta de CMO.
(function () {
  const R = window.Regras;
  const CAMPOS = [
    ['fgts_pct', 'FGTS (%)', ''],
    ['ferias_pct', 'Férias + 1/3 (%)', 'Por mês: (salário + 1/3) ÷ 12.'],
    ['decimo_pct', '13º salário (%)', 'Por mês: salário ÷ 12.'],
    ['fgts_prov_pct', 'FGTS sobre férias e 13º (%)', ''],
    ['inss_pct', 'INSS patronal (%)', '0 no Simples Nacional, ~20 fora dele.'],
    ['vt_mensal', 'Vale-transporte por registrado (R$/mês)', ''],
    ['refeicao_mensal', 'Refeição por registrado (R$/mês)', ''],
    ['meta_pct', 'Meta de CMO (%)', 'Até quanto do faturamento pode ir para a equipe.'],
  ];
  const ENCARGOS = ['fgts_pct', 'ferias_pct', 'decimo_pct', 'fgts_prov_pct', 'inss_pct'];
  const mostrar = n => String(Number(n) || 0).replace('.', ',');

  function lerTela() {
    const c = {};
    for (const [k] of CAMPOS) {
      const v = document.getElementById('c-' + k).value;
      c[k] = k.endsWith('_pct') ? R.lerPercentual(v) : R.lerNumero(v);
    }
    return c;
  }
  const textoTela = () => Object.fromEntries(CAMPOS.map(([k]) => [k, document.getElementById('c-' + k).value]));
  function atualizarSoma() {
    const el = document.getElementById('c-encargos');
    if (el) el.textContent = 'Encargos somados: ' + R.porcento(R.encargosPct(lerTela()));
  }
  function preencher(c) {
    for (const [k] of CAMPOS) document.getElementById('c-' + k).value = mostrar(c[k]);
    atualizarSoma();
  }

  function desenhar(tela) {
    const campo = ([k, rotulo, dica]) => `<label class="campo"><span>${rotulo}</span><input id="c-${k}" inputmode="decimal">${dica ? `<small>${dica}</small>` : ''}</label>`;
    tela.innerHTML = `<section data-tela="config">
      <div class="tela-cabeca">
        <div><h1>Configuração</h1><p>Valores usados para calcular o custo de quem é registrado. Mude quando precisar.</p></div>
      </div>
      <div class="cartao form">
        <h3>Encargos sobre o salário (registrados)</h3>
        <div class="duas">${CAMPOS.filter(c => ENCARGOS.includes(c[0])).map(campo).join('')}</div>
        <p id="c-encargos" class="sub"></p>
        <h3>Benefícios (registrados)</h3>
        <div class="duas">${CAMPOS.filter(c => c[0].endsWith('_mensal')).map(campo).join('')}</div>
        <h3>Meta</h3>
        <div class="duas">${campo(CAMPOS.find(c => c[0] === 'meta_pct'))}</div>
        <div class="acoes">
          <button class="btn primario" data-acao="salvar-config">Salvar</button>
          <button class="btn" data-acao="padroes">Voltar aos padrões</button>
        </div>
      </div>
    </section>`;
    preencher(App.estado.config);
  }

  async function salvar(botao) {
    const c = lerTela();
    const alto = CAMPOS.find(([k]) => k.endsWith('_pct') && c[k] > 100);
    if (alto) { App.toast(`Percentual acima de 100% em "${alto[1]}" — confira.`, 'erro'); return; }
    const textos = textoTela(); // lido antes: se a sessão expirar, a tela já terá virado o login
    botao.disabled = true;
    try {
      await Nuvem.salvarConfig(c);
      App.toast('Configuração salva.');
      await App.recarregar();
    } catch (err) {
      if (err.sessao) App.guardarParaDepois('config', textos); // reabre depois do login
      else App.toast(err.message, 'erro');
    } finally { botao.disabled = false; }
  }
  App.aoRetomar('config', textos => { for (const [k, v] of Object.entries(textos || {})) { const el = document.getElementById('c-' + k); if (el) el.value = v; } atualizarSoma(); });

  document.addEventListener('input', e => { if (e.target.id && e.target.id.startsWith('c-')) atualizarSoma(); });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-acao]');
    if (!b) return;
    if (b.dataset.acao === 'salvar-config') salvar(b).catch(App.erro);
    if (b.dataset.acao === 'padroes') preencher(R.CONFIG_PADRAO);
  });

  App.registrarTela('config', async tela => desenhar(tela));
})();
