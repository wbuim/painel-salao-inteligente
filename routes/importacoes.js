const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const { getDb } = require('../services/db');
const { obterCoberturaRelatorios } = require('../services/coberturaRelatorios');
const { formatarDataBR } = require('../services/filtrosData');
const { listarRelatorios, labelRelatorio } = require('../services/relatorios');
const { limparCacheAnalises } = require('../services/cacheAnalises');
const { normalizarPaginacao, montarPaginacao, queryString } = require('../services/paginacao');

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, '..', 'uploads'));
  },
  filename: (req, file, cb) => {
    const ts = Date.now();
    const uid = Math.random().toString(16).slice(2, 8);
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${ts}_${uid}_${req.body.tipo_relatorio || 'outros'}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (['.xlsx', '.xls', '.csv'].includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Formato inválido. Use .xlsx, .xls ou .csv'));
    }
  }
});

function apagarArquivosRecebidos(files) {
  if (!files) return;
  files.forEach(f => { try { fs.unlinkSync(f.path); } catch (_e) {} });
}

// ── GET /importacoes ──────────────────────────────────────────────────────────
router.get('/', (req, res) => {
  const db = getDb();
  const batches = db.prepare('SELECT * FROM import_batches ORDER BY criado_em DESC LIMIT 100').all();
  const jobs = db.prepare('SELECT * FROM import_jobs ORDER BY criado_em DESC LIMIT 10').all();
  const coberturaRelatorios = obterCoberturaRelatorios();

  res.render('importacoes', {
    tipos: listarRelatorios(),
    batches,
    jobs,
    coberturaRelatorios,
    formatarDataBR,
    labelRelatorio,
    sucesso: req.flash('sucesso'),
    erro: req.flash('erro'),
    usuario: req.session.usuario
  });
});

router.get('/historico', (req, res) => {
  const db = getDb();
  const pag = normalizarPaginacao(req.query, { padrao: 50, maximo: 200 });
  const total = db.prepare('SELECT COUNT(*) AS total FROM import_batches').get().total || 0;
  const paginacao = montarPaginacao(total, pag.page, pag.limit);
  const offset = (paginacao.page - 1) * paginacao.limit;
  const batches = db.prepare(`
    SELECT * FROM import_batches
    ORDER BY criado_em DESC, id DESC
    LIMIT ? OFFSET ?
  `).all(paginacao.limit, offset);

  res.render('importacoes_historico', {
    batches,
    paginacao,
    queryBase: { limit: paginacao.limit },
    queryString,
    labelRelatorio,
    usuario: req.session.usuario
  });
});

// ── POST /importacoes/upload ──────────────────────────────────────────────────
router.post('/upload', (req, res, next) => {
  upload.array('arquivos', 1)(req, res, async (err) => {
    if (err) {
      apagarArquivosRecebidos(req.files);
      const mensagem = err.code === 'LIMIT_UNEXPECTED_FILE'
        ? 'Envie apenas 1 arquivo por vez.'
        : `Erro no upload: ${err.message}`;
      req.flash('erro', mensagem);
      return res.redirect('/importacoes');
    }

    if (!req.files || req.files.length === 0) {
      req.flash('erro', 'Selecione um arquivo para importar.');
      return res.redirect('/importacoes');
    }

    if (req.files.length > 1) {
      apagarArquivosRecebidos(req.files);
      req.flash('erro', 'Envie apenas 1 arquivo por vez.');
      return res.redirect('/importacoes');
    }

    const { tipo_relatorio, periodo_inicio, periodo_fim, observacao } = req.body;

    if (!tipo_relatorio) {
      apagarArquivosRecebidos(req.files);
      req.flash('erro', 'Selecione o tipo de relatório.');
      return res.redirect('/importacoes');
    }

    const db = getDb();
    const jobEmAndamento = db.prepare(`
      SELECT id FROM import_jobs
      WHERE status IN ('pendente', 'processando')
      ORDER BY id DESC
      LIMIT 1
    `).get();

    if (jobEmAndamento) {
      apagarArquivosRecebidos(req.files);
      req.flash('erro', 'Já existe uma importação em andamento. Aguarde finalizar antes de enviar outro arquivo.');
      return res.redirect('/importacoes');
    }

    // Criar job
    const jobInfo = db.prepare(`
      INSERT INTO import_jobs (status, tipo_relatorio, total_arquivos, periodo_inicio, periodo_fim, observacao)
      VALUES ('pendente', ?, ?, ?, ?, ?)
    `).run(tipo_relatorio, req.files.length, periodo_inicio || null, periodo_fim || null, observacao || null);

    const jobId = jobInfo.lastInsertRowid;

    // Registrar arquivos no job
    const insFile = db.prepare(`
      INSERT INTO import_job_files (job_id, nome_arquivo_original, nome_arquivo_salvo, caminho_arquivo, status)
      VALUES (?, ?, ?, ?, 'pendente')
    `);
    for (const file of req.files) {
      insFile.run(jobId, file.originalname, file.filename, file.path);
    }

    const worker = spawn(process.execPath, ['scripts/processar-import-job.js', String(jobId)], {
      cwd: path.join(__dirname, '..'),
      detached: true,
      stdio: 'ignore',
      env: process.env
    });

    worker.unref();

    res.redirect(`/importacoes/jobs/${jobId}`);
  });
});

