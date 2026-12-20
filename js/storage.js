/* =========================================================
   storage.js — camada de persistência (localStorage)
   Todas as leituras/escritas de dados passam por aqui.
   ========================================================= */

// Cada conta tem suas próprias chaves (ex.: "fincontrol.u.<id>.transacoes").
// O id vem da sessão aberta pelo auth.js, carregado antes de tudo.
const STORAGE_CHAVES = Object.freeze({
  transacoes: AUTH.chaveDados("transacoes"),
  categorias: AUTH.chaveDados("categorias"),
  contas: AUTH.chaveDados("contas"),
  cartoes: AUTH.chaveDados("cartoes"),
  metas: AUTH.chaveDados("metas"),
  orcamentos: AUTH.chaveDados("orcamentos"),
  caixinhas: AUTH.chaveDados("caixinhas"),
  config: AUTH.chaveDados("config"), // objeto (tema, cdiAnual, nome), não lista
});

/**
 * Lê uma lista do localStorage.
 * Retorna [] se não existir, se o JSON estiver corrompido ou se o
 * valor salvo não for uma lista — assim nenhuma página quebra.
 */
function lerLista(chave) {
  try {
    const valor = JSON.parse(localStorage.getItem(chave));
    return Array.isArray(valor) ? valor : [];
  } catch {
    return [];
  }
}

/**
 * Grava no localStorage avisando o usuário se não couber (cota cheia).
 * Relança o erro para interromper quem chamou: o formulário não é
 * limpo e a tela não finge que salvou.
 */
function gravar(chave, valor) {
  try {
    localStorage.setItem(chave, JSON.stringify(valor));
  } catch (erro) {
    console.error(`FinControl: falha ao salvar "${chave}"`, erro);
    AVISOS.mostrar(
      "Não foi possível salvar: o armazenamento do navegador está cheio ou bloqueado. " +
      "Exporte um backup em Configurações e libere espaço.",
      { tipo: "erro" }
    );
    throw erro;
  }
}

/** Salva uma lista no localStorage */
function salvarLista(chave, lista) {
  gravar(chave, lista);
}

// ---------- Desfazer ----------

/** Valores brutos (texto) de várias chaves: [[chave, valor | null], ...] */
function lerBrutos(chaves) {
  return chaves.map((chave) => [chave, localStorage.getItem(chave)]);
}

/**
 * Devolve valores brutos ao localStorage (null = a chave não existia).
 * Primeiro libera o espaço das chaves, depois regrava: cabe sempre.
 */
function restaurarChaves(copia) {
  copia.forEach(([chave]) => localStorage.removeItem(chave));
  copia.forEach(([chave, bruto]) => {
    if (bruto !== null) localStorage.setItem(chave, bruto);
  });
}

/**
 * Executa uma exclusão e mostra o aviso "…excluída. [Desfazer]".
 * - chaves: tudo que a exclusão pode alterar (ex.: transações vinculadas)
 * - aplicar: faz a exclusão (pode lançar erro: nesse caso nada fica pela metade)
 * - atualizarTela: redesenha a página depois da exclusão e depois do desfazer
 * Desfazer só vale enquanto os dados continuam como a exclusão deixou; se algo
 * mudou depois (ex.: nova transação), recusa para não apagar o que é novo.
 * Requer: avisos.js.
 */
function executarComDesfazer({ chaves, aplicar, atualizarTela, mensagem }) {
  const antes = lerBrutos(chaves);
  try {
    aplicar();
  } catch (erro) {
    restaurarChaves(antes);
    throw erro;
  }
  const depois = lerBrutos(chaves);
  atualizarTela();

  const desfazer = () => {
    const mudou = lerBrutos(chaves).some(([, bruto], i) => bruto !== depois[i][1]);
    if (mudou) {
      AVISOS.mostrar("Não foi possível desfazer: os dados mudaram depois da exclusão.", { tipo: "erro" });
      return;
    }
    try {
      restaurarChaves(antes);
    } catch (erro) {
      console.error("FinControl: falha ao desfazer a exclusão", erro);
      restaurarChaves(depois);
      AVISOS.mostrar("Não foi possível desfazer: o armazenamento do navegador está cheio.", { tipo: "erro" });
      return;
    }
    atualizarTela();
    AVISOS.mostrar("Exclusão desfeita.", { tipo: "sucesso" });
  };

  AVISOS.mostrar(mensagem, { tipo: "sucesso", acao: { rotulo: "Desfazer", aoClicar: desfazer } });
}

/** Lê o objeto de configurações (retorna {} se não existir ou estiver corrompido) */
function lerConfig() {
  try {
    const config = JSON.parse(localStorage.getItem(STORAGE_CHAVES.config));
    return config && typeof config === "object" && !Array.isArray(config) ? config : {};
  } catch {
    return {};
  }
}

/** Salva o objeto de configurações */
function salvarConfig(config) {
  gravar(STORAGE_CHAVES.config, config);
}
