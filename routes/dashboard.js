const express = require('express');
const router = express.Router();
const { gerarOportunidades } = require('../services/analisarOportunidades');
const { getDb } = require('../services/db');
const { normalizarFiltrosData, criarWhereData, formatarDataBR, criarQueryPeriodo } = require('../services/filtrosData');
const { getCacheAnalises, setCacheAnalises, limparCachePorEscopo } = require('../services/cacheAnalises');

function calcularMetricasAtendimentos(db, filtros = {}) {
  const whereData = criarWhereData('ec', filtros);
  const porCliente = db.prepare(`
    SELECT
      ec.cliente_id,
      c.celular_normalizado,
      SUM(COALESCE(ec.valor_total, 0)) AS total_consumido,
      SUM(COALESCE(ec.quantidade, 0)) AS total_visitas,
      MAX(COALESCE(ec.data_evento_iso, ec.data_evento)) AS ultima_visita
    FROM eventos_cliente ec
    JOIN clientes c ON c.id = ec.cliente_id
    WHERE ec.tipo_evento = 'atendimento'${whereData.clause}
    GROUP BY ec.cliente_id
  `).all(...whereData.params);

  if (!porCliente.length) return null;

  const total = porCliente.length;
  const somaConsumo = porCliente.reduce((s, c) => s + c.total_consumido, 0);
  const somaVisitas = porCliente.reduce((s, c) => s + c.total_visitas, 0);
  const mediaConsumo = somaConsumo / total;
  const mediaVisitas = somaVisitas / total;
  const ticketMedio = somaConsumo / total;
  const semCelular = porCliente.filter(c => !c.celular_normalizado || c.celular_normalizado.trim() === '').length;
  const altoValor = porCliente.filter(c => c.total_consumido > mediaConsumo).length;
  const frequentes = porCliente.filter(c => c.total_visitas >= 3).length;

  const hoje = new Date();
  const limite = new Date(hoje);
  limite.setDate(limite.getDate() - 60);
  const limiteStr = limite.toISOString().slice(0, 10);
  const visitaAntiga = porCliente.filter(c => c.ultima_visita && c.ultima_visita < limiteStr).length;

  const datas = porCliente.map(c => c.ultima_visita).filter(Boolean).sort();
  const visitaMaisAntiga = datas[0] || null;

  return {
    total_atendidos: total,
    soma_consumo: somaConsumo,
    media_visitas: mediaVisitas,
    ticket_medio: ticketMedio,
    sem_celular: semCelular,
    alto_valor: altoValor,
    frequentes,
    visita_antiga_60d: visitaAntiga,
    visita_mais_antiga: visitaMaisAntiga
  };
}

function calcularChartData0180(analises0180) {
  if (!analises0180) return null;
  const r = analises0180.resumo;
  const topS = analises0180.top_servicos_faturamento || [];
  const topP = analises0180.top_produtos_faturamento || [];
  const topProf = analises0180.top_profissionais_faturamento || [];

  return {
    servicosProdutos: {
      labels: ['Serviços', 'Produtos'],
      values: [Math.round(r.faturamento_servicos_0180 * 100) / 100, Math.round(r.faturamento_produtos_0180 * 100) / 100]
    },
    comandasTipo: {
      labels: ['Só serviço', 'Só produto', 'Serviço + produto'],
      values: [r.qtd_comandas_so_servico || 0, r.qtd_comandas_so_produto || 0, r.qtd_comandas_servico_e_produto || 0]
    },
    topServicos: {
      labels: topS.map(i => i.nome_item),
      values: topS.map(i => Math.round(i.faturamento_total * 100) / 100)
    },
    topProdutos: {
      labels: topP.map(i => i.nome_item),
      values: topP.map(i => Math.round(i.faturamento_total * 100) / 100)
    },
    topProfissionais: {
      labels: topProf.map(p => p.profissional),
      values: topProf.map(p => Math.round(p.faturamento_total * 100) / 100)
    }
  };
}

