/* Testes do js/transacao-dados.js — rodar com: node --test tests/*.test.js
   Função pura, carregada num contexto isolado, sem DOM. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const CODIGO = fs.readFileSync(path.join(__dirname, "..", "js", "transacao-dados.js"), "utf8");

function carregar() {
  const contexto = {};
  vm.createContext(contexto);
  vm.runInContext(`${CODIGO}\nglobalThis.T = { montarDadosTransacao, DESCRICAO_MAX };`, contexto);
  return contexto.T;
}

const BASE = {
  tipo: "despesa", descricao: "  Mercado  ", valor: 50.5, data: "2026-07-10",
  categoriaId: "cat-alimentacao", pagamento: "",
};

test("monta os dados limpando espaços da descrição", () => {
  const { montarDadosTransacao } = carregar();
  const { dados, erro } = montarDadosTransacao(BASE);
  assert.equal(erro, undefined);
  assert.equal(dados.descricao, "Mercado");
  assert.equal(dados.valor, 50.5);
  assert.equal(dados.categoriaId, "cat-alimentacao");
  assert.equal(dados.contaId, null);
  assert.equal(dados.cartaoId, null);
});

test("sem categoria vira null, nunca string vazia", () => {
  const { montarDadosTransacao } = carregar();
  assert.equal(montarDadosTransacao({ ...BASE, categoriaId: "" }).dados.categoriaId, null);
  assert.equal(montarDadosTransacao({ ...BASE, categoriaId: undefined }).dados.categoriaId, null);
});

test("pagamento 'conta:ID' e 'cartao:ID' preenchem o campo certo", () => {
  const { montarDadosTransacao } = carregar();
  const conta = montarDadosTransacao({ ...BASE, pagamento: "conta:abc" }).dados;
  assert.equal(conta.contaId, "abc");
  assert.equal(conta.cartaoId, null);
  const cartao = montarDadosTransacao({ ...BASE, pagamento: "cartao:xyz" }).dados;
  assert.equal(cartao.cartaoId, "xyz");
  assert.equal(cartao.contaId, null);
});

test("recusa descrição vazia ou só com espaços", () => {
  const { montarDadosTransacao } = carregar();
  assert.match(montarDadosTransacao({ ...BASE, descricao: "   " }).erro, /descrição/i);
});

test("recusa valor zero, negativo, NaN ou ausente", () => {
  const { montarDadosTransacao } = carregar();
  [0, -5, NaN, undefined].forEach((valor) => {
    assert.match(montarDadosTransacao({ ...BASE, valor }).erro, /valor/i);
  });
});

test("recusa data vazia ou fora do formato AAAA-MM-DD", () => {
  const { montarDadosTransacao } = carregar();
  ["", "10/07/2026", "2026-7-1"].forEach((data) => {
    assert.match(montarDadosTransacao({ ...BASE, data }).erro, /data/i);
  });
});

test("recusa tipo desconhecido", () => {
  const { montarDadosTransacao } = carregar();
  assert.ok(montarDadosTransacao({ ...BASE, tipo: "transferencia" }).erro);
});

test("recusa descrição maior que o limite aceito pelo backup", () => {
  const { montarDadosTransacao, DESCRICAO_MAX } = carregar();
  const longa = "a".repeat(DESCRICAO_MAX + 1);
  assert.match(montarDadosTransacao({ ...BASE, descricao: longa }).erro, /no máximo/);
  const justa = "a".repeat(DESCRICAO_MAX);
  assert.equal(montarDadosTransacao({ ...BASE, descricao: justa }).erro, undefined);
});
