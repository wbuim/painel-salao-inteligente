const express = require('express');
const router = express.Router();
const { gerarOportunidades } = require('../services/analisarOportunidades');
const { getDb } = require('../services/db');
const { getCacheAnalises, setCacheAnalises } = require('../services/cacheAnalises');
const { normalizarPaginacao, montarPaginacao, queryString } = require('../services/paginacao');

function obterAnaliseHomecare() {
  const filtrosCache = { modoTodosDados: true };
  const cache = getCacheAnalises('homecare', filtrosCache);
  if (cache) return cache.dados;

  const resultado = gerarOportunidades();
  setCacheAnalises('homecare', filtrosCache, resultado);
  return resultado;
}

function filtrarBusca(lista, busca) {
  if (!busca) return lista;
  const termo = busca.toLowerCase();
  return lista.filter(c =>
    (c.nome || '').toLowerCase().includes(termo) ||
    (c.celular || '').includes(busca) ||
    (c.email || '').toLowerCase().includes(termo) ||
    (c.nome_item || '').toLowerCase().includes(termo)
  );
}

function aplicarFiltroHomecare(flags, oportunidades, filtro) {
  if (filtro === 'nunca') return oportunidades.servico_sem_homecare || [];
  if (filtro === 'uma_vez') return flags.filter(c => c.qtd_compras_homecare === 1);
  if (filtro === 'mais_de_uma') return flags.filter(c => (c.qtd_compras_homecare || 0) > 1);
  return flags.filter(c => c.comprou_homecare);
}

router.get('/', (req, res) => {
  try {
    const db = getDb();
    const totalBatches = db.prepare('SELECT COUNT(*) as total FROM import_batches').get();
    const busca = (req.query.busca || '').trim();
    const filtro = ['compradores', 'nunca', 'uma_vez', 'mais_de_uma'].includes(req.query.filtro)
      ? req.query.filtro
      : 'compradores';
    const pag = normalizarPaginacao(req.query, { padrao: 50, maximo: 200 });

    if (totalBatches.total === 0) {
      return res.render('homecare', {
        stats: {},
        clientes: [],
        semDados: true,
        busca,
        filtro,
        paginacao: montarPaginacao(0, 1, pag.limit),
        queryBase: {},
        queryString,
        usuario: req.session.usuario
      });
    }

    const { oportunidades, flags } = obterAnaliseHomecare();
    const compradores = flags.filter(c => c.comprou_homecare);
    const naoCompraram = oportunidades.servico_sem_homecare || [];

    const stats = {
      total_compradores: compradores.length,
      total_nao_compraram: naoCompraram.length,
      media_compras: compradores.length
        ? (compradores.reduce((s, c) => s + c.qtd_compras_homecare, 0) / compradores.length).toFixed(1)
        : 0,
      recompra_potencial: oportunidades.homecare_1_compra ? oportunidades.homecare_1_compra.length : 0,
      cabelo_sem_hc: oportunidades.cabelo_sem_homecare ? oportunidades.cabelo_sem_homecare.length : 0
    };

    const listaBase = aplicarFiltroHomecare(flags, oportunidades, filtro)
      .sort((a, b) => (b.qtd_compras_homecare || 0) - (a.qtd_compras_homecare || 0));
    const listaFiltrada = filtrarBusca(listaBase, busca);
    const paginacao = montarPaginacao(listaFiltrada.length, pag.page, pag.limit);
    const inicio = (paginacao.page - 1) * paginacao.limit;
    const clientes = listaFiltrada.slice(inicio, inicio + paginacao.limit);

    res.render('homecare', {
      stats,
      clientes,
      semDados: false,
      busca,
      filtro,
      paginacao,
      queryBase: { busca, filtro, limit: paginacao.limit },
      queryString,
      usuario: req.session.usuario
    });
  } catch (err) {
    console.error('Erro em homecare:', err);
    res.render('erro', { mensagem: 'Erro ao carregar análise de Home Care.', detalhe: err.message });
  }
});

module.exports = router;
