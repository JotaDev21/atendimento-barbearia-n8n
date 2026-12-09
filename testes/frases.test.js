const test = require('node:test');
const assert = require('node:assert');
const fluxo = require('../fluxos/atendimento.json');

const codigo = fluxo.nodes.find((n) => n.name === 'Atender').parameters.jsCode;
// terca, 08/12/2026, 08:00 em Brasilia
const AGORA = Date.parse('2026-12-08T08:00:00-03:00');

function criar() {
  const estado = {};
  const diz = (id, ...textos) => textos.map((body) => new Function('$getWorkflowStaticData', '$input', 'Date', codigo)(
    () => estado,
    { all: () => [{ json: { messages: [{ from: String(id), text: { body } }] } }] },
    class extends Date { static now() { return AGORA; } },
  )[0].json.resposta).at(-1);
  return { estado, diz };
}

test('frase com servico, dia e periodo mostra so a manha', () => {
  const b = criar();
  const r = b.diz(1, 'quero cortar o cabelo amanhã de manhã');
  assert.match(r, /qua 09\/12/);
  assert.match(r, /09:00/);
  assert.doesNotMatch(r, /14:00/);
  assert.match(b.diz(1, '1', 'sim'), /Agendado: qua 09\/12 às 09:00/);
});

test('horario exato pede confirmacao direto', () => {
  const b = criar();
  assert.match(b.diz(1, 'marcar barba sexta às 3 da tarde'), /Confirmar Barba, sex 11\/12 às 15:00/);
});

test('o que falta e perguntado sem perder o que foi dito', () => {
  const b = criar();
  assert.match(b.diz(1, 'tem horário sexta à tarde?'), /Qual serviço/);
  const r = b.diz(1, 'corte e barba');
  assert.match(r, /sex 11\/12/);
  assert.match(r, /1 - 12:00/);
});

test('horario ocupado nao e oferecido por frase', () => {
  const b = criar();
  b.diz(1, 'cortar amanhã às 10', 'sim');
  const r = b.diz(2, 'cortar amanhã às 10');
  assert.match(r, /não está livre/);
  assert.doesNotMatch(r, /- 10:00/);
});

test('cancelar por frase nao apaga sem escolha', () => {
  const b = criar();
  b.diz(1, 'cortar amanhã às 10', 'sim');
  assert.match(b.diz(1, 'quero cancelar'), /2 - Cancelar/);
  assert.equal(b.estado.agenda.length, 1);
  assert.match(b.diz(1, '2'), /cancelado/);
});

test('remarcar por frase mantem um unico horario', () => {
  const b = criar();
  b.diz(1, 'cortar amanhã às 10', 'sim');
  assert.match(b.diz(1, 'quero remarcar para quinta às 11h'), /Confirmar Corte, qui 10\/12 às 11:00/);
  b.diz(1, 'sim');
  assert.equal(b.estado.agenda.length, 1);
});

test('dia fechado, perguntas e frase desconhecida', () => {
  const b = criar();
  assert.match(b.diz(1, 'cortar domingo'), /Não há horário livre em dom/);
  assert.match(b.diz(3, 'cortar 20/03'), /Não há horário livre/);
  assert.match(b.diz(2, 'quanto custa o corte?'), /Corte: R\$ 40/);
  assert.match(b.diz(2, 'qual o endereço?'), /Rua Exemplo/);
  assert.match(b.diz(2, 'bom dia'), /Digite o número/);
});
