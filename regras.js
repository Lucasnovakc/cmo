// Regras da calculadora de CMO: só contas, sem tela nem banco (testadas em Node: node cmo/regras.test.js).
(function () {
  const CONFIG_PADRAO = { fgts_pct: 8, ferias_pct: 11.11, decimo_pct: 8.33, fgts_prov_pct: 1.6, inss_pct: 0, vt_mensal: 0, refeicao_mensal: 0, meta_pct: 30 };

  // Lê número digitado no jeito brasileiro: "1.234,50", "1234,5", "1.500" (= mil e quinhentos), "R$ 800".
  function lerNumero(texto) {
    if (typeof texto === 'number') return Number.isFinite(texto) && texto > 0 ? texto : 0;
    let s = String(texto == null ? '' : texto).replace(/[^\d,.\-]/g, '');
    if (s.includes('-')) return 0;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if ((s.match(/\./g) || []).length > 1 || /^\d+\.\d{3}$/.test(s)) s = s.replace(/\./g, '');
    const n = parseFloat(s);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  // Percentual: ponto e vírgula são sempre decimal ("8.333" = 8,333%, nunca milhar).
  function lerPercentual(texto) {
    const s = String(texto == null ? '' : texto).replace(',', '.').replace(/[^\d.]/g, '');
    const n = parseFloat(s);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  const fmt =(n, casas) => Number(n || 0).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
  const moeda = n => 'R$ ' + fmt(n, 2);
  const porcento = n => (n == null ? '—' : fmt(n, 1) + '%');

  const num = v => Number(v) || 0;
  const encargosPct = c => num(c.fgts_pct) + num(c.ferias_pct) + num(c.decimo_pct) + num(c.fgts_prov_pct) + num(c.inss_pct);
  const temSalario = p => num(p.salario) > 0;
  const temDiaria = p => num(p.diaria) > 0;

  const comEncargos = (base, c) => base * (1 + encargosPct(c) / 100) + num(c.vt_mensal) + num(c.refeicao_mensal);

  // Custo de uma pessoa no mês. Sem salário: dias no mês × diária (registrado leva encargos e VT/refeição cheios).
  function custoMensal(p, c, dias) {
    if (temSalario(p)) return p.registrado ? comEncargos(num(p.salario), c) : num(p.salario);
    const d = num(dias);
    if (d <= 0 || !temDiaria(p)) return 0;
    const base = d * num(p.diaria);
    return p.registrado ? comEncargos(base, c) : base;
  }

  // Evento: só diária, sem encargos (inclusive de registrado).
  function custoEvento(p, qtd) {
    if (!temDiaria(p)) return 0;
    return Math.max(1, Math.floor(num(qtd))) * num(p.diaria);
  }

  function avaliar(custo, valor, metaPct) {
    const v = num(valor);
    if (v <= 0) return { custo, pct: null, dentro: null, folga: null, acimaPontos: null };
    const pct = custo / v * 100;
    const meta = num(metaPct);
    return { custo, pct, dentro: pct <= meta, folga: meta / 100 * v - custo, acimaPontos: pct > meta ? pct - meta : 0 };
  }

  function calcularEvento({ linhas, valor, config }) {
    const ls = linhas.map(l => ({ id: l.pessoa.id, custo: custoEvento(l.pessoa, l.qtd) }));
    const total = ls.reduce((a, l) => a + l.custo, 0);
    return { linhas: ls, resultado: avaliar(total, valor, config.meta_pct) };
  }

  function calcularMes({ linhas, simulacoes, faturamento, config }) {
    const ls = linhas.map(l => ({ id: l.pessoa.id, custo: custoMensal(l.pessoa, config, l.dias) }));
    const total = ls.reduce((a, l) => a + l.custo, 0);
    const validas = (simulacoes || []).filter(s => num(s.salario) > 0);
    const custoSimulacoes = validas.reduce((a, s) => a + custoMensal({ registrado: !!s.registrado, salario: s.salario }, config, 0), 0);
    return {
      linhas: ls,
      custoSimulacoes,
      sem: avaliar(total, faturamento, config.meta_pct),
      com: validas.length ? avaliar(total + custoSimulacoes, faturamento, config.meta_pct) : null,
    };
  }

  // Marcações lembradas no navegador: descarta quem foi excluído ou inativado.
  function limparMarcacoes(salvo, pessoas) {
    const ativos = new Set(pessoas.filter(p => p.ativo !== false).map(p => p.id));
    const r = {};
    for (const [id, v] of Object.entries(salvo || {})) if (ativos.has(id)) r[id] = v;
    return r;
  }

  // Simulação salva: cada item guarda nome e diária do dia em que foi salvo.
  // Quem já estava na simulação mantém nome/diária salvos (com a qtd nova); quem foi marcado agora usa a diária atual.
  function montarItens(marcadas, pessoas, itensSalvos) {
    const salvos = new Map((itensSalvos || []).map(i => [i.pessoa_id, i]));
    const atuais = new Map(pessoas.map(p => [p.id, p]));
    const itens = [];
    for (const [id, q] of Object.entries(marcadas || {})) {
      const qtd = Math.max(1, Math.floor(num(q)) || 1);
      const s = salvos.get(id);
      if (s) { itens.push({ pessoa_id: id, nome: s.nome, diaria: num(s.diaria), qtd }); continue; }
      const p = atuais.get(id);
      if (p && temDiaria(p)) itens.push({ pessoa_id: id, nome: p.nome, diaria: num(p.diaria), qtd });
    }
    return itens.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }
  const pessoaDoItem = i => ({ id: i.pessoa_id, nome: i.nome, registrado: false, salario: null, diaria: num(i.diaria), ativo: true });
  const totalItens = itens => (itens || []).reduce((a, i) => a + custoEvento(pessoaDoItem(i), i.qtd), 0);
  // Data mais recente primeiro; sem data no fim, por nome.
  function ordenarEventos(evs) {
    return [...evs].sort((a, b) => {
      if (a.data && b.data) return a.data < b.data ? 1 : a.data > b.data ? -1 : a.nome.localeCompare(b.nome, 'pt-BR');
      if (a.data) return -1;
      if (b.data) return 1;
      return a.nome.localeCompare(b.nome, 'pt-BR');
    });
  }

  const api = { montarItens, pessoaDoItem, totalItens, ordenarEventos, CONFIG_PADRAO, lerNumero, lerPercentual,moeda, porcento, encargosPct, temSalario, temDiaria, custoMensal, custoEvento, avaliar, calcularEvento, calcularMes, limparMarcacoes };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.Regras = api;
})();
