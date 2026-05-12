'use strict';

// Regras de validação por tipo de relatório.
// obrigatorios: todos devem estar presentes (valido = false se faltar)
// alternativas: ao menos um grupo de alternativas deve estar presente
// desejaveis: campos esperados mas não obrigatórios
const REGRAS = {
  mao: {
    obrigatorios: ['nome'],
    desejaveis: ['celular', 'data'],
    mensagemErro: 'Coluna de cliente/nome não encontrada. Não é possível importar sem identificar o cliente.'
  },
  pe: {
    obrigatorios: ['nome'],
    desejaveis: ['celular', 'data'],
    mensagemErro: 'Coluna de cliente/nome não encontrada. Não é possível importar sem identificar o cliente.'
  },
  mao_pe: {
    obrigatorios: ['nome'],
    desejaveis: ['celular', 'data'],
    mensagemErro: 'Coluna de cliente/nome não encontrada. Não é possível importar sem identificar o cliente.'
  },
  cabelo: {
    obrigatorios: ['nome'],
    desejaveis: ['celular', 'profissional', 'data'],
    mensagemErro: 'Coluna de cliente/nome não encontrada. Não é possível importar sem identificar o cliente.'
  },
  homecare: {
    obrigatorios: ['nome'],
    // ao menos servico OU valor
    alternativas: [['servico', 'valor']],
    desejaveis: ['data', 'quantidade', 'valor'],
    mensagemErro: 'Esta planilha não parece ser um relatório de Home Care. Faltam colunas de cliente e/ou item/valor.'
  },
  clientes_atendidos: {
    obrigatorios: ['nome'],
    // ao menos (data OU quantidade) OU valor
    alternativas: [['data', 'quantidade', 'valor']],
    desejaveis: ['celular', 'email', 'data', 'quantidade', 'valor'],
    mensagemErro: 'Esta planilha não parece ser um relatório de Clientes Atendidos. Faltam colunas de cliente e pelo menos uma coluna de visita ou valor.'
  },
  faturamento_clientes: {
    obrigatorios: ['nome', 'valor'],
    // ao menos numero_comandas OU ticket_medio (aviso, não erro)
    desejaveis: ['celular', 'email', 'numero_comandas', 'ticket_medio'],
    mensagemErro: 'Esta planilha não parece ser o relatório 0083 — Faturamento por Cliente. Colunas obrigatórias ausentes.'
  },
  vendas_detalhadas: {
    obrigatorios: ['nome', 'servico', 'valor', 'tipo_item'],
    desejaveis: ['data', 'numero_comanda', 'profissional', 'quantidade'],
    mensagemErro: 'Esta planilha não parece ser o relatório 0180 — Todos os serviços e produtos vendidos. Colunas obrigatórias ausentes: Cliente, Item, Valor, Tipo.'
  },
  produtos: {
    obrigatorios: ['servico'],
    desejaveis: ['nome', 'valor', 'quantidade', 'data'],
    mensagemErro: 'Esta planilha não tem coluna de item/produto. Não é possível importar como Produtos Vendidos.'
  },
  outros: {
    obrigatorios: [],
    desejaveis: [],
    nivelSemDados: 'aviso',
    mensagemAviso: 'O tipo "Outros" não gera análises específicas. Os dados serão registrados mas não aparecerão em análises ou oportunidades.'
  }
};

// Nomes amigáveis para exibição nas mensagens
const NOMES_AMIGAVEIS = {
  nome: 'Cliente/Nome',
  celular: 'Celular',
  email: 'E-mail',
  data: 'Data',
  servico: 'Item/Serviço/Produto',
  profissional: 'Profissional',
  valor: 'Valor/Faturamento',
  quantidade: 'Quantidade',
  numero_comandas: 'Nº Comandas',
  numero_comanda: 'Número da Comanda',
  ticket_medio: 'Ticket Médio',
  tipo_item: 'Tipo (Serviço/Produto)'
};

function nomeFriendly(campo) {
  return NOMES_AMIGAVEIS[campo] || campo;
}

/**
 * Valida se as colunas detectadas são compatíveis com o tipo de relatório.
 *
 * @param {string} tipoRelatorio
 * @param {object} colunasDetectadas - resultado de detectarColunas({ nome: 'Cliente', ... })
 * @returns {{ valido: boolean, nivel: string, mensagem: string, faltando: string[], encontrados: string[], score: number }}
 */
