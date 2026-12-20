/* =========================================================
   transacao-dados.js — regra única para montar uma transação
   Usada pelo formulário da página Transações e pelo lançamento
   rápido do Dashboard, para os dois validarem do mesmo jeito.
   Função pura: sem DOM e sem localStorage.
   ========================================================= */

/** Igual ao limite de texto da validação de backup (validacao.js) */
const DESCRICAO_MAX = 500;

const TIPOS_DE_TRANSACAO = ["receita", "despesa"];
const RE_DATA_TRANSACAO = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Converte os campos de um formulário em uma transação (sem id).
 * `pagamento` vem do select "Pagar com": "", "conta:<id>" ou "cartao:<id>".
 * Retorna { dados } se estiver tudo certo, ou { erro } com a mensagem da tela.
 */
function montarDadosTransacao({ tipo, descricao, valor, data, categoriaId, pagamento }) {
  const descricaoLimpa = String(descricao ?? "").trim();

  if (!TIPOS_DE_TRANSACAO.includes(tipo)) {
    return { erro: "Escolha se é uma receita ou uma despesa." };
  }
  if (!descricaoLimpa) return { erro: "Informe a descrição." };
  if (descricaoLimpa.length > DESCRICAO_MAX) {
    return { erro: `A descrição pode ter no máximo ${DESCRICAO_MAX} caracteres.` };
  }
  if (typeof valor !== "number" || !Number.isFinite(valor) || !(valor > 0)) {
    return { erro: "Informe um valor maior que zero." };
  }
  if (typeof data !== "string" || !RE_DATA_TRANSACAO.test(data)) {
    return { erro: "Informe a data." };
  }

  const [tipoPagamento, idPagamento] = String(pagamento ?? "").split(":");

  return {
    dados: {
      tipo,
      descricao: descricaoLimpa,
      valor,
      data,
      categoriaId: categoriaId || null, // sem categoria → null, não ""
      contaId: tipoPagamento === "conta" && idPagamento ? idPagamento : null,
      cartaoId: tipoPagamento === "cartao" && idPagamento ? idPagamento : null,
    },
  };
}
