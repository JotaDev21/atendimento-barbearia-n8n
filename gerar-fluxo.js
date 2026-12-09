// Gera fluxos/atendimento.json a partir de src/bot.js. Uso: node gerar-fluxo.js
const fs = require('fs');
const path = require('path');

const bot = fs.readFileSync(path.join(__dirname, 'src', 'bot.js'), 'utf8');

const atender = `${bot}
const estado = $getWorkflowStaticData('global');
const saida = [];
for (const item of $input.all()) {
  const nome = item.json.contacts?.[0]?.profile?.name || 'Cliente';
  for (const msg of item.json.messages || []) {
    saida.push(...processar(estado, {
      chatId: msg.from,
      texto: msg.text?.body,
      nome,
      contato: '+' + msg.from,
    }, Date.now()));
  }
}
return saida.map((json) => ({ json }));`;

const lembrar = `${bot}
const estado = $getWorkflowStaticData('global');
return lembretes(estado, Date.now()).map((json) => ({ json }));`;

const no = (name, type, typeVersion, position, parameters, extra = {}) =>
  ({ id: name, name, type: `n8n-nodes-base.${type}`, typeVersion, position, parameters, ...extra });
const ligar = (destino) => ({ main: [[{ node: destino, type: 'main', index: 0 }]] });

// depois de importar, selecione o numero em cada no de envio
const envio = (extra) => ({ resource: 'message', phoneNumberId: '', recipientPhoneNumber: '={{ $json.chatId }}', ...extra });

const fluxo = {
  id: 'salaoAtendimento',
  name: 'Atendimento da barbearia',
  nodes: [
    no('Mensagem recebida', 'whatsAppTrigger', 1, [0, 0],
      { updates: ['messages'], options: {} }, { webhookId: 'salao-atendimento-whatsapp' }),
    no('Atender', 'code', 2, [260, 0], { jsCode: atender }),
    no('Responder', 'whatsApp', 1, [540, 0],
      envio({ operation: 'send', textBody: '={{ $json.resposta }}', additionalFields: {} }),
      { onError: 'continueRegularOutput' }),
    no('A cada 15 minutos', 'scheduleTrigger', 1.2, [0, 220],
      { rule: { interval: [{ field: 'minutes', minutesInterval: 15 }] } }),
    no('Buscar lembretes', 'code', 2, [260, 220], { jsCode: lembrar }),
    // lembrete costuma sair fora da janela de 24h, por isso usa modelo aprovado
    no('Enviar lembrete', 'whatsApp', 1, [540, 220], envio({
      operation: 'sendTemplate',
      template: 'lembrete_horario|pt_BR',
      components: { component: [{ type: 'body', bodyParameters: { parameter: [{ type: 'text', text: '={{ $json.quando }}' }] } }] },
    })),
  ],
  connections: {
    'Mensagem recebida': ligar('Atender'),
    Atender: ligar('Responder'),
    'A cada 15 minutos': ligar('Buscar lembretes'),
    'Buscar lembretes': ligar('Enviar lembrete'),
  },
  settings: { executionOrder: 'v1', timezone: 'America/Sao_Paulo' },
  active: false,
};

fs.mkdirSync(path.join(__dirname, 'fluxos'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'fluxos', 'atendimento.json'), JSON.stringify(fluxo, null, 2) + '\n');
console.log('Gerado: fluxos/atendimento.json');

// Versao de demonstracao com o chat do proprio n8n, sem conta na Meta
const conversar = `${bot}
CONFIG.donoChatId = 'dono';
const estado = $getWorkflowStaticData('global');
const { sessionId, chatInput } = $input.first().json;
let saida;
if ((chatInput || '').trim().toLowerCase() === 'lembrete') {
  const meu = (estado.agenda || []).find((a) => a.chatId === sessionId);
  // simulacao: calcula como se faltasse 1 hora, sem alterar a agenda
  saida = meu
    ? lembretes({ agenda: [{ ...meu, lembrado: false }] }, meu.inicio - 3600000)
    : [{ chatId: sessionId, resposta: 'Agende um horário primeiro.' }];
} else {
  saida = processar(estado, { chatId: sessionId, texto: chatInput, nome: 'Visitante', contato: 'chat da demonstração' }, Date.now());
}
const output = saida
  .map((s) => (s.chatId === 'dono' ? '[Aviso que iria para o dono] ' : '') + s.resposta)
  .join('\\n\\n')
  .replace(/\\n/g, '  \\n'); // o chat usa markdown
return [{ json: { output } }];`;

const demoChat = {
  name: 'Atendimento da barbearia (chat de demonstracao)',
  nodes: [
    { ...no('Chat', 'chatTrigger', 1.1, [0, 0], {
      public: true,
      initialMessages: 'Olá! 👋\nMande "oi" para começar.',
      options: { title: 'Barbearia Exemplo', subtitle: 'Agendamento automático (demonstração)', inputPlaceholder: 'Digite sua mensagem' },
    }, { webhookId: 'salao-atendimento-chat' }),
      type: '@n8n/n8n-nodes-langchain.chatTrigger' },
    no('Atender', 'code', 2, [260, 0], { jsCode: conversar }),
  ],
  connections: { Chat: ligar('Atender') },
  settings: { executionOrder: 'v1', timezone: 'America/Sao_Paulo' },
  active: false,
};
fs.writeFileSync(path.join(__dirname, 'fluxos', 'demo-chat.json'), JSON.stringify(demoChat, null, 2) + '\n');
console.log('Gerado: fluxos/demo-chat.json');
