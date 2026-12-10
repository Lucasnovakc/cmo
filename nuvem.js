// Nuvem (Supabase): login e leitura/gravação das tabelas cmo_* direto no banco.
(function () {
  const PROJETO = { url: 'https://rvetsaajmegaxxiekiru.supabase.co', chave: 'sb_publishable_qba_ByIc1k4NYBQgYENbkA_AEVdeCHB' };
  // Usuário próprio do CMO (só o dono tem a senha); o banco só libera as tabelas cmo_* para ele.
  const EMAIL_CMO = 'cmo@barao.app';
  const conf = window.__NUVEM_TESTE || PROJETO; // os testes apontam para um Supabase falso
  const ativa = !!window.supabase;
  const cliente = ativa ? window.supabase.createClient(conf.url, conf.chave, { auth: { storageKey: 'cmo:sessao' } }) : null;
  const ouvintes = { saiu: [] };
  const SEM_INTERNET = 'Sem internet — não foi salvo.';
  const CAMPOS_PESSOA = 'id,nome,funcao,registrado,salario,diaria,ativo';
  const CAMPOS_CONFIG = ['fgts_pct', 'ferias_pct', 'decimo_pct', 'fgts_prov_pct', 'inss_pct', 'vt_mensal', 'refeicao_mensal', 'meta_pct'];

  const ehRede = err => navigator.onLine === false || /fetch|network/i.test(String((err && (err.message || err.details)) || err));

  // Vários pedidos podem voltar 401 juntos: avisa só uma vez por sessão.
  let saida = null;
  function avisarSaida() {
    if (!saida) saida = (async () => {
      try { await cliente.auth.signOut({ scope: 'local' }); } catch {}
      ouvintes.saiu.forEach(fn => fn());
    })();
    return saida;
  }

  // Relógio do banco do Supabase atrasado: o banco recusa o token novo ("JWT issued at future", PGRST303) por um tempo.
  const ehFuturo = e => !!e && e.code === 'PGRST303' && /future/i.test(e.message || '');
  const ESPERA_FUTURO = window.__ESPERA_FUTURO || [1000, 2000, 3000, 5000, 8000, 10000];
  async function exigir(pedido) {
    let r;
    for (let tentativa = 0; ; tentativa++) {
      try { r = await pedido; } catch (err) { throw new Error(ehRede(err) ? SEM_INTERNET : String((err && err.message) || err)); }
      if (!ehFuturo(r.error) || tentativa >= ESPERA_FUTURO.length) break;
      await new Promise(ok => setTimeout(ok, ESPERA_FUTURO[tentativa]));
    }
    if (!r.error) return r.data;
    if (ehFuturo(r.error)) throw new Error('O relógio do servidor do Supabase está errado e o banco recusou o login. Reinicie o projeto no painel do Supabase (Settings → General → Restart project) e tente de novo.');
    if (r.status === 401 || r.error.code === 'PGRST301' || r.error.code === 'PGRST303') {
      await avisarSaida();
      const e = new Error('Sua sessão expirou. Entre de novo.');
      e.sessao = true;
      throw e;
    }
    if (!r.status || ehRede(r.error)) throw new Error(SEM_INTERNET);
    const e = new Error(r.error.message);
    e.code = r.error.code;
    throw e;
  }

  let saindoPorVontade = false;
  if (cliente) cliente.auth.onAuthStateChange(ev => {
    if (ev === 'SIGNED_OUT' && !saindoPorVontade) setTimeout(() => avisarSaida(), 0);
  });

  // Só vale a sessão do usuário do CMO; um login antigo (ex.: o do restaurante) é descartado.
  async function sessao() {
    if (!ativa) return null;
    const { data } = await cliente.auth.getSession();
    const s = data.session;
    if (s && (!s.user || s.user.email !== EMAIL_CMO)) { await sair(); return null; }
    return s;
  }

  async function entrar(senha) {
    const { error } = await cliente.auth.signInWithPassword({ email: EMAIL_CMO, password: senha });
    if (!error) { saida = null; return { ok: true }; }
    if (error.status === 400) return { ok: false, erro: 'Senha incorreta.' };
    if (ehRede(error) || !error.status) return { ok: false, erro: 'Sem internet ou servidor fora do ar. Tente de novo.' };
    return { ok: false, erro: 'Não foi possível entrar: ' + error.message };
  }

  async function sair() {
    saindoPorVontade = true;
    try { await cliente.auth.signOut({ scope: 'local' }); }
    finally { saindoPorVontade = false; }
  }

  const numOuNull = v => (v == null || v === '' ? null : Number(v));
  const lerPessoa = p => ({ id: p.id, nome: p.nome, funcao: p.funcao || null, registrado: !!p.registrado,
    salario: numOuNull(p.salario), diaria: numOuNull(p.diaria), ativo: p.ativo !== false });

  async function carregarBase() {
    const [pessoas, config] = await Promise.all([
      exigir(cliente.from('cmo_pessoas').select(CAMPOS_PESSOA)),
      exigir(cliente.from('cmo_config').select(CAMPOS_CONFIG.join(',')).eq('id', 1)),
    ]);
    const c = { ...window.Regras.CONFIG_PADRAO };
    if (config[0]) for (const k of CAMPOS_CONFIG) if (config[0][k] != null) c[k] = Number(config[0][k]);
    return { pessoas: pessoas.map(lerPessoa).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')), config: c };
  }

  async function salvarPessoa(p) {
    const { id, nome, funcao, registrado, salario, diaria, ativo } = p;
    await exigir(cliente.from('cmo_pessoas').upsert({ id, nome, funcao: funcao || null, registrado: !!registrado,
      salario: salario > 0 ? salario : null, diaria: diaria > 0 ? diaria : null, ativo: ativo !== false }));
  }
  async function excluirPessoa(id) {
    await exigir(cliente.from('cmo_pessoas').delete().eq('id', id));
  }
  async function salvarConfig(c) {
    const linha = { id: 1 };
    for (const k of CAMPOS_CONFIG) linha[k] = Number(c[k]) || 0;
    await exigir(cliente.from('cmo_config').upsert(linha));
  }

  // ---- simulações de evento salvas em pastas ----
  const lerItem = i => ({ pessoa_id: i.pessoa_id, nome: i.nome, diaria: Number(i.diaria) || 0, qtd: Number(i.qtd) || 1 });
  async function carregarSalvos() {
    const [pastas, eventos] = await Promise.all([
      exigir(cliente.from('cmo_pastas').select('id,nome')),
      exigir(cliente.from('cmo_eventos').select('id,pasta_id,nome,data,valor,itens')),
    ]);
    return {
      pastas: pastas.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
      eventos: eventos.map(e => ({ id: e.id, pasta_id: e.pasta_id, nome: e.nome, data: e.data || null,
        valor: Number(e.valor) || 0, itens: Array.isArray(e.itens) ? e.itens.map(lerItem) : [] })),
    };
  }
  async function salvarPasta({ id, nome }) {
    await exigir(cliente.from('cmo_pastas').upsert({ id, nome }));
  }
  async function excluirPasta(id) {
    try { await exigir(cliente.from('cmo_pastas').delete().eq('id', id)); }
    catch (err) {
      if (err.code === '23503') { const e = new Error('A pasta tem simulações.'); e.temEventos = true; throw e; }
      throw err;
    }
  }
  async function salvarEvento({ id, pasta_id, nome, data, valor, itens }) {
    await exigir(cliente.from('cmo_eventos').upsert({ id, pasta_id, nome, data: data || null, valor: Number(valor) || 0,
      itens: (itens || []).map(lerItem), atualizado_em: new Date().toISOString() }));
  }
  // Grava por cima de uma simulação que já existe. Devolve false se ela não existe mais (excluída em outro aparelho).
  async function atualizarEvento({ id, nome, valor, itens }) {
    const linhas = await exigir(cliente.from('cmo_eventos').update({ nome, valor: Number(valor) || 0,
      itens: (itens || []).map(lerItem), atualizado_em: new Date().toISOString() }).eq('id', id).select('id'));
    return Array.isArray(linhas) && linhas.length > 0;
  }
  async function excluirEvento(id) {
    await exigir(cliente.from('cmo_eventos').delete().eq('id', id));
  }
  async function moverEventos(deId, paraId) {
    await exigir(cliente.from('cmo_eventos').update({ pasta_id: paraId }).eq('pasta_id', deId));
  }
  async function moverEvento(id, paraId) {
    await exigir(cliente.from('cmo_eventos').update({ pasta_id: paraId }).eq('id', id));
  }

  window.Nuvem = {
    carregarSalvos, salvarPasta, excluirPasta, salvarEvento, atualizarEvento, excluirEvento, moverEventos, moverEvento,
    ativa, sessao, entrar, sair, carregarBase, salvarPessoa, excluirPessoa, salvarConfig,
    _cliente: cliente, // só para os testes
    aoSairDaConta: fn => ouvintes.saiu.push(fn),
  };
})();
