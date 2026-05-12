require('dotenv').config();

const { getDb, initDb } = require('../services/db');
const { normalizarDataParaISO } = require('../services/filtrosData');
const { limparCacheAnalises } = require('../services/cacheAnalises');

const CHUNK_SIZE = 5000;

function main() {
  console.log('[normalizar-datas] Antes de executar em produção, mantenha um backup atualizado de database.sqlite.');
  initDb();
  const db = getDb();

  const totalAnalisado = db.prepare(`
    SELECT COUNT(*) AS total
    FROM eventos_cliente
    WHERE data_evento IS NOT NULL
      AND data_evento != ''
      AND (data_evento_iso IS NULL OR data_evento_iso = '')
  `).get().total || 0;

  const totalSemData = db.prepare(`
    SELECT COUNT(*) AS total
    FROM eventos_cliente
    WHERE data_evento IS NULL OR data_evento = ''
  `).get().total || 0;

  const buscarChunk = db.prepare(`
    SELECT id, data_evento
    FROM eventos_cliente
    WHERE data_evento IS NOT NULL
      AND data_evento != ''
      AND (data_evento_iso IS NULL OR data_evento_iso = '')
      AND id > ?
    ORDER BY id
    LIMIT ?
  `);

  const atualizar = db.prepare(`
    UPDATE eventos_cliente
    SET data_evento_iso = ?
    WHERE id = ?
  `);

  const salvarChunk = db.transaction((rows) => {
    let convertidos = 0;
    let erros = 0;

    for (const row of rows) {
      const iso = normalizarDataParaISO(row.data_evento);
      if (!iso) {
        erros++;
        continue;
      }
      atualizar.run(iso, row.id);
      convertidos++;
    }

    return { convertidos, erros };
  });

  let totalConvertido = 0;
  let totalErro = 0;
  let ultimoId = 0;

  while (true) {
    const rows = buscarChunk.all(ultimoId, CHUNK_SIZE);
    if (rows.length === 0) break;

    const resultado = salvarChunk(rows);
    totalConvertido += resultado.convertidos;
    totalErro += resultado.erros;
    ultimoId = rows[rows.length - 1].id;

    console.log(`[normalizar-datas] Processados ${Math.min(totalConvertido + totalErro, totalAnalisado)}/${totalAnalisado}`);
  }

  limparCacheAnalises();

  console.log('[normalizar-datas] Resumo');
  console.log(`total analisado: ${totalAnalisado}`);
  console.log(`total convertido: ${totalConvertido}`);
  console.log(`total sem data: ${totalSemData}`);
  console.log(`total com erro: ${totalErro}`);
}

try {
  main();
} catch (e) {
  console.error('[normalizar-datas] Erro fatal:', e);
  process.exit(1);
}
