const { getDb } = require('./db');
const { criarWhereData } = require('./filtrosData');

// Palavras-chave para identificar serviços de cabelo no relatório 0180
const CABELO_PALAVRAS = [
  'CABELO', 'ESCOVA', 'CORTE', 'TINTURA', 'COLORACAO', 'COLORAÇÃO',
  'MECHAS', 'LUZES', 'HIDRATACAO', 'HIDRATAÇÃO', 'PROGRESSIVA',
  'SELAGEM', 'BOTOX', 'LAVADO'
];

function contemCabelo(nomeItem) {
  if (!nomeItem) return false;
  const upper = String(nomeItem).toUpperCase();
  return CABELO_PALAVRAS.some(p => upper.includes(p));
}

// Calcula métricas agregadas do Relatório 0180
function calcularAnalises0180(filtros = {}) {
  const db = getDb();
  const whereData = criarWhereData('ec', filtros);

  const contagem = db.prepare(
    `SELECT COUNT(*) as n FROM eventos_cliente ec WHERE ec.tipo_evento IN ('venda_servico','venda_produto','venda_item')${whereData.clause}`
  ).get(...whereData.params);
  if (!contagem.n) return null;

  const eventos = db.prepare(`
    SELECT ec.cliente_id, ec.tipo_evento, COALESCE(ec.data_evento_iso, ec.data_evento) AS data_evento, ec.nome_item,
           ec.profissional, ec.quantidade, ec.valor_total, ec.dados_json
    FROM eventos_cliente ec
    WHERE ec.tipo_evento IN ('venda_servico','venda_produto','venda_item')${whereData.clause}
  `).all(...whereData.params);

  const resumo = {
    total_vendas_detalhadas: eventos.length,
    faturamento_servicos_0180: 0,
    faturamento_produtos_0180: 0,
    faturamento_total_0180: 0,
    qtd_itens_servico_0180: 0,
    qtd_itens_produto_0180: 0,
    comandas_unicas_0180: 0,
    clientes_unicos_0180: 0,
    profissionais_unicos_0180: 0,
    qtd_comandas_so_servico: 0,
    qtd_comandas_so_produto: 0,
    qtd_comandas_servico_e_produto: 0,
    taxa_conversao_servico_produto: 0
  };

  const clientesSet = new Set();
  const profissionaisSet = new Set();
  const comandasSet = new Set();
  const comandaMap = {};   // numero_comanda -> {tem_servico, tem_produto, cliente_id}
  const servicosMap = {};  // nome -> {nome_item, quantidade_total, faturamento_total, qtd_linhas}
  const produtosMap = {};
  const profMap = {};      // profissional -> stats

  for (const ev of eventos) {
    const valor = ev.valor_total || 0;
    const qtd = ev.quantidade || 0;

    clientesSet.add(ev.cliente_id);
    const profNome = (ev.profissional || '').trim();
    if (profNome) profissionaisSet.add(profNome);

    let dj = {};
    try { dj = JSON.parse(ev.dados_json || '{}'); } catch (e) {}
    const numComanda = dj.numero_comanda ? String(dj.numero_comanda).trim() : null;

    if (numComanda) {
      comandasSet.add(numComanda);
      if (!comandaMap[numComanda]) {
        comandaMap[numComanda] = { numero_comanda: numComanda, tem_servico: false, tem_produto: false, cliente_id: ev.cliente_id };
      }
      if (ev.tipo_evento === 'venda_servico') comandaMap[numComanda].tem_servico = true;
      if (ev.tipo_evento === 'venda_produto') comandaMap[numComanda].tem_produto = true;
    }

    const itemNome = (ev.nome_item || '').trim();
    resumo.faturamento_total_0180 += valor;

    if (ev.tipo_evento === 'venda_servico') {
      resumo.faturamento_servicos_0180 += valor;
      resumo.qtd_itens_servico_0180 += qtd || 1;
      if (itemNome) {
        if (!servicosMap[itemNome]) servicosMap[itemNome] = { nome_item: itemNome, quantidade_total: 0, faturamento_total: 0, qtd_linhas: 0 };
        servicosMap[itemNome].quantidade_total += qtd || 1;
        servicosMap[itemNome].faturamento_total += valor;
        servicosMap[itemNome].qtd_linhas++;
      }
    } else if (ev.tipo_evento === 'venda_produto') {
      resumo.faturamento_produtos_0180 += valor;
      resumo.qtd_itens_produto_0180 += qtd || 1;
      if (itemNome) {
        if (!produtosMap[itemNome]) produtosMap[itemNome] = { nome_item: itemNome, quantidade_total: 0, faturamento_total: 0, qtd_linhas: 0 };
        produtosMap[itemNome].quantidade_total += qtd || 1;
        produtosMap[itemNome].faturamento_total += valor;
        produtosMap[itemNome].qtd_linhas++;
      }
    }

    if (profNome) {
      if (!profMap[profNome]) {
        profMap[profNome] = { profissional: profNome, faturamento_total: 0, faturamento_servicos: 0, faturamento_produtos: 0, qtd_itens: 0, qtd_servicos: 0, qtd_produtos: 0 };
      }
      profMap[profNome].faturamento_total += valor;
      profMap[profNome].qtd_itens++;
      if (ev.tipo_evento === 'venda_servico') { profMap[profNome].faturamento_servicos += valor; profMap[profNome].qtd_servicos++; }
      else if (ev.tipo_evento === 'venda_produto') { profMap[profNome].faturamento_produtos += valor; profMap[profNome].qtd_produtos++; }
    }
  }

  resumo.clientes_unicos_0180 = clientesSet.size;
  resumo.profissionais_unicos_0180 = profissionaisSet.size;
  resumo.comandas_unicas_0180 = comandasSet.size;

  const comandasList = Object.values(comandaMap);
  const qtdSoServico = comandasList.filter(c => c.tem_servico && !c.tem_produto).length;
  const qtdSoProduto = comandasList.filter(c => !c.tem_servico && c.tem_produto).length;
  const qtdServProd = comandasList.filter(c => c.tem_servico && c.tem_produto).length;
  const qtdComServico = comandasList.filter(c => c.tem_servico).length;

  resumo.qtd_comandas_so_servico = qtdSoServico;
  resumo.qtd_comandas_so_produto = qtdSoProduto;
  resumo.qtd_comandas_servico_e_produto = qtdServProd;
  resumo.taxa_conversao_servico_produto = qtdComServico > 0 ? Math.round((qtdServProd / qtdComServico) * 100) : 0;

  const sortFat = (a, b) => b.faturamento_total - a.faturamento_total;
  const sortQtd = (a, b) => b.quantidade_total - a.quantidade_total;

  const top_servicos_faturamento = Object.values(servicosMap).sort(sortFat).slice(0, 10);
  const top_servicos_quantidade = Object.values(servicosMap).sort(sortQtd).slice(0, 10);
  const top_produtos_faturamento = Object.values(produtosMap).sort(sortFat).slice(0, 10);
  const top_produtos_quantidade = Object.values(produtosMap).sort(sortQtd).slice(0, 10);
  const top_profissionais_faturamento = Object.values(profMap).sort((a, b) => b.faturamento_total - a.faturamento_total).slice(0, 10);

  const profissionais_baixa_venda_produto = Object.values(profMap)
    .filter(p => p.faturamento_total > 0 && (p.faturamento_produtos / p.faturamento_total) < 0.05)
    .sort((a, b) => b.faturamento_servicos - a.faturamento_servicos);

  // Comandas com serviço e sem produto (para oportunidades)
  const comandas_servico_sem_produto = comandasList.filter(c => c.tem_servico && !c.tem_produto);

  return {
    resumo,
    top_servicos_faturamento,
    top_servicos_quantidade,
    top_produtos_faturamento,
    top_produtos_quantidade,
    top_profissionais_faturamento,
    profissionais_baixa_venda_produto,
    comandas_servico_sem_produto
  };
}

