function obterPeriodoMesAtual(agora = new Date()) {
  const ano = agora.getFullYear();
  const mes = String(agora.getMonth() + 1).padStart(2, '0');
  const dia = String(agora.getDate()).padStart(2, '0');

  return {
    inicio: `${ano}-${mes}-01`,
    fim: `${ano}-${mes}-${dia}`
  };
}

module.exports = { obterPeriodoMesAtual };
