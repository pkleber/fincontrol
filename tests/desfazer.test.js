/* Testes do "desfazer" do js/storage.js — rodar com: node --test tests/*.test.js
   Carrega storage.js num contexto isolado, com localStorage e AVISOS falsos. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const CODIGO = fs.readFileSync(path.join(__dirname, "..", "js", "storage.js"), "utf8");

/** Contexto novo a cada teste: nada vaza de um teste para outro */
function carregar(inicial = {}) {
  const dados = new Map(Object.entries(inicial));
  const avisos = [];
  const contexto = {
    AUTH: { chaveDados: (nome) => `k.${nome}` },
    localStorage: {
      getItem: (c) => (dados.has(c) ? dados.get(c) : null),
      setItem: (c, v) => { dados.set(c, String(v)); },
      removeItem: (c) => { dados.delete(c); },
    },
    AVISOS: { mostrar: (texto, opcoes) => avisos.push({ texto, ...opcoes }) },
    console: { error() {} },
  };
  vm.createContext(contexto);
  vm.runInContext(`${CODIGO}\nglobalThis.S = { executarComDesfazer, restaurarChaves };`, contexto);
  return { S: contexto.S, dados, avisos };
}

const LISTA = '[{"id":"t1"},{"id":"t2"}]';

test("aplica a exclusão, atualiza a tela e oferece Desfazer", () => {
  const { S, dados, avisos } = carregar({ "k.transacoes": LISTA });
  let telas = 0;
  S.executarComDesfazer({
    chaves: ["k.transacoes"],
    aplicar: () => dados.set("k.transacoes", '[{"id":"t2"}]'),
    atualizarTela: () => { telas++; },
    mensagem: "Transação excluída.",
  });
  assert.equal(dados.get("k.transacoes"), '[{"id":"t2"}]');
  assert.equal(telas, 1);
  assert.equal(avisos.length, 1);
  assert.equal(avisos[0].texto, "Transação excluída.");
  assert.equal(avisos[0].acao.rotulo, "Desfazer");
});

test("Desfazer devolve os dados de todas as chaves afetadas", () => {
  const { S, dados, avisos } = carregar({ "k.transacoes": LISTA, "k.contas": '[{"id":"c1"}]' });
  let telas = 0;
  S.executarComDesfazer({
    chaves: ["k.transacoes", "k.contas"],
    aplicar: () => {
      dados.set("k.transacoes", '[{"id":"t1","contaId":null},{"id":"t2"}]');
      dados.set("k.contas", "[]");
    },
    atualizarTela: () => { telas++; },
    mensagem: "Conta excluída.",
  });
  avisos[0].acao.aoClicar();
  assert.equal(dados.get("k.transacoes"), LISTA);
  assert.equal(dados.get("k.contas"), '[{"id":"c1"}]');
  assert.equal(telas, 2);
  assert.equal(avisos.at(-1).texto, "Exclusão desfeita.");
});

test("chave que não existia antes volta a não existir", () => {
  const { S, dados, avisos } = carregar({});
  S.executarComDesfazer({
    chaves: ["k.metas"],
    aplicar: () => dados.set("k.metas", "[]"),
    atualizarTela: () => {},
    mensagem: "Meta excluída.",
  });
  avisos[0].acao.aoClicar();
  assert.equal(dados.has("k.metas"), false);
});

test("não desfaz se os dados mudaram depois da exclusão", () => {
  const { S, dados, avisos } = carregar({ "k.transacoes": LISTA });
  S.executarComDesfazer({
    chaves: ["k.transacoes"],
    aplicar: () => dados.set("k.transacoes", '[{"id":"t2"}]'),
    atualizarTela: () => {},
    mensagem: "Transação excluída.",
  });
  dados.set("k.transacoes", '[{"id":"t2"},{"id":"t3"}]'); // nova transação depois
  avisos[0].acao.aoClicar();
  assert.equal(dados.get("k.transacoes"), '[{"id":"t2"},{"id":"t3"}]'); // t3 preservada
  assert.equal(avisos.at(-1).tipo, "erro");
  assert.match(avisos.at(-1).texto, /mudaram/);
});

test("se a exclusão falhar no meio, restaura o estado anterior e relança o erro", () => {
  const { S, dados, avisos } = carregar({ "k.transacoes": LISTA, "k.cartoes": "[]" });
  assert.throws(() => S.executarComDesfazer({
    chaves: ["k.transacoes", "k.cartoes"],
    aplicar: () => {
      dados.set("k.transacoes", "[]");
      throw new Error("cota cheia");
    },
    atualizarTela: () => {},
    mensagem: "x",
  }), /cota cheia/);
  assert.equal(dados.get("k.transacoes"), LISTA);
  assert.equal(avisos.length, 0); // não oferece desfazer de algo que não aconteceu
});

test("restaurarChaves regrava valores e remove chaves nulas", () => {
  const { S, dados } = carregar({ "k.a": "novo", "k.b": "novo" });
  S.restaurarChaves([["k.a", "antigo"], ["k.b", null]]);
  assert.equal(dados.get("k.a"), "antigo");
  assert.equal(dados.has("k.b"), false);
});
