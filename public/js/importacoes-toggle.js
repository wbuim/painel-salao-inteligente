(function () {
  function aplicarEstado(lista, expandido) {
    var limite = Number(lista.dataset.limit || 3);
    var nome = lista.dataset.collapsibleList;
    var itens = Array.prototype.slice.call(lista.querySelectorAll('[data-collapsible-item]'));
    var indiceVisivel = 0;

    itens.forEach(function (item) {
      indiceVisivel += 1;
      var ocultar = !expandido && indiceVisivel > limite;
      item.classList.toggle('collapsible-hidden', ocultar);

      var relacionado = item.nextElementSibling;
      while (relacionado && relacionado.hasAttribute('data-collapsible-related')) {
        relacionado.classList.toggle('collapsible-hidden', ocultar);
        relacionado = relacionado.nextElementSibling;
      }
    });

    var botao = document.querySelector('.js-toggle-list[data-target="' + nome + '"]');
    if (botao) {
      botao.textContent = expandido ? botao.dataset.labelLess : botao.dataset.labelMore;
      botao.setAttribute('aria-expanded', expandido ? 'true' : 'false');
    }

    var resumo = document.querySelector('[data-summary-for="' + nome + '"]');
    if (resumo) {
      resumo.textContent = expandido ? resumo.dataset.expandedText : resumo.dataset.collapsedText;
    }
  }

  function inicializarLista(lista) {
    var nome = lista.dataset.collapsibleList;
    var botao = document.querySelector('.js-toggle-list[data-target="' + nome + '"]');
    lista.dataset.expanded = 'false';
    aplicarEstado(lista, false);

    if (!botao) return;
    botao.addEventListener('click', function () {
      var expandido = lista.dataset.expanded === 'true';
      lista.dataset.expanded = expandido ? 'false' : 'true';
      aplicarEstado(lista, !expandido);
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    var listas = document.querySelectorAll('[data-collapsible-list]');
    listas.forEach(inicializarLista);
  });
})();