function validarEstruturaRelatorio(tipoRelatorio, colunasDetectadas) {
  const temCampo = (campo) => !!(colunasDetectadas && colunasDetectadas[campo]);

  const regra = REGRAS[tipoRelatorio];

  // Tipo desconhecido — aceita mas avisa
  if (!regra) {
    return {
      valido: true,
      nivel: 'aviso',
      mensagem: `Tipo de relatório "${tipoRelatorio}" não tem regras de validação definidas. Os dados serão importados sem verificação de estrutura.`,
      faltando: [],
      encontrados: [],
      score: 50
    };
  }

  // Tipo 'outros' — aviso fixo
  if (tipoRelatorio === 'outros') {
    return {
      valido: true,
      nivel: 'aviso',
      mensagem: regra.mensagemAviso || 'Tipo "Outros" aceito sem análise específica.',
      faltando: [],
      encontrados: [],
      score: 100
    };
  }

  const faltando = [];
  const encontrados = [];

  // Validações específicas para vendas_detalhadas antes do check geral
  if (tipoRelatorio === 'vendas_detalhadas') {
    if (!temCampo('tipo_item')) {
      return {
        valido: false,
        nivel: 'erro',
        mensagem: 'Esta planilha não parece ser o relatório 0180. A coluna Tipo não foi encontrada.',
        faltando: ['Tipo (Serviço/Produto)'],
        encontrados: [],
        score: 0
      };
    }
    if (temCampo('servico') && colunasDetectadas.servico === colunasDetectadas.tipo_item) {
      return {
        valido: false,
        nivel: 'erro',
        mensagem: `Erro de leitura: a coluna Item foi confundida com a coluna Tipo ("${colunasDetectadas.servico}"). Verifique o mapeamento do relatório 0180.`,
        faltando: [],
        encontrados: [],
        score: 0
      };
    }
  }

  // Verificar campos obrigatórios
  const obrigFaltando = (regra.obrigatorios || []).filter(c => !temCampo(c));
  for (const c of regra.obrigatorios || []) {
    if (temCampo(c)) encontrados.push(nomeFriendly(c));
    else faltando.push(nomeFriendly(c));
  }

  if (obrigFaltando.length > 0) {
    const faltandoNomes = obrigFaltando.map(nomeFriendly).join(', ');
    return {
      valido: false,
      nivel: 'erro',
      mensagem: `${regra.mensagemErro} Colunas ausentes: ${faltandoNomes}.`,
      faltando,
      encontrados,
      score: 0
    };
  }

  // Verificar alternativas (ao menos um campo do grupo deve estar presente)
  let avisoAlternativa = null;
  for (const grupo of regra.alternativas || []) {
    const temAlgum = grupo.some(c => temCampo(c));
    if (!temAlgum) {
      const grupoNomes = grupo.map(nomeFriendly).join(' ou ');
      faltando.push(grupoNomes);
      return {
        valido: false,
        nivel: 'erro',
        mensagem: `${regra.mensagemErro} Nenhuma das colunas alternativas encontrada: ${grupoNomes}.`,
        faltando,
        encontrados,
        score: 0
      };
    }
    // tem algum — registrar encontrados
    for (const c of grupo) {
      if (temCampo(c) && !encontrados.includes(nomeFriendly(c))) {
        encontrados.push(nomeFriendly(c));
      }
    }
  }

  // Verificar desejáveis
  for (const c of regra.desejaveis || []) {
    if (temCampo(c)) {
      if (!encontrados.includes(nomeFriendly(c))) encontrados.push(nomeFriendly(c));
    } else {
      if (!faltando.includes(nomeFriendly(c))) faltando.push(nomeFriendly(c));
    }
  }

  // Score
  const total = encontrados.length + faltando.length;
  const score = total > 0 ? Math.round((encontrados.length / total) * 100) : 100;

  // Aviso especial para faturamento_clientes sem comandas/ticket
  let nivel = 'ok';
  let mensagem = 'Estrutura da planilha verificada. Pronto para importar.';

  if (tipoRelatorio === 'faturamento_clientes') {
    if (!temCampo('numero_comandas') && !temCampo('ticket_medio')) {
      nivel = 'aviso';
      mensagem = 'Aviso: colunas de Nº Comandas e Ticket Médio não encontradas. A análise financeira ficará incompleta.';
    }
  }

  if (faltando.length > 0 && nivel === 'ok') {
    nivel = 'aviso';
    const faltandoStr = faltando.slice(0, 3).join(', ') + (faltando.length > 3 ? '...' : '');
    mensagem = `Estrutura válida. Colunas não encontradas (opcionais): ${faltandoStr}.`;
  }

  return { valido: true, nivel, mensagem, faltando, encontrados, score };
}

module.exports = { validarEstruturaRelatorio };
