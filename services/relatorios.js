const RELATORIOS = [
  { value: 'mao', label: 'Mão / Manicure — 0008 Clientes por Serviço', eventos: ['servico_mao'] },
  { value: 'pe', label: 'Pé / Pedicure — 0008 Clientes por Serviço', eventos: ['servico_pe'] },
  { value: 'mao_pe', label: 'Mão e Pé — 0008 Serviço combinado ou filtrado', eventos: ['servico_mao', 'servico_pe'] },
  { value: 'cabelo', label: 'Cabelo — 0008 Clientes por Serviço', eventos: ['servico_cabelo'] },
  { value: 'homecare', label: 'Home Care — 0041 Produtos Vendidos filtrado', eventos: ['compra_homecare'] },
  { value: 'produtos', label: 'Produtos Vendidos — 0041', eventos: ['venda_produto', 'compra_homecare'] },
  { value: 'vendas_detalhadas', label: 'Vendas Detalhadas / Serviços e Produtos — 0180', eventos: ['venda_servico', 'venda_produto', 'venda_item'] },
  { value: 'clientes_atendidos', label: 'Clientes Atendidos — 0002', eventos: ['atendimento'] },
  { value: 'faturamento_clientes', label: 'Faturamento por Cliente / Ticket Médio — 0083', eventos: ['faturamento_cliente'] },
  { value: 'outros', label: 'Outros — sem análise específica', eventos: ['outro'] }
];

function listarRelatorios() {
  return RELATORIOS.map(r => ({ ...r }));
}

function labelRelatorio(value) {
  const rel = RELATORIOS.find(r => r.value === value);
  return rel ? rel.label : value;
}

module.exports = { RELATORIOS, listarRelatorios, labelRelatorio };
