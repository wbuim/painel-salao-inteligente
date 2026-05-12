require('dotenv').config();

const fs = require('fs');
const path = require('path');
const { processarJobImportacao } = require('../services/importJob');
const { getDb } = require('../services/db');

const LOG_PATH = path.join(__dirname, '..', 'logs', 'import-worker.log');

function log(message, error) {
  const timestamp = new Date().toISOString();
  const detail = error && error.stack ? `\n${error.stack}` : '';
  fs.mkdirSync(path.dirname(LOG_PATH), { recursive: true });
  fs.appendFileSync(LOG_PATH, `[${timestamp}] ${message}${detail}\n`);
}

async function marcarJobComErro(jobId, mensagem) {
  try {
    const db = getDb();
    db.prepare(`
      UPDATE import_jobs
      SET status = 'erro',
          mensagem = ?,
          finalizado_em = datetime('now','localtime'),
          atualizado_em = datetime('now','localtime')
      WHERE id = ?
    `).run(mensagem, jobId);
  } catch (e) {
    log(`Falha ao marcar job ${jobId} como erro: ${e.message}`, e);
  }
}

async function main() {
  const jobId = process.argv[2];

  if (!jobId) {
    log('Erro fatal: jobId não informado.');
    process.exit(1);
  }

  log(`Iniciando job ${jobId}.`);

  try {
    await processarJobImportacao(jobId);
    log(`Job ${jobId} processado com sucesso.`);
    log(`Finalizando job ${jobId}.`);
    process.exit(0);
  } catch (e) {
    log(`Erro fatal no job ${jobId}: ${e.message}`, e);
    await marcarJobComErro(jobId, `Erro fatal no worker: ${e.message}`);
    log(`Finalizando job ${jobId} com erro.`);
    process.exit(1);
  }
}

main();