function calcularFlagsClientes(filtros = {}) {
  const db = getDb();
  const whereData = criarWhereData('ec', filtros);
  const temFiltro = Boolean(filtros.dataInicio || filtros.dataFim);

  const clientes = db.prepare('SELECT id, nome_normalizado, celular, celular_normalizado, email, chave_cliente, origem_chave FROM clientes').all();

  const eventosPorCliente = {};
  const eventos = db.prepare(`
    SELECT ec.cliente_id, ec.tipo_evento, COALESCE(ec.data_evento_iso, ec.data_evento) AS data_evento, ec.nome_item, ec.valor_total
    FROM eventos_cliente ec
    WHERE 1=1${whereData.clause}
    ORDER BY COALESCE(ec.data_evento_iso, ec.data_evento) ASC
  `).all(...whereData.params);

  for (const ev of eventos) {
    if (!eventosPorCliente[ev.cliente_id]) {
      eventosPorCliente[ev.cliente_id] = [];
    }
    eventosPorCliente[ev.cliente_id].push(ev);
  }

  // Carregar dados financeiros (relatório 0083)
  const fatRows = db.prepare(`
    SELECT ec.cliente_id, ec.quantidade, ec.valor_total, ec.dados_json
    FROM eventos_cliente ec
    WHERE ec.tipo_evento = 'faturamento_cliente'${whereData.clause}
  `).all(...whereData.params);

  const fatPorCliente = {};
  for (const row of fatRows) {
    if (!fatPorCliente[row.cliente_id]) {
      fatPorCliente[row.cliente_id] = { faturamento: 0, comandas: 0, ultimoTicket: null };
    }
    const fd = fatPorCliente[row.cliente_id];
    fd.faturamento += (row.valor_total || 0);
    fd.comandas += (row.quantidade || 0);
    try {
      const dj = JSON.parse(row.dados_json || '{}');
      if (dj.ticket_medio != null) fd.ultimoTicket = dj.ticket_medio;
    } catch (e) {}
  }

  const resultado = [];

  for (const c of clientes) {
    const evs = eventosPorCliente[c.id] || [];
    if (temFiltro && evs.length === 0) continue;

    const fez_mao = evs.some(e => e.tipo_evento === 'servico_mao');
    const fez_pe = evs.some(e => e.tipo_evento === 'servico_pe');
    const fez_cabelo = evs.some(e => e.tipo_evento === 'servico_cabelo');
    const compras_hc = evs.filter(e => e.tipo_evento === 'compra_homecare');
    const comprou_homecare = compras_hc.length > 0;
    const qtd_compras_homecare = compras_hc.length;

    // Flags do Relatório 0180
    const evs_servico_0180 = evs.filter(e => e.tipo_evento === 'venda_servico');
    const evs_produto_0180 = evs.filter(e => e.tipo_evento === 'venda_produto');
    const tem_venda_servico_0180 = evs_servico_0180.length > 0;
    const tem_venda_produto_0180 = evs_produto_0180.length > 0;
    const faturamento_servicos_0180 = evs_servico_0180.reduce((s, e) => s + (e.valor_total || 0), 0);
    const faturamento_produtos_0180 = evs_produto_0180.reduce((s, e) => s + (e.valor_total || 0), 0);
    const tem_cabelo_0180 = evs_servico_0180.some(e => contemCabelo(e.nome_item));

    const datas_hc = compras_hc.map(e => e.data_evento).filter(Boolean).sort();
    const primeira_compra_homecare = datas_hc[0] || null;
    const ultima_compra_homecare = datas_hc[datas_hc.length - 1] || null;

    const qtd_eventos_servico = evs.filter(e =>
      ['servico_mao', 'servico_pe', 'servico_cabelo'].includes(e.tipo_evento)
    ).length;
    const qtd_eventos_total = evs.length;

    const todasDatas = evs.map(e => e.data_evento).filter(Boolean).sort();
    const ultima_data_evento = todasDatas[todasDatas.length - 1] || null;

    // Dados financeiros
    const fd = fatPorCliente[c.id] || null;
    const faturamento_total = fd ? fd.faturamento : 0;
    const numero_comandas = fd ? fd.comandas : 0;
    let ticket_medio = 0;
    if (fd) {
      if (numero_comandas > 0) {
        ticket_medio = faturamento_total / numero_comandas;
      } else if (fd.ultimoTicket != null) {
        ticket_medio = fd.ultimoTicket;
      }
    }
    const tem_faturamento_clientes = fd !== null;

    resultado.push({
      id: c.id,
      nome: c.nome_normalizado,
      celular: c.celular,
      celular_normalizado: c.celular_normalizado,
      email: c.email,
      origem_chave: c.origem_chave,
      fez_mao,
      fez_pe,
      fez_cabelo,
      comprou_homecare,
      qtd_compras_homecare,
      primeira_compra_homecare,
      ultima_compra_homecare,
      qtd_eventos_servico,
      qtd_eventos_total,
      ultima_data_evento,
      faturamento_total,
      numero_comandas,
      ticket_medio,
      tem_faturamento_clientes,
      // Flags do Relatório 0180
      tem_venda_servico_0180,
      tem_venda_produto_0180,
      faturamento_servicos_0180,
      faturamento_produtos_0180,
      tem_cabelo_0180
    });
  }

  return resultado;
}

