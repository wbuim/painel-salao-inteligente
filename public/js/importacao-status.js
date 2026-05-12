(function () {
  var container = document.getElementById('status-container');
  if (!container) return;

  var jobId = container.dataset.jobId;
  var FINAIS = ['concluido', 'parcial', 'erro'];
  var intervalo = null;

  function statusBadge(s) {
    return '<span class="badge badge-' + s + '">' + s.toUpperCase() + '</span>';
  }

  function fmt(v) {
    return (v == null || v === 0) ? '—' : v;
  }

  function fmtNumero(v) {
    return Number(v || 0).toLocaleString('pt-BR');
  }

  function atualizar(data) {
    var job = data.job;
    var arquivos = data.arquivos;

    // Cards
    var elStatus = document.getElementById('js-status');
    if (elStatus) elStatus.innerHTML = statusBadge(job.status);

    var elArq = document.getElementById('js-arquivos');
    if (elArq) elArq.textContent = job.arquivos_processados + '/' + job.total_arquivos;

    var linhasTotal = Number(job.linhas_total || 0);
    var linhasProcessadas = Number(job.linhas_processadas || 0);

    var elProc = document.getElementById('js-linhas-processadas');
    if (elProc) elProc.textContent = fmtNumero(linhasProcessadas) + '/' + fmtNumero(linhasTotal);

    var elImp = document.getElementById('js-linhas-importadas');
    if (elImp) elImp.textContent = fmtNumero(job.linhas_importadas);

    var elDup = document.getElementById('js-linhas-dup');
    if (elDup) elDup.textContent = fmtNumero(job.linhas_duplicadas);

    // Progresso
    var pct = job.progresso_percentual || 0;
    if (job.status === 'processando' && pct === 0 && linhasProcessadas > 0 && linhasTotal > 0) {
      pct = Math.min(99, Math.floor((linhasProcessadas / linhasTotal) * 100));
    }
    var bar = document.getElementById('js-progresso-bar');
    if (bar) bar.style.width = pct + '%';

    var elPct = document.getElementById('js-pct');
    if (elPct) elPct.textContent = pct + '%';

    var elAtual = document.getElementById('js-arquivo-atual');
    if (elAtual) {
      if (job.status === 'processando' && linhasProcessadas > 0 && linhasTotal > 0) {
        elAtual.textContent = 'Processando: ' + fmtNumero(linhasProcessadas) + ' de ' + fmtNumero(linhasTotal) + ' linhas';
      } else if (job.arquivo_atual) {
        elAtual.textContent = 'Processando: ' + job.arquivo_atual;
      } else if (job.mensagem) {
        elAtual.textContent = job.mensagem;
      } else if (job.status === 'pendente') {
        elAtual.textContent = 'Aguardando início…';
      } else {
        elAtual.textContent = '';
      }
    }

    // Tabela de arquivos
    if (arquivos && arquivos.length) {
      arquivos.forEach(function (arq) {
        var row = document.getElementById('js-file-row-' + arq.id);
        if (!row) return;

        var cells = row.querySelectorAll('td');
        if (cells[1]) cells[1].innerHTML = statusBadge(arq.status);
        if (cells[2]) cells[2].textContent = arq.linhas_processadas > 0 && arq.linhas_total > 0 ? fmtNumero(arq.linhas_processadas) + '/' + fmtNumero(arq.linhas_total) : fmt(arq.linhas_total);
        if (cells[3]) cells[3].textContent = arq.linhas_importadas > 0 ? fmtNumero(arq.linhas_importadas) : '—';
        if (cells[4]) cells[4].textContent = arq.linhas_duplicadas > 0 ? fmtNumero(arq.linhas_duplicadas) : '—';
        if (cells[5]) cells[5].textContent = arq.linhas_erro > 0 ? fmtNumero(arq.linhas_erro) : '—';
        if (cells[6]) cells[6].textContent = arq.mensagem || '';
      });
    }

    // Finalizado
    if (FINAIS.indexOf(job.status) !== -1) {
      if (intervalo) { clearInterval(intervalo); intervalo = null; }
      var acaoFinal = document.getElementById('js-acao-final');
      if (acaoFinal) acaoFinal.style.display = '';
    }
  }

  function poll() {
    fetch('/importacoes/jobs/' + jobId + '/status')
      .then(function (r) { return r.json(); })
      .then(function (data) { atualizar(data); })
      .catch(function () {});
  }

  // Verificar estado inicial imediatamente
  poll();

  // Só iniciar polling se não estiver em estado final
  var statusInicial = container.querySelector('#js-status .badge');
  var statusTexto = statusInicial ? statusInicial.textContent.toLowerCase() : '';
  if (FINAIS.indexOf(statusTexto) === -1) {
    intervalo = setInterval(poll, 2000);
  } else {
    var acaoFinal = document.getElementById('js-acao-final');
    if (acaoFinal) acaoFinal.style.display = '';
  }
})();
