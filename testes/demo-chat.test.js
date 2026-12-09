const test = require('node:test');
const assert = require('node:assert');
const fluxo = require('../fluxos/demo-chat.json');

const codigo = fluxo.nodes.find((n) => n.name === 'Atender').parameters.jsCode;

test('chat de demonstracao agenda, avisa o dono e simula o lembrete', () => {
  const estado = {};
  const diz = (chatInput) => new Function('$getWorkflowStaticData', '$input', codigo)(
    () => estado,
    { first: () => ({ json: { sessionId: 's1', chatInput } }) },
  )[0].json.output;

  assert.match(diz('lembrete'), /Agende um horário primeiro/);
  const respostas = ['oi', '1', '1', '2', '1', '1'].map(diz);
  assert.match(respostas.at(-1), /Aviso que iria para o dono/);
  assert.match(respostas.at(-1), /Agendado/);
  assert.match(diz('lembrete'), /Lembrete: você tem horário/);
  assert.equal(estado.agenda.length, 1);
});
