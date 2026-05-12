const XLSX = require('xlsx');
const path = require('path');
const { gerarOportunidades } = require('./analisarOportunidades');
const { getDb } = require('./db');

function formatarMoedaExcel(val) {
  if (!val && val !== 0) return '';
  return Number(val).toFixed(2);
}

function formatarCliente(c, sugestao) {
  return {
    Nome: c.nome || '',
    Celular: c.celular || '',
    Email: c.email || '',
    'Última Movimentação': c.ultima_data_evento || '',
    'Qtd Compras HC': c.qtd_compras_homecare || 0,
    'Fez Mão': c.fez_mao ? 'Sim' : 'Não',
    'Fez Pé': c.fez_pe ? 'Sim' : 'Não',
    'Fez Cabelo': c.fez_cabelo ? 'Sim' : 'Não',
    'Comprou HC': c.comprou_homecare ? 'Sim' : 'Não',
    'Sugestão': sugestao || ''
  };
}

function formatarClienteFinanceiro(c, sugestao) {
  return {
    Nome: c.nome || '',
    Celular: c.celular || '',
    Email: c.email || '',
    'Faturamento (R$)': c.faturamento_total ? Number(c.faturamento_total).toFixed(2) : '',
    'Nº Comandas': c.numero_comandas || '',
    'Ticket Médio (R$)': c.ticket_medio ? Number(c.ticket_medio).toFixed(2) : '',
    'Última Movimentação': c.ultima_data_evento || '',
    'Comprou HC': c.comprou_homecare ? 'Sim' : 'Não',
    'Qtd Compras HC': c.qtd_compras_homecare || 0,
    'Sugestão': sugestao || ''
  };
}

