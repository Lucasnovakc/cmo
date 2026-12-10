// Tela Pessoas: cadastro de quem pode trabalhar (fixos e freelancers), registrado ou sem registro.
(function () {
  const R = window.Regras;
  const { esc } = App;
  const campoNum = n => (typeof n === 'string' ? n : n == null || n === 0 ? '' : Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 }));

  function linha(p, c) {
    const custo = R.temSalario(p) ? R.moeda(R.custoMensal(p, c, 0)) : '—';
    const aviso = !R.temSalario(p) && !R.temDiaria(p) ? `<div class="aviso-linha">sem salário nem diária — não entra nas contas</div>` : '';
    return `<tr data-id="${esc(p.id)}" class="${p.ativo ? '' : 'desligada'}">
      <td><b>${esc(p.nome)}</b>${p.funcao ? `<div class="sub">${esc(p.funcao)}</div>` : ''}${aviso}</td>
      <td>${p.registrado ? '<span class="etiqueta reg">Registrado</span>' : '<span class="etiqueta">Sem registro</span>'}</td>
      <td class="num">${R.temSalario(p) ? R.moeda(p.salario) : '—'}</td>
      <td class="num">${R.temDiaria(p) ? R.moeda(p.diaria) : '—'}</td>
      <td class="num custo">${custo}</td>
      <td>${p.ativo ? 'Ativo' : 'Inativo'}</td>
      <td class="num"><button class="btn mini" data-acao="editar" data-id="${esc(p.id)}">Editar</button>
        <button class="btn mini perigo" data-acao="excluir" data-id="${esc(p.id)}">Excluir</button></td>
    </tr>`;
  }

  function desenhar(tela) {
    const { pessoas, config } = App.estado;
    tela.innerHTML = `<section data-tela="pessoas">
      <div class="tela-cabeca">
        <div><h1>Pessoas</h1><p>Quem pode trabalhar com você. O custo mensal já inclui os encargos de quem é registrado.</p></div>
        <button class="btn primario" data-acao="nova-pessoa">+ Adicionar pessoa</button>
      </div>
      <div class="cartao">${pessoas.length ? `<table class="tabela">
        <thead><tr><th>Nome</th><th>Tipo</th><th class="num">Salário</th><th class="num">Diária</th><th class="num">Custo mensal</th><th>Situação</th><th></th></tr></thead>
        <tbody>${pessoas.map(p => linha(p, config)).join('')}</tbody></table>`
        : `<p class="sub">Ninguém cadastrado ainda. Clique em "Adicionar pessoa".</p>`}</div>
    </section>`;
  }

  function abrirFormulario(p) {
    const f = document.getElementById('formulario');
    const novo = !p || !!p.novo;
    p = p || { id: App.novoId(), nome: '', funcao: '', registrado: false, salario: null, diaria: null, ativo: true };
    f.innerHTML = `<form class="form" data-id="${esc(p.id)}" data-novo="${novo ? '1' : ''}">
      <h2>${novo ? 'Adicionar pessoa' : 'Editar pessoa'}</h2>
      <label class="campo"><span>Nome</span><input id="p-nome" value="${esc(p.nome)}"></label>
      <label class="campo"><span>Função (opcional)</span><input id="p-funcao" value="${esc(p.funcao || '')}" placeholder="Garçom, cozinha, bar…"></label>
      <label class="check"><input type="checkbox" id="p-registrado" ${p.registrado ? 'checked' : ''}> Registrado (carteira assinada)</label>
      <div class="duas">
        <label class="campo"><span>Salário mensal (R$)</span><input id="p-salario" inputmode="decimal" value="${campoNum(p.salario)}"><small>Para a conta do mês. Vazio se não for fixo.</small></label>
        <label class="campo"><span>Diária (R$)</span><input id="p-diaria" inputmode="decimal" value="${campoNum(p.diaria)}"><small>Para eventos.</small></label>
      </div>
      <label class="check"><input type="checkbox" id="p-ativo" ${p.ativo ? 'checked' : ''}> Ativo (aparece em Evento e Mês)</label>
      <p id="p-erro" class="form-erro" role="alert"></p>
      <div class="dialogo-botoes">
        <button type="button" class="btn" data-acao="cancelar">Cancelar</button>
        <button type="button" class="btn primario" data-acao="salvar-pessoa">Salvar</button>
      </div>
    </form>`;
    f.showModal();
    document.getElementById('p-nome').focus();
  }

  async function salvar(botao) {
    const form = botao.closest('form');
    const erro = document.getElementById('p-erro');
    const p = {
      id: form.dataset.id,
      nome: document.getElementById('p-nome').value.trim(),
      funcao: document.getElementById('p-funcao').value.trim(),
      registrado: document.getElementById('p-registrado').checked,
      salario: R.lerNumero(document.getElementById('p-salario').value),
      diaria: R.lerNumero(document.getElementById('p-diaria').value),
      ativo: document.getElementById('p-ativo').checked,
    };
    if (!p.nome) { erro.textContent = 'Preencha o nome.'; return; }
    botao.disabled = true;
    erro.textContent = '';
    try {
      await Nuvem.salvarPessoa(p);
      document.getElementById('formulario').close();
      await App.recarregar();
    } catch (err) {
      if (err.sessao) { // guarda o que foi digitado e reabre depois do login
        App.guardarParaDepois('pessoas', { ...p, salario: document.getElementById('p-salario').value, diaria: document.getElementById('p-diaria').value, novo: form.dataset.novo === '1' });
        document.getElementById('formulario').close();
        return;
      }
      erro.textContent = err.message;
    } finally { botao.disabled = false; }
  }

  async function excluir(id) {
    const p = App.estado.pessoas.find(x => x.id === id);
    if (!p) return;
    const r = await App.escolher(`Excluir ${p.nome}? Isso não pode ser desfeito.`, [['sim', 'Excluir', 'primario'], ['', 'Cancelar']]);
    if (r !== 'sim') return;
    await Nuvem.excluirPessoa(id);
    await App.recarregar();
  }

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-acao]');
    if (!b) return;
    const acao = b.dataset.acao;
    if (acao === 'nova-pessoa') abrirFormulario(null);
    else if (acao === 'editar') abrirFormulario(App.estado.pessoas.find(x => x.id === b.dataset.id));
    else if (acao === 'excluir') excluir(b.dataset.id).catch(App.erro);
    else if (acao === 'salvar-pessoa') salvar(b).catch(App.erro);
  });

  App.aoRetomar('pessoas', rascunho => abrirFormulario(rascunho));

  App.registrarTela('pessoas', async tela => desenhar(tela));
})();