function calcularChartData(db, resumo, op, analises0180, filtros = {}) {
  const importacoesPorTipo = db.prepare(`
    SELECT tipo_relatorio, COUNT(*) as total
    FROM import_batches
    GROUP BY tipo_relatorio
    ORDER BY total DESC
  `).all();

  const whereData = criarWhereData('ec', filtros);
  const temFiltro = Boolean(filtros.dataInicio || filtros.dataFim);
  const totalClientesRow = temFiltro
    ? db.prepare(`SELECT COUNT(DISTINCT ec.cliente_id) as total FROM eventos_cliente ec WHERE 1=1${whereData.clause}`).get(...whereData.params)
    : db.prepare('SELECT COUNT(*) as total FROM clientes').get();
  const comCelularRow = temFiltro
    ? db.prepare(`
      SELECT COUNT(DISTINCT ec.cliente_id) as total
      FROM eventos_cliente ec
      JOIN clientes c ON c.id = ec.cliente_id
      WHERE c.celular_normalizado IS NOT NULL AND c.celular_normalizado != ''
        AND LENGTH(c.celular_normalizado) >= 8${whereData.clause}
    `).get(...whereData.params)
    : db.prepare(`
      SELECT COUNT(*) as total FROM clientes
      WHERE celular_normalizado IS NOT NULL AND celular_normalizado != ''
        AND LENGTH(celular_normalizado) >= 8
    `).get();
  const cruzadosRow = temFiltro
    ? { total: 0 }
    : db.prepare(`
      SELECT COUNT(*) as total FROM clientes
      WHERE nome_normalizado IN (
        SELECT nome_normalizado FROM clientes
        WHERE nome_normalizado != ''
        GROUP BY nome_normalizado
        HAVING COUNT(*) > 1
      )
    `).get();

  const totalClientes = (totalClientesRow && totalClientesRow.total) || 0;
  const comCelular = (comCelularRow && comCelularRow.total) || 0;
  const semCelular = totalClientes - comCelular;
  const cruzadosPorNome = (cruzadosRow && cruzadosRow.total) || 0;

  const maoSemCabelo = (op && Array.isArray(op.mao_sem_cabelo)) ? op.mao_sem_cabelo.length : 0;
  const peSemCabelo = (op && Array.isArray(op.pe_sem_cabelo)) ? op.pe_sem_cabelo.length : 0;
  const cabeloSemHc = resumo.campanha_homecare || 0;

  const estrategicasValues = [
    resumo.clientes_alto_valor || 0,
    resumo.alto_valor_sem_homecare || 0,
    resumo.frequentes_ticket_baixo || 0,
    resumo.ticket_alto_baixa_frequencia || 0,
    resumo.alto_valor_homecare_uma_vez || 0
  ];
  const temEstrategicas = estrategicasValues.some(v => v > 0);

  return {
    oportunidades: {
      labels: ['Só Mão', 'Só Pé', 'Mão sem Cabelo', 'Pé sem Cabelo', 'Mão+Pé sem Cabelo', 'Serviço sem HC', 'Cabelo sem HC', 'HC 1ª compra'],
      values: [
        resumo.so_mao || 0,
        resumo.so_pe || 0,
        maoSemCabelo,
        peSemCabelo,
        resumo.mao_pe_sem_cabelo || 0,
        resumo.servico_sem_homecare || 0,
        cabeloSemHc,
        resumo.homecare_1_compra || 0
      ]
    },
    consumo: {
      labels: ['Fez Mão', 'Fez Pé', 'Fez Cabelo', 'Comprou HC'],
      values: [
        resumo.fez_mao || 0,
        resumo.fez_pe || 0,
        resumo.fez_cabelo || 0,
        resumo.comprou_homecare || 0
      ]
    },
    homecare: {
      labels: ['Serviço sem HC', 'Cabelo sem HC', 'HC 1ª compra'],
      values: [
        resumo.servico_sem_homecare || 0,
        cabeloSemHc,
        resumo.homecare_1_compra || 0
      ]
    },
    importacoes: {
      labels: importacoesPorTipo.map(r => r.tipo_relatorio || 'Sem tipo'),
      values: importacoesPorTipo.map(r => r.total || 0)
    },
    qualidadeBase: {
      total: totalClientes,
      comCelular,
      semCelular,
      cruzadosPorNome
    },
    estrategicas: temEstrategicas ? {
      labels: ['Alto Valor', 'Alto Valor sem HC', 'Freq. Ticket Baixo', 'Ticket Alto Baixa Freq.', 'Alto Valor HC 1x'],
      values: estrategicasValues
    } : null,
    vendasDetalhadas: calcularChartData0180(analises0180)
  };
}

