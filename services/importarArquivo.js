'use strict';

const XLSX = require('xlsx');
const crypto = require('crypto');
const fs = require('fs');
const { getDb } = require('./db');
const { limparCacheAnalises } = require('./cacheAnalises');
const { detectarColunas } = require('./detectarColunas');
const { normalizarNome, normalizarCelular, normalizarEmail, gerarChaveCliente } = require('./normalizarCliente');
const { validarEstruturaRelatorio } = require('./validarRelatorio');
const { normalizarDataParaISO } = require('./filtrosData');

// ---------------------------------------------------------------------------
// Leitura e parsing
// ---------------------------------------------------------------------------

function hashArquivo(filePath) {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function lerArquivo(filePath) {
  const workbook = XLSX.readFile(filePath, { cellDates: true, dense: false });
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  return XLSX.utils.sheet_to_json(sheet, { defval: '' });
}

function normalizarDataExcel(val) {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  if (typeof val === 'string') {
    // dd/mm/yyyy brasileiro
    const br = val.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (br) return `${br[3]}-${br[2]}-${br[1]}`;
    const d = new Date(val);
    if (!isNaN(d)) return d.toISOString().slice(0, 10);
    return val.slice(0, 10);
  }
  if (typeof val === 'number') {
    const d = XLSX.SSF.parse_date_code(val);
    if (d) return `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`;
  }
  return null;
}

function parseBRL(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return isNaN(val) ? null : val;
  const str = String(val)
    .replace(/R\$\s*/gi, '')
    .replace(/\s/g, '')
    .replace(/\.(?=\d{3}[,.])/g, '')
    .replace(',', '.')
    .trim();
  const n = parseFloat(str);
  return isNaN(n) ? null : n;
}

function parseInteiro(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return isNaN(val) ? null : Math.round(val);
  const n = parseInt(String(val).replace(/[^\d]/g, ''), 10);
  return isNaN(n) ? null : n;
}

function parseQuantidade(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return isNaN(val) ? null : val;
  const n = parseFloat(String(val).replace(',', '.'));
  return isNaN(n) ? null : n;
}

// ---------------------------------------------------------------------------
// Clientes
// ---------------------------------------------------------------------------

function upsertCliente(db, dadosCliente) {
  const chaveResult = gerarChaveCliente(dadosCliente);
  if (!chaveResult) return null;

  const { chave, origem } = chaveResult;
  const nomeNorm = normalizarNome(dadosCliente.nome || '');
  const celularNorm = normalizarCelular(dadosCliente.celular || dadosCliente.telefone || '');
  const emailNorm = normalizarEmail(dadosCliente.email || '');

  const existente = db.prepare('SELECT id FROM clientes WHERE chave_cliente = ?').get(chave);

  if (existente) {
    db.prepare(`
      UPDATE clientes SET
        nome_normalizado = COALESCE(NULLIF(nome_normalizado,''), ?),
        celular = COALESCE(NULLIF(celular,''), ?),
        celular_normalizado = COALESCE(NULLIF(celular_normalizado,''), ?),
        email = COALESCE(NULLIF(email,''), ?),
        atualizado_em = datetime('now','localtime')
      WHERE id = ?
    `).run(nomeNorm, dadosCliente.celular || '', celularNorm, emailNorm, existente.id);
    return { id: existente.id, chave };
  }

  const res = db.prepare(`
    INSERT INTO clientes (nome_original, nome_normalizado, celular, celular_normalizado, email, chave_cliente, origem_chave)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    dadosCliente.nome || '',
    nomeNorm,
    dadosCliente.celular || dadosCliente.telefone || '',
    celularNorm,
    emailNorm,
    chave,
    origem
  );
  return { id: res.lastInsertRowid, chave };
}

// ---------------------------------------------------------------------------
// Mapeamento tipo → eventos
// ---------------------------------------------------------------------------

function tipoParaEvento(tipo) {
  const map = {
    mao: [{ tipo_evento: 'servico_mao', categoria: 'mao' }],
    pe: [{ tipo_evento: 'servico_pe', categoria: 'pe' }],
    mao_pe: [
      { tipo_evento: 'servico_mao', categoria: 'mao_pe' },
      { tipo_evento: 'servico_pe', categoria: 'mao_pe' }
    ],
    cabelo: [{ tipo_evento: 'servico_cabelo', categoria: 'cabelo' }],
    homecare: [{ tipo_evento: 'compra_homecare', categoria: 'homecare' }],
    produtos: [{ tipo_evento: 'compra_produto', categoria: 'produto' }],
    clientes_atendidos: [{ tipo_evento: 'atendimento', categoria: 'atendimento' }],
    faturamento_clientes: [],
    outros: [{ tipo_evento: 'outro', categoria: 'outro' }]
  };
  return map[tipo] || [{ tipo_evento: 'outro', categoria: tipo }];
}

function isHomecare(nomeItem) {
  if (!nomeItem) return false;
  const upper = String(nomeItem).toUpperCase();
  return upper.includes('HOME CARE') || upper.includes('HOMECARE') ||
    upper.includes('HOME-CARE') || upper.includes('TRATAMENTO') ||
    upper.includes('MASCARA') || upper.includes('MÁSCARA') ||
    upper.includes('SHAMPOO') || upper.includes('CONDICIONADOR') ||
    upper.includes('LEAVE-IN') || upper.includes('SERUM') || upper.includes('SÉRUM');
}

function isHomecare0180(nomeItem) {
  if (!nomeItem) return false;
  const upper = String(nomeItem).toUpperCase();
  return upper.includes('HOME CARE') || upper.includes('HOMECARE') || upper.includes('HOME-CARE');
}

function tipoItemParaEvento(tipoStr) {
  const norm = String(tipoStr || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
  if (norm.includes('servic') || norm.includes('service')) {
    return { tipo_evento: 'venda_servico', categoria: 'servico' };
  }
  if (norm.includes('produto') || norm.includes('product')) {
    return { tipo_evento: 'venda_produto', categoria: 'produto' };
  }
  return { tipo_evento: 'venda_item', categoria: 'item' };
}

// ---------------------------------------------------------------------------
// Event key — deduplicação por linha
// ---------------------------------------------------------------------------

function gerarEventKey({ tipo_evento, clienteId, data_evento, nome_item, profissional, quantidade, valor_total, dados_json }) {
  let dj = {};
  try { dj = JSON.parse(dados_json || '{}'); } catch (_e) {}

  const nomeNorm = normalizarNome(nome_item || '');
  const profNorm = normalizarNome(profissional || '');
  const numComanda = dj.numero_comanda ? String(dj.numero_comanda).trim() : '';
  const origem = dj.origem || '';
  const valorNorm = valor_total != null ? String(Math.round(Number(valor_total) * 100)) : '';
  const qtdNorm = quantidade != null ? String(Math.round(Number(quantidade) * 1000)) : '';

  const base = [
    tipo_evento || '',
    String(clienteId),
    data_evento || '',
    numComanda,
    nomeNorm,
    profNorm,
    valorNorm,
    qtdNorm,
    origem
  ].join('|');

  return crypto.createHash('sha256').update(base).digest('hex');
}

// ---------------------------------------------------------------------------
// Insert seguro com deduplicação via INSERT OR IGNORE
// ---------------------------------------------------------------------------

function inserirEvento(stmt, params) {
  // Gera event_key antes de inserir
  const eventKey = gerarEventKey({
    tipo_evento: params.tipo_evento,
    clienteId: params.clienteId,
    data_evento: params.data_evento,
    nome_item: params.nome_item,
    profissional: params.profissional,
    quantidade: params.quantidade,
    valor_total: params.valor_total,
    dados_json: params.dados_json
  });

  const result = stmt.run(
    params.clienteId,
    params.batchId,
    params.tipo_evento,
    params.categoria,
    params.data_evento || null,
    normalizarDataParaISO(params.data_evento),
    params.nome_item || null,
    params.profissional || null,
    params.quantidade || null,
    params.valor_total || null,
    params.dados_json || null,
    eventKey
  );

  return result.changes > 0;
}

// ---------------------------------------------------------------------------
// Importação principal
// ---------------------------------------------------------------------------

async function importarArquivo({ filePath, nomeOriginal, nomeSalvo, tipoRelatorio, periodoInicio, periodoFim, observacao, onProgress }) {
  const db = getDb();

  // 1. Hash do arquivo — verificar duplicidade exata
  const hash = hashArquivo(filePath);
  const hashExistente = db.prepare(
    "SELECT id FROM import_batches WHERE hash_arquivo = ? AND status IN ('importado','parcial')"
  ).get(hash);
  if (hashExistente) {
    return {
      batchId: null,
      status: 'duplicado',
      linhasTotal: 0,
      linhasImportadas: 0,
      linhasDuplicadas: 0,
      linhasErro: 0,
      mensagem: `Este arquivo já foi importado anteriormente (batch #${hashExistente.id}). Nenhum dado foi duplicado.`,
      avisos: [],
      colunas: {}
    };
  }

  // 2. Ler arquivo
  const rows = lerArquivo(filePath);
  if (!rows || rows.length === 0) {
    throw new Error('Arquivo vazio ou sem dados válidos.');
  }

  const headers = Object.keys(rows[0]);
  const colunas = detectarColunas(headers);

  // 3. Validar estrutura
  const validacao = validarEstruturaRelatorio(tipoRelatorio, colunas);

  // Fingerprint do schema (hash dos headers ordenados)
  const fingerprintSchema = crypto.createHash('sha256')
    .update(headers.slice().sort().join('|').toLowerCase())
    .digest('hex');

  // 4. Criar batch (mesmo para rejeitados, para auditoria)
  const batchRes = db.prepare(`
    INSERT INTO import_batches
      (tipo_relatorio, nome_arquivo_original, nome_arquivo_salvo, hash_arquivo,
       linhas_total, periodo_inicio, periodo_fim, observacao,
       status, fingerprint_schema)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    tipoRelatorio, nomeOriginal, nomeSalvo, hash,
    rows.length, periodoInicio || null, periodoFim || null, observacao || null,
    validacao.valido ? 'importando' : 'rejeitado',
    fingerprintSchema
  );
  const batchId = batchRes.lastInsertRowid;

  // 5. Recusar se estrutura inválida
  if (!validacao.valido) {
    return {
      batchId,
      status: 'rejeitado',
      linhasTotal: rows.length,
      linhasImportadas: 0,
      linhasDuplicadas: 0,
      linhasErro: 0,
      mensagem: `Rejeitado: ${validacao.mensagem}`,
      avisos: [],
      colunas,
      validacao
    };
  }

  // 5b. Guarda extra para 0180: coluna Item e Tipo não podem ser a mesma
  if (tipoRelatorio === 'vendas_detalhadas' &&
      colunas.servico && colunas.tipo_item &&
      colunas.servico === colunas.tipo_item) {
    db.prepare(`UPDATE import_batches SET status = 'rejeitado' WHERE id = ?`).run(batchId);
    return {
      batchId,
      status: 'rejeitado',
      linhasTotal: rows.length,
      linhasImportadas: 0, linhasDuplicadas: 0, linhasErro: 0,
      mensagem: `Não foi possível importar o 0180: coluna Item e coluna Tipo foram detectadas como a mesma coluna ("${colunas.servico}"). Verifique o mapeamento do relatório 0180.`,
      avisos: [], colunas, validacao
    };
  }

  // 6. Verificar período repetido (aviso, não bloqueio)
  const avisos = [];
  if (validacao.nivel === 'aviso') {
    avisos.push(validacao.mensagem);
  }
  if (periodoInicio && periodoFim) {
    const periodoExist = db.prepare(
      "SELECT id FROM import_batches WHERE tipo_relatorio = ? AND periodo_inicio = ? AND periodo_fim = ? AND status IN ('importado','parcial') AND id != ?"
    ).get(tipoRelatorio, periodoInicio, periodoFim, batchId);
    if (periodoExist) {
      avisos.push(`Já existia uma importação para este tipo e período (batch #${periodoExist.id}). O sistema importará apenas linhas novas e ignorará duplicadas.`);
    }
  }

  // 7. Importar eventos
  const tiposEvento = tipoParaEvento(tipoRelatorio);

  let importadas = 0;
  let duplicadas = 0;
  let processadas = 0;
  let linhasErro = 0;
  let ultimoUpdate = 0;

  function emitirProgresso(force) {
    if (!onProgress) return;
    const agora = Date.now();
    if (!force && processadas % 1000 !== 0 && agora - ultimoUpdate <= 2000) return;
    ultimoUpdate = agora;
    onProgress({
      linhas_total: rows.length,
      linhas_processadas: processadas,
      linhas_importadas: importadas,
      linhas_duplicadas: duplicadas,
      linhas_erro: linhasErro,
      mensagem: `Processando ${processadas}/${rows.length}`
    });
  }

  const insertRaw = db.prepare('INSERT INTO raw_rows (batch_id, linha_numero, dados_json) VALUES (?, ?, ?)');
  const stmtEvento = db.prepare(`
    INSERT OR IGNORE INTO eventos_cliente
      (cliente_id, batch_id, tipo_evento, categoria, data_evento, data_evento_iso,
       nome_item, profissional, quantidade, valor_total, dados_json, event_key)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  function processarLinha(i) {
    const row = rows[i];
    insertRaw.run(batchId, i + 1, JSON.stringify(row));

    const nomeVal = colunas.nome ? row[colunas.nome] : '';
    if (!nomeVal || String(nomeVal).trim() === '') return;

    const dadosCliente = {
      nome: String(nomeVal).trim(),
      celular: colunas.celular ? String(row[colunas.celular] || '').trim() : '',
      telefone: colunas.celular ? String(row[colunas.celular] || '').trim() : '',
      email: colunas.email ? String(row[colunas.email] || '').trim() : ''
    };

    const clienteResult = upsertCliente(db, dadosCliente);
    if (!clienteResult) return;
    const clienteId = clienteResult.id;

    // Contagem de inserções nesta linha para determinar status da linha
    let inseridasNaLinha = 0;
    let dupNaLinha = 0;

    // ---------------------------------------------------------------
    // Relatório 0180 — Vendas Detalhadas
    // ---------------------------------------------------------------
    if (tipoRelatorio === 'vendas_detalhadas') {
      const item = colunas.servico ? String(row[colunas.servico] || '').trim() : '';
      if (!item) return;

      const profissional = colunas.profissional ? String(row[colunas.profissional] || '').trim() : '';
      const dataComanda = colunas.data ? normalizarDataExcel(row[colunas.data]) : null;
      const numeroComanda = colunas.numero_comanda ? String(row[colunas.numero_comanda] || '').trim() || null : null;
      const valorItem = colunas.valor ? parseBRL(row[colunas.valor]) : null;
      const quantidade = colunas.quantidade ? parseQuantidade(row[colunas.quantidade]) : null;
      const tipoStr = colunas.tipo_item ? String(row[colunas.tipo_item] || '').trim() : '';
      const { tipo_evento, categoria } = tipoItemParaEvento(tipoStr);

      const dadosJson = JSON.stringify({
        origem: 'relatorio_0180',
        coluna_item_detectada: colunas.servico || null,
        coluna_tipo_detectada: colunas.tipo_item || null,
        item,
        tipo: tipoStr,
        tipo_original: tipoStr,
        numero_comanda: numeroComanda,
        profissional,
        data_comanda: dataComanda,
        valor: valorItem,
        quantidade
      });

      const ok1 = inserirEvento(stmtEvento, { clienteId, batchId, tipo_evento, categoria, data_evento: dataComanda, nome_item: item, profissional: profissional || null, quantidade, valor_total: valorItem, dados_json: dadosJson });
      if (ok1) inseridasNaLinha++; else dupNaLinha++;

      if (isHomecare0180(item)) {
        const ok2 = inserirEvento(stmtEvento, { clienteId, batchId, tipo_evento: 'compra_homecare', categoria: 'homecare', data_evento: dataComanda, nome_item: item, profissional: profissional || null, quantidade, valor_total: valorItem, dados_json: dadosJson });
        if (ok2) inseridasNaLinha++; else dupNaLinha++;
      }

    // ---------------------------------------------------------------
    // Relatório 0083 — Faturamento por Cliente
    // ---------------------------------------------------------------
    } else if (tipoRelatorio === 'faturamento_clientes') {
      const faturamento = parseBRL(colunas.valor ? row[colunas.valor] : null);
      const numComandas = parseInteiro(colunas.numero_comandas ? row[colunas.numero_comandas] : null);
      const ticketMedio = parseBRL(colunas.ticket_medio ? row[colunas.ticket_medio] : null);

      const dadosJson = JSON.stringify({
        numero_comandas: numComandas,
        faturamento,
        ticket_medio: ticketMedio,
        origem: 'relatorio_0083'
      });

      const ok = inserirEvento(stmtEvento, {
        clienteId, batchId,
        tipo_evento: 'faturamento_cliente', categoria: 'financeiro_cliente',
        data_evento: periodoFim || null,
        nome_item: 'Relatório 0083 - Faturamento por Cliente',
        profissional: null,
        quantidade: numComandas,
        valor_total: faturamento,
        dados_json: dadosJson
      });
      if (ok) inseridasNaLinha++; else dupNaLinha++;

    // ---------------------------------------------------------------
    // Demais tipos
    // ---------------------------------------------------------------
    } else {
      const dataEvento = colunas.data ? normalizarDataExcel(row[colunas.data]) : null;
      const nomeItem = colunas.servico ? String(row[colunas.servico] || '').trim() : '';
      const profissional = colunas.profissional ? String(row[colunas.profissional] || '').trim() : '';
      const quantidade = colunas.quantidade ? parseFloat(row[colunas.quantidade]) || null : null;
      const valorTotal = colunas.valor ? parseBRL(row[colunas.valor]) : null;
      const dadosJsonBase = JSON.stringify(row);

      for (const { tipo_evento, categoria } of tiposEvento) {
        const ok = inserirEvento(stmtEvento, {
          clienteId, batchId, tipo_evento, categoria,
          data_evento: dataEvento,
          nome_item: nomeItem || null,
          profissional: profissional || null,
          quantidade,
          valor_total: valorTotal,
          dados_json: dadosJsonBase
        });
        if (ok) inseridasNaLinha++; else dupNaLinha++;
      }

      // Homecare extra para relatório de produtos
      if (tipoRelatorio === 'produtos' && isHomecare(nomeItem)) {
        const ok = inserirEvento(stmtEvento, {
          clienteId, batchId,
          tipo_evento: 'compra_homecare', categoria: 'homecare',
          data_evento: dataEvento,
          nome_item: nomeItem || null,
          profissional: profissional || null,
          quantidade,
          valor_total: valorTotal,
          dados_json: dadosJsonBase
        });
        if (ok) inseridasNaLinha++; else dupNaLinha++;
      }
    }

    // Contabilizar linha
    if (inseridasNaLinha > 0) {
      importadas++;
    } else if (dupNaLinha > 0) {
      duplicadas++;
    }
  }

  const processarChunk = db.transaction((inicio, fim) => {
    for (let i = inicio; i < fim; i++) {
      processarLinha(i);
      processadas = i + 1;
      emitirProgresso(false);
    }
  });

  const tamanhoChunk = 1000;
  emitirProgresso(true);
  for (let inicio = 0; inicio < rows.length; inicio += tamanhoChunk) {
    const fim = Math.min(inicio + tamanhoChunk, rows.length);
    processarChunk(inicio, fim);
    emitirProgresso(true);
  }

  // Determinar status final
  let statusFinal;
  if (importadas > 0 && duplicadas > 0) {
    statusFinal = 'parcial';
  } else if (importadas === 0 && duplicadas > 0) {
    statusFinal = 'duplicado';
  } else {
    statusFinal = 'importado';
  }

  db.prepare(`
    UPDATE import_batches
    SET linhas_importadas = ?, linhas_duplicadas = ?, status = ?
    WHERE id = ?
  `).run(importadas, duplicadas, statusFinal, batchId);

  emitirProgresso(true);

  // Invalidar cache de análises
  limparCacheAnalises();

  // Ler status final do batch
  const batchFinal = db.prepare('SELECT status, linhas_importadas, linhas_duplicadas FROM import_batches WHERE id = ?').get(batchId);
  const batchStatusFinal = batchFinal.status;

  // Montar mensagem de retorno
  let mensagem;
  if (batchStatusFinal === 'duplicado') {
    mensagem = `Duplicado: todas as ${duplicadas} linha(s) já estavam no sistema. Nenhum dado novo importado.`;
  } else if (batchStatusFinal === 'parcial') {
    mensagem = `Parcial: ${importadas} linha(s) nova(s) importada(s) e ${duplicadas} duplicada(s) ignorada(s).`;
  } else {
    mensagem = `Importado: ${importadas} linha(s) importada(s) com sucesso.`;
  }

  return {
    batchId,
    status: batchStatusFinal,
    linhasTotal: rows.length,
    linhasProcessadas: processadas,
    linhasImportadas: importadas,
    linhasDuplicadas: duplicadas,
    linhasErro,
    mensagem,
    avisos,
    colunas,
    validacao
  };
}

module.exports = { importarArquivo };