function gerarOportunidades(filtros = {}) {
  const flags = calcularFlagsClientes(filtros);

  const oportunidades = {
    so_mao: flags.filter(c => c.fez_mao && !c.fez_pe),
    so_pe: flags.filter(c => c.fez_pe && !c.fez_mao),
    mao_sem_cabelo: flags.filter(c => c.fez_mao && !c.fez_cabelo),
    pe_sem_cabelo: flags.filter(c => c.fez_pe && !c.fez_cabelo),
    mao_pe_sem_cabelo: flags.filter(c => c.fez_mao && c.fez_pe && !c.fez_cabelo),
    servico_sem_homecare: flags.filter(c => (c.fez_mao || c.fez_pe || c.fez_cabelo) && !c.comprou_homecare),
    cabelo_sem_homecare: flags.filter(c => c.fez_cabelo && !c.comprou_homecare),
    mao_sem_homecare: flags.filter(c => c.fez_mao && !c.comprou_homecare),
    pe_sem_homecare: flags.filter(c => c.fez_pe && !c.comprou_homecare),
    homecare_1_compra: flags.filter(c => c.qtd_compras_homecare === 1),
    campanha_cabelo: flags.filter(c => (c.fez_mao || c.fez_pe) && !c.fez_cabelo),
    campanha_homecare: flags.filter(c => c.fez_cabelo && !c.comprou_homecare),
    // Oportunidades financeiras
    clientes_alto_valor: flags
      .filter(c => c.faturamento_total >= 1000)
      .sort((a, b) => b.faturamento_total - a.faturamento_total),
    alto_valor_sem_homecare: flags
      .filter(c => c.faturamento_total >= 1000 && !c.comprou_homecare)
      .sort((a, b) => b.faturamento_total - a.faturamento_total),
    frequentes_ticket_baixo: flags
      .filter(c => c.numero_comandas >= 5 && c.ticket_medio > 0 && c.ticket_medio < 100)
      .sort((a, b) => b.numero_comandas - a.numero_comandas),
    ticket_alto_baixa_frequencia: flags
      .filter(c => c.ticket_medio >= 250 && c.numero_comandas > 0 && c.numero_comandas <= 3)
      .sort((a, b) => b.ticket_medio - a.ticket_medio),
    alto_valor_homecare_uma_vez: flags
      .filter(c => c.faturamento_total >= 1000 && c.qtd_compras_homecare === 1)
      .sort((a, b) => b.faturamento_total - a.faturamento_total),
    // Oportunidades do Relatório 0180
    clientes_servico_sem_produto_0180: flags
      .filter(c => c.tem_venda_servico_0180 && !c.tem_venda_produto_0180)
      .sort((a, b) => b.faturamento_servicos_0180 - a.faturamento_servicos_0180),
    clientes_cabelo_sem_produto_0180: flags
      .filter(c => c.tem_cabelo_0180 && !c.tem_venda_produto_0180)
      .sort((a, b) => b.faturamento_servicos_0180 - a.faturamento_servicos_0180)
  };

  // Calcular totais financeiros para resumo
  const comFaturamento = flags.filter(c => c.tem_faturamento_clientes);
  const faturamento_total_base = comFaturamento.reduce((s, c) => s + c.faturamento_total, 0);
  const totalComandas = comFaturamento.reduce((s, c) => s + c.numero_comandas, 0);
  const ticket_medio_geral = totalComandas > 0 ? faturamento_total_base / totalComandas : 0;

  // Integrar análises do 0180
  const analises0180 = calcularAnalises0180(filtros);

  if (analises0180) {
    oportunidades.comandas_servico_sem_produto = analises0180.comandas_servico_sem_produto;
    oportunidades.profissionais_baixa_venda_produto = analises0180.profissionais_baixa_venda_produto;
  } else {
    oportunidades.comandas_servico_sem_produto = [];
    oportunidades.profissionais_baixa_venda_produto = [];
  }

  const resumo = {
    total_clientes: flags.length,
    fez_mao: flags.filter(c => c.fez_mao).length,
    fez_pe: flags.filter(c => c.fez_pe).length,
    fez_cabelo: flags.filter(c => c.fez_cabelo).length,
    comprou_homecare: flags.filter(c => c.comprou_homecare).length,
    servico_sem_homecare: oportunidades.servico_sem_homecare.length,
    homecare_1_compra: oportunidades.homecare_1_compra.length,
    so_mao: oportunidades.so_mao.length,
    so_pe: oportunidades.so_pe.length,
    mao_pe_sem_cabelo: oportunidades.mao_pe_sem_cabelo.length,
    campanha_cabelo: oportunidades.campanha_cabelo.length,
    campanha_homecare: oportunidades.campanha_homecare.length,
    // Resumo financeiro
    clientes_alto_valor: oportunidades.clientes_alto_valor.length,
    alto_valor_sem_homecare: oportunidades.alto_valor_sem_homecare.length,
    frequentes_ticket_baixo: oportunidades.frequentes_ticket_baixo.length,
    ticket_alto_baixa_frequencia: oportunidades.ticket_alto_baixa_frequencia.length,
    alto_valor_homecare_uma_vez: oportunidades.alto_valor_homecare_uma_vez.length,
    faturamento_total_base,
    ticket_medio_geral,
    // Resumo 0180
    analises_0180: analises0180 ? analises0180.resumo : null,
    clientes_servico_sem_produto_0180: oportunidades.clientes_servico_sem_produto_0180.length,
    clientes_cabelo_sem_produto_0180: oportunidades.clientes_cabelo_sem_produto_0180.length,
    profissionais_baixa_venda_produto: oportunidades.profissionais_baixa_venda_produto.length
  };

  return { oportunidades, resumo, flags, analises0180 };
}

function detectarDuplicidades() {
  const db = getDb();

  // Clientes com mesmo nome normalizado mas chaves diferentes
  const porNome = db.prepare(`
    SELECT nome_normalizado, COUNT(*) as total, GROUP_CONCAT(id) as ids
    FROM clientes
    WHERE nome_normalizado != ''
    GROUP BY nome_normalizado
    HAVING COUNT(*) > 1
    ORDER BY total DESC
    LIMIT 200
  `).all();

  // Clientes com mesmo celular normalizado
  const porCelular = db.prepare(`
    SELECT celular_normalizado, COUNT(*) as total, GROUP_CONCAT(id) as ids
    FROM clientes
    WHERE celular_normalizado != '' AND LENGTH(celular_normalizado) >= 8
    GROUP BY celular_normalizado
    HAVING COUNT(*) > 1
    ORDER BY total DESC
    LIMIT 200
  `).all();

  return { porNome, porCelular };
}

module.exports = { gerarOportunidades, detectarDuplicidades, calcularFlagsClientes, calcularAnalises0180 };
