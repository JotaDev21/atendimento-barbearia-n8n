// Roda o codigo que esta dentro do fluxo gerado. Uso: node --test
const test = require('node:test');
const assert = require('node:assert');
const fluxo = require('../fluxos/atendimento.json');

const codigo = (nome) => fluxo.nodes.find((n) => n.name === nome).parameters.jsCode;
// terca, 08/12/2026, 08:00 em Brasilia
const AGORA = Date.parse('2026-12-08T08:00:00-03:00');

function criar() {
  const estado = {};
  let agora = AGORA;
  const rodar = (nome, itens) => new Function('$getWorkflowStaticData', '$input', 'Date', codigo(nome))(
    () => estado,
    { all: () => itens },
    class extends Date { static now() { return agora; } },
  ).map((i) => i.json);
  const diz = (id, ...textos) => textos.map((text) => rodar('Atender', [{ json: {
    contacts: [{ profile: { name: 'Cliente' + id } }],
    messages: [{ from: String(id), type: 'text', text: { body: text } }],
  } }])).at(-1)[0].resposta;
  return { estado, diz, lembrar: () => rodar('Buscar lembretes', []), avancar: (iso) => { agora = Date.parse(iso); } };
}

test('agenda um horario', () => {
  const b = criar();
  assert.match(b.diz(1, 'oi'), /Agendar/);
  assert.match(b.diz(1, '1', '1', '1', '1', '1'), /Agendado: ter 08\/12 às 09:00/);
  assert.equal(b.estado.agenda.length, 1);
});

test('nao marca dois clientes no mesmo horario', () => {
  const b = criar();
  b.diz(1, '1', '1', '1', '1');
  b.diz(2, '1', '1', '1', '1');
  b.diz(1, '1');
  assert.match(b.diz(2, '1'), /não está mais disponível/);
  assert.equal(b.estado.agenda.length, 1);
});

test('servico longo bloqueia os horarios que se sobrepoem', () => {
  const b = criar();
  b.diz(1, '1', '3', '1', '1', '1'); // corte + barba, 09:00 as 10:00
  assert.match(b.diz(2, '1', '1', '1'), /1 - 10:00/);
});

test('remarcar mantem um unico horario, e cancelar libera', () => {
  const b = criar();
  b.diz(1, '1', '1', '1', '1', '1');
  assert.match(b.diz(1, '2', '1', '2', '1', '1'), /Agendado: qua 09\/12/);
  assert.equal(b.estado.agenda.length, 1);
  assert.match(b.diz(1, '2', '2'), /cancelado/);
  assert.equal(b.estado.agenda.length, 0);
});

test('envia o lembrete uma unica vez', () => {
  const b = criar();
  b.diz(1, '1', '1', '1', '11', '1'); // 14:00
  assert.equal(b.lembrar().length, 0);
  b.avancar('2026-12-08T12:30:00-03:00');
  assert.equal(b.lembrar().length, 1);
  assert.equal(b.lembrar().length, 0);
});

test('entrada invalida nao quebra a conversa', () => {
  const b = criar();
  assert.match(b.diz(1, '1', 'abc'), /Não entendi/);
  assert.match(b.diz(1, '99'), /Não entendi/);
  assert.match(b.diz(1, '0'), /Agendar/);
});
