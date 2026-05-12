const { getDb } = require('./db');

function normalizarFiltrosCache(filtros = {}) {
  return {
    dataInicio: filtros.dataInicio || null,
    dataFim: filtros.dataFim || null,
    modoTodosDados: Boolean(filtros.modoTodosDados),
    origemPadrao: filtros.origemPadrao || null
  };
}

function gerarChaveCache(escopo, filtros = {}) {
  const f = normalizarFiltrosCache(filtros);
  if (f.modoTodosDados) return `${escopo}:todos`;

  if (f.dataInicio && f.dataFim) {
    const periodo = f.origemPadrao === 'mes-atual' ? `mes-atual:${f.dataInicio}:${f.dataFim}` : `${f.dataInicio}:${f.dataFim}`;
    return `${escopo}:${periodo}`;
  }

  if (f.dataInicio || f.dataFim) {
    return `${escopo}:${f.dataInicio || 'inicio'}:${f.dataFim || 'hoje'}`;
  }

  return `${escopo}:todos`;
}

function getCacheAnalises(escopo, filtros = {}) {
  const db = getDb();
  const chave = gerarChaveCache(escopo, filtros);
  const row = db.prepare(`
    SELECT chave, escopo, filtros_json, dados_json, criado_em, atualizado_em
    FROM analises_cache
    WHERE chave = ? AND escopo = ?
  `).get(chave, escopo);

  if (!row || !row.dados_json) return null;

  try {
    return {
      ...row,
      dados: JSON.parse(row.dados_json)
    };
  } catch (e) {
    db.prepare('DELETE FROM analises_cache WHERE chave = ?').run(chave);
    return null;
  }
}

function setCacheAnalises(escopo, filtros = {}, dados) {
  const db = getDb();
  const chave = gerarChaveCache(escopo, filtros);
  const filtrosJson = JSON.stringify(normalizarFiltrosCache(filtros));
  const dadosJson = JSON.stringify(dados);

  db.prepare(`
    INSERT INTO analises_cache (chave, escopo, filtros_json, dados_json, criado_em, atualizado_em)
    VALUES (?, ?, ?, ?, datetime('now','localtime'), datetime('now','localtime'))
    ON CONFLICT(chave) DO UPDATE SET
      escopo = excluded.escopo,
      filtros_json = excluded.filtros_json,
      dados_json = excluded.dados_json,
      atualizado_em = excluded.atualizado_em
  `).run(chave, escopo, filtrosJson, dadosJson);

  return db.prepare('SELECT chave, atualizado_em FROM analises_cache WHERE chave = ?').get(chave);
}

function limparCacheAnalises() {
  return getDb().prepare('DELETE FROM analises_cache').run();
}

function limparCachePorEscopo(escopo) {
  return getDb().prepare('DELETE FROM analises_cache WHERE escopo = ?').run(escopo);
}

module.exports = {
  gerarChaveCache,
  getCacheAnalises,
  setCacheAnalises,
  limparCacheAnalises,
  limparCachePorEscopo
};
