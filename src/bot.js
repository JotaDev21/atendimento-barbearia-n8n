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
  lista(['Agendar', 'Meu horário (remarcar ou cancelar)', 'Preços', 'Funcionamento e endereço', 'Falar com atendente']) +
  '\nOu escreva, por exemplo: "quero cortar o cabelo amanhã de manhã"';

const inicioDoDia = (ms) => {
  const d = local(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - FUSO;
};
const PERIODOS = { manha: [0, 12], tarde: [12, 18], noite: [18, 24] };

// Reconhece palavras-chave em uma frase (nao e IA). Devolve null se nao entender.
function interpretar(texto, agora) {
  const t = texto.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  if (/\b(cancel|desmarc)/.test(t)) return { intencao: 'meu' };
  if (/\b(remarc|reagend)|\b(mudar|trocar) (o |meu )*horario/.test(t)) return { intencao: 'remarcar', ...extrair(t, agora) };
  if (/\bmeu (horario|agendamento)/.test(t)) return { intencao: 'meu' };
  if (/\b(atendente|humano|pessoa)\b|falar com/.test(t)) return { intencao: 'atendente' };
  if (/\b(preco|precos|valor|valores|quanto)\b/.test(t)) return { intencao: 'precos' };
  if (/\b(endereco|onde|funcionamento|funciona|abre|abrem|fecha|fecham|aberto)\b/.test(t)) return { intencao: 'local' };

  const dados = extrair(t, agora);
  const quer = /\b(agendar|agenda|marcar|horario|vaga)\b/.test(t);
  return quer || Object.keys(dados).length ? { intencao: 'agendar', ...dados } : null;
}

function extrair(t, agora) {
  const dados = {};
  const corte = /\b(corte|cortar|cabelo)\b/.test(t);
  const barba = /\bbarba\b/.test(t);
  if (corte && barba) dados.servico = 2;
  else if (barba) dados.servico = 1;
  else if (corte) dados.servico = 0;

  const hoje = inicioDoDia(agora);
  const semana = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'].findIndex((d) => new RegExp('\\b' + d + '\\b').test(t));
  const data = t.match(/\b(\d{1,2})\/(\d{1,2})\b/);
  if (/depois de amanha/.test(t)) dados.data = hoje + 2 * 86400000;
  else if (/\bamanha\b/.test(t)) dados.data = hoje + 86400000;
  else if (/\bhoje\b/.test(t)) dados.data = hoje;
  else if (data) {
    const ano = local(agora).getUTCFullYear();
    const em = (a) => Date.UTC(a, data[2] - 1, data[1]) - FUSO;
    dados.data = em(ano) < hoje ? em(ano + 1) : em(ano);
  } else if (semana >= 0) {
    dados.data = hoje + ((semana - local(hoje).getUTCDay() + 7) % 7) * 86400000;
  }

  const periodo = Object.keys(PERIODOS).find((p) => new RegExp('\\b' + p + '\\b').test(t));
  if (periodo) dados.periodo = periodo;

  const h = t.match(/\bas (\d{1,2})(?:(?::|h)(\d{2}))?/) || t.match(/\b(\d{1,2}) ?(?:h|:)(\d{2})?\b/);
  if (h && Number(h[1]) < 24) {
    let horas = Number(h[1]);
    if (horas < 12 && (horas < 8 || periodo === 'tarde' || periodo === 'noite')) horas += 12;
    dados.minutoDoDia = horas * 60 + Number(h[2] || 0);
  }
  return dados;
}

function horariosLivres(agenda, inicioDia, minutos, agora, ignorarChat) {
  const livres = [];
  // fechado nesse dia, ou longe demais para agendar
  if (!CONFIG.diasAbertos.includes(local(inicioDia).getUTCDay()) || inicioDia - agora > 14 * 86400000) return livres;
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

  const pedirServico = (pref = {}) => {
    ir('servico', { pref });
    responder('Qual serviço?\n' + lista(CONFIG.servicos.map((s) => `${s.nome} (R$ ${s.preco})`)) + VOLTAR);
  };
  const pedirDia = (servico, aviso = '', pref = {}) => {
    const dias = diasDisponiveis(estado.agenda, CONFIG.servicos[servico].minutos, agora, chatId);
    if (!dias.length) return menu('Não há horários livres nos próximos dias.\n\n');
    ir('dia', { servico, dias, pref });
    responder(aviso + 'Qual dia?\n' + lista(dias.map(dia)) + VOLTAR);
  };
  const confirmar = (servico, inicio) => {
    ir('confirmar', { servico, inicio });
    responder(`Confirmar ${CONFIG.servicos[servico].nome}, ${quando(inicio)}?\n1 - Sim\n2 - Não`);
  };
  const pedirHora = (servico, escolhido, pref = {}) => {
    const todas = horariosLivres(estado.agenda, escolhido, CONFIG.servicos[servico].minutos, agora, chatId);
    if (!todas.length) return pedirDia(servico, `Não há horário livre em ${dia(escolhido)}.\n`, { ...pref, data: undefined });
    let horas = todas;
    let aviso = '';
    if (pref.minutoDoDia !== undefined) {
      const exato = escolhido + pref.minutoDoDia * 60000;
      if (todas.includes(exato)) return confirmar(servico, exato);
      aviso = 'Esse horário não está livre.\n';
    }
    if (pref.periodo) {
      const [de, ate] = PERIODOS[pref.periodo];
      const noPeriodo = todas.filter((t) => local(t).getUTCHours() >= de && local(t).getUTCHours() < ate);
      if (noPeriodo.length) horas = noPeriodo;
      else aviso = 'Não há horário livre nesse período.\n';
    }
    ir('hora', { servico, dia: escolhido, horas });
    responder(`${aviso}Qual horário em ${dia(escolhido)}?\n` + lista(horas.map(hora)) + VOLTAR);
  };
  const agendar = (servico, pref) => {
    if (servico === undefined) pedirServico(pref);
    else if (pref.data !== undefined) pedirHora(servico, pref.data, pref);
    else pedirDia(servico, '', pref);
  };
  const meuHorario = () => {
    if (!meu) return menu('Você não tem horário marcado.\n\n');
    ir('meu');
    responder(`${CONFIG.servicos[meu.servico].nome}, ${quando(meu.inicio)}.\n1 - Remarcar\n2 - Cancelar` + VOLTAR);
  };
  const precos = () => menu(CONFIG.servicos.map((s) => `${s.nome}: R$ ${s.preco}`).join('\n') + '\n\n');
  const funcionamento = () => {
    const dias = CONFIG.diasAbertos.map((d) => DIAS[d]).join(', ');
    menu(`Aberto ${dias}, das ${CONFIG.abre}h às ${CONFIG.fecha}h.\n${CONFIG.endereco}\n\n`);
  };
  const atendente = () => {
    if (entrada.contato) chamarAtendente(entrada.contato);
    else { ir('telefone'); responder('Qual seu telefone com DDD?' + VOLTAR); }
  };
  const chamarAtendente = (contato) => {
    avisarDono(`Cliente pedindo atendimento: ${nome} (${contato})`);
    menu(CONFIG.donoChatId ? 'Pronto, avisei o atendente. Ele vai falar com você.\n\n'
      : `O atendente ainda não está configurado. Passe no endereço: ${CONFIG.endereco}.\n\n`);
  };

  // frases livres; numeros seguem o menu normal
  let escolha = n;
  let frase = null;
  if (n === null && !texto.startsWith('/') && conversa.passo !== 'telefone') {
    const curta = texto.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[.!]/g, '');
    if (conversa.passo === 'confirmar' && /^(sim|s|confirmo|isso|pode)$/.test(curta)) escolha = 1;
    else if (conversa.passo === 'confirmar' && /^(nao|n)$/.test(curta)) escolha = 2;
    else frase = interpretar(texto, agora);
  }
  const tratarFrase = ({ intencao, ...pedido }) => {
    // cancelar nunca acontece direto: mostra o horario e pede a escolha
    if (intencao === 'meu') return meuHorario();
    if (intencao === 'atendente') return atendente();
    if (intencao === 'precos') return precos();
    if (intencao === 'local') return funcionamento();
    if (intencao === 'remarcar') {
      return meu ? agendar(pedido.servico ?? meu.servico, pedido) : menu('Você não tem horário marcado.\n\n');
    }
    // continua o pedido em andamento, aproveitando o que ja foi dito
    const emAndamento = ['servico', 'dia', 'hora', 'confirmar'].includes(conversa.passo);
    if (meu && !(emAndamento && conversa.servico !== undefined)) {
      return menu(`Você já tem horário: ${quando(meu.inicio)}. Escreva "remarcar" ou use a opção 2.\n\n`);
    }
    const pref = { ...conversa.pref, ...(conversa.passo === 'hora' && { data: conversa.dia }), ...pedido };
    return agendar(pedido.servico ?? conversa.servico, pref);
  };

  if (frase) tratarFrase(frase);
  else if (texto === '/meuid') responder(`Seu chat ID é ${chatId}`);
  else if (texto === '0' || texto.startsWith('/')) menu();
  else if (conversa.passo === 'menu') {
    if (n === 1) {
      if (meu) menu(`Você já tem horário: ${quando(meu.inicio)}. Use a opção 2 para remarcar.\n\n`);
      else pedirServico();
    } else if (n === 2) meuHorario();
    else if (n === 3) precos();
    else if (n === 4) funcionamento();
    else if (n === 5) atendente();
    else menu();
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
    if (CONFIG.servicos[n - 1]) agendar(n - 1, conversa.pref || {});
    else invalido();
  } else if (conversa.passo === 'dia') {
    const escolhido = conversa.dias[n - 1];
    if (escolhido === undefined) invalido();
    else pedirHora(conversa.servico, escolhido, conversa.pref);
  } else if (conversa.passo === 'hora') {
    const inicio = conversa.horas[n - 1];
    if (inicio === undefined) invalido();
    else confirmar(conversa.servico, inicio);
  } else if (conversa.passo === 'confirmar') {
    if (escolha === 2) menu('Tudo bem, nada foi alterado.\n\n');
    else if (escolha !== 1) invalido();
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
