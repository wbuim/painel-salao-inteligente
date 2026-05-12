const express = require('express');
const router = express.Router();
const { getDb } = require('../services/db');
const { normalizarPaginacao, montarPaginacao, queryString } = require('../services/paginacao');

function montarBuscaClientes(busca) {
  if (!busca) return { where: '', params: [] };
  const termo = `%${busca.toLowerCase()}%`;
  const termoRaw = `%${busca}%`;

  return {
    where: `
      WHERE lower(COALESCE(nome_normalizado, '')) LIKE ?
         OR lower(COALESCE(nome_original, '')) LIKE ?
         OR COALESCE(celular, '') LIKE ?
         OR COALESCE(celular_normalizado, '') LIKE ?
         OR lower(COALESCE(email, '')) LIKE ?
    `,
    params: [termo, termo, termoRaw, termoRaw, termo]
  };
}

function carregarResumoEventos(db, ids) {
  if (!ids.length) return new Map();
  const ph = ids.map(() => '?').join(',');
  const rows = db.prepare(`
    SELECT
      cliente_id,
      MAX(COALESCE(data_evento_iso, data_evento)) AS ultima_data_evento,
      SUM(CASE WHEN tipo_evento = 'servico_mao' THEN 1 ELSE 0 END) AS fez_mao,
      SUM(CASE WHEN tipo_evento = 'servico_pe' THEN 1 ELSE 0 END) AS fez_pe,
      SUM(CASE WHEN tipo_evento = 'servico_cabelo' THEN 1 ELSE 0 END) AS fez_cabelo,
      SUM(CASE WHEN tipo_evento = 'compra_homecare' THEN 1 ELSE 0 END) AS qtd_compras_homecare,
      SUM(CASE WHEN tipo_evento IN ('servico_mao', 'servico_pe', 'servico_cabelo', 'venda_servico') THEN 1 ELSE 0 END) AS qtd_eventos_servico
    FROM eventos_cliente
    WHERE cliente_id IN (${ph})
    GROUP BY cliente_id
  `).all(...ids);

  return new Map(rows.map(row => [row.cliente_id, row]));
}

router.get('/', (req, res) => {
  try {
    const db = getDb();
    const totalBatches = db.prepare('SELECT COUNT(*) as total FROM import_batches').get();
    const busca = (req.query.busca || '').trim();
    const pageQuery = { ...req.query, page: req.query.page || req.query.pagina };
    const pag = normalizarPaginacao(pageQuery, { padrao: 50, maximo: 200 });

    if (totalBatches.total === 0) {
      return res.render('clientes', {
        clientes: [],
        semDados: true,
        busca,
        paginacao: montarPaginacao(0, 1, pag.limit),
        queryBase: {},
        usuario: req.session.usuario
      });
    }

    const filtro = montarBuscaClientes(busca);
    const total = db.prepare(`SELECT COUNT(*) AS total FROM clientes ${filtro.where}`).get(...filtro.params).total || 0;
    const paginacao = montarPaginacao(total, pag.page, pag.limit);
    const offset = (paginacao.page - 1) * paginacao.limit;

    const clientesBase = db.prepare(`
      SELECT id, nome_original, nome_normalizado, celular, celular_normalizado, email, origem_chave
      FROM clientes
      ${filtro.where}
      ORDER BY nome_normalizado COLLATE NOCASE ASC, id ASC
      LIMIT ? OFFSET ?
    `).all(...filtro.params, paginacao.limit, offset);

    const eventosPorCliente = carregarResumoEventos(db, clientesBase.map(c => c.id));
    const clientes = clientesBase.map(c => {
      const ev = eventosPorCliente.get(c.id) || {};
      const qtdHomecare = ev.qtd_compras_homecare || 0;
      return {
        id: c.id,
        nome: c.nome_normalizado || c.nome_original,
        celular: c.celular,
        email: c.email,
        origem_chave: c.origem_chave,
        fez_mao: (ev.fez_mao || 0) > 0,
        fez_pe: (ev.fez_pe || 0) > 0,
        fez_cabelo: (ev.fez_cabelo || 0) > 0,
        comprou_homecare: qtdHomecare > 0,
        qtd_compras_homecare: qtdHomecare,
        qtd_eventos_servico: ev.qtd_eventos_servico || 0,
        ultima_data_evento: ev.ultima_data_evento || null
      };
    });

    res.render('clientes', {
      clientes,
      semDados: false,
      busca,
      paginacao,
      queryBase: { busca, limit: paginacao.limit },
      queryString,
      usuario: req.session.usuario
    });
  } catch (err) {
    console.error('Erro em clientes:', err);
    res.render('erro', { mensagem: 'Erro ao carregar clientes.', detalhe: err.message });
  }
});

module.exports = router;
