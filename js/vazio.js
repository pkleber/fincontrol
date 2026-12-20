/* =========================================================
   vazio.js — botões dos estados vazios (componente .vazio)
   Um estado vazio ensina o próximo passo e traz um botão que:
   - data-foco="#campo"   leva até o campo do formulário da página
   - data-abrir="#botao"  aciona outro botão (ex.: o lançamento rápido)
   ========================================================= */

(() => {
  const DESTAQUE_CLASSE = "painel--destaque";

  function irParaCampo(seletor) {
    const campo = document.querySelector(seletor);
    if (!campo) return;

    const reduzirMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    campo.scrollIntoView({ behavior: reduzirMovimento ? "auto" : "smooth", block: "center" });
    campo.focus({ preventScroll: true });

    // Pisca o painel do formulário para mostrar onde a pessoa caiu
    const painel = campo.closest(".painel");
    if (painel) {
      painel.classList.remove(DESTAQUE_CLASSE);
      void painel.offsetWidth; // reinicia a animação se clicar de novo
      painel.classList.add(DESTAQUE_CLASSE);
      // animationend dos campos filhos também sobe até aqui: só vale o do próprio painel
      const aoTerminar = (evento) => {
        if (evento.animationName !== "painel-destaque") return;
        painel.classList.remove(DESTAQUE_CLASSE);
        painel.removeEventListener("animationend", aoTerminar);
      };
      painel.addEventListener("animationend", aoTerminar);
    }
  }

  document.addEventListener("click", (evento) => {
    const gatilho = evento.target.closest("[data-foco], [data-abrir]");
    if (!gatilho) return;

    if (gatilho.dataset.abrir) {
      const botao = document.querySelector(gatilho.dataset.abrir);
      if (botao) botao.click();
      return;
    }
    irParaCampo(gatilho.dataset.foco);
  });
})();
