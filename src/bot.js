// Regras do atendimento. Este arquivo e copiado para dentro do fluxo do n8n
// pelo gerar-fluxo.js. Todos os dados abaixo sao ficticios.
const CONFIG = {
  nome: 'Barbearia Exemplo',
  endereco: 'Rua Exemplo, 123 - Centro',
  donoChatId: '', // WhatsApp do dono: envie /meuid ao bot e cole o numero aqui
  diasAbertos: [2, 3, 4, 5, 6], // 0 = domingo
  abre: 9,
  fecha: 19,
  lembreteHorasAntes: 2,
  servicos: [
    { nome: 'Corte', preco: 40, minutos: 30 },
    { nome: 'Barba', preco: 30, minutos: 30 },
    { nome: 'Corte + barba', preco: 60, minutos: 60 },
  ],
};

const FUSO = -3 * 3600000; // horario de Brasilia
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
const p2 = (n) => String(n).padStart(2, '0');
const local = (ms) => new Date(ms + FUSO); // ler somente com getUTC*
const hora = (ms) => `${p2(local(ms).getUTCHours())}:${p2(local(ms).getUTCMinutes())}`;
const dia = (ms) => `${DIAS[local(ms).getUTCDay()]} ${p2(local(ms).getUTCDate())}/${p2(local(ms).getUTCMonth() + 1)}`;
const quando = (ms) => `${dia(ms)} às ${hora(ms)}`;
const lista = (itens) => itens.map((t, i) => `${i + 1} - ${t}`).join('\n');
const VOLTAR = '\n\n0 - Voltar ao menu';

const MENU = `Olá! Sou o assistente da ${CONFIG.nome}.\nDigite o número:\n` +
  lista(['Agendar', 'Meu horário (remarcar ou cancelar)', 'Preços', 'Funcionamento e endereço', 'Falar com atendente']);

function horariosLivres(agenda, inicioDia, minutos, agora, ignorarChat) {
  const livres = [];
  const fim = inicioDia + CONFIG.fecha * 3600000;
  for (let t = inicioDia + CONFIG.abre * 3600000; t + minutos * 60000 <= fim; t += 30 * 60000) {
    const ocupado = agenda.some((a) => a.chatId !== ignorarChat && t < a.fim && t + minutos * 60000 > a.inicio);
    if (t > agora && !ocupado) livres.push(t);
  }
  return livres;
}

function diasDisponiveis(agenda, minutos, agora, chatId) {
  const d = local(agora);
  const hoje = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - FUSO;
  const dias = [];
  for (let i = 0; i < 14 && dias.length < 5; i++) {
    const inicio = hoje + i * 86400000;
    if (!CONFIG.diasAbertos.includes(local(inicio).getUTCDay())) continue;
    if (horariosLivres(agenda, inicio, minutos, agora, chatId).length) dias.push(inicio);
  }
  return dias;
}

