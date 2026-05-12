const express = require('express');
const router = express.Router();
const { gerarOportunidades } = require('../services/analisarOportunidades');
const { getDb } = require('../services/db');
const { normalizarFiltrosData, formatarDataBR, criarQueryPeriodo } = require('../services/filtrosData');
const { getCacheAnalises, setCacheAnalises, limparCachePorEscopo } = require('../services/cacheAnalises');

const SUGESTOES = {
  so_mao: 'Oferecer combo mão + pé ou spa dos pés.',
  so_pe: 'Oferecer manicure/esmaltação.',
  mao_sem_cabelo: 'Apresentar serviços de cabelo.',
  pe_sem_cabelo: 'Apresentar serviços de cabelo.',
  mao_pe_sem_cabelo: 'Oferecer escova, hidratação, corte ou avaliação capilar.',
  servico_sem_homecare: 'Abordar com primeira oferta de Home Care.',
  cabelo_sem_homecare: 'Oferecer produto de manutenção pós-serviço.',
  mao_sem_homecare: 'Oferecer Home Care após próximo serviço de mão.',
  pe_sem_homecare: 'Oferecer Home Care após próximo serviço de pé.',
  homecare_1_compra: 'Enviar campanha de recompra de Home Care.',
  campanha_cabelo: 'Convidar para avaliação capilar ou serviço especial.',
  campanha_homecare: 'Oferecer kit Home Care personalizado.',
  clientes_alto_valor: 'Cliente estratégica. Priorizar relacionamento e ações VIP.',
  alto_valor_sem_homecare: 'Cliente de alto valor sem Home Care. Priorizar oferta personalizada de manutenção.',
  frequentes_ticket_baixo: 'Cliente frequente com ticket baixo. Oferecer upgrade, combo ou produto complementar.',
  ticket_alto_baixa_frequencia: 'Cliente de ticket alto com baixa frequência. Criar ação de retorno.',
  alto_valor_homecare_uma_vez: 'Cliente de alto valor que comprou Home Care uma vez. Enviar campanha de recompra.',
  // 0180
  clientes_servico_sem_produto_0180: 'Cliente consumiu serviço, mas não comprou produto no período. Oportunidade de venda complementar.',
  clientes_cabelo_sem_produto_0180: 'Cliente consumiu serviço de cabelo sem produto associado. Oferecer Home Care ou manutenção.',
  comandas_servico_sem_produto: 'Comanda com serviço sem venda de produto. Avaliar oportunidade de abordagem no atendimento.',
  profissionais_baixa_venda_produto: 'Profissional com baixa conversão de produtos. Avaliar treinamento de Home Care.'
};

const ABAS = [
  { key: 'so_mao', label: 'Só Mão', financeiro: false, modo: 'cliente' },
  { key: 'so_pe', label: 'Só Pé', financeiro: false, modo: 'cliente' },
  { key: 'mao_sem_cabelo', label: 'Mão sem Cabelo', financeiro: false, modo: 'cliente' },
  { key: 'pe_sem_cabelo', label: 'Pé sem Cabelo', financeiro: false, modo: 'cliente' },
  { key: 'mao_pe_sem_cabelo', label: 'Mão+Pé sem Cabelo', financeiro: false, modo: 'cliente' },
  { key: 'servico_sem_homecare', label: 'Serviço sem HC', financeiro: false, modo: 'cliente' },
  { key: 'cabelo_sem_homecare', label: 'Cabelo sem HC', financeiro: false, modo: 'cliente' },
  { key: 'homecare_1_compra', label: 'HC 1ª Compra', financeiro: false, modo: 'cliente' },
  { key: 'clientes_alto_valor', label: 'Alto Valor', financeiro: true, modo: 'financeiro' },
  { key: 'alto_valor_sem_homecare', label: 'Alto Valor sem HC', financeiro: true, modo: 'financeiro' },
  { key: 'frequentes_ticket_baixo', label: 'Freq. Ticket Baixo', financeiro: true, modo: 'financeiro' },
  { key: 'ticket_alto_baixa_frequencia', label: 'Ticket Alto Baixa Freq.', financeiro: true, modo: 'financeiro' },
  { key: 'alto_valor_homecare_uma_vez', label: 'Alto Valor HC 1x', financeiro: true, modo: 'financeiro' },
  // Abas do Relatório 0180
  { key: 'clientes_servico_sem_produto_0180', label: 'Serviço s/ Produto — 0180', financeiro: false, modo: 'cliente_0180', grupo: '0180' },
  { key: 'clientes_cabelo_sem_produto_0180', label: 'Cabelo s/ Produto — 0180', financeiro: false, modo: 'cliente_0180', grupo: '0180' },
  { key: 'profissionais_baixa_venda_produto', label: 'Prof. Baixa Venda Produto', financeiro: false, modo: 'profissional', grupo: '0180' }
];

