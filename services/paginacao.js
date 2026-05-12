function normalizarPaginacao(query = {}, opcoes = {}) {
  const padrao = opcoes.padrao || 50;
  const maximo = opcoes.maximo || 200;
  const nomePagina = opcoes.nomePagina || 'page';
  const nomeLimite = opcoes.nomeLimite || 'limit';

  const page = Math.max(1, parseInt(query[nomePagina], 10) || 1);
  const limitSolicitado = parseInt(query[nomeLimite], 10) || padrao;
  const limit = Math.max(1, Math.min(maximo, limitSolicitado));
  const offset = (page - 1) * limit;

  return { page, limit, offset };
}

function montarPaginacao(total, page, limit) {
  const totalPaginas = Math.max(1, Math.ceil((total || 0) / limit));
  const paginaAtual = Math.min(Math.max(1, page), totalPaginas);

  return {
    page: paginaAtual,
    limit,
    total: total || 0,
    totalPaginas,
    temAnterior: paginaAtual > 1,
    temProxima: paginaAtual < totalPaginas
  };
}

function queryString(base = {}, sobrescrever = {}) {
  const params = new URLSearchParams();
  Object.entries({ ...base, ...sobrescrever }).forEach(([chave, valor]) => {
    if (valor !== undefined && valor !== null && valor !== '') params.set(chave, valor);
  });
  const str = params.toString();
  return str ? `?${str}` : '';
}

module.exports = { normalizarPaginacao, montarPaginacao, queryString };