function exportarOportunidades(outputPath) {
  const { oportunidades, resumo, analises0180 } = gerarOportunidades();
  const wb = XLSX.utils.book_new();

  // Aba Resumo
  const resumoData = [
    ['Indicador', 'Quantidade', 'Observação'],
    ['Total de clientes únicos', resumo.total_clientes, ''],
    ['Clientes que fizeram mão', resumo.fez_mao, ''],
    ['Clientes que fizeram pé', resumo.fez_pe, ''],
    ['Clientes que fizeram cabelo', resumo.fez_cabelo, ''],
    ['Clientes que compraram Home Care', resumo.comprou_homecare, ''],
    ['Serviço sem Home Care', resumo.servico_sem_homecare, 'Potencial de venda imediata'],
    ['Home Care apenas 1 compra', resumo.homecare_1_compra, 'Potencial de recompra'],
    ['Apenas mão', resumo.so_mao, 'Oferecer pé'],
    ['Apenas pé', resumo.so_pe, 'Oferecer mão'],
    ['Mão e pé sem cabelo', resumo.mao_pe_sem_cabelo, 'Oferecer serviço de cabelo'],
    ['Potencial campanha cabelo', resumo.campanha_cabelo, ''],
    ['Potencial campanha Home Care', resumo.campanha_homecare, ''],
    ['', '', ''],
    ['--- Análise Financeira (Relatório 0083) ---', '', ''],
    ['Faturamento total importado (R$)', resumo.faturamento_total_base ? Number(resumo.faturamento_total_base).toFixed(2) : 0, ''],
    ['Ticket médio geral (R$)', resumo.ticket_medio_geral ? Number(resumo.ticket_medio_geral).toFixed(2) : 0, ''],
    ['Clientes de alto valor (≥ R$1.000)', resumo.clientes_alto_valor || 0, 'Ações VIP'],
    ['Alto valor sem Home Care', resumo.alto_valor_sem_homecare || 0, 'Oferta personalizada'],
    ['Frequentes com ticket baixo', resumo.frequentes_ticket_baixo || 0, 'Upgrade ou combo'],
    ['Ticket alto baixa frequência', resumo.ticket_alto_baixa_frequencia || 0, 'Ação de retorno'],
    ['Alto valor + Home Care 1x', resumo.alto_valor_homecare_uma_vez || 0, 'Campanha de recompra']
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(resumoData), 'Resumo');

  // Abas de serviços (comportamento existente)
  const abas = [
    { key: 'so_mao', nome: 'Clientes_So_Mao', sugestao: 'Oferecer combo mão + pé ou spa dos pés.' },
    { key: 'so_pe', nome: 'Clientes_So_Pe', sugestao: 'Oferecer manicure/esmaltação.' },
    { key: 'mao_sem_cabelo', nome: 'Mao_Sem_Cabelo', sugestao: 'Apresentar serviços de cabelo.' },
    { key: 'pe_sem_cabelo', nome: 'Pe_Sem_Cabelo', sugestao: 'Apresentar serviços de cabelo.' },
    { key: 'mao_pe_sem_cabelo', nome: 'Mao_Pe_Sem_Cabelo', sugestao: 'Oferecer escova, hidratação, corte ou avaliação capilar.' },
    { key: 'servico_sem_homecare', nome: 'Servico_Sem_HomeCare', sugestao: 'Abordar com primeira oferta de Home Care.' },
    { key: 'cabelo_sem_homecare', nome: 'Cabelo_Sem_HomeCare', sugestao: 'Oferecer produto de manutenção pós-serviço.' },
    { key: 'homecare_1_compra', nome: 'HomeCare_1_Compra', sugestao: 'Enviar campanha de recompra.' }
  ];

  for (const aba of abas) {
    const lista = oportunidades[aba.key] || [];
    const dados = lista.map(c => formatarCliente(c, aba.sugestao));
    const ws = dados.length > 0
      ? XLSX.utils.json_to_sheet(dados)
      : XLSX.utils.aoa_to_sheet([['Nenhum cliente nesta categoria']]);
    XLSX.utils.book_append_sheet(wb, ws, aba.nome);
  }

  // Abas financeiras (Relatório 0083)
  const abasFinanceiras = [
    { key: 'clientes_alto_valor', nome: 'Clientes_Alto_Valor', sugestao: 'Cliente estratégica. Priorizar relacionamento e ações VIP.' },
    { key: 'alto_valor_sem_homecare', nome: 'Alto_Valor_Sem_HomeCare', sugestao: 'Cliente de alto valor sem Home Care. Priorizar oferta personalizada.' },
    { key: 'frequentes_ticket_baixo', nome: 'Frequentes_Ticket_Baixo', sugestao: 'Oferecer upgrade, combo ou produto complementar.' },
    { key: 'ticket_alto_baixa_frequencia', nome: 'Ticket_Alto_Baixa_Freq', sugestao: 'Criar ação de retorno.' },
    { key: 'alto_valor_homecare_uma_vez', nome: 'Alto_Valor_HC_1x', sugestao: 'Enviar campanha de recompra de Home Care.' }
  ];

  for (const aba of abasFinanceiras) {
    const lista = oportunidades[aba.key] || [];
    const dados = lista.map(c => formatarClienteFinanceiro(c, aba.sugestao));
    const ws = dados.length > 0
      ? XLSX.utils.json_to_sheet(dados)
      : XLSX.utils.aoa_to_sheet([['Nenhum cliente nesta categoria (importe o Relatório 0083 para ver dados financeiros)']]);
    XLSX.utils.book_append_sheet(wb, ws, aba.nome);
  }

  // Abas do Relatório 0180
  if (analises0180) {
    // Serviço sem Produto — clientes
    const listaSemProd = oportunidades.clientes_servico_sem_produto_0180 || [];
    const dadosSemProd = listaSemProd.map(c => ({
      Nome: c.nome || '',
      Celular: c.celular || '',
      Email: c.email || '',
      'Fat. Serviços 0180 (R$)': formatarMoedaExcel(c.faturamento_servicos_0180),
      'Fat. Produtos 0180 (R$)': formatarMoedaExcel(c.faturamento_produtos_0180),
      Sugestão: 'Cliente consumiu serviço, mas não comprou produto no período.'
    }));
    XLSX.utils.book_append_sheet(wb,
      dadosSemProd.length > 0 ? XLSX.utils.json_to_sheet(dadosSemProd) : XLSX.utils.aoa_to_sheet([['Nenhum cliente nesta categoria']]),
      'Servico_Sem_Produto_0180');

    // Cabelo sem Produto — clientes
    const listaCabSemProd = oportunidades.clientes_cabelo_sem_produto_0180 || [];
    const dadosCabSemProd = listaCabSemProd.map(c => ({
      Nome: c.nome || '',
      Celular: c.celular || '',
      Email: c.email || '',
      'Fat. Serviços 0180 (R$)': formatarMoedaExcel(c.faturamento_servicos_0180),
      Sugestão: 'Cliente consumiu serviço de cabelo sem produto associado.'
    }));
    XLSX.utils.book_append_sheet(wb,
      dadosCabSemProd.length > 0 ? XLSX.utils.json_to_sheet(dadosCabSemProd) : XLSX.utils.aoa_to_sheet([['Nenhum cliente nesta categoria']]),
      'Cabelo_Sem_Produto_0180');

    // Top Serviços
    const topS = (analises0180.top_servicos_faturamento || []).map(i => ({
      'Serviço': i.nome_item,
      'Qtd Total': i.quantidade_total,
      'Faturamento (R$)': formatarMoedaExcel(i.faturamento_total),
      'Qtd Linhas': i.qtd_linhas
    }));
    XLSX.utils.book_append_sheet(wb,
      topS.length > 0 ? XLSX.utils.json_to_sheet(topS) : XLSX.utils.aoa_to_sheet([['Sem dados 0180']]),
      'Top_Servicos_0180');

    // Top Produtos
    const topP = (analises0180.top_produtos_faturamento || []).map(i => ({
      'Produto': i.nome_item,
      'Qtd Total': i.quantidade_total,
      'Faturamento (R$)': formatarMoedaExcel(i.faturamento_total),
      'Qtd Linhas': i.qtd_linhas
    }));
    XLSX.utils.book_append_sheet(wb,
      topP.length > 0 ? XLSX.utils.json_to_sheet(topP) : XLSX.utils.aoa_to_sheet([['Sem dados 0180']]),
      'Top_Produtos_0180');

    // Top Profissionais
    const topProf = (analises0180.top_profissionais_faturamento || []).map(p => ({
      'Profissional': p.profissional,
      'Fat. Total (R$)': formatarMoedaExcel(p.faturamento_total),
      'Fat. Serviços (R$)': formatarMoedaExcel(p.faturamento_servicos),
      'Fat. Produtos (R$)': formatarMoedaExcel(p.faturamento_produtos),
      'Qtd Itens': p.qtd_itens,
      'Qtd Serviços': p.qtd_servicos,
      'Qtd Produtos': p.qtd_produtos
    }));
    XLSX.utils.book_append_sheet(wb,
      topProf.length > 0 ? XLSX.utils.json_to_sheet(topProf) : XLSX.utils.aoa_to_sheet([['Sem dados 0180']]),
      'Top_Profissionais_0180');

    // Profissionais Baixa Venda Produto
    const profBaixa = (oportunidades.profissionais_baixa_venda_produto || []).map(p => {
      const pct = p.faturamento_total > 0 ? (p.faturamento_produtos / p.faturamento_total * 100).toFixed(1) : '0.0';
      return {
        'Profissional': p.profissional,
        'Fat. Serviços (R$)': formatarMoedaExcel(p.faturamento_servicos),
        'Fat. Produtos (R$)': formatarMoedaExcel(p.faturamento_produtos),
        '% Produtos': pct + '%',
        'Qtd Itens': p.qtd_itens,
        Sugestão: 'Profissional com baixa conversão de produtos. Avaliar treinamento de Home Care.'
      };
    });
    XLSX.utils.book_append_sheet(wb,
      profBaixa.length > 0 ? XLSX.utils.json_to_sheet(profBaixa) : XLSX.utils.aoa_to_sheet([['Nenhum profissional nesta categoria']]),
      'Prof_Baixa_Venda_Produto');
  }

  // Aba Importações
  const db = getDb();
  const batches = db.prepare('SELECT * FROM import_batches ORDER BY criado_em DESC').all();
  const batchData = [
    ['ID', 'Tipo', 'Arquivo', 'Linhas Total', 'Linhas Importadas', 'Período Início', 'Período Fim', 'Observação', 'Criado Em'],
    ...batches.map(b => [b.id, b.tipo_relatorio, b.nome_arquivo_original, b.linhas_total, b.linhas_importadas, b.periodo_inicio, b.periodo_fim, b.observacao, b.criado_em])
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(batchData), 'Importacoes');

  XLSX.writeFile(wb, outputPath);
  return outputPath;
}

