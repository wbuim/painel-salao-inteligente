const MAPEAMENTOS = {
  nome: [
    'cliente', 'nome', 'nome do cliente', 'clientes', 'cliente/nome',
    'nome cliente', 'razao social', 'consumidor'
  ],
  celular: [
    'celular', 'telefone', 'telefone celular', 'fone', 'contato',
    'tel', 'whatsapp', 'fone celular', 'celular/whatsapp'
  ],
  email: [
    'email', 'e-mail', 'e mail', 'endereco email', 'endereço email'
  ],
  data: [
    'data', 'data de atendimento', 'data da comanda', 'data comanda',
    'data venda', 'data do servico', 'data do serviço', 'dt atendimento',
    'dt venda', 'data emissao', 'data emissão', 'data movimento',
    'ultima visita', 'data ultima visita', 'data da ultima visita',
    'data do atendimento'
  ],
  // Campo "servico" é usado para o nome do item/serviço/produto em todos os relatórios,
  // incluindo o campo "Item" do relatório 0180.
  servico: [
    'item', 'servico', 'serviço', 'produto', 'descricao', 'descrição',
    'nome do item', 'nome item', 'nome do produto', 'nome do servico',
    'nome do serviço', 'nome servico', 'nome produto',
    'descricao do servico', 'descrição do serviço'
  ],
  profissional: [
    'profissional', 'profissionais', 'colaborador', 'funcionario', 'funcionário',
    'atendente', 'operador', 'vendedor', 'profissional principal'
  ],
  valor: [
    'total', 'valor', 'valor total', 'total em servicos',
    'total em serviços', 'faturamento', 'preco', 'preço',
    'valor servico', 'valor serviço', 'subtotal',
    'total consumido', 'consumido', 'total gasto', 'receita'
  ],
  quantidade: [
    'qtd', 'quantidade', 'quant', 'qt', 'qtde',
    'numero de visitas', 'nr visitas', 'num visitas', 'visitas', 'n de visitas'
  ],
  numero_comandas: [
    'n comandas', 'no comandas', 'num comandas', 'numero comandas',
    'numero de comandas', 'comandas', 'n de comandas'
  ],
  // Número da comanda individual (Relatório 0180)
  // ATENÇÃO: não incluir variações muito curtas ('no', 'n°') pois causam falsos positivos
  numero_comanda: [
    'numero comanda', 'n comanda', 'num comanda',
    'numero da comanda', 'n da comanda',
    'no comanda', 'cod comanda', 'codigo comanda'
  ],
  // Tipo do item: Serviço ou Produto (Relatório 0180)
  // ATENÇÃO: NÃO incluir 'item' aqui — a coluna "Item" deve ir para o campo servico
  tipo_item: [
    'tipo', 'tipo item', 'tipo do item', 'tipo de item',
    'servico/produto', 'serviço/produto', 'servicoproduto',
    'categoria do item', 'servico produto', 'serviço produto',
    'tipo produto', 'tipo servico'
  ],
  ticket_medio: [
    'ticket medio', 'ticket', 'media', 'valor medio'
  ]
};

function normalizarChave(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s]/g, '')
    .trim();
}

/**
 * Detecta quais colunas do arquivo correspondem aos campos do sistema.
 *
 * Usa dois passes para evitar colisões entre campos similares (ex: "Item" vs "Tipo Item"):
 *
 * Passo 1 — correspondência EXATA após normalização.
 *   Cada header só pode ser atribuído a um campo; uma vez reivindicado, não pode
 *   ser reutilizado. Matches exatos têm prioridade absoluta.
 *
 * Passo 2 — correspondência por SUBSTRING (header contém a variação).
 *   Apenas para campos e headers ainda não resolvidos.
 *   Variação precisa ter >= 3 chars para evitar falsos positivos ("no", "qt", etc.).
 *
 * REMOVIDO: v.includes(norm) — essa direção inversa causava a coluna "Item"
 * mapear erroneamente para tipo_item via 'tipo item'.includes('item') = true.
 */
function detectarColunas(headers) {
  const mapa = {};
  const headersNorm = headers.map(h => ({ original: h, norm: normalizarChave(h) }));
  const headersUsados = new Set();

  // Passo 1: apenas correspondência exata (após normalização de ambos os lados)
  for (const [campo, variacoes] of Object.entries(MAPEAMENTOS)) {
    if (mapa[campo]) continue;
    const variacoesNorm = variacoes.map(v => normalizarChave(v));
    for (const { original, norm } of headersNorm) {
      if (mapa[campo]) break;
      if (headersUsados.has(original)) continue;
      if (variacoesNorm.some(normV => normV && norm === normV)) {
        mapa[campo] = original;
        headersUsados.add(original);
      }
    }
  }

  // Passo 2: correspondência por substring — só para o que ainda não foi resolvido
  for (const [campo, variacoes] of Object.entries(MAPEAMENTOS)) {
    if (mapa[campo]) continue;
    const variacoesNorm = variacoes.map(v => normalizarChave(v));
    for (const { original, norm } of headersNorm) {
      if (mapa[campo]) break;
      if (headersUsados.has(original)) continue;
      if (variacoesNorm.some(normV => normV.length >= 3 && norm.includes(normV))) {
        mapa[campo] = original;
        headersUsados.add(original);
      }
    }
  }

  return mapa;
}

module.exports = { detectarColunas, normalizarChave };
