// Resumo (selo da meta) e folha de impressão A4, usados por Evento e Mês.
(function () {
  const R = window.Regras;
  const { esc } = App;
  const metaTexto = m => String(Number(m) || 0).replace('.', ',') + '%';

  // "dentro da meta (30%) · folga R$ 1.940,00" ou "acima da meta em 16,0 pontos"; null quando não há valor.
  function textoSelo(res, meta) {
    if (res.pct == null) return null;
    if (res.dentro) return `dentro da meta (${metaTexto(meta)}) · folga ${R.moeda(res.folga)}`;
    return `acima da meta em ${(res.acimaPontos).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} pontos`;
  }
  function seloHtml(res, meta, id) {
    const t = textoSelo(res, meta);
    return t ? `<span ${id ? `id="${id}"` : ''} class="selo ${res.dentro ? 'dentro' : 'acima'}">${esc(t)}</span>` : '';
  }
  // Uma linha de texto com o resultado: "CMO: R$ X → Y% de R$ Z · selo".
  function linhaResultado(rotulo, res, valor, meta) {
    let t = `${rotulo}: ${R.moeda(res.custo)}`;
    if (res.pct != null) t += ` → ${R.porcento(res.pct)} de ${R.moeda(valor)} · ${textoSelo(res, meta)}`;
    return t;
  }

  // dados: { titulo, colunas: [..3], linhas: [[nome, detalhe, custo]], rodape: [texto, ...] }
  function mostrar({ titulo, colunas, linhas, rodape }) {
    const hoje = new Date().toLocaleDateString('pt-BR');
    document.getElementById('impressao').innerHTML = `
      <h1>${esc(titulo)}</h1>
      <p class="imp-sub">Barão · impresso em ${hoje}</p>
      <table><thead><tr>${colunas.map((c, i) => `<th class="${i === 2 ? 'num' : ''}">${esc(c)}</th>`).join('')}</tr></thead>
        <tbody>${linhas.map(l => `<tr>${l.map((c, i) => `<td class="${i === 2 ? 'num' : ''}">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>
      ${rodape.map(t => `<p class="imp-total">${esc(t)}</p>`).join('')}`;
    window.print();
  }

  window.Imprimir = { mostrar, textoSelo, seloHtml, linhaResultado, metaTexto };
})();
