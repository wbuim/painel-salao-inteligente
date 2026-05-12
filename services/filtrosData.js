const { obterPeriodoMesAtual } = require('./periodoPadrao');

function normalizarFiltrosData(query, opcoes = {}) {
  const dataRegex = /^\d{4}-\d{2}-\d{2}$/;
  const todos = query.todos === '1' || query.todos === 1;
  const inicioInformado = dataRegex.test(query.inicio || '') ? query.inicio : null;
  const fimInformado = dataRegex.test(query.fim || '') ? query.fim : null;
  const usarPeriodoPadrao = opcoes.mesAtualPadrao && !todos && !inicioInformado && !fimInformado;
  const periodoPadrao = usarPeriodoPadrao ? obterPeriodoMesAtual() : null;
  const inicio = todos ? null : (periodoPadrao ? periodoPadrao.inicio : inicioInformado);
  const fim = todos ? null : (periodoPadrao ? periodoPadrao.fim : fimInformado);

  return {
    dataInicio: inicio,
    dataFim: fim,
    aplicado: Boolean(inicio || fim),
    modoTodosDados: todos,
    origemPadrao: usarPeriodoPadrao ? 'mes-atual' : null,
    filtroEscolhido: Boolean(inicioInformado || fimInformado),
    query: {
      inicio: inicio || '',
      fim: fim || '',
      todos: todos ? '1' : ''
    }
  };
}

function normalizarDataParaISO(valor) {
  if (!valor) return null;

  if (valor instanceof Date) {
    if (isNaN(valor.getTime())) return null;
    return valor.toISOString().slice(0, 10);
  }

  if (typeof valor === 'number') {
    const base = Date.UTC(1899, 11, 30);
    const data = new Date(base + Math.round(valor) * 86400000);
    if (isNaN(data.getTime())) return null;
    return data.toISOString().slice(0, 10);
  }

  const str = String(valor).trim();
  if (!str) return null;

  const iso = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    const ano = Number(iso[1]);
    const mes = Number(iso[2]);
    const dia = Number(iso[3]);
    if (dataValida(ano, mes, dia)) return `${iso[1]}-${iso[2]}-${iso[3]}`;
    return null;
  }

  const br = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);
  if (br) {
    const dia = Number(br[1]);
    const mes = Number(br[2]);
    let ano = Number(br[3]);
    if (ano < 100) ano += ano >= 70 ? 1900 : 2000;
    if (!dataValida(ano, mes, dia)) return null;
    return `${String(ano).padStart(4, '0')}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
  }

  return null;
}

function dataValida(ano, mes, dia) {
  if (!ano || !mes || !dia || mes < 1 || mes > 12 || dia < 1 || dia > 31) return false;
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  return d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia;
}

function criarWhereData(alias, filtros) {
  const condicoes = [];
  const params = [];
  const campo = `${alias}.data_evento_iso`;

  if (filtros && filtros.dataInicio) {
    condicoes.push(`${campo} IS NOT NULL AND ${campo} >= ?`);
    params.push(filtros.dataInicio);
  }

  if (filtros && filtros.dataFim) {
    condicoes.push(`${campo} IS NOT NULL AND ${campo} <= ?`);
    params.push(filtros.dataFim);
  }

  return {
    clause: condicoes.length ? ` AND ${condicoes.join(' AND ')}` : '',
    params
  };
}

function formatarDataBR(data) {
  if (!data) return '';
  const partes = String(data).slice(0, 10).split('-');
  if (partes.length !== 3) return data;
  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

function criarQueryPeriodo(filtros, prefixo) {
  const params = new URLSearchParams();
  if (filtros && filtros.modoTodosDados) {
    params.set('todos', '1');
  } else if (filtros && filtros.aplicado) {
    if (filtros.dataInicio) params.set('inicio', filtros.dataInicio);
    if (filtros.dataFim) params.set('fim', filtros.dataFim);
  }
  const str = params.toString();
  if (!str) return '';
  return `${prefixo || '?'}${str}`;
}

module.exports = {
  normalizarFiltrosData,
  normalizarDataParaISO,
  criarWhereData,
  formatarDataBR,
  criarQueryPeriodo
};
