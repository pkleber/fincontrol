/* Testes do js/validacao.js — rodar com: node --test tests/*.test.js
   Carrega validacao.js (com NOME_MAX do utils.js) num contexto isolado, sem DOM. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const CODIGO = fs.readFileSync(path.join(__dirname, "..", "js", "validacao.js"), "utf8");

function carregar() {
  const contexto = {};
  vm.createContext(contexto);
  vm.runInContext(`const NOME_MAX = 40;\n${CODIGO}\nglobalThis.validarBackup = validarBackup;`, contexto);
  return contexto.validarBackup;
}

const TRANSACAO = {
  id: "t1", tipo: "despesa", descricao: "Mercado", valor: 50, data: "2026-07-10",
  categoriaId: "c1", contaId: null, cartaoId: null,
};

const backup = (extra) => ({ app: "FinControl", versao: 1, ...extra });

test("aceita um backup mínimo e um backup com transação válida", () => {
  const validar = carregar();
  assert.equal(validar(backup({})).length, 0);
  assert.equal(validar(backup({ transacoes: [TRANSACAO] })).length, 0);
});

test("recusa arquivo que não é backup do FinControl", () => {
  const validar = carregar();
  assert.equal(validar(null).length, 1);
  assert.equal(validar({ app: "Outro" }).length, 1);
});

test("recusa valor em texto no lugar de número (evita HTML injetado em cards)", () => {
  const validar = carregar();
  const problemas = validar(backup({ transacoes: [{ ...TRANSACAO, valor: "<img src=x onerror=alert(1)>" }] }));
  assert.match(problemas[0], /valor/);
});

test("recusa data fora do formato AAAA-MM-DD", () => {
  const validar = carregar();
  const problemas = validar(backup({ transacoes: [{ ...TRANSACAO, data: '2026-07-10"><script>' }] }));
  assert.match(problemas[0], /data/);
});

test("recusa id com caracteres que quebrariam atributos HTML", () => {
  const validar = carregar();
  const problemas = validar(backup({ transacoes: [{ ...TRANSACAO, id: 'x" onclick="y' }] }));
  assert.match(problemas[0], /id/);
});

test("recusa textos gigantes em descrição e nome", () => {
  const validar = carregar();
  const longo = "a".repeat(10000);
  assert.match(validar(backup({ transacoes: [{ ...TRANSACAO, descricao: longo }] }))[0], /descricao/);
  assert.match(validar(backup({ categorias: [{ id: "c1", nome: longo, tipo: "despesa" }] }))[0], /nome/);
});

test("recusa seção que não é lista e registro que não é objeto", () => {
  const validar = carregar();
  assert.match(validar(backup({ metas: {} }))[0], /lista/);
  assert.match(validar(backup({ metas: [null] }))[0], /registro/);
});

test("recusa config com tema inválido ou nome longo demais", () => {
  const validar = carregar();
  assert.equal(validar(backup({ config: { tema: "roxo" } })).length, 1);
  assert.equal(validar(backup({ config: { nome: "a".repeat(41) } })).length, 1);
  assert.equal(validar(backup({ config: { tema: "escuro", cdiAnual: 10.5, nome: "Ana" } })).length, 0);
});