// entrada: { chatId, texto, nome, contato }. Devolve [{ chatId, resposta }].
function processar(estado, entrada, agora) {
  estado.agenda = (estado.agenda || []).filter((a) => a.fim > agora);
  estado.conversas = estado.conversas || {};

  const { chatId, nome } = entrada;
  const texto = (entrada.texto || '').trim();
  const n = /^\d+$/.test(texto) ? Number(texto) : null;
  const conversa = estado.conversas[chatId] || { passo: 'menu' };
  const meu = estado.agenda.find((a) => a.chatId === chatId);
  const saida = [];
  const responder = (resposta) => saida.push({ chatId, resposta });
  const avisarDono = (resposta) => CONFIG.donoChatId && saida.push({ chatId: CONFIG.donoChatId, resposta });
  const ir = (passo, dados = {}) => { estado.conversas[chatId] = { ...dados, passo }; };
  const menu = (antes = '') => { delete estado.conversas[chatId]; responder(antes + MENU); };
  const invalido = () => responder('Não entendi. Responda com um dos números acima, ou 0 para voltar ao menu.');

  const pedirServico = () => {
    ir('servico');
    responder('Qual serviço?\n' + lista(CONFIG.servicos.map((s) => `${s.nome} (R$ ${s.preco})`)) + VOLTAR);
  };
  const pedirDia = (servico, aviso = '') => {
    const dias = diasDisponiveis(estado.agenda, CONFIG.servicos[servico].minutos, agora, chatId);
    if (!dias.length) return menu('Não há horários livres nos próximos dias.\n\n');
    ir('dia', { servico, dias });
    responder(aviso + 'Qual dia?\n' + lista(dias.map(dia)) + VOLTAR);
  };
  const chamarAtendente = (contato) => {
    avisarDono(`Cliente pedindo atendimento: ${nome} (${contato})`);
    menu(CONFIG.donoChatId ? 'Pronto, avisei o atendente. Ele vai falar com você.\n\n'
      : `O atendente ainda não está configurado. Passe no endereço: ${CONFIG.endereco}.\n\n`);
  };

  if (texto === '/meuid') responder(`Seu chat ID é ${chatId}`);
  else if (texto === '0' || texto.startsWith('/')) menu();
  else if (conversa.passo === 'menu') {
    if (n === 1) {
      if (meu) menu(`Você já tem horário: ${quando(meu.inicio)}. Use a opção 2 para remarcar.\n\n`);
      else pedirServico();
    } else if (n === 2) {
      if (!meu) menu('Você não tem horário marcado.\n\n');
      else {
        ir('meu');
        responder(`${CONFIG.servicos[meu.servico].nome}, ${quando(meu.inicio)}.\n1 - Remarcar\n2 - Cancelar` + VOLTAR);
      }
    } else if (n === 3) {
      menu(CONFIG.servicos.map((s) => `${s.nome}: R$ ${s.preco}`).join('\n') + '\n\n');
    } else if (n === 4) {
      const dias = CONFIG.diasAbertos.map((d) => DIAS[d]).join(', ');
      menu(`Aberto ${dias}, das ${CONFIG.abre}h às ${CONFIG.fecha}h.\n${CONFIG.endereco}\n\n`);
    } else if (n === 5) {
      if (entrada.contato) chamarAtendente(entrada.contato);
      else { ir('telefone'); responder('Qual seu telefone com DDD?' + VOLTAR); }
    } else menu();
  } else if (conversa.passo === 'telefone') {
    if (texto.replace(/\D/g, '').length >= 10) chamarAtendente(texto);
    else responder('Digite o telefone com DDD, ou 0 para voltar.');
  } else if (conversa.passo === 'meu') {
    if (!meu) menu('Esse horário já passou.\n\n');
    else if (n === 1) pedirDia(meu.servico);
    else if (n === 2) {
      estado.agenda = estado.agenda.filter((a) => a !== meu);
      avisarDono(`Cancelado: ${meu.nome}, ${quando(meu.inicio)}`);
      menu('Horário cancelado.\n\n');
    } else invalido();
  } else if (conversa.passo === 'servico') {
    if (CONFIG.servicos[n - 1]) pedirDia(n - 1);
    else invalido();
  } else if (conversa.passo === 'dia') {
    const escolhido = conversa.dias[n - 1];
    if (escolhido === undefined) invalido();
    else {
      const horas = horariosLivres(estado.agenda, escolhido, CONFIG.servicos[conversa.servico].minutos, agora, chatId);
      if (!horas.length) pedirDia(conversa.servico, 'Esse dia acabou de lotar.\n');
      else {
        ir('hora', { servico: conversa.servico, dia: escolhido, horas });
        responder('Qual horário?\n' + lista(horas.map(hora)) + VOLTAR);
      }
    }
  } else if (conversa.passo === 'hora') {
    const inicio = conversa.horas[n - 1];
    if (inicio === undefined) invalido();
    else {
      ir('confirmar', { servico: conversa.servico, inicio });
      responder(`Confirmar ${CONFIG.servicos[conversa.servico].nome}, ${quando(inicio)}?\n1 - Sim\n2 - Não`);
    }
  } else if (conversa.passo === 'confirmar') {
    if (n === 2) menu('Tudo bem, nada foi alterado.\n\n');
    else if (n !== 1) invalido();
    else {
      const { servico, inicio } = conversa;
      const minutos = CONFIG.servicos[servico].minutos;
      const d = local(inicio);
      const inicioDia = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - FUSO;
      // confere de novo: outra pessoa pode ter marcado enquanto o cliente decidia
      if (!horariosLivres(estado.agenda, inicioDia, minutos, agora, chatId).includes(inicio)) {
        pedirDia(servico, 'Esse horário não está mais disponível.\n');
      } else {
        estado.agenda = estado.agenda.filter((a) => a.chatId !== chatId);
        estado.agenda.push({
          chatId, nome, servico, inicio, fim: inicio + minutos * 60000,
          // marcado em cima da hora nao precisa de lembrete
          lembrado: inicio - agora <= CONFIG.lembreteHorasAntes * 3600000,
        });
        avisarDono(`${meu ? 'Remarcado' : 'Novo horário'}: ${nome}, ${CONFIG.servicos[servico].nome}, ${quando(inicio)}`);
        menu(`Agendado: ${quando(inicio)}. Até lá!\n\n`);
      }
    }
  } else menu();

  return saida;
}

function lembretes(estado, agora) {
  const limite = CONFIG.lembreteHorasAntes * 3600000;
  return (estado.agenda || [])
    .filter((a) => !a.lembrado && a.inicio > agora && a.inicio - agora <= limite)
    .map((a) => {
      a.lembrado = true;
      return { chatId: a.chatId, quando: quando(a.inicio), resposta: `Lembrete: você tem horário na ${CONFIG.nome} ${quando(a.inicio)}.` };
    });
}
