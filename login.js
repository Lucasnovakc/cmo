// Tela de login (e-mail e senha do restaurante). Em cada computador só precisa entrar uma vez.
(function () {
  function abrir(tela) {
    tela.innerHTML = `<div class="tela-login">
      <form id="form-login" class="login" autocomplete="on">
        <h2>Entrar</h2>
        <p>Digite a senha da calculadora de CMO.</p>
        <input type="text" name="username" value="cmo" autocomplete="username" hidden>
        <label class="campo"><span>Senha</span><input id="login-senha" type="password" autocomplete="current-password"></label>
        <p id="login-erro" class="login-erro" role="alert"></p>
        <button type="submit" id="login-entrar" class="btn primario">Entrar</button>
      </form>
    </div>`;
    document.getElementById('login-senha').focus();
  }

  async function entrar() {
    const senha = document.getElementById('login-senha').value;
    const erro = document.getElementById('login-erro');
    const botao = document.getElementById('login-entrar');
    if (!senha) { erro.textContent = 'Digite a senha.'; return; }
    botao.disabled = true;
    botao.textContent = 'Entrando…';
    erro.textContent = '';
    const r = await Nuvem.entrar(senha);
    if (!r.ok) {
      erro.textContent = r.erro;
      botao.disabled = false;
      botao.textContent = 'Entrar';
      return;
    }
    await App.aposLogin();
    // Login aceito mas os dados não abriram: não deixa o botão preso em "Entrando…".
    if (App.telaAtual() === 'login' && document.getElementById('login-entrar') === botao) {
      botao.disabled = false;
      botao.textContent = 'Entrar';
      if (!erro.textContent) erro.textContent = 'Entrou, mas o servidor recusou abrir os dados. Tente de novo em instantes.';
    }
  }

  document.addEventListener('submit', e => {
    if (e.target.id === 'form-login') entrar().catch(App.erro);
  });

  App.registrarTela('login', async tela => abrir(tela));
})();