// ── GET /importacoes/jobs/:id ─────────────────────────────────────────────────
router.get('/jobs/:id', (req, res) => {
  const db = getDb();
  const job = db.prepare('SELECT * FROM import_jobs WHERE id = ?').get(req.params.id);
  if (!job) {
    req.flash('erro', 'Job não encontrado.');
    return res.redirect('/importacoes');
  }
  const arquivos = db.prepare('SELECT * FROM import_job_files WHERE job_id = ? ORDER BY id').all(job.id);

  res.render('importacao_status', {
    job,
    arquivos,
    usuario: req.session.usuario
  });
});

// ── GET /importacoes/jobs/:id/status (JSON para polling) ─────────────────────
router.get('/jobs/:id/status', (req, res) => {
  const db = getDb();
  const job = db.prepare('SELECT * FROM import_jobs WHERE id = ?').get(req.params.id);
  if (!job) return res.status(404).json({ erro: 'Job não encontrado' });

  const arquivos = db.prepare('SELECT * FROM import_job_files WHERE job_id = ? ORDER BY id').all(job.id);
  if ((!job.linhas_processadas || job.linhas_processadas === 0) && arquivos.length > 0) {
    const totais = arquivos.reduce((acc, arq) => {
      acc.linhas_total += arq.linhas_total || 0;
      acc.linhas_processadas += arq.linhas_processadas || 0;
      acc.linhas_importadas += arq.linhas_importadas || 0;
      acc.linhas_duplicadas += arq.linhas_duplicadas || 0;
      acc.linhas_erro += arq.linhas_erro || 0;
      return acc;
    }, {
      linhas_total: 0,
      linhas_processadas: 0,
      linhas_importadas: 0,
      linhas_duplicadas: 0,
      linhas_erro: 0
    });

    if (totais.linhas_processadas > 0 || totais.linhas_total > 0) {
      Object.assign(job, totais);
      if (totais.linhas_total > 0 && job.status !== 'concluido' && job.status !== 'parcial' && job.status !== 'erro') {
        job.progresso_percentual = Math.min(99, Math.floor((totais.linhas_processadas / totais.linhas_total) * 100));
      }
    }
  }

  res.json({ job, arquivos });
});

// ── POST /importacoes/excluir/:id ─────────────────────────────────────────────
router.post('/excluir/:id', (req, res) => {
  try {
    const db = getDb();
    const batch = db.prepare('SELECT * FROM import_batches WHERE id = ?').get(req.params.id);
    if (!batch) {
      req.flash('erro', 'Importação não encontrada.');
      return res.redirect('/importacoes');
    }

    db.transaction(() => {
      db.prepare('DELETE FROM eventos_cliente WHERE batch_id = ?').run(batch.id);
      db.prepare('DELETE FROM raw_rows WHERE batch_id = ?').run(batch.id);
      db.prepare('DELETE FROM import_batches WHERE id = ?').run(batch.id);
      limparCacheAnalises();
    })();

    if (batch.nome_arquivo_salvo) {
      const filePath = path.join(__dirname, '..', 'uploads', batch.nome_arquivo_salvo);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }

    req.flash('sucesso', `Importação #${batch.id} removida com sucesso.`);
  } catch (e) {
    req.flash('erro', `Erro ao remover: ${e.message}`);
  }
  res.redirect('/importacoes');
});

module.exports = router;
