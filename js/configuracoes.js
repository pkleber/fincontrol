/* =========================================================
   configuracoes.js — tema, CDI, categorias e backup (Fase 6)
   ========================================================= */

// ---------- Elementos ----------
const configNome = document.getElementById("config-nome");
const configTema = document.getElementById("config-tema");
const configCdiGeral = document.getElementById("config-cdi-geral");
const formCategoria = document.getElementById("form-categoria");
const catNome = document.getElementById("cat-nome");
const catTipo = document.getElementById("cat-tipo");
const listaCatDespesa = document.getElementById("lista-cat-despesa");
const listaCatReceita = document.getElementById("lista-cat-receita");
const botaoBackup = document.getElementById("botao-backup");
const inputImportar = document.getElementById("input-importar");
const botaoLimpar = document.getElementById("botao-limpar");

// ---------- Tema ----------

function carregarTema() {
  configTema.value = lerConfig().tema || "claro";
}

function salvarTema() {
  const config = lerConfig();
  config.tema = configTema.value;
  salvarConfig(config);

  // Reaplica na hora, sem precisar recarregar a página (função do tema.js)
  aplicarTema(config.tema);
}

// ---------- Nome (saudação do Dashboard) ----------

function carregarNome() {
  configNome.value = normalizarNome(lerConfig().nome);
}

/** Salva o nome; campo vazio remove o nome e a saudação fica genérica */
function salvarNome() {
  const nome = normalizarNome(configNome.value);
  const { nome: _anterior, ...semNome } = lerConfig();
  try {
    salvarConfig(nome ? { ...semNome, nome } : semNome);
  } catch {
    return; // gravar() já avisou o usuário
  }
  configNome.value = nome;
}

// ---------- CDI ----------

function carregarCdiGeral() {
  const cdi = lerConfig().cdiAnual;
  configCdiGeral.value = typeof cdi === "number" ? cdi : "";
}

function salvarCdiGeral() {
  const valor = parseFloat(configCdiGeral.value);
  if (isNaN(valor) || valor < 0) {
    AVISOS.mostrar("Informe uma taxa de CDI válida (número maior ou igual a zero).", { tipo: "erro" });
    carregarCdiGeral(); // volta ao último valor salvo
    return;
  }

  const config = lerConfig();
  config.cdiAnual = valor;
  salvarConfig(config);
}

// ---------- Categorias ----------

function renderizarCategorias() {
  const categorias = lerLista(STORAGE_CHAVES.categorias);

  listaCatDespesa.innerHTML = "";
  listaCatReceita.innerHTML = "";

  categorias.forEach((cat) => {
    const item = document.createElement("li");
    item.innerHTML = `
      <span>${escaparHtml(cat.nome)}</span>
      <button class="botao botao--excluir" data-acao="excluir-categoria" data-id="${escaparHtml(cat.id)}"
              aria-label="Excluir categoria ${escaparHtml(cat.nome)}">✕</button>
    `;
    (cat.tipo === "despesa" ? listaCatDespesa : listaCatReceita).appendChild(item);
  });
}

function adicionarCategoria(evento) {
  evento.preventDefault();

  const categorias = lerLista(STORAGE_CHAVES.categorias);
  const nome = catNome.value.trim();
  if (!nome) {
    AVISOS.mostrar("Informe o nome da categoria.", { tipo: "erro" });
    return;
  }

  const duplicada = categorias.some(
    (c) => c.tipo === catTipo.value && c.nome.toLowerCase() === nome.toLowerCase()
  );
  if (duplicada) {
    AVISOS.mostrar("Já existe uma categoria com esse nome para esse tipo.", { tipo: "erro" });
    return;
  }

  categorias.push({ id: gerarId(), nome, tipo: catTipo.value });
  salvarLista(STORAGE_CHAVES.categorias, categorias);
  formCategoria.reset();
  renderizarCategorias();
  AVISOS.mostrar(`Categoria "${nome}" adicionada.`, { tipo: "sucesso" });
}

