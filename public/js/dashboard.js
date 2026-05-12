(function () {
  'use strict';

  var data = window.DASHBOARD_CHART_DATA;
  if (!data) return;

  var PALETTE = [
    'rgba(124, 58, 237, 0.72)',
    'rgba(2, 132, 199, 0.72)',
    'rgba(5, 150, 105, 0.72)',
    'rgba(217, 119, 6, 0.72)',
    'rgba(99, 102, 241, 0.72)',
    'rgba(236, 72, 153, 0.72)',
    'rgba(20, 184, 166, 0.72)',
    'rgba(234, 88, 12, 0.72)'
  ];

  var PALETTE_BORDER = [
    'rgba(124, 58, 237, 1)',
    'rgba(2, 132, 199, 1)',
    'rgba(5, 150, 105, 1)',
    'rgba(217, 119, 6, 1)',
    'rgba(99, 102, 241, 1)',
    'rgba(236, 72, 153, 1)',
    'rgba(20, 184, 166, 1)',
    'rgba(234, 88, 12, 1)'
  ];

  Chart.defaults.font.family = "'Segoe UI', system-ui, -apple-system, sans-serif";
  Chart.defaults.font.size = 12;
  Chart.defaults.color = '#6b7280';

  function paletteColors(count) {
    var bg = [];
    var border = [];
    for (var i = 0; i < count; i++) {
      bg.push(PALETTE[i % PALETTE.length]);
      border.push(PALETTE_BORDER[i % PALETTE_BORDER.length]);
    }
    return { bg: bg, border: border };
  }

  function renderBar(id, labels, values, title) {
    var canvas = document.getElementById(id);
    if (!canvas) return;
    if (!labels || !values || !values.some(function (v) { return v > 0; })) {
      showEmpty(canvas);
      return;
    }
    var colors = paletteColors(values.length);
    new Chart(canvas, {
      type: 'bar',
      data: {
        labels: labels,
        datasets: [{
          label: title,
          data: values,
          backgroundColor: colors.bg,
          borderColor: colors.border,
          borderWidth: 1.5,
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: function (ctx) {
                return ' ' + ctx.parsed.y + ' clientes';
              }
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { maxRotation: 35, minRotation: 0, font: { size: 11 } }
          },
          y: {
            beginAtZero: true,
            grid: { color: 'rgba(0,0,0,0.05)' },
            ticks: { precision: 0, font: { size: 11 } }
          }
        }
      }
    });
  }

  function renderBarHorizontal(id, labels, values, title) {
    var canvas = document.getElementById(id);
    if (!canvas) return;
    if (!labels || !values || !values.some(function (v) { return v > 0; })) {
      showEmpty(canvas);
      return;
    }
    var colors = paletteColors(values.length);
    new Chart(canvas, {
      type: 'bar',
      data: {
        labels: labels,
        datasets: [{
          label: title,
          data: values,
          backgroundColor: colors.bg,
          borderColor: colors.border,
          borderWidth: 1.5,
          borderRadius: 6
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: function (ctx) {
                return ' ' + ctx.parsed.x + ' clientes';
              }
            }
          }
        },
        scales: {
          x: {
            beginAtZero: true,
            grid: { color: 'rgba(0,0,0,0.05)' },
            ticks: { precision: 0, font: { size: 11 } }
          },
          y: {
            grid: { display: false },
            ticks: { font: { size: 11 } }
          }
        }
      }
    });
  }

  function renderDoughnut(id, labels, values) {
    var canvas = document.getElementById(id);
    if (!canvas) return;
    if (!labels || !values || !values.some(function (v) { return v > 0; })) {
      showEmpty(canvas);
      return;
    }
    var colors = paletteColors(values.length);
    new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels: labels,
        datasets: [{
          data: values,
          backgroundColor: colors.bg,
          borderColor: colors.border,
          borderWidth: 2,
          hoverOffset: 8
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        cutout: '60%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              boxWidth: 12,
              padding: 14,
              font: { size: 12 }
            }
          },
          tooltip: {
            callbacks: {
              label: function (ctx) {
                return ' ' + ctx.label + ': ' + ctx.parsed + ' clientes';
              }
            }
          }
        }
      }
    });
  }

  function formatMoeda(valor, casas) {
    return 'R$ ' + Number(valor || 0).toLocaleString('pt-BR', {
      minimumFractionDigits: casas == null ? 2 : casas,
      maximumFractionDigits: casas == null ? 2 : casas
    });
  }

  function renderDoughnutMoeda(id, labels, values) {
    var canvas = document.getElementById(id);
    if (!canvas) return;
    if (!labels || !values || !values.some(function (v) { return v > 0; })) {
      showEmpty(canvas);
      return;
    }
    var colors = paletteColors(values.length);
    new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels: labels,
        datasets: [{
          data: values,
          backgroundColor: colors.bg,
          borderColor: colors.border,
          borderWidth: 2,
          hoverOffset: 8
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        cutout: '60%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: { boxWidth: 12, padding: 14, font: { size: 12 } }
          },
          tooltip: {
            callbacks: {
              label: function (ctx) {
                return ' ' + ctx.label + ': ' + formatMoeda(ctx.parsed);
              }
            }
          }
        }
      }
    });
  }

  function renderBarHorizontalMoeda(id, labels, values, title) {
    var canvas = document.getElementById(id);
    if (!canvas) return;
    if (!labels || !values || !values.some(function (v) { return v > 0; })) {
      showEmpty(canvas);
      return;
    }
    var colors = paletteColors(values.length);
    new Chart(canvas, {
      type: 'bar',
      data: {
        labels: labels,
        datasets: [{
          label: title,
          data: values,
          backgroundColor: colors.bg,
          borderColor: colors.border,
          borderWidth: 1.5,
          borderRadius: 4
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: function (ctx) {
                return ' ' + formatMoeda(ctx.parsed.x);
              }
            }
          }
        },
        scales: {
          x: {
            beginAtZero: true,
            grid: { color: 'rgba(0,0,0,0.05)' },
            ticks: {
              font: { size: 10 },
              callback: function (v) { return formatMoeda(v, 0); }
            }
          },
          y: {
            grid: { display: false },
            ticks: { font: { size: 10 } }
          }
        }
      }
    });
  }

  function showEmpty(canvas) {
    var parent = canvas.parentNode;
    if (!parent) return;
    var msg = document.createElement('p');
    msg.className = 'chart-empty';
    msg.textContent = 'Sem dados suficientes para exibir o gráfico.';
    parent.replaceChild(msg, canvas);
  }

  // 1. Oportunidades comerciais
  if (data.oportunidades) {
    renderBar('chart-oportunidades', data.oportunidades.labels, data.oportunidades.values, 'Oportunidades Comerciais');
  }

  // 2. Clientes por tipo de consumo
  if (data.consumo) {
    renderDoughnut('chart-consumo', data.consumo.labels, data.consumo.values);
  }

  // 3. Potencial de Home Care
  if (data.homecare) {
    renderBarHorizontal('chart-homecare', data.homecare.labels, data.homecare.values, 'Potencial de Home Care');
  }

  // 4. Relatórios importados por tipo
  if (data.importacoes) {
    renderBar('chart-importacoes', data.importacoes.labels, data.importacoes.values, 'Importações por Tipo');
  }

  // 5. Qualidade da base
  if (data.qualidadeBase) {
    var qb = data.qualidadeBase;
    renderDoughnut('chart-qualidade',
      ['Com celular', 'Sem celular'],
      [qb.comCelular, qb.semCelular]
    );
  }

  // 6. Clientes estratégicas (financeiro)
  if (data.estrategicas) {
    renderBar('chart-estrategicas', data.estrategicas.labels, data.estrategicas.values, 'Clientes Estratégicas');
  }

  // 7-11. Gráficos do Relatório 0180
  if (data.vendasDetalhadas) {
    var vd = data.vendasDetalhadas;

    // 7. Serviços x Produtos — rosca
    if (vd.servicosProdutos) {
      renderDoughnutMoeda(
        'chart-0180-servicos-produtos',
        vd.servicosProdutos.labels,
        vd.servicosProdutos.values
      );
    }

    // 8. Comandas por tipo — barras
    if (vd.comandasTipo) {
      renderBar('chart-0180-comandas-tipo', vd.comandasTipo.labels, vd.comandasTipo.values, 'Comandas');
    }

    // 9. Top serviços — barras horizontais
    if (vd.topServicos) {
      renderBarHorizontalMoeda('chart-0180-top-servicos', vd.topServicos.labels, vd.topServicos.values, 'Faturamento');
    }

    // 10. Top produtos — barras horizontais
    if (vd.topProdutos) {
      renderBarHorizontalMoeda('chart-0180-top-produtos', vd.topProdutos.labels, vd.topProdutos.values, 'Faturamento');
    }

    // 11. Top profissionais — barras horizontais
    if (vd.topProfissionais) {
      renderBarHorizontalMoeda('chart-0180-top-profissionais', vd.topProfissionais.labels, vd.topProfissionais.values, 'Faturamento');
    }
  }

})();
