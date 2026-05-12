require('dotenv').config();

const { getDb } = require('../services/db');
const { normalizarDataParaISO } = require('../services/filtrosData');
const { limparCacheAnalises } = require('../services/cacheAnalises');

const TIPOS_AVALIADOS = [
  'atendimento',
  'compra_homecare',
  'servico_mao',
  'servico_pe',
  'servico_cabelo'
];

const TIPOS_IGNORADOS = ['venda_servico', 'venda_produto', 'venda_item'];
const LIMITE_PADRAO = '2026-05-09';

function lerArgs(argv) {
  const aplicar = argv.includes('--aplicar');
  const limiteArg = argv.find(arg => arg.startsWith('--limite='));
  const limite = limiteArg ? limiteArg.split('=')[1] : LIMITE_PADRAO;
  const limiteIso = normalizarDataParaISO(limite);
  if (!limiteIso) {
    throw new Error(`Limite inválido: ${limite}`);
  }
  return { aplicar, limite: limiteIso };
}

function trocarMesDia(dataIso) {
  const m = String(dataIso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;

  const ano = m[1];
  const mes = Number(m[2]);
  const dia = Number(m[3]);

  if (mes <= 5 || dia < 1 || dia > 12) return null;

  const corrigida = `${ano}-${String(dia).padStart(2, '0')}-${String(mes).padStart(2, '0')}`;
  return normalizarDataParaISO(corrigida);
}

function main() {
  const { aplicar, limite } = lerArgs(process.argv.slice(2));
  const db = getDb();

  const placeholders = TIPOS_AVALIADOS.map(() => '?').join(',');
  const candidatosBrutos = db.prepare(`
    SELECT id, tipo_evento, data_evento, data_evento_iso
    FROM eventos_cliente
    WHERE tipo_evento IN (${placeholders})
      AND data_evento_iso > ?
      AND CAST(substr(data_evento_iso, 6, 2) AS INTEGER) > 5
      AND CAST(substr(data_evento_iso, 9, 2) AS INTEGER) BETWEEN 1 AND 12
    ORDER BY data_evento_iso DESC, id
  `).all(...TIPOS_AVALIADOS, limite);

  const candidatos = candidatosBrutos
    .map(row => ({ ...row, data_corrigida: trocarMesDia(row.data_evento_iso) }))
    .filter(row => row.data_corrigida && row.data_corrigida <= limite);

  console.log(`[corrigir-datas] Limite confiável: ${limite}`);
  console.log(`[corrigir-datas] Tipos avaliados: ${TIPOS_AVALIADOS.join(', ')}`);
  console.log(`[corrigir-datas] Tipos ignorados: ${TIPOS_IGNORADOS.join(', ')}`);
  console.log(`[corrigir-datas] Candidatos encontrados: ${candidatos.length}`);

  if (candidatos.length > 0) {
    console.log('[corrigir-datas] Exemplos antes/depois:');
    candidatos.slice(0, 20).forEach(row => {
      console.log(`  #${row.id} ${row.tipo_evento}: ${row.data_evento_iso} -> ${row.data_corrigida}`);
    });
  }

  if (!aplicar) {
    console.log('[corrigir-datas] Modo prévia. Nenhuma alteração foi aplicada.');
    console.log('[corrigir-datas] Para aplicar: node scripts/corrigir-datas-invertidas.js --aplicar');
    return;
  }

  console.log('[corrigir-datas] Modo aplicar. Recomenda-se backup recente de database.sqlite antes desta etapa.');

  const atualizarIso = db.prepare('UPDATE eventos_cliente SET data_evento_iso = ? WHERE id = ?');
  const atualizarIsoEOriginal = db.prepare('UPDATE eventos_cliente SET data_evento_iso = ?, data_evento = ? WHERE id = ?');

  const aplicarCorrecoes = db.transaction((rows) => {
    let corrigidos = 0;
    let originalIsoAtualizado = 0;

    for (const row of rows) {
      if (row.data_evento === row.data_evento_iso) {
        atualizarIsoEOriginal.run(row.data_corrigida, row.data_corrigida, row.id);
        originalIsoAtualizado++;
      } else {
        atualizarIso.run(row.data_corrigida, row.id);
      }
      corrigidos++;
    }

    return { corrigidos, originalIsoAtualizado };
  });

  const resultado = aplicarCorrecoes(candidatos);
  limparCacheAnalises();

  console.log(`[corrigir-datas] Corrigidos: ${resultado.corrigidos}`);
  console.log(`[corrigir-datas] data_evento também atualizada em: ${resultado.originalIsoAtualizado}`);
}

try {
  main();
} catch (e) {
  console.error('[corrigir-datas] Erro fatal:', e.message);
  process.exit(1);
}