async function excluirCategoria(id) {
  const transacoes = lerLista(STORAGE_CHAVES.transacoes);
  const vinculadas = transacoes.filter((t) => t.categoriaId === id).length;

  const mensagem = vinculadas > 0
    ? `${vinculadas} transação(ões) usam esta categoria e ficarão "sem categoria". Excluir mesmo assim?`
    : "Esta ação não pode ser desfeita.";
  const confirmado = await AVISOS.confirmar({
    titulo: "Excluir esta categoria?", mensagem, confirmar: "Excluir", perigo: true,
  });
  if (!confirmado) return;

  // Desvincula as transações (não as apaga — histórico preservado)
  transacoes.forEach((t) => { if (t.categoriaId === id) t.categoriaId = null; });
  salvarLista(STORAGE_CHAVES.transacoes, transacoes);

  const orcamentos = lerLista(STORAGE_CHAVES.orcamentos).filter((o) => o.categoriaId !== id);
  salvarLista(STORAGE_CHAVES.orcamentos, orcamentos);

  const categorias = lerLista(STORAGE_CHAVES.categorias).filter((c) => c.id !== id);
  salvarLista(STORAGE_CHAVES.categorias, categorias);
  renderizarCategorias();
  AVISOS.mostrar("Categoria excluída.", { tipo: "sucesso" });
}

// ---------- Backup ----------

/** Exporta todos os dados do app em um único arquivo JSON */
async function exportarBackup() {
  const backup = { app: "FinControl", versao: 1, geradoEm: new Date().toISOString() };

  const corrompidas = [];
  Object.entries(STORAGE_CHAVES).forEach(([nome, chave]) => {
    const bruto = localStorage.getItem(chave);
    if (bruto === null) return;
    try {
      backup[nome] = JSON.parse(bruto);
    } catch (erro) {
      console.error(`FinControl: dados corrompidos em "${chave}"`, erro);
      corrompidas.push(nome);
    }
  });

  // Não gera um backup incompleto sem avisar
  if (corrompidas.length > 0) {
    const continuar = await AVISOS.confirmar({
      titulo: "Backup incompleto",
      mensagem: `Não foi possível ler: ${corrompidas.join(", ")} (dados corrompidos). ` +
        "Exportar o backup sem essas partes?",
      confirmar: "Exportar assim mesmo",
    });
    if (!continuar) return;
  }

  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: "application/json",
  });
  baixarArquivo(blob, `fincontrol_backup_${hojeISO()}.json`);
  AVISOS.mostrar("Backup gerado. Guarde o arquivo em local seguro.", { tipo: "sucesso" });
}

/**
 * Devolve ao localStorage os valores brutos guardados antes da importação.
 * Primeiro libera o espaço do backup parcial, depois regrava a cópia.
 */
function restaurarCopia(copia) {
  copia.forEach(([chave]) => localStorage.removeItem(chave));
  copia.forEach(([chave, bruto]) => {
    if (bruto !== null) localStorage.setItem(chave, bruto);
  });
}

/** Maior backup aceito: o localStorage inteiro tem ~5 MB, mais que isso não caberia */
const BACKUP_MAX_BYTES = 5 * 1024 * 1024;