function exportarBaseClientes(outputPath) {
  const { flags } = gerarOportunidades();
  const wb = XLSX.utils.book_new();

  const dados = flags.map(c => ({
    ID: c.id,
    Nome: c.nome || '',
    Celular: c.celular || '',
    Email: c.email || '',
    'Origem Cadastro': c.origem_chave || '',
    'Fez Mão': c.fez_mao ? 'Sim' : 'Não',
    'Fez Pé': c.fez_pe ? 'Sim' : 'Não',
    'Fez Cabelo': c.fez_cabelo ? 'Sim' : 'Não',
    'Comprou HC': c.comprou_homecare ? 'Sim' : 'Não',
    'Qtd Compras HC': c.qtd_compras_homecare,
    '1ª Compra HC': c.primeira_compra_homecare || '',
    'Última Compra HC': c.ultima_compra_homecare || '',
    'Qtd Eventos Serviço': c.qtd_eventos_servico,
    'Qtd Eventos Total': c.qtd_eventos_total,
    'Última Movimentação': c.ultima_data_evento || '',
    'Faturamento (R$)': c.faturamento_total ? Number(c.faturamento_total).toFixed(2) : '',
    'Nº Comandas': c.numero_comandas || '',
    'Ticket Médio (R$)': c.ticket_medio ? Number(c.ticket_medio).toFixed(2) : ''
  }));

  const ws = dados.length > 0
    ? XLSX.utils.json_to_sheet(dados)
    : XLSX.utils.aoa_to_sheet([['Nenhum cliente cadastrado ainda']]);

  XLSX.utils.book_append_sheet(wb, ws, 'Base_Unificada');
  XLSX.writeFile(wb, outputPath);
  return outputPath;
}

module.exports = { exportarOportunidades, exportarBaseClientes };
