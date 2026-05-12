const { getDb } = require('./db');
const { importarArquivo } = require('./importarArquivo');
const { limparCacheAnalises } = require('./cacheAnalises');

function atualizarJob(db, jobId, campos) {
  const sets = Object.keys(campos).map(k => `${k} = ?`).join(', ');
  const vals = [...Object.values(campos), jobId];
  db.prepare(`UPDATE import_jobs SET ${sets}, atualizado_em = datetime('now','localtime') WHERE id = ?`).run(...vals);
}

function atualizarJobFile(db, fileId, campos) {
  const sets = Object.keys(campos).map(k => `${k} = ?`).join(', ');
  const vals = [...Object.values(campos), fileId];
  db.prepare(`UPDATE import_job_files SET ${sets}, atualizado_em = datetime('now','localtime') WHERE id = ?`).run(...vals);
}

function percentualProcessamento(linhasProcessadas, linhasTotal) {
  if (!linhasTotal || linhasTotal <= 0) return 0;
  return Math.min(99, Math.floor((linhasProcessadas / linhasTotal) * 100));
}

async function processarJobImportacao(jobId) {
  const db = getDb();
  const job = db.prepare('SELECT * FROM import_jobs WHERE id = ?').get(jobId);
  if (!job) return;

  atualizarJob(db, jobId, {
    status: 'processando',
    iniciado_em: "datetime('now','localtime')"
  });
  // usar exec direto para DATETIME function
  db.prepare(`UPDATE import_jobs SET iniciado_em = datetime('now','localtime'), atualizado_em = datetime('now','localtime') WHERE id = ?`).run(jobId);

  const arquivos = db.prepare('SELECT * FROM import_job_files WHERE job_id = ? ORDER BY id').all(jobId);

  let linhasTotal = 0;
  let linhasImportadas = 0;
  let linhasDuplicadas = 0;
  let linhasErro = 0;
  let arquivosSucesso = 0;
  let arquivosErro = 0;

  for (let i = 0; i < arquivos.length; i++) {
    const arq = arquivos[i];

    db.prepare(`UPDATE import_job_files SET status = 'processando', iniciado_em = datetime('now','localtime'), atualizado_em = datetime('now','localtime') WHERE id = ?`).run(arq.id);
    db.prepare(`UPDATE import_jobs SET arquivo_atual = ?, arquivos_processados = ?, progresso_percentual = ?, atualizado_em = datetime('now','localtime') WHERE id = ?`)
      .run(arq.nome_arquivo_original, i, Math.round((i / arquivos.length) * 90), jobId);

    try {
      const resultado = await importarArquivo({
        filePath: arq.caminho_arquivo,
        nomeOriginal: arq.nome_arquivo_original,
        nomeSalvo: arq.nome_arquivo_salvo,
        tipoRelatorio: job.tipo_relatorio,
        periodoInicio: job.periodo_inicio || null,
        periodoFim: job.periodo_fim || null,
        observacao: job.observacao || null,
        onProgress: (progresso) => {
          const arquivoLinhasTotal = progresso.linhas_total || 0;
          const arquivoLinhasProcessadas = progresso.linhas_processadas || 0;
          const arquivoLinhasImportadas = progresso.linhas_importadas || 0;
          const arquivoLinhasDuplicadas = progresso.linhas_duplicadas || 0;
          const arquivoLinhasErro = progresso.linhas_erro || 0;

          const jobLinhasTotal = linhasTotal + arquivoLinhasTotal;
          const jobLinhasProcessadas = linhasTotal + arquivoLinhasProcessadas;
          const jobLinhasImportadas = linhasImportadas + arquivoLinhasImportadas;
          const jobLinhasDuplicadas = linhasDuplicadas + arquivoLinhasDuplicadas;
          const jobLinhasErro = linhasErro + arquivoLinhasErro;
          const progressoPercentual = percentualProcessamento(jobLinhasProcessadas, jobLinhasTotal);

          atualizarJobFile(db, arq.id, {
            linhas_total: arquivoLinhasTotal,
            linhas_processadas: arquivoLinhasProcessadas,
            linhas_importadas: arquivoLinhasImportadas,
            linhas_duplicadas: arquivoLinhasDuplicadas,
            linhas_erro: arquivoLinhasErro,
            mensagem: progresso.mensagem || ''
          });

          db.prepare(`
            UPDATE import_jobs SET
              linhas_total = ?,
              linhas_processadas = ?,
              linhas_importadas = ?,
              linhas_duplicadas = ?,
              linhas_erro = ?,
              progresso_percentual = ?,
              mensagem = ?,
              atualizado_em = datetime('now','localtime')
            WHERE id = ?
          `).run(
            jobLinhasTotal,
            jobLinhasProcessadas,
            jobLinhasImportadas,
            jobLinhasDuplicadas,
            jobLinhasErro,
            progressoPercentual,
            progresso.mensagem || '',
            jobId
          );
        }
      });

      atualizarJobFile(db, arq.id, {
        status: resultado.status,
        batch_id: resultado.batchId || null,
        mensagem: resultado.mensagem || '',
        linhas_total: resultado.linhasTotal || 0,
        linhas_processadas: resultado.linhasProcessadas || resultado.linhasTotal || 0,
        linhas_importadas: resultado.linhasImportadas || 0,
        linhas_duplicadas: resultado.linhasDuplicadas || 0,
        linhas_erro: resultado.linhasErro || 0
      });
      db.prepare(`UPDATE import_job_files SET finalizado_em = datetime('now','localtime'), atualizado_em = datetime('now','localtime') WHERE id = ?`).run(arq.id);

      linhasTotal += resultado.linhasTotal || 0;
      linhasImportadas += resultado.linhasImportadas || 0;
      linhasDuplicadas += resultado.linhasDuplicadas || 0;
      linhasErro += resultado.linhasErro || 0;

      if (resultado.status === 'rejeitado' || resultado.status === 'erro') {
        arquivosErro++;
      } else {
        arquivosSucesso++;
      }
    } catch (e) {
      atualizarJobFile(db, arq.id, {
        status: 'erro',
        mensagem: `Erro: ${e.message}`
      });
      db.prepare(`UPDATE import_job_files SET finalizado_em = datetime('now','localtime'), atualizado_em = datetime('now','localtime') WHERE id = ?`).run(arq.id);
      arquivosErro++;
    }
  }

  const linhasProcessadas = db.prepare(`
    SELECT COALESCE(SUM(linhas_processadas), 0) AS total
    FROM import_job_files
    WHERE job_id = ?
  `).get(jobId).total || linhasTotal;

  let statusFinal = 'concluido';
  if (arquivosErro > 0 && arquivosSucesso === 0) statusFinal = 'erro';
  else if (arquivosErro > 0) statusFinal = 'parcial';

  db.prepare(`
    UPDATE import_jobs SET
      status = ?, arquivo_atual = NULL, mensagem = ?,
      arquivos_processados = ?, arquivos_sucesso = ?, arquivos_erro = ?,
      linhas_total = ?, linhas_processadas = ?, linhas_importadas = ?, linhas_duplicadas = ?, linhas_erro = ?,
      progresso_percentual = 100,
      finalizado_em = datetime('now','localtime'),
      atualizado_em = datetime('now','localtime')
    WHERE id = ?
  `).run(
    statusFinal,
    `${arquivosErro === 0 ? 'Processamento concluído' : 'Concluído com erros'} — ${arquivos.length} arquivo(s)`,
    arquivos.length,
    arquivosSucesso,
    arquivosErro,
    linhasTotal,
    linhasProcessadas,
    linhasImportadas,
    linhasDuplicadas,
    linhasErro,
    jobId
  );

  if (arquivosSucesso > 0) {
    limparCacheAnalises();
  }
}

module.exports = { processarJobImportacao };
