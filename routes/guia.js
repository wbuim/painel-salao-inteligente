const express = require('express');
const router = express.Router();
const { listarRelatorios } = require('../services/relatorios');

router.get('/', (req, res) => {
  res.render('guia', {
    relatorios: listarRelatorios(),
    usuario: req.session.usuario
  });
});

module.exports = router;
