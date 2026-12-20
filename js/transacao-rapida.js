/* =========================================================
   transacao-rapida.js — lançamento rápido no Dashboard
   Botão "+ Nova transação" (ou a tecla N) abre um formulário curto:
   tipo, valor, descrição, categoria e data (hoje). A categoria usada
   da última vez em cada tipo já vem escolhida.
   Requer: avisos.js, utils.js, storage.js, categorias.js, transacao-dados.js.
   ========================================================= */

(() => {
  const dialogo = document.getElementById("transacao-rapida");
  const botaoAbrir = document.getElementById("botao-nova-transacao");
  if (!dialogo || !botaoAbrir) return;

  const form = document.getElementById("form-rapida");
  const campoValor = document.getElementById("rapida-valor");
  const campoDescricao = document.getElementById("rapida-descricao");
  const campoCategoria = document.getElementById("rapida-categoria");
  const campoData = document.getElementById("rapida-data");
  const mensagemErro = document.getElementById("rapida-erro");
  const botaoCancelar = document.getElementById("rapida-cancelar");
  const radiosTipo = form.querySelectorAll('input[name="tipo"]');

  const tipoEscolhido = () => form.querySelector('input[name="tipo"]:checked').value;

  /** Categorias do tipo escolhido, com a última usada já selecionada */
  function preencherCategorias() {
    const tipo = tipoEscolhido();
    const categorias = CATEGORIAS.filter((c) => c.tipo === tipo);
    campoCategoria.innerHTML = "";

    if (categorias.length === 0) {
      const vazia = document.createElement("option");
      vazia.value = "";
      vazia.textContent = "Sem categoria";
      campoCategoria.appendChild(vazia);
      return;
    }

    categorias.forEach((c) => {
      const opcao = document.createElement("option");
      opcao.value = c.id;
      opcao.textContent = c.nome;
      campoCategoria.appendChild(opcao);
    });

    const ultima = (lerConfig().ultimaCategoria || {})[tipo];
    if (categorias.some((c) => c.id === ultima)) campoCategoria.value = ultima;
  }

  function mostrarErro(texto, campo) {
    mensagemErro.textContent = texto;
    if (campo) campo.focus();
  }

  function abrir() {
    if (dialogo.open) return;
    form.reset(); // volta para "Despesa" e limpa os campos
    campoData.value = hojeISO();
    mensagemErro.textContent = "";
    preencherCategorias();
    dialogo.showModal();
    campoValor.focus();
  }

  /** Lembra a categoria usada, para já vir escolhida da próxima vez */
  function lembrarCategoria(tipo, categoriaId) {
    if (!categoriaId) return;
    const config = lerConfig();
    try {
      salvarConfig({ ...config, ultimaCategoria: { ...(config.ultimaCategoria || {}), [tipo]: categoriaId } });
    } catch {
      // gravar() já avisou o usuário; a transação em si é o que importa
    }
  }

  /** Campo que causou o erro, para o foco ir direto nele */
  function campoDoErro(erro) {
    if (/valor/i.test(erro)) return campoValor;
    if (/descri/i.test(erro)) return campoDescricao;
    if (/data/i.test(erro)) return campoData;
    return null;
  }

  function salvar(evento) {
    evento.preventDefault();

    const { dados, erro } = montarDadosTransacao({
      tipo: tipoEscolhido(),
      descricao: campoDescricao.value,
      valor: parseFloat(campoValor.value),
      data: campoData.value,
      categoriaId: campoCategoria.value,
      pagamento: "",
    });
    if (erro) {
      mostrarErro(erro, campoDoErro(erro));
      return;
    }

    try {
      salvarLista(STORAGE_CHAVES.transacoes, [
        ...lerLista(STORAGE_CHAVES.transacoes),
        { id: gerarId(), ...dados, recorrente: false },
      ]);
    } catch {
      return; // gravar() já avisou; o formulário continua aberto com os dados
    }

    lembrarCategoria(dados.tipo, dados.categoriaId);
    dialogo.close();

    const rotulo = dados.tipo === "receita" ? "Receita" : "Despesa";
    AVISOS.agendar(`${rotulo} de ${formatarMoeda(dados.valor)} salva.`);
    location.reload(); // o Dashboard recalcula totais, gráfico e últimas transações
  }

  /** Tecla N abre o formulário, a menos que a pessoa esteja digitando */
  function atalhoDoTeclado(evento) {
    if (evento.key?.toLowerCase() !== "n") return;
    if (evento.ctrlKey || evento.metaKey || evento.altKey) return;
    const alvo = evento.target;
    if (alvo.closest("input, textarea, select, [contenteditable]")) return;
    if (document.querySelector("dialog[open]")) return;
    evento.preventDefault();
    abrir();
  }

  botaoAbrir.addEventListener("click", abrir);
  form.addEventListener("submit", salvar);
  botaoCancelar.addEventListener("click", () => dialogo.close());
  radiosTipo.forEach((radio) => radio.addEventListener("change", preencherCategorias));
  campoValor.addEventListener("input", () => { mensagemErro.textContent = ""; });
  dialogo.addEventListener("click", (evento) => {
    if (evento.target === dialogo) dialogo.close(); // clique no fundo escurecido
  });
  document.addEventListener("keydown", atalhoDoTeclado);
})();