function calcularContextoPeriodo(db, filtros) {
  if (!filtros.aplicado) return null;
  const whereData = criarWhereData('ec', filtros);
  const row = db.prepare(`
    SELECT
      COUNT(*) AS eventos,
      COUNT(DISTINCT ec.cliente_id) AS clientes,
      COALESCE(SUM(ec.valor_total), 0) AS faturamento
    FROM eventos_cliente ec
    WHERE 1=1${whereData.clause}
  `).get(...whereData.params);

  return {
    periodo: `${filtros.dataInicio ? formatarDataBR(filtros.dataInicio) : 'início'} até ${filtros.dataFim ? formatarDataBR(filtros.dataFim) : 'hoje'}`,
    eventos: row.eventos || 0,
    clientes: row.clientes || 0,
    faturamento: row.faturamento || 0
  };
}

function montarQueryRedirecionamento(filtros) {
  const params = new URLSearchParams();
  if (filtros.modoTodosDados) {
    params.set('todos', '1');
  } else {
    if (filtros.dataInicio) params.set('inicio', filtros.dataInicio);
    if (filtros.dataFim) params.set('fim', filtros.dataFim);
  }
  const query = params.toString();
  return query ? `?${query}` : '';
}

router.get('/recalcular', (req, res) => {
  const filtros = normalizarFiltrosData(req.query, { mesAtualPadrao: true });
  limparCachePorEscopo('dashboard');
  res.redirect(`/dashboard${montarQueryRedirecionamento(filtros)}`);
});

router.get('/', (req, res) => {
  try {
    const db = getDb();
    const filtros = normalizarFiltrosData(req.query, { mesAtualPadrao: true });
    const totalBatches = db.prepare('SELECT COUNT(*) as total FROM import_batches').get();
    const ultimaImportacao = db.prepare('SELECT criado_em, tipo_relatorio, nome_arquivo_original FROM import_batches ORDER BY criado_em DESC LIMIT 1').get();
    let cacheInfo = null;
    let cache = null;

    let resumo = {
      total_clientes: 0, fez_mao: 0, fez_pe: 0, fez_cabelo: 0,
      comprou_homecare: 0, servico_sem_homecare: 0, homecare_1_compra: 0,
      so_mao: 0, so_pe: 0, mao_pe_sem_cabelo: 0,
      campanha_cabelo: 0, campanha_homecare: 0,
      clientes_alto_valor: 0, alto_valor_sem_homecare: 0,
      frequentes_ticket_baixo: 0, ticket_alto_baixa_frequencia: 0,
      alto_valor_homecare_uma_vez: 0,
      faturamento_total_base: 0, ticket_medio_geral: 0,
      analises_0180: null,
      clientes_servico_sem_produto_0180: 0,
      clientes_cabelo_sem_produto_0180: 0,
      profissionais_baixa_venda_produto: 0
    };

    let semDados = true;
    let metricas_atendimentos = null;
    let chartData = null;
    let contextoPeriodo = null;

    if (totalBatches.total > 0) {
      cache = getCacheAnalises('dashboard', filtros);
      if (cache) {
        resumo = cache.dados.resumo;
        metricas_atendimentos = cache.dados.metricas_atendimentos;
        chartData = cache.dados.chartData;
        contextoPeriodo = cache.dados.contextoPeriodo;
        cacheInfo = { usado: true, atualizado_em: cache.atualizado_em };
      } else {
        const { resumo: r, oportunidades: op, analises0180 } = gerarOportunidades(filtros);
        resumo = r;
        metricas_atendimentos = calcularMetricasAtendimentos(db, filtros);
        chartData = calcularChartData(db, resumo, op, analises0180, filtros);
        contextoPeriodo = calcularContextoPeriodo(db, filtros);
        const salvo = setCacheAnalises('dashboard', filtros, { resumo, metricas_atendimentos, chartData, contextoPeriodo });
        cacheInfo = { usado: false, atualizado_em: salvo ? salvo.atualizado_em : new Date().toISOString() };
      }
      semDados = false;
    }

    res.render('dashboard', {
      resumo,
      semDados,
      totalBatches: totalBatches.total,
      ultimaImportacao,
      metricas_atendimentos,
      chartData,
      filtros,
      contextoPeriodo,
      periodoQuerySuffix: criarQueryPeriodo(filtros, '&'),
      periodoQueryString: montarQueryRedirecionamento(filtros),
      cacheInfo,
      formatarDataBR,
      usuario: req.session.usuario
    });
  } catch (err) {
    console.error('Erro no dashboard:', err);
    res.render('erro', { mensagem: 'Erro ao carregar o dashboard.', detalhe: err.message });
  }
});

module.exports = router;
