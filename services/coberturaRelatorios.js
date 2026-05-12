const { getDb } = require('./db');
const { listarRelatorios } = require('./relatorios');

const RELATORIOS = listarRelatorios().map(r => ({
  tipo: r.value,
  nome: r.label,
  eventos: r.eventos
}));

function placeholders(lista) {
  return lista.map(() => '?').join(',');
}

function obterCoberturaRelatorios() {
  const db = getDb();

  const batches = db.prepare(`
    SELECT
      tipo_relatorio,
      COUNT(*) AS arquivos,
      COALESCE(SUM(linhas_total), 0) AS linhas_total,
      COALESCE(SUM(linhas_importadas), 0) AS linhas_importadas,
      COALESCE(SUM(linhas_duplicadas), 0) AS linhas_duplicadas,
      MIN(criado_em) AS primeira_importacao,
      MAX(criado_em) AS ultima_importacao
    FROM import_batches
    WHERE COALESCE(status, 'importado') IN ('importado', 'parcial', 'duplicado')
    GROUP BY tipo_relatorio
  `).all();

  const batchesPorTipo = new Map(batches.map(row => [row.tipo_relatorio, row]));
  const tiposImportados = batches.map(row => row.tipo_relatorio).filter(Boolean);
  const tiposConhecidos = RELATORIOS.map(r => r.tipo);
  const tiposExtras = tiposImportados
    .filter(tipo => !tiposConhecidos.includes(tipo))
    .map(tipo => ({ tipo, nome: tipo, eventos: [tipo] }));

  return RELATORIOS.concat(tiposExtras)
    .map(rel => {
      const batch = batchesPorTipo.get(rel.tipo);
      if (!batch) return null;

      let datas = {
        primeira_data_evento: null,
        ultima_data_evento: null,
        eventos_sem_data: 0
      };

      if (rel.eventos && rel.eventos.length) {
        const ph = placeholders(rel.eventos);
        datas = db.prepare(`
          SELECT
            MIN(NULLIF(data_evento_iso, '')) AS primeira_data_evento,
            MAX(NULLIF(data_evento_iso, '')) AS ultima_data_evento,
            SUM(CASE WHEN data_evento_iso IS NULL OR data_evento_iso = '' THEN 1 ELSE 0 END) AS eventos_sem_data
          FROM eventos_cliente
          WHERE tipo_evento IN (${ph})
        `).get(...rel.eventos);
      }

      const temDatas = Boolean(datas.primeira_data_evento || datas.ultima_data_evento);
      const eventosSemData = datas.eventos_sem_data || 0;
      let statusResumo = 'Dados importados.';
      if (!temDatas) {
        statusResumo = 'Importado, mas sem data de evento confiável.';
      } else if (eventosSemData > 0) {
        statusResumo = `${eventosSemData} evento(s) sem data.`;
      }

      return {
        tipo_relatorio: rel.tipo,
        nome_amigavel: rel.nome,
        arquivos: batch.arquivos || 0,
        linhas_total: batch.linhas_total || 0,
        linhas_importadas: batch.linhas_importadas || 0,
        linhas_duplicadas: batch.linhas_duplicadas || 0,
        primeira_data_evento: datas.primeira_data_evento || null,
        ultima_data_evento: datas.ultima_data_evento || null,
        primeira_importacao: batch.primeira_importacao || null,
        ultima_importacao: batch.ultima_importacao || null,
        eventos_sem_data: eventosSemData,
        status_resumo: statusResumo
      };
    })
    .filter(Boolean)
    .sort((a, b) => String(a.nome_amigavel).localeCompare(String(b.nome_amigavel), 'pt-BR'));
}

module.exports = { obterCoberturaRelatorios };
