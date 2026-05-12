// Feedback visual no formulário de importação
(function () {
  const form = document.getElementById('formImport');
  const btn = document.getElementById('btnImportar');
  if (form && btn) {
    form.addEventListener('submit', function () {
      btn.textContent = 'Importando arquivos... aguarde';
      btn.disabled = true;
    });
  }

  // Auto-hide alerts após 6s
  const alerts = document.querySelectorAll('.alert-sucesso, .alert-erro');
  alerts.forEach(a => {
    setTimeout(() => {
      a.style.transition = 'opacity 0.5s';
      a.style.opacity = '0';
      setTimeout(() => a.remove(), 500);
    }, 6000);
  });
})();
