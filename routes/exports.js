const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const { exportarOportunidades, exportarBaseClientes } = require('../services/exportarExcel');

const EXPORTS_DIR = path.join(__dirname, '..', 'exports');

router.get('/oportunidades.xlsx', (req, res) => {
  try {
    const outputPath = path.join(EXPORTS_DIR, `oportunidades_${Date.now()}.xlsx`);
    exportarOportunidades(outputPath);
    res.download(outputPath, 'oportunidades.xlsx', (err) => {
      if (!err) {
        try { fs.unlinkSync(outputPath); } catch (_) {}
      }
    });
  } catch (err) {
    console.error('Erro ao exportar oportunidades:', err);
    res.render('erro', { mensagem: 'Erro ao gerar exportação.', detalhe: err.message });
  }
});

router.get('/base-clientes.xlsx', (req, res) => {
  try {
    const outputPath = path.join(EXPORTS_DIR, `base_clientes_${Date.now()}.xlsx`);
    exportarBaseClientes(outputPath);
    res.download(outputPath, 'base-clientes.xlsx', (err) => {
      if (!err) {
        try { fs.unlinkSync(outputPath); } catch (_) {}
      }
    });
  } catch (err) {
    console.error('Erro ao exportar base:', err);
    res.render('erro', { mensagem: 'Erro ao gerar exportação.', detalhe: err.message });
  }
});

module.exports = router;