function formatarMoeda(val) {
  if (!val && val !== 0) return '—';
  return 'R$ ' + Number(val).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function montarQueryRedirecionamento(filtros, query = {}) {
  const params = new URLSearchParams();
  if (query.aba) params.set('aba', query.aba);
  if (query.busca) params.set('busca', query.busca);

  if (filtros.modoTodosDados) {
    params.set('todos', '1');
  } else {
    if (filtros.dataInicio) params.set('inicio', filtros.dataInicio);
    if (filtros.dataFim) params.set('fim', filtros.dataFim);
  }

  const str = params.toString();
  return str ? `?${str}` : '';
}

router.get('/recalcular', (req, res) => {
  const filtros = normalizarFiltrosData(req.query, { mesAtualPadrao: true });
  limparCachePorEscopo('oportunidades');
  res.redirect(`/oportunidades${montarQueryRedirecionamento(filtros, req.query)}`);
});

router.get('/', (req, res) => {
  try {
    const db = getDb();
    const filtros = normalizarFiltrosData(req.query, { mesAtualPadrao: true });
    const totalBatches = db.prepare('SELECT COUNT(*) as total FROM import_batches').get();

    if (totalBatches.total === 0) {
      return res.render('oportunidades', {
        abas: ABAS,
        abaAtiva: 'so_mao',
        clientes: [],
        sugestao: SUGESTOES['so_mao'],
        resumo: {},
        semDados: true,
        busca: '',
        mostraFinanceiro: false,
        modoExibicao: 'cliente',
        formatarMoeda,
        filtros,
        periodoQuerySuffix: criarQueryPeriodo(filtros, '&'),
        periodoQueryString: montarQueryRedirecionamento(filtros, req.query),
        cacheInfo: null,
        formatarDataBR,
        usuario: req.session.usuario
      });
    }

    let cacheInfo;
    let resultado = getCacheAnalises('oportunidades', filtros);
    if (resultado) {
      cacheInfo = { usado: true, atualizado_em: resultado.atualizado_em };
      resultado = resultado.dados;
    } else {
      resultado = gerarOportunidades(filtros);
      const salvo = setCacheAnalises('oportunidades', filtros, resultado);
      cacheInfo = { usado: false, atualizado_em: salvo ? salvo.atualizado_em : new Date().toISOString() };
    }

    const { oportunidades, resumo } = resultado;
    const abaAtiva = req.query.aba || 'so_mao';
    const busca = (req.query.busca || '').trim().toLowerCase();

    const abaInfo = ABAS.find(a => a.key === abaAtiva) || ABAS[0];
    const mostraFinanceiro = abaInfo.financeiro;
    const modoExibicao = abaInfo.modo || 'cliente';

    let lista = oportunidades[abaAtiva] || [];

    if (busca && modoExibicao !== 'profissional') {
      lista = lista.filter(c =>
        (c.nome || '').toLowerCase().includes(busca) ||
        (c.celular || '').includes(busca) ||
        (c.email || '').toLowerCase().includes(busca)
      );
    } else if (busca && modoExibicao === 'profissional') {
      lista = lista.filter(p => (p.profissional || '').toLowerCase().includes(busca));
    }

    res.render('oportunidades', {
      abas: ABAS,
      abaAtiva,
      clientes: lista,
      sugestao: SUGESTOES[abaAtiva] || '',
      resumo,
      semDados: false,
      busca: req.query.busca || '',
      mostraFinanceiro,
      modoExibicao,
      formatarMoeda,
      filtros,
      periodoQuerySuffix: criarQueryPeriodo(filtros, '&'),
      periodoQueryString: montarQueryRedirecionamento(filtros, req.query),
      cacheInfo,
      formatarDataBR,
      usuario: req.session.usuario
    });
  } catch (err) {
    console.error('Erro em oportunidades:', err);
    res.render('erro', { mensagem: 'Erro ao carregar oportunidades.', detalhe: err.message });
  }
});

module.exports = router;
