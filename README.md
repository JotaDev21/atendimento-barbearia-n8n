# Atendimento automático para salão e barbearia

Atendimento e agendamento automatizados com n8n. Projeto demonstrativo, com dados fictícios.

| Parte | Situação |
|---|---|
| Atendimento pelo chat do n8n (`fluxos/demo-chat.json`) | Testado no n8n Cloud: agendamento, remarcação, cancelamento, frases por palavras-chave, bloqueio de horário ocupado e lembrete simulado |
| Integração com WhatsApp Cloud API (`fluxos/atendimento.json`) | Preparada, **ainda não testada** |
| Lembrete automático (a cada 15 minutos) | Coberto apenas por testes automatizados |

## Demonstração

Bot rodando no n8n Cloud:

![Agendamento e remarcação por frases, lembrete simulado e cancelamento no chat do n8n](docs/demo-n8n.gif)

[Ver em vídeo (MP4)](docs/demo-n8n.mp4) · [Vídeo de apresentação, 32s (MP4)](docs/video-apresentacao.mp4)

Fluxo da demonstração no editor do n8n:

![Nós Chat e Atender ligados](docs/fluxo-n8n.png)

### Simulação no navegador

Abra `demo/index.html` no navegador. É uma simulação que usa as mesmas regras de `src/bot.js`, sem WhatsApp nem n8n.

![Simulação de um agendamento](docs/demo.png)

Para a versão em n8n, importe `fluxos/demo-chat.json`, publique e abra a **Chat URL** do nó Chat. Enviar `lembrete` mostra uma simulação do lembrete.

## O que faz

- Entende frases simples por palavras-chave (sem IA), como "quero cortar o cabelo amanhã de manhã", e mantém o menu numérico
- Mostra preços, horário de funcionamento e endereço
- Agenda sem sobrepor horários
- Remarca e cancela
- Envia lembrete 2 horas antes
- Avisa o dono sobre agendamentos e pedidos de atendimento

```mermaid
flowchart LR
  M[Mensagem no WhatsApp] --> A[Atender] --> E[Responder]
  R[A cada 15 minutos] --> L[Buscar lembretes] --> T[Enviar modelo aprovado]
```

## Como rodar a versão WhatsApp

Requer Node.js 24 ou superior.

1. `.\iniciar-n8n.ps1` e abra http://localhost:5678
2. Importe `fluxos/atendimento.json`
3. Crie um app na Meta for Developers com o produto WhatsApp, cadastre as credenciais no n8n e selecione o número nos nós de envio
4. Crie o modelo `lembrete_horario` (pt_BR, categoria utilidade): `Lembrete: você tem horário marcado em {{1}}. Até lá!`
5. Publique (ative) o fluxo
6. Envie `/meuid` ao bot pelo WhatsApp do dono e cole o número em `donoChatId`, nos nós **Atender** e **Buscar lembretes**

A Meta exige um endereço HTTPS público para entregar as mensagens (variável `WEBHOOK_URL`).

## Desenvolvimento

As regras ficam em `src/bot.js`. Depois de alterar:

```powershell
node gerar-fluxo.js
node --test
```

## Limitações desta versão

- A agenda fica nos dados internos do fluxo, que o n8n só guarda com o fluxo ativo (não em teste manual)
- Duas confirmações exatamente simultâneas podem se sobrepor; falta um banco de dados com restrição de horário
- Um profissional e um horário futuro por cliente
- O reconhecimento de frases cobre só as palavras previstas; negações como "amanhã não" são mal interpretadas
- Sem feriados
- Avisos ao dono só chegam se ele falou com o bot nas últimas 24h
- Lembrete que falhar no envio não é reenviado

## Próximos passos

- [ ] Banco de dados ou Google Calendar
- [ ] IA para frases que as palavras-chave não reconhecem
- [ ] Modelo aprovado também para os avisos ao dono
