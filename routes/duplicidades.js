const express = require('express');
const router = express.Router();
const { getDb } = require('../services/db');
const { normalizarPaginacao, montarPaginacao, queryString } = require('../services/paginacao');

function filtroBuscaDuplicidade(tipo, busca) {
  if (!busca) return { where: '', params: [] };
  const termo = `%${busca.toLowerCase()}%`;
  if (tipo === 'celular') {
    return {
      where: "AND (celular_normalizado LIKE ? OR lower(COALESCE(nome_normalizado, nome_original, '')) LIKE ?)",
      params: [`%${busca}%`, termo]
    };
  }
  return {
    where: 'AND lower(COALESCE(nome_normalizado, "")) LIKE ?',
    params: [termo]
  };
}

function consultarGrupos(db, tipo, busca, limit, offset) {
  const filtro = filtroBuscaDuplicidade(tipo, busca);
  const campo = tipo === 'celular' ? 'celular_normalizado' : 'nome_normalizado';
  const whereBase = tipo === 'celular'
    ? "celular_normalizado IS NOT NULL AND celular_normalizado != '' AND LENGTH(celular_normalizado) >= 8"
    : "nome_normalizado IS NOT NULL AND nome_normalizado != ''";

  const total = db.prepare(`
    SELECT COUNT(*) AS total FROM (
      SELECT ${campo}
      FROM clientes
      WHERE ${whereBase} ${filtro.where}
      GROUP BY ${campo}
      HAVING COUNT(*) > 1
    )
  `).get(...filtro.params).total || 0;

  const grupos = db.prepare(`
    SELECT ${campo}, COUNT(*) AS total, GROUP_CONCAT(id) AS ids
    FROM clientes
    WHERE ${whereBase} ${filtro.where}
    GROUP BY ${campo}
    HAVING COUNT(*) > 1
    ORDER BY total DESC, ${campo} ASC
    LIMIT ? OFFSET ?
  `).all(...filtro.params, limit, offset);

  return { total, grupos };
}

function enriquecerGrupos(db, grupos) {
  const ids = [...new Set(grupos.flatMap(g => String(g.ids || '').split(',').map(Number).filter(Boolean)))];
  if (!ids.length) return grupos.map(g => ({ ...g, clientes: [] }));

  const ph = ids.map(() => '?').join(',');
  const clientes = db.prepare(`
    SELECT id, nome_original, nome_normalizado, celular, email, origem_chave, criado_em
    FROM clientes
    WHERE id IN (${ph})
    ORDER BY nome_normalizado COLLATE NOCASE ASC, id ASC
  `).all(...ids);
  const porId = new Map(clientes.map(c => [c.id, c]));

  return grupos.map(g => ({
    ...g,
    clientes: String(g.ids || '').split(',').map(Number).map(id => porId.get(id)).filter(Boolean)
  }));
}

router.get('/', (req, res) => {
  try {
    const db = getDb();
    const totalClientes = db.prepare('SELECT COUNT(*) as total FROM clientes').get();
    const tipo = req.query.tipo === 'celular' ? 'celular' : 'nome';
    const busca = (req.query.busca || '').trim();
    const pag = normalizarPaginacao(req.query, { padrao: 50, maximo: 200 });

    if (totalClientes.total === 0) {
      return res.render('duplicidades', {
        grupos: [],
        tipo,
        busca,
        semDados: true,
        paginacao: montarPaginacao(0, 1, pag.limit),
        queryBase: {},
        queryString,
        usuario: req.session.usuario
      });
    }

    const consulta = consultarGrupos(db, tipo, busca, pag.limit, pag.offset);
    const paginacao = montarPaginacao(consulta.total, pag.page, pag.limit);
    const offset = (paginacao.page - 1) * paginacao.limit;
    const grupos = offset === pag.offset
      ? consulta.grupos
      : consultarGrupos(db, tipo, busca, paginacao.limit, offset).grupos;

    res.render('duplicidades', {
      grupos: enriquecerGrupos(db, grupos),
      tipo,
      busca,
      semDados: false,
      paginacao,
      queryBase: { tipo, busca, limit: paginacao.limit },
      queryString,
      usuario: req.session.usuario
    });
  } catch (err) {
    console.error('Erro em duplicidades:', err);
    res.render('erro', { mensagem: 'Erro ao carregar duplicidades.', detalhe: err.message });
  }
});

module.exports = router;
