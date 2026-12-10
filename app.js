// Núcleo da calculadora de CMO: estado vindo da nuvem (pessoas + configuração), navegação e avisos.
(function () {
  const estado = { pessoas: [], config: null, salvos: { pastas: [], eventos: [] } };
  const telas = {};
  let telaAtual = null;

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const novoId = () => (crypto.randomUUID ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));

  // O que foi digitado em Evento/Mês fica no navegador (não é histórico, só para não perder ao trocar de aba).
  function lembrar(chave, valor) { try { localStorage.setItem('cmo:' + chave, JSON.stringify(valor)); } catch {} }
  function lembrado(chave) { try { return JSON.parse(localStorage.getItem('cmo:' + chave)); } catch { return null; } }

  function toast(msg, tipo) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.className = 'toast visivel' + (tipo ? ' ' + tipo : '');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => { el.className = 'toast'; }, 4000);
  }

  // Caixa de escolha com botões. opcoes: [[valor, rótulo, classe?], ...]; Esc ou valor '' devolve null.
  function escolher(msg, opcoes) {
    const d = document.getElementById('dialogo');
    d.innerHTML = `<p>${esc(msg)}</p><div class="dialogo-botoes">${opcoes.map(([v, r, c]) => `<button type="button" class="btn ${c || ''}" value="${esc(v)}">${esc(r)}</button>`).join('')}</div>`;
    return new Promise(ok => {
      d.onclick = e => { const b = e.target.closest('button'); if (b) { d.close(); ok(b.value || null); } };
      d.oncancel = () => ok(null);
      d.showModal();
    });
  }

  function erro(err) {
    console.error(err);
    if (err && err.sessao) return; // o login já foi mostrado
    toast('Algo deu errado: ' + ((err && err.message) || err), 'erro');
  }

  async function carregarTudo() {
    const [base, salvos] = await Promise.all([Nuvem.carregarBase(), Nuvem.carregarSalvos()]);
    estado.pessoas = base.pessoas;
    estado.config = base.config;
    estado.salvos = salvos;
  }

  function registrarTela(nome, desenhar) { telas[nome] = desenhar; }
  async function ir(nome) {
    if (!telas[nome]) return;
    telaAtual = nome;
    document.body.classList.toggle('sem-login', nome === 'login');
    document.querySelectorAll('[data-nav]').forEach(b => b.classList.toggle('ativo', b.dataset.nav === nome));
    await telas[nome](document.getElementById('tela'));
  }
  const redesenhar = () => (telaAtual ? ir(telaAtual) : Promise.resolve());

  function mostrarFalha(err) {
    telaAtual = null;
    document.getElementById('tela').innerHTML = `<div class="vazio-grande"><p>${esc(err.message || err)}</p>
      <button class="btn primario" data-acao="tentar-de-novo">Tentar de novo</button></div>`;
  }

  // Relê pessoas e configuração e redesenha a tela atual.
  async function recarregar() {
    if (!telaAtual || telaAtual === 'login') return;
    try { await carregarTudo(); await redesenhar(); }
    catch (err) { erro(err); }
  }

  // Formulário que não salvou porque a sessão expirou: volta aberto e preenchido depois do login.
  const retomadas = {};
  function aoRetomar(tela, fn) { retomadas[tela] = fn; }
  function guardarParaDepois(tela, dados) { lembrar('retomar', { tela, dados }); }

  async function aposLogin() {
    try { await carregarTudo(); }
    catch (err) { if (!err.sessao) mostrarFalha(err); return; }
    const r = lembrado('retomar');
    if (r && r.tela && telas[r.tela] && retomadas[r.tela]) {
      lembrar('retomar', null);
      await ir(r.tela);
      retomadas[r.tela](r.dados);
      return;
    }
    await ir('evento');
  }

  async function iniciar() {
    if (!Nuvem.ativa) { mostrarFalha(new Error('Não foi possível carregar o app. Recarregue a página.')); return; }
    Nuvem.aoSairDaConta(() => { if (telaAtual !== 'login') ir('login').then(() => toast('Sua sessão expirou. Entre de novo.', 'erro')).catch(erro); });
    if (!(await Nuvem.sessao())) { await ir('login'); return; }
    await aposLogin();
  }

  async function sair() {
    const r = await escolher('Sair desta conta neste computador?', [['sim', 'Sair', 'primario'], ['', 'Cancelar']]);
    if (r !== 'sim') return;
    await Nuvem.sair();
    await ir('login');
  }

  document.addEventListener('click', e => {
    const nav = e.target.closest('[data-nav]');
    if (nav) { ir(nav.dataset.nav).catch(erro); return; }
    if (e.target.closest('[data-sair]')) { sair().catch(erro); return; }
    if (e.target.closest('[data-acao=tentar-de-novo]')) { aposLogin().catch(erro); return; }
    if (e.target.closest('#formulario [data-acao=cancelar]')) document.getElementById('formulario').close();
  });
  document.addEventListener('submit', e => e.preventDefault());
  window.addEventListener('unhandledrejection', e => erro(e.reason));
  document.addEventListener('DOMContentLoaded', () => iniciar().catch(erro));
  // Permite instalar como app (PC e celular). No arquivo local (testes) não existe.
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

  window.App = {
    estado, esc, novoId, toast, escolher, erro, registrarTela, ir, redesenhar, recarregar, aposLogin, lembrar, lembrado, aoRetomar, guardarParaDepois,
    telaAtual: () => telaAtual,
  };
})();
