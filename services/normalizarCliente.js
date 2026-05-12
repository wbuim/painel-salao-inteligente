function removerAcentos(str) {
  if (!str) return '';
  return str.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function normalizarNome(nome) {
  if (!nome) return '';
  return removerAcentos(nome)
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizarCelular(tel) {
  if (!tel) return '';
  const nums = String(tel).replace(/\D/g, '');
  if (nums.length < 8) return '';
  // Remove código de país 55 se vier com 13 dígitos
  if (nums.length === 13 && nums.startsWith('55')) return nums.slice(2);
  if (nums.length === 12 && nums.startsWith('55')) return nums.slice(2);
  return nums;
}

function normalizarEmail(email) {
  if (!email) return '';
  return String(email).toLowerCase().trim();
}

function gerarChaveCliente(dados) {
  const celular = normalizarCelular(dados.celular || dados.telefone || '');
  const email = normalizarEmail(dados.email || '');
  const nome = normalizarNome(dados.nome || '');

  if (celular && celular.length >= 8) {
    return { chave: `CELULAR:${celular}`, origem: 'celular' };
  }
  if (email && email.includes('@')) {
    return { chave: `EMAIL:${email}`, origem: 'email' };
  }
  if (nome) {
    return { chave: `NOME:${nome}`, origem: 'nome' };
  }
  return null;
}

module.exports = {
  normalizarNome,
  normalizarCelular,
  normalizarEmail,
  gerarChaveCliente,
  removerAcentos
};
