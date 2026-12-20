/* =========================================================
   avisos.js — avisos na tela no lugar de alert/confirm/prompt
   - AVISOS.mostrar(texto, { tipo })       aviso que some sozinho
   - AVISOS.agendar(texto, { tipo })       aviso mostrado após recarregar a página
   - AVISOS.confirmar({ ... })             Promise<boolean>
   - AVISOS.pedir({ ... })                 Promise<string | null>
   Os diálogos usam <dialog> nativo: Esc fecha, o foco fica preso
   dentro dele e volta ao botão que o abriu.
   ========================================================= */

const AVISOS = (() => {
  const CHAVE_PENDENTE = "fincontrol.avisoPendente"; // sessionStorage
  const TIPOS = ["sucesso", "erro", "info"];
  const DURACAO_MS = { sucesso: 4000, info: 4000, erro: 8000 };
  const DURACAO_COM_ACAO_MS = 8000; // tempo para a pessoa perceber e clicar em "Desfazer"
  const SAIDA_MS = 250;

  const ICONES = { sucesso: "✓", erro: "!", info: "i" };

  let contadorDeIds = 0;
  const novoId = (prefixo) => `${prefixo}-${++contadorDeIds}`;

  function el(tag, classe, texto) {
    const no = document.createElement(tag);
    if (classe) no.className = classe;
    if (texto !== undefined) no.textContent = texto;
    return no;
  }

  // ---------- Aviso que some sozinho ----------

  function areaDeAvisos() {
    let area = document.getElementById("avisos");
    if (!area) {
      area = el("div", "avisos");
      area.id = "avisos";
      if (typeof area.showPopover === "function") area.popover = "manual";
      document.body.appendChild(area);
    }
    // Popover manual vai para a camada superior; reabrir o traz para a frente
    // de qualquer <dialog> aberto depois dele.
    if (typeof area.showPopover === "function") {
      if (area.matches(":popover-open")) area.hidePopover();
      area.showPopover();
    }
    return area;
  }

  /**
   * Mostra um aviso. Erros ficam mais tempo e são lidos na hora por leitores de tela.
   * `acao: { rotulo, aoClicar }` acrescenta um botão (ex.: "Desfazer") e deixa o
   * aviso mais tempo na tela; o tempo para enquanto o mouse ou o foco estão nele.
   */
  function mostrar(texto, { tipo = "info", acao = null } = {}) {
    const tipoFinal = TIPOS.includes(tipo) ? tipo : "info";
    const aviso = el("div", `aviso aviso--${tipoFinal}`);
    aviso.setAttribute("role", tipoFinal === "erro" ? "alert" : "status");

    const fechar = el("button", "aviso__fechar", "✕");
    fechar.type = "button";
    fechar.setAttribute("aria-label", "Fechar aviso");

    const icone = el("span", "aviso__icone", ICONES[tipoFinal]);
    icone.setAttribute("aria-hidden", "true");
    aviso.append(icone, el("p", "aviso__texto", String(texto)));
    let botaoAcao = null;
    if (acao && typeof acao.aoClicar === "function") {
      botaoAcao = el("button", "aviso__acao", acao.rotulo || "Desfazer");
      botaoAcao.type = "button";
      aviso.appendChild(botaoAcao);
    }
    aviso.appendChild(fechar);
    const area = areaDeAvisos();
    area.appendChild(aviso);

    let removido = false;
    const remover = () => {
      if (removido) return;
      removido = true;
      aviso.classList.add("aviso--saindo");
      setTimeout(() => aviso.remove(), SAIDA_MS);
    };
    fechar.addEventListener("click", remover);
    if (botaoAcao) {
      botaoAcao.addEventListener("click", () => {
        remover();
        acao.aoClicar();
      });
    }

    // Timer que pausa com mouse/foco em cima e recomeça quando sai
    const duracao = botaoAcao ? DURACAO_COM_ACAO_MS : DURACAO_MS[tipoFinal];
    let timer = setTimeout(remover, duracao);
    const pausar = () => clearTimeout(timer);
    const retomar = () => { clearTimeout(timer); timer = setTimeout(remover, duracao); };
    aviso.addEventListener("mouseenter", pausar);
    aviso.addEventListener("mouseleave", retomar);
    aviso.addEventListener("focusin", pausar);
    aviso.addEventListener("focusout", retomar);
  }

  /** Guarda um aviso para aparecer depois de recarregar (ex.: "Backup restaurado") */
  function agendar(texto, { tipo = "sucesso" } = {}) {
    try {
      sessionStorage.setItem(CHAVE_PENDENTE, JSON.stringify({ texto: String(texto), tipo }));
    } catch {
      // storage bloqueado: o aviso simplesmente não aparece
    }
  }

  function mostrarPendente() {
    let pendente = null;
    try {
      pendente = JSON.parse(sessionStorage.getItem(CHAVE_PENDENTE));
      sessionStorage.removeItem(CHAVE_PENDENTE);
    } catch {
      return;
    }
    if (pendente && typeof pendente.texto === "string") {
      mostrar(pendente.texto, { tipo: pendente.tipo });
    }
  }

  // ---------- Diálogos ----------

  /**
   * Monta um <dialog> modal e resolve com o `returnValue` de quem o fechou
   * ("ok" para confirmar, "" para cancelar/Esc/clique no fundo).
   * `montar(caixa, dialogo)` preenche o conteúdo e devolve quem recebe o foco.
   */
  function abrirDialogo(montar) {
    return new Promise((resolve) => {
      const dialogo = el("dialog", "dialogo");
      const caixa = el("form", "dialogo__caixa");
      caixa.method = "dialog";
      caixa.noValidate = true;
      dialogo.appendChild(caixa);

      const foco = montar(caixa, dialogo);
      document.body.appendChild(dialogo);

      dialogo.addEventListener("close", () => {
        resolve(dialogo.returnValue);
        dialogo.remove();
      });
      // clique no fundo escurecido = cancelar
      dialogo.addEventListener("click", (evento) => {
        if (evento.target === dialogo) dialogo.close("");
      });

      dialogo.showModal();
      if (foco) foco.focus();
    });
  }

  function titulo(caixa, dialogo, texto) {
    const h2 = el("h2", "dialogo__titulo", texto);
    h2.id = novoId("dialogo-titulo");
    dialogo.setAttribute("aria-labelledby", h2.id);
    caixa.appendChild(h2);
  }

  function botoes({ rotuloOk, rotuloCancelar, perigo }) {
    const linha = el("div", "dialogo__acoes");
    const cancelar = el("button", "botao botao--secundario", rotuloCancelar);
    cancelar.type = "button";
    cancelar.addEventListener("click", () => cancelar.closest("dialog").close(""));
    const ok = el("button", `botao${perigo ? " botao--perigo" : ""}`, rotuloOk);
    ok.type = "submit";
    ok.value = "ok";
    linha.append(cancelar, ok);
    return { linha, ok, cancelar };
  }

  /**
   * Pergunta antes de uma ação. `exigirTexto` obriga a digitar uma palavra
   * (ex.: "APAGAR") para liberar o botão — para ações sem volta.
   */
  function confirmar({
    titulo: textoTitulo = "Tem certeza?", mensagem = "", confirmar: rotuloOk = "Confirmar",
    cancelar: rotuloCancelar = "Cancelar", perigo = false, exigirTexto = null,
  } = {}) {
    return abrirDialogo((caixa, dialogo) => {
      titulo(caixa, dialogo, textoTitulo);
      if (mensagem) caixa.appendChild(el("p", "dialogo__texto", mensagem));

      const { linha, ok, cancelar } = botoes({ rotuloOk, rotuloCancelar, perigo });
      let foco = perigo ? cancelar : ok; // ação perigosa: o foco começa em "Cancelar"

      if (exigirTexto) {
        const campo = el("input", "dialogo__campo");
        campo.type = "text";
        campo.autocomplete = "off";
        campo.placeholder = exigirTexto;
        campo.setAttribute("aria-label", `Digite ${exigirTexto} para confirmar`);
        ok.disabled = true;
        campo.addEventListener("input", () => { ok.disabled = campo.value !== exigirTexto; });
        const instrucao = el("p", "dialogo__texto");
        instrucao.append("Para confirmar, digite ", el("strong", "", exigirTexto), ":");
        caixa.append(instrucao, campo);
        foco = campo;
      }
      caixa.appendChild(linha);
      return foco;
    }).then((valor) => valor === "ok");
  }

  /**
   * Pede um texto (ex.: um valor). `validar(texto)` devolve a mensagem de
   * erro ou null; o erro aparece no próprio diálogo, sem fechá-lo.
   * Resolve com o texto digitado, ou null se cancelou.
   */
  function pedir({
    titulo: textoTitulo = "Informe", mensagem = "", rotulo = "", placeholder = "",
    inputmode = "text", confirmar: rotuloOk = "Confirmar", validar = () => null,
  } = {}) {
    let digitado = null;
    return abrirDialogo((caixa, dialogo) => {
      titulo(caixa, dialogo, textoTitulo);
      if (mensagem) caixa.appendChild(el("p", "dialogo__texto", mensagem));

      const campo = el("input", "dialogo__campo");
      campo.type = "text";
      campo.inputMode = inputmode;
      campo.placeholder = placeholder;
      campo.autocomplete = "off";
      campo.id = novoId("dialogo-campo");
      const etiqueta = el("label", "dialogo__rotulo", rotulo || textoTitulo);
      etiqueta.htmlFor = campo.id;
      const erro = el("p", "dialogo__erro");
      erro.setAttribute("role", "alert");

      const { linha, ok } = botoes({ rotuloOk, rotuloCancelar: "Cancelar", perigo: false });
      ok.addEventListener("click", (evento) => {
        const problema = validar(campo.value);
        if (problema) {
          evento.preventDefault(); // mantém o diálogo aberto
          erro.textContent = problema;
          campo.setAttribute("aria-invalid", "true");
          campo.focus();
          return;
        }
        digitado = campo.value;
      });
      caixa.append(etiqueta, campo, erro, linha);
      return campo;
    }).then((valor) => (valor === "ok" ? digitado : null));
  }

  // "load" vem depois de todos os DOMContentLoaded: se um diálogo (ex.: boas-vindas)
  // abrir ao carregar, o aviso é mostrado por último e fica na frente dele.
  window.addEventListener("load", mostrarPendente);

  return Object.freeze({ mostrar, agendar, confirmar, pedir });
})();
