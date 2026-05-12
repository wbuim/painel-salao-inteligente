const express = require('express');
const router = express.Router();

router.get('/login', (req, res) => {
  if (req.session && req.session.logado) return res.redirect('/dashboard');
  res.render('login', { erro: req.flash('erro') });
});

router.post('/login', (req, res) => {
  const { usuario, senha } = req.body;
  const adminUser = process.env.ADMIN_USER || 'admin';
  const adminPass = process.env.ADMIN_PASS || '';

  if (!adminPass) {
    req.flash('erro', 'Servidor não configurado. Defina ADMIN_PASS no arquivo .env');
    return res.redirect('/login');
  }

  if (usuario === adminUser && senha === adminPass) {
    req.session.logado = true;
    req.session.usuario = usuario;
    return res.redirect('/dashboard');
  }

  req.flash('erro', 'Usuário ou senha incorretos.');
  res.redirect('/login');
});

router.get('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/login');
  });
});

module.exports = router;
