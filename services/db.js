const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = path.join(__dirname, '..', 'database.sqlite');

let db;

function getDb() {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
  }
  return db;
}

function initDb() {
  const database = getDb();

  database.exec(`
    CREATE TABLE IF NOT EXISTS import_batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tipo_relatorio TEXT NOT NULL,
      nome_arquivo_original TEXT,
      nome_arquivo_salvo TEXT,
      hash_arquivo TEXT,
      linhas_total INTEGER DEFAULT 0,
      linhas_importadas INTEGER DEFAULT 0,
      periodo_inicio TEXT,
      periodo_fim TEXT,
      observacao TEXT,
      criado_em DATETIME DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS raw_rows (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_id INTEGER NOT NULL,
      linha_numero INTEGER,
      dados_json TEXT,
      criado_em DATETIME DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (batch_id) REFERENCES import_batches(id)
    );

    CREATE TABLE IF NOT EXISTS clientes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome_original TEXT,
      nome_normalizado TEXT,
      celular TEXT,
      celular_normalizado TEXT,
      email TEXT,
      chave_cliente TEXT UNIQUE,
      origem_chave TEXT,
      criado_em DATETIME DEFAULT (datetime('now','localtime')),
      atualizado_em DATETIME DEFAULT (datetime('now','localtime'))
    );

    CREATE INDEX IF NOT EXISTS idx_clientes_chave ON clientes(chave_cliente);
    CREATE INDEX IF NOT EXISTS idx_clientes_nome ON clientes(nome_normalizado);
    CREATE INDEX IF NOT EXISTS idx_clientes_celular ON clientes(celular_normalizado);

    CREATE TABLE IF NOT EXISTS eventos_cliente (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cliente_id INTEGER NOT NULL,
      batch_id INTEGER NOT NULL,
      tipo_evento TEXT NOT NULL,
      categoria TEXT,
      data_evento TEXT,
      nome_item TEXT,
      profissional TEXT,
      quantidade REAL,
      valor_total REAL,
      dados_json TEXT,
      criado_em DATETIME DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (cliente_id) REFERENCES clientes(id),
      FOREIGN KEY (batch_id) REFERENCES import_batches(id)
    );

    CREATE INDEX IF NOT EXISTS idx_eventos_cliente ON eventos_cliente(cliente_id);
    CREATE INDEX IF NOT EXISTS idx_eventos_tipo ON eventos_cliente(tipo_evento);
    CREATE INDEX IF NOT EXISTS idx_eventos_batch ON eventos_cliente(batch_id);

    CREATE TABLE IF NOT EXISTS analises_cache (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chave TEXT UNIQUE NOT NULL,
      escopo TEXT NOT NULL,
      filtros_json TEXT,
      dados_json TEXT,
      criado_em TEXT DEFAULT CURRENT_TIMESTAMP,
      atualizado_em TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Migrations seguras: adicionar colunas se ainda não existirem
  migrarDb(database);

  return database;
}

function migrarDb(database) {
  const colsBatches = database.prepare('PRAGMA table_info(import_batches)').all().map(c => c.name);
  const colsEventos = database.prepare('PRAGMA table_info(eventos_cliente)').all().map(c => c.name);
  const colsCache = database.prepare('PRAGMA table_info(analises_cache)').all().map(c => c.name);

  const addBatch = (col, def) => {
    if (!colsBatches.includes(col)) {
      database.exec(`ALTER TABLE import_batches ADD COLUMN ${col} ${def}`);
    }
  };

  addBatch('status', "TEXT DEFAULT 'importado'");
  addBatch('linhas_duplicadas', 'INTEGER DEFAULT 0');
  addBatch('linhas_erro', 'INTEGER DEFAULT 0');
  addBatch('fingerprint_schema', 'TEXT');
  addBatch('fingerprint_conteudo', 'TEXT');

  const addCache = (col, def) => {
    if (!colsCache.includes(col)) {
      database.exec(`ALTER TABLE analises_cache ADD COLUMN ${col} ${def}`);
    }
  };

  addCache('escopo', "TEXT DEFAULT 'oportunidades'");
  addCache('filtros_json', 'TEXT');
  addCache('criado_em', 'TEXT');
  database.prepare("UPDATE analises_cache SET criado_em = COALESCE(criado_em, atualizado_em, datetime('now','localtime'))").run();

  database.exec(`
    CREATE INDEX IF NOT EXISTS idx_analises_cache_chave ON analises_cache(chave);
    CREATE INDEX IF NOT EXISTS idx_analises_cache_escopo ON analises_cache(escopo);
  `);

  if (!colsEventos.includes('event_key')) {
    database.exec('ALTER TABLE eventos_cliente ADD COLUMN event_key TEXT');
  }

  if (!colsEventos.includes('data_evento_iso')) {
    database.exec('ALTER TABLE eventos_cliente ADD COLUMN data_evento_iso TEXT');
  }

  // Índice único parcial para event_key (somente quando não-nulo)
  database.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_eventos_event_key
    ON eventos_cliente(event_key)
    WHERE event_key IS NOT NULL
  `);

  database.exec('CREATE INDEX IF NOT EXISTS idx_eventos_data_iso ON eventos_cliente(data_evento_iso)');

  const criarIndiceSeColunasExistem = (tabela, nomeIndice, colunas, unico = false) => {
    const existentes = database.prepare(`PRAGMA table_info(${tabela})`).all().map(c => c.name);
    if (colunas.every(col => existentes.includes(col))) {
      database.exec(`CREATE ${unico ? 'UNIQUE ' : ''}INDEX IF NOT EXISTS ${nomeIndice} ON ${tabela}(${colunas.join(', ')})`);
    }
  };

  criarIndiceSeColunasExistem('clientes', 'idx_clientes_nome_original', ['nome_original']);
  criarIndiceSeColunasExistem('clientes', 'idx_clientes_email', ['email']);
  criarIndiceSeColunasExistem('clientes', 'idx_clientes_criado_em', ['criado_em']);
  criarIndiceSeColunasExistem('eventos_cliente', 'idx_eventos_cliente_tipo', ['cliente_id', 'tipo_evento']);
  criarIndiceSeColunasExistem('eventos_cliente', 'idx_eventos_tipo_data', ['tipo_evento', 'data_evento_iso']);
  criarIndiceSeColunasExistem('eventos_cliente', 'idx_eventos_batch_tipo', ['batch_id', 'tipo_evento']);
  criarIndiceSeColunasExistem('import_batches', 'idx_import_batches_tipo', ['tipo_relatorio']);
  criarIndiceSeColunasExistem('import_batches', 'idx_import_batches_status', ['status']);
  criarIndiceSeColunasExistem('import_batches', 'idx_import_batches_criado_em', ['criado_em']);

  // Tabelas de jobs de importação em background
  database.exec(`
    CREATE TABLE IF NOT EXISTS import_jobs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      status TEXT NOT NULL DEFAULT 'pendente',
      tipo_relatorio TEXT NOT NULL,
      total_arquivos INTEGER DEFAULT 0,
      arquivos_processados INTEGER DEFAULT 0,
      arquivos_sucesso INTEGER DEFAULT 0,
      arquivos_erro INTEGER DEFAULT 0,
      arquivo_atual TEXT,
      mensagem TEXT,
      linhas_total INTEGER DEFAULT 0,
      linhas_processadas INTEGER DEFAULT 0,
      linhas_importadas INTEGER DEFAULT 0,
      linhas_duplicadas INTEGER DEFAULT 0,
      linhas_erro INTEGER DEFAULT 0,
      progresso_percentual INTEGER DEFAULT 0,
      periodo_inicio TEXT,
      periodo_fim TEXT,
      observacao TEXT,
      criado_em DATETIME DEFAULT (datetime('now','localtime')),
      iniciado_em DATETIME,
      finalizado_em DATETIME,
      atualizado_em DATETIME DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS import_job_files (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_id INTEGER NOT NULL,
      batch_id INTEGER,
      nome_arquivo_original TEXT,
      nome_arquivo_salvo TEXT,
      caminho_arquivo TEXT,
      status TEXT NOT NULL DEFAULT 'pendente',
      mensagem TEXT,
      linhas_total INTEGER DEFAULT 0,
      linhas_processadas INTEGER DEFAULT 0,
      linhas_importadas INTEGER DEFAULT 0,
      linhas_duplicadas INTEGER DEFAULT 0,
      linhas_erro INTEGER DEFAULT 0,
      iniciado_em DATETIME,
      finalizado_em DATETIME,
      criado_em DATETIME DEFAULT (datetime('now','localtime')),
      atualizado_em DATETIME DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (job_id) REFERENCES import_jobs(id),
      FOREIGN KEY (batch_id) REFERENCES import_batches(id)
    );

    CREATE INDEX IF NOT EXISTS idx_import_job_files_job_id ON import_job_files(job_id);
    CREATE INDEX IF NOT EXISTS idx_import_jobs_status ON import_jobs(status);
  `);

  database.exec(`
    CREATE INDEX IF NOT EXISTS idx_import_jobs_criado_em ON import_jobs(criado_em);
    CREATE INDEX IF NOT EXISTS idx_import_jobs_status_criado ON import_jobs(status, criado_em);
  `);

  // Recuperar jobs travados sem atualização recente.
  database.prepare(`
    UPDATE import_jobs SET status = 'erro', mensagem = 'Processo interrompido ou sem atualização por mais de 30 minutos.',
    finalizado_em = datetime('now','localtime'), atualizado_em = datetime('now','localtime')
    WHERE status IN ('processando', 'pendente')
      AND datetime(atualizado_em) < datetime('now','localtime','-30 minutes')
  `).run();

  database.prepare(`
    UPDATE import_job_files SET status = 'erro', mensagem = 'Processo interrompido ou sem atualização por mais de 30 minutos.',
    finalizado_em = datetime('now','localtime'), atualizado_em = datetime('now','localtime')
    WHERE status IN ('processando', 'pendente')
      AND datetime(atualizado_em) < datetime('now','localtime','-30 minutes')
  `).run();
}

module.exports = { getDb, initDb };