/** Restaura um backup, substituindo os dados atuais */
function importarBackup(evento) {
  const arquivo = evento.target.files[0];
  if (!arquivo) return;
  if (arquivo.size > BACKUP_MAX_BYTES) {
    AVISOS.mostrar("Arquivo grande demais para ser um backup do FinControl (máximo 5 MB).", { tipo: "erro" });
    evento.target.value = "";
    return;
  }

  const leitor = new FileReader();
  leitor.onload = async () => {
    let backup;
    try {
      backup = JSON.parse(leitor.result);
    } catch {
      AVISOS.mostrar("Arquivo inválido: não foi possível ler o JSON.", { tipo: "erro" });
      return;
    }

    // Valida TUDO antes de mexer nos dados atuais
    const problemas = validarBackup(backup);
    if (problemas.length > 0) {
      const lista = problemas.slice(0, 5).join("\n• ");
      const mais = problemas.length > 5 ? `\n…e mais ${problemas.length - 5} problema(s).` : "";
      AVISOS.mostrar(`Backup recusado — nada foi alterado.\n• ${lista}${mais}`, { tipo: "erro" });
      return;
    }

    const confirmado = await AVISOS.confirmar({
      titulo: "Importar este backup?",
      mensagem: "TODOS os dados atuais serão SUBSTITUÍDOS. " +
        "O que não estiver no arquivo (ex.: metas e caixinhas, em backups antigos) será apagado.",
      confirmar: "Substituir meus dados", perigo: true,
    });
    if (!confirmado) return;

    // Cópia dos dados atuais: se a gravação falhar no meio, nada se perde
    const copiaAtual = Object.values(STORAGE_CHAVES).map((chave) => [chave, localStorage.getItem(chave)]);

    try {
      // Substituição completa: limpa tudo e grava só o que veio no backup
      Object.values(STORAGE_CHAVES).forEach((chave) => localStorage.removeItem(chave));
      Object.entries(STORAGE_CHAVES).forEach(([nome, chave]) => {
        if (backup[nome] !== undefined) gravar(chave, backup[nome]);
      });
    } catch (erro) {
      restaurarCopia(copiaAtual);
      console.error("FinControl: falha ao importar o backup", erro);
      AVISOS.mostrar("A importação falhou e foi desfeita: seus dados anteriores foram mantidos.", { tipo: "erro" });
      return;
    }

    AVISOS.agendar("Backup restaurado com sucesso!"); // aparece depois do reload
    location.reload();
  };
  leitor.onerror = () => AVISOS.mostrar("Não foi possível ler o arquivo selecionado.", { tipo: "erro" });
  leitor.readAsText(arquivo);
  evento.target.value = ""; // permite importar o mesmo arquivo de novo
}

// ---------- Zona de perigo ----------

async function limparTudo() {
  const confirmado = await AVISOS.confirmar({
    titulo: "Apagar todos os dados?",
    mensagem: "Isso apaga TODOS os dados da sua conta no FinControl. Esta ação não tem volta.",
    confirmar: "Apagar tudo", perigo: true, exigirTexto: "APAGAR",
  });
  if (!confirmado) return;

  Object.values(STORAGE_CHAVES).forEach((chave) => localStorage.removeItem(chave));
  AVISOS.agendar("Todos os dados foram apagados."); // aparece depois do reload
  location.reload();
}

/** Reexibe a tela de boas-vindas: desmarca o "visto" e volta ao Dashboard */
function reverBoasVindas() {
  try {
    salvarConfig({ ...lerConfig(), boasVindasVista: false });
  } catch {
    return; // gravar() já avisou o usuário
  }
  location.href = "../index.html";
}

// ---------- Eventos ----------
document.getElementById("botao-boas-vindas").addEventListener("click", reverBoasVindas);
configNome.addEventListener("change", salvarNome);
configTema.addEventListener("change", salvarTema);
configCdiGeral.addEventListener("change", salvarCdiGeral);
formCategoria.addEventListener("submit", adicionarCategoria);
botaoBackup.addEventListener("click", exportarBackup);
inputImportar.addEventListener("change", importarBackup);
botaoLimpar.addEventListener("click", limparTudo);

document.addEventListener("click", (evento) => {
  const botao = evento.target.closest('[data-acao="excluir-categoria"]');
  if (botao) excluirCategoria(botao.dataset.id);
});

// ---------- Inicialização ----------
carregarNome();
carregarTema();
carregarCdiGeral();
renderizarCategorias();
