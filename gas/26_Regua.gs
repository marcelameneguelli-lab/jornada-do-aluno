/**
 * RÉGUA DE COMUNICAÇÃO AUTOMÁTICA (1.13.0)
 *
 * Transforma a régua dos especialistas (Semestre 2026.4 e Renovação 2027.1) em trabalho automático:
 *  - Todo dia útil, às 6h, monta o público de cada disparo do dia a partir das bases que já estão na Jornada
 *    (Renovação, base líquida, Formandos, Estágio do BI), tira quem trancou, cancelou ou transferiu e
 *    gera a fila do dia.
 *  - WhatsApp: fila de 1 clique. A mensagem já vem preenchida; o atendente abre, confere e envia pelo
 *    número dele. A fila é dividida igualmente entre quem abriu a fila no dia e se reequilibra sozinha.
 *  - Follow-up: quem não respondeu em 2 dias úteis volta para a fila com a mensagem de follow-up,
 *    se ainda estiver no público (ex.: não renovou). Um aluno recebe no máximo um WhatsApp por dia.
 *  - E-mail: sai sozinho no dia, entre 8h e 9h, pelo modo escolhido na configuração:
 *      desligado      prepara e não envia (padrão até a coordenação ligar)
 *      powerautomate  grava a fila numa planilha própria; um fluxo do Power Automate na conta Estácio envia
 *                     pelo Outlook institucional e marca "enviado" (guia em docs/REGUA_POWER_AUTOMATE.md)
 *      google         envia pela conta Google do projeto, com resposta para o e-mail da Estácio
 *  - Registro: o envio conta na Renovação (aba Envios) e nos sistemas do motor (Provas, Estágio), além
 *    do painel da própria Régua e do relatório das 20h.
 *
 * Nada sai enquanto a régua estiver desligada na configuração (padrão: desligada).
 *
 * Abas na planilha Central (criadas sozinhas):
 *   regua_disparos  um disparo por linha (editável pela tela)
 *   regua_fila      cada mensagem gerada (WhatsApp e e-mail), com status e quem enviou
 * Planilha separada "Jornada · Fila de e-mails" (só no modo powerautomate): id, data, para, assunto, corpo, status.
 *
 * Gatilhos (rode ativarRegua uma vez): reguaManha (6h), reguaEmails (8h; o Power Automate busca às 9h15), reguaTarde (18h).
 */

const REGUA_ABA_DISP = 'regua_disparos';
const REGUA_CAB_DISP = ['id', 'trilha', 'ordem', 'data', 'titulo', 'publico', 'canais', 'sistema', 'texto_wpp', 'assunto', 'corpo_email', 'ativo', 'atualizado_em', 'atualizado_por'];
const REGUA_ABA_FILA = 'regua_fila';
const REGUA_CAB_FILA = ['id', 'data', 'disparo', 'tipo', 'canal', 'base', 'matricula', 'nome', 'telefone', 'email', 'sistema', 'ciclo', 'extra',
  'atendente', 'status', 'aberto_por', 'aberto_em', 'enviado_por', 'enviado_em', 'numero_wpp', 'resposta_em', 'fu_de', 'obs'];
const RF = {}; REGUA_CAB_FILA.forEach((c, i) => { RF[c] = i; });
const REGUA_EU = { email: 'regua@jornada', nome: 'Régua automática', perfil: 'admin', sistemas: ['todos'] };
const REGUA_SAIU = /CANCELAD|CANCELAMENTO|TRANCAD|TRANCAMENTO|TRANSFER|DESIST|ABANDON|JUBILAD|FALECID|EVADID|INATIV|FORMADO|CONCLUID|CONCLUSAO/;
const REGUA_FINAIS = ['enviado', 'respondeu', 'invalido', 'pulado', 'cancelado', 'expirado', 'erro'];

const REGUA_CONFIG_PADRAO = {
  ligada: false,                 // liga a geração da fila e os e-mails
  modo_email: 'desligado',       // desligado | powerautomate | google
  responder_para: EMAIL_RELATORIO,
  remetente_nome: 'Secretaria Acadêmica · Estácio Volta Redonda',
  whatsapp: '[NÚMERO]',
  horario: '[HORÁRIO]',
  followup_dias: 2,
  followup_texto: '{nome}, consegue me dar um retorno? Quero muito te ajudar a resolver isso dentro do prazo 💙',
  feriados: '2026-12-25,2027-01-01,2027-02-09,2027-02-10,2027-03-26,2027-04-21',
  modo_wpp: 'manual',            // manual (fila de 1 clique da equipe) | robo (computador dedicado com o número de disparos)
  robo_inicio: 9, robo_fim: 19,  // janela de envio do robô (horas)
  robo_limite: 300,              // máximo de WhatsApps por dia no número de disparos
  robo_intervalo_min: 60, robo_intervalo_max: 120, // segundos entre um envio e outro (sorteado), cerca de 40 por hora
  robo_numero: '',               // número de disparos cadastrado em Números de WhatsApp (para a volumetria)
};

/* ── públicos: quem recebe cada disparo ─────────────────────────────────────── */
const REGUA_PUBLICOS = {
  renov_pendente:   { rotulo: 'Renovação pendente no ciclo (não renovados)', param: 'ciclo', sistema: 'renovacao' },
  ativos:           { rotulo: 'Todos os ativos da base', param: 'base', sistema: 'engajamento' },
  falta_av:         { rotulo: 'Falta agendar a Prova AV', param: 'base', sistema: 'provas' },
  falta_avs:        { rotulo: 'Precisa agendar a Prova AVS', param: 'base', sistema: 'provas' },
  evasao_sinais:    { rotulo: 'Sinais de evasão na base (HE, indício, trancamento agendado)', param: 'base', sistema: 'evasao' },
  formandos_doc:    { rotulo: 'Formandos com documentação pendente', param: '', sistema: 'formandos' },
  formandos_aac:    { rotulo: 'Formandos com horas de AAC faltando', param: '', sistema: 'formandos' },
  estagio_pendente: { rotulo: 'Estágio obrigatório com TCE ou documentação pendente (BI)', param: '', sistema: 'estagio' },
};

/* ── régua dos especialistas (semente da aba regua_disparos) ────────────────── */
const REGUA_SEMENTE = [
  // Trilha Semestre 2026.4 (par), prazo 22/01
  ['2', '2026.4', 10, '2027-01-04', 'Volta das festas, renovação até 22/01', 'renov_pendente:2026.4', 'wpp,email', 'renovacao',
    'Feliz 2027, {nome}! 🎉 Aqui é {atendente}, da Secretaria. Sua renovação do semestre 2026.4 ainda não foi concluída e o prazo termina em 22/01. Posso te ajudar com algum passo?',
    'Semestre 2026.4: sua renovação vai até 22/01',
    'Feliz ano novo! Sua renovação de matrícula do semestre 2026.4 ainda não foi concluída e o prazo termina em 22/01. Acesse a área do aluno, confira se há pendências e finalize. Se precisar de ajuda, responda este e-mail ou chame no WhatsApp.'],
  ['3', '2026.4', 20, '2027-01-05', 'Abre o agendamento da Prova AV', 'ativos:par', 'email', 'engajamento', '',
    'Agendamento da Prova AV aberto',
    'O agendamento da Prova AV das disciplinas online abriu hoje e vai até 01/03. As provas acontecem de 12/01 a 03/03. Agende cedo e escolha o horário que funciona melhor para você.'],
  ['4', '2026.4', 10, '2027-01-11', 'Provas AV começam amanhã, faltam 11 dias para renovar', 'renov_pendente:2026.4', 'wpp', 'renovacao',
    '{nome}, as Provas AV começam amanhã, 12/01. Já agendou a sua?\nE não esquece: faltam 11 dias para renovar sua matrícula.\nMe chama se precisar de ajuda com qualquer um dos dois.', '', ''],
  ['5', '2026.4', 10, '2027-01-15', 'Faltam 7 dias para renovar', 'renov_pendente:2026.4', 'wpp,email', 'renovacao',
    '{nome}, falta só 1 semana! ⏰ A renovação encerra na sexta, 22/01. Está com alguma dificuldade? Me conta que eu vejo o que dá para fazer.',
    'Falta 1 semana para o fim da renovação',
    'A renovação de matrícula encerra na sexta-feira, 22/01. Ainda dá tempo de garantir sua vaga. Se algo estiver te impedindo, conte com a Secretaria.'],
  ['6', '2026.4', 10, '2027-01-19', 'Faltam 3 dias e abre o agendamento da AVS', 'renov_pendente:2026.4', 'wpp,email', 'renovacao',
    '{nome}, faltam 3 dias para o fim da renovação (22/01). Quero garantir que você siga com a sua turma. Posso te ligar hoje para resolver?',
    'Faltam 3 dias para renovar e a AVS já pode ser agendada',
    'Faltam 3 dias para o fim da renovação (22/01). Aproveite também: o agendamento da Prova AVS abriu hoje e vai até 08/03, com provas de 26/01 a 10/03.'],
  ['6F', '2026.4', 11, '2027-01-19', 'Formandos: documentos para a colação até 22/01', 'formandos_doc', 'wpp,email', 'formandos',
    '{nome}, a atualização dos documentos para a colação de grau termina em 22/01. Vi que ainda há documento pendente no seu cadastro. Consegue enviar até sexta? Qualquer dúvida, me chama.',
    'Documentos para a colação de grau até 22/01',
    'A atualização documental para a colação de grau termina em 22/01. Confira se todos os seus documentos estão em dia para garantir sua participação na solenidade.'],
  ['7', '2026.4', 10, '2027-01-21', 'Amanhã é o último dia', 'renov_pendente:2026.4', 'wpp,email', 'renovacao',
    '{nome}, amanhã, 22/01, é o último dia para renovar sua matrícula. Se tiver qualquer pendência, me responde aqui hoje que eu priorizo o seu atendimento.',
    'Amanhã é o último dia',
    'Amanhã, 22/01, terminam a renovação de matrícula, a movimentação da grade e a atualização documental para colação. Não deixe para a última hora: resolva hoje e fale com a gente se precisar.'],
  ['7F', '2026.4', 11, '2027-01-21', 'Formandos: amanhã termina a atualização documental', 'formandos_doc', 'wpp,email', 'formandos',
    '{nome}, amanhã, 22/01, termina a atualização dos documentos para a colação de grau. Se tiver qualquer pendência, me responde aqui hoje que eu priorizo o seu atendimento.',
    'Amanhã é o último dia',
    'Amanhã, 22/01, terminam a renovação de matrícula, a movimentação da grade e a atualização documental para colação. Não deixe para a última hora: resolva hoje e fale com a gente se precisar.'],
  ['8', '2026.4', 10, '2027-01-22', 'Hoje é o último dia', 'renov_pendente:2026.4', 'wpp', 'renovacao',
    '{nome}, hoje é o último dia da renovação! 🚨 Ainda dá tempo. Me responde agora que eu te ajudo a concluir.', '', ''],
  ['9', '2026.4', 30, '2027-01-25', 'Retenção pós-prazo (sinais de evasão)', 'evasao_sinais:par', 'wpp', 'evasao',
    'Oi, {nome}! Aqui é {atendente}, da Secretaria. Como estão as coisas por aí? Queria entender se está tudo bem com o seu curso e se posso te ajudar em algo. Pode me contar com calma, estou aqui para isso.', '', ''],
  ['10', '2026.4', 20, '2027-02-01', 'Check-in do semestre: quem não agendou a AV', 'falta_av:par', 'wpp', 'provas',
    '{nome}, como está o semestre? 📚\nLembrete: o agendamento da Prova AV vai até 01/03 e os simulados até 03/03.\nJá agendou a sua prova? Se precisar, te ajudo.', '', ''],
  ['10E', '2026.4', 21, '2027-02-01', 'Seu semestre em dia: provas e simulados (e-mail)', 'ativos:par', 'email', 'engajamento', '',
    'Seu semestre em dia: provas e simulados',
    'Alguns prazos importantes para você se organizar:\n• Agendamento da Prova AV até 01/03\n• Provas AV e Simulados 1 e 2 até 03/03\n• Agendamento da Prova AVS até 08/03\n• Provas AVS até 10/03'],
  ['11', '2026.4', 20, '2027-02-08', 'Antes do Carnaval, adiantar os estudos', 'ativos:par', 'email', 'engajamento', '',
    'Antes do Carnaval, adiante seus estudos',
    'O Carnaval chega em 09 e 10/02. Que tal aproveitar esta semana para revisar o conteúdo, fazer os simulados e agendar a sua Prova AV? Assim você curte o feriado tranquilo.'],
  ['12', '2026.4', 20, '2027-02-22', 'Faltam 7 dias para agendar a AV', 'falta_av:par', 'wpp,email', 'provas',
    '{nome}, faltam 7 dias para agendar a Prova AV (até 01/03). Garante o seu horário hoje para não correr no fim. Precisa de ajuda?',
    'Faltam 7 dias para agendar a Prova AV', 'O agendamento da Prova AV termina em 01/03. Garanta seu horário agora.'],
  ['13', '2026.4', 20, '2027-03-01', 'Último dia para agendar a AV', 'falta_av:par', 'wpp,email', 'provas',
    '{nome}, hoje é o último dia para agendar a Prova AV! ⏰\nAs provas e os simulados vão até quarta, 03/03. Me chama se travar em algum passo.',
    'Hoje é o último dia para agendar a Prova AV', 'O agendamento da Prova AV termina hoje. As Provas AV e os Simulados 1 e 2 vão até quarta-feira, 03/03.'],
  ['14', '2026.4', 20, '2027-03-04', 'Documentação de estágio até amanhã', 'estagio_pendente', 'wpp,email', 'estagio',
    '{nome}, a documentação completa do estágio precisa ser entregue até amanhã, 05/03. Vi que ainda está pendente. Consegue enviar hoje? Se tiver dúvida, me chama.',
    'Documentação de estágio até amanhã', 'A entrega da documentação completa do estágio obrigatório termina amanhã, 05/03. Envie o quanto antes para não ficar com pendência.'],
  ['15', '2026.4', 20, '2027-03-08', 'Último dia para agendar a AVS', 'falta_avs:par', 'wpp,email', 'provas',
    '{nome}, hoje é o último dia para agendar a Prova AVS, e as provas vão até 10/03. É a sua chance de garantir a nota. Quer ajuda para agendar?',
    'Último dia para agendar a Prova AVS', 'O agendamento da Prova AVS termina hoje e as provas vão até 10/03. É a sua oportunidade de garantir a nota.'],
  ['16', '2026.4', 40, '2027-03-12', 'Fim das aulas do semestre', 'ativos:par', 'email', 'engajamento',
    '{nome}, hoje encerram as aulas do semestre! 🎉 Parabéns pela dedicação. Confira suas notas na área do aluno. Se notar qualquer divergência, me avisa.',
    'Fim das aulas: parabéns por mais um semestre',
    'Hoje encerram as aulas do semestre. Parabéns pela dedicação! Confira suas notas na área do aluno e, se notar qualquer divergência, fale com a Secretaria.'],
  ['17', '2026.4', 20, '2027-03-22', 'AAC externa até 31/03 (formandos)', 'formandos_aac', 'wpp,email', 'formandos',
    '{nome}, a solicitação de horas de AAC externa vai até 31/03. Vi que ainda faltam horas para você. Me chama que te explico como enviar.',
    'Horas de AAC externa até 31/03', 'A solicitação de horas de AAC externa vai até 31/03. Se ainda faltam horas para você, envie os comprovantes dentro do prazo para não atrasar sua colação.'],
  // Trilha Renovação 2027.1 (base Ímpar). R8 a R10 seguem o prazo do ciclo 2027.1 cadastrado na Renovação.
  ['R4', '2027.1', 15, '2027-01-06', 'Renovação 2027.1: primeiro contato após as férias', 'renov_pendente:2027.1', 'wpp,email', 'renovacao',
    'Oi, {nome}! Feliz 2027 💙 Aqui é {atendente}, da Secretaria da Estácio Volta Redonda. A renovação para 2027.1 já está aberta. Vamos garantir sua vaga no próximo semestre? Se precisar de ajuda com algum passo, é só me chamar.',
    'Renovação 2027.1 aberta: garanta sua vaga',
    'Feliz ano novo! A renovação de matrícula para 2027.1 já está aberta. Acesse a área do aluno, confira se há pendências e conclua sua renovação. Se precisar de ajuda, responda este e-mail ou chame no WhatsApp.'],
  ['R5', '2027.1', 15, '2027-01-13', 'Renovação 2027.1: reforço', 'renov_pendente:2027.1', 'wpp', 'renovacao',
    '{nome}, passando para lembrar da sua renovação para 2027.1. Tem alguma pendência ou dúvida? Me conta que eu te ajudo a resolver.', '', ''],
  ['R6', '2027.1', 15, '2027-01-20', 'Renovação 2027.1: lembrete por e-mail', 'renov_pendente:2027.1', 'email', 'renovacao', '',
    'Renovação 2027.1: já garantiu sua vaga?',
    'Sua renovação para 2027.1 ainda não foi concluída. Renovando cedo, você resolve qualquer pendência com calma e começa o semestre tranquilo.'],
  ['R7', '2027.1', 15, '2027-01-27', 'Agora o foco é a 2027.1', 'renov_pendente:2027.1', 'wpp,email', 'renovacao',
    '{nome}, sua renovação para 2027.1 ainda está em aberto. O prazo vai até {prazo}. Quer que eu te ligue para resolvermos juntos?',
    'Renovação 2027.1 vai até {prazo}',
    'O prazo da renovação para 2027.1 termina em {prazo}. Garanta sua vaga e siga com a sua turma. Conte com a Secretaria se algo estiver te impedindo.'],
  ['R8', '2027.1', 15, 'prazo:2027.1:-7', 'Renovação 2027.1: falta 1 semana', 'renov_pendente:2027.1', 'wpp,email', 'renovacao',
    '{nome}, falta 1 semana para o fim da renovação 2027.1 ({prazo}) ⏰ Está com alguma dificuldade? Me chama que eu vejo o que dá para fazer.',
    'Renovação 2027.1: falta 1 semana', 'Falta 1 semana para o fim da renovação para 2027.1. Ainda dá tempo de garantir sua vaga.'],
  ['R9', '2027.1', 15, 'prazo:2027.1:-3', 'Renovação 2027.1: faltam 3 dias', 'renov_pendente:2027.1', 'wpp,email', 'renovacao',
    '{nome}, faltam 3 dias para o fim da renovação 2027.1. Quero garantir que você comece o semestre com a sua turma. Posso te ajudar hoje?',
    'Renovação 2027.1: faltam 3 dias', 'Faltam 3 dias para o fim da renovação para 2027.1. Não deixe para a última hora: resolva hoje e fale com a gente se precisar.'],
  ['R10', '2027.1', 15, 'prazo:2027.1:0', 'Renovação 2027.1: hoje é o último dia', 'renov_pendente:2027.1', 'wpp', 'renovacao',
    '{nome}, hoje é o último dia da renovação 2027.1! 🚨 Ainda dá tempo. Me responde agora que eu te ajudo a concluir.', '', ''],
];

/* ── datas ──────────────────────────────────────────────────────────────────── */
function reguaHoje_() { return globalThis.__reguaHoje || Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'); }
function reguaIso_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  const t = String(v || '').trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[1] + '-' + m[2] + '-' + m[3];
  m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  return t;
}
function reguaBR_(iso) { const p = String(iso || '').split('-'); return p.length === 3 ? p[2] + '/' + p[1] : String(iso || ''); }
function reguaDataUtc_(iso) { const p = iso.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], 12)); }
function reguaSomaDias_(iso, n) { const d = reguaDataUtc_(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function reguaDiaUtil_(iso, cfg) {
  const dow = reguaDataUtc_(iso).getUTCDay();
  if (dow === 0 || dow === 6) return false;
  return String(cfg.feriados || '').split(/[,;\s]+/).indexOf(iso) < 0;
}
/** Soma n dias úteis (n > 0) ou recua até o dia útil anterior (n = 0 e o dia não é útil). */
function reguaDiasUteis_(iso, n, cfg) {
  let d = iso, k = 0;
  while (k < n) { d = reguaSomaDias_(d, 1); if (reguaDiaUtil_(d, cfg)) k++; }
  return d;
}
function reguaUtilAnterior_(iso, cfg) { let d = iso; let g = 0; while (!reguaDiaUtil_(d, cfg) && g++ < 10) d = reguaSomaDias_(d, -1); return d; }

/* ── configuração ───────────────────────────────────────────────────────────── */
function reguaCfg_() {
  let c = {};
  try { c = JSON.parse(PropertiesService.getScriptProperties().getProperty('regua_cfg') || '{}') || {}; } catch (e) { c = {}; }
  return Object.assign({}, REGUA_CONFIG_PADRAO, c);
}
function reguaCfgSalvar_(d, eu) {
  const atual = reguaCfg_(), x = d.config || {};
  const novo = Object.assign({}, atual);
  if ('ligada' in x) novo.ligada = !!x.ligada;
  if ('modo_email' in x) novo.modo_email = ['desligado', 'powerautomate', 'google'].indexOf(x.modo_email) >= 0 ? x.modo_email : 'desligado';
  ['responder_para', 'remetente_nome', 'whatsapp', 'horario', 'followup_texto', 'feriados'].forEach(k => { if (k in x) novo[k] = String(x[k] || '').slice(0, 600); });
  if ('followup_dias' in x) novo.followup_dias = Math.min(10, Math.max(1, parseInt(x.followup_dias, 10) || 2));
  if ('modo_wpp' in x) novo.modo_wpp = x.modo_wpp === 'robo' ? 'robo' : 'manual';
  const num = (k, min, max, pad) => { if (k in x) { const v = parseInt(x[k], 10); novo[k] = isNaN(v) ? pad : Math.min(max, Math.max(min, v)); } };
  num('robo_inicio', 6, 21, 9); num('robo_fim', 7, 22, 19); num('robo_limite', 10, 1000, 300);
  num('robo_intervalo_min', 30, 600, 60); num('robo_intervalo_max', 40, 900, 120);
  if (novo.robo_intervalo_max < novo.robo_intervalo_min) novo.robo_intervalo_max = novo.robo_intervalo_min + 30;
  if (novo.robo_fim <= novo.robo_inicio) novo.robo_fim = novo.robo_inicio + 1;
  if ('robo_numero' in x) novo.robo_numero = wppIdValido_(x.robo_numero);
  PropertiesService.getScriptProperties().setProperty('regua_cfg', JSON.stringify(novo));
  log_('REGUA', eu.email, 'configuração: ligada=' + novo.ligada + ' e-mail=' + novo.modo_email + ' whatsapp=' + novo.modo_wpp);
  return { ok: true, config: novo };
}

/* ── abas ───────────────────────────────────────────────────────────────────── */
function reguaAba_(nome, cab) {
  const ss = planilhaCentral_();
  let sh = ss.getSheetByName(nome);
  if (!sh) {
    sh = ss.insertSheet(nome);
    sh.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange('A:G').setNumberFormat('@');
  }
  return sh;
}

function reguaDisparos_() {
  const sh = reguaAba_(REGUA_ABA_DISP, REGUA_CAB_DISP);
  if (sh.getLastRow() < 2) {
    const agora = new Date();
    const linhas = REGUA_SEMENTE.map(s => s.concat(['sim', agora, 'Régua dos especialistas']));
    sh.getRange(2, 1, linhas.length, REGUA_CAB_DISP.length).setValues(linhas);
  }
  const n = sh.getLastRow() - 1;
  return sh.getRange(2, 1, n, REGUA_CAB_DISP.length).getValues().filter(l => l[0] !== '' && l[0] != null).map((l, i) => {
    const o = { linha: i + 2 };
    REGUA_CAB_DISP.forEach((c, k) => { o[c] = l[k]; });
    o.id = String(o.id); o.trilha = String(o.trilha); o.ordem = Number(o.ordem) || 50;
    o.data = o.data instanceof Date ? reguaIso_(o.data) : String(o.data || '').trim();
    o.canais = String(o.canais || '').toLowerCase().split(/[,;\s]+/).filter(Boolean);
    o.ativo = !/^(n|0|f)/i.test(String(o.ativo || 'sim').trim());
    o.atualizado_em = o.atualizado_em instanceof Date ? o.atualizado_em.getTime() : '';
    return o;
  });
}

function reguaDisparoSalvar_(d, eu) {
  const x = d.disparo || {};
  const id = String(x.id || '').trim().slice(0, 12);
  if (!id) return { ok: false, erro: 'Informe o número do disparo.' };
  const pub = String(x.publico || '').trim();
  if (!REGUA_PUBLICOS[pub.split(':')[0]]) return { ok: false, erro: 'Público desconhecido.' };
  const data = /^prazo:/.test(String(x.data || '')) ? String(x.data).trim() : reguaIso_(x.data);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) && !/^prazo:[\d.]+:-?\d+$/.test(data)) return { ok: false, erro: 'Data inválida.' };
  const canais = (Array.isArray(x.canais) ? x.canais : String(x.canais || '').split(/[,;\s]+/)).filter(c => c === 'wpp' || c === 'email');
  if (!canais.length) return { ok: false, erro: 'Escolha WhatsApp, e-mail ou os dois.' };
  if (canais.indexOf('wpp') >= 0 && !String(x.texto_wpp || '').trim()) return { ok: false, erro: 'Escreva a mensagem de WhatsApp.' };
  if (canais.indexOf('email') >= 0 && (!String(x.assunto || '').trim() || !String(x.corpo_email || '').trim())) return { ok: false, erro: 'Preencha o assunto e o texto do e-mail.' };
  const lock = bloqueio_(15000);
  try {
    const lista = reguaDisparos_();
    const sh = reguaAba_(REGUA_ABA_DISP, REGUA_CAB_DISP);
    const linha = [id, String(x.trilha || '').slice(0, 20), Number(x.ordem) || 50, data, String(x.titulo || '').slice(0, 120), pub, canais.join(','),
      String(x.sistema || REGUA_PUBLICOS[pub.split(':')[0]].sistema), String(x.texto_wpp || '').slice(0, 1500), String(x.assunto || '').slice(0, 200),
      String(x.corpo_email || '').slice(0, 4000), x.ativo === false ? 'não' : 'sim', new Date(), eu.nome];
    const atual = lista.filter(o => o.id === id)[0];
    if (x.novo && atual) return { ok: false, erro: 'Já existe um disparo com esse número.' };
    if (atual) sh.getRange(atual.linha, 1, 1, linha.length).setValues([linha]);
    else sh.appendRow(linha);
    log_('REGUA', eu.email, (atual ? 'editou' : 'incluiu') + ' disparo ' + id);
    return { ok: true };
  } finally { lock.releaseLock(); }
}

/** Data efetiva do disparo: fixa ou relativa ao prazo do ciclo na Renovação (recua para dia útil). */
function reguaDataDisparo_(disp, ctx) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(disp.data)) return { data: disp.data };
  const m = String(disp.data).match(/^prazo:([\d.]+):(-?\d+)$/);
  if (!m) return { data: '', erro: 'data inválida' };
  const prazo = reguaPrazo_(m[1], ctx);
  if (!prazo) return { data: '', erro: 'prazo do ciclo ' + m[1] + ' não cadastrado na Renovação' };
  return { data: reguaUtilAnterior_(reguaSomaDias_(prazo, parseInt(m[2], 10)), ctx.cfg) };
}
function reguaPrazo_(ciclo, ctx) {
  if (!ctx.ciclos) ctx.ciclos = evCiclosCfg_(REGUA_EU);
  const p = (ctx.ciclos[ciclo] || {}).prazo;
  return p ? reguaIso_(p) : '';
}

/* ── contatos ───────────────────────────────────────────────────────────────── */
function reguaFone_(t) {
  let d = String(t || '').replace(/\D/g, '');
  if (d.length === 10 || d.length === 11) d = '55' + d;
  return /^55\d{10,11}$/.test(d) ? d : '';
}
function reguaPrimeiroNome_(n) {
  const p = String(n || '').trim().split(/\s+/)[0] || '';
  return p ? p.charAt(0).toUpperCase() + p.slice(1).toLowerCase() : '';
}
function reguaContatosBase_(ctx) {
  if (ctx.contatos) return ctx.contatos;
  const mapa = {};
  BASES_ENGAJAMENTO.forEach(b => {
    reguaBase_(b, ctx).forEach(r => {
      const mat = normMatEv_(r && (r.COD_MATRICULA || r.MATRICULA));
      if (!mat || mapa[mat]) return;
      mapa[mat] = { nome: String(r.NOM_ALUNO || ''), tel: String(r.NUM_TELEF_CELULAR || r.NUM_TELEFONE || ''), email: String(r.END_EMAIL || ''), base: b,
        sit: String(r.NOM_SITUACAO_ALUNO || r.SITUACAO_ALUNO || '') };
    });
  });
  ctx.contatos = mapa;
  return mapa;
}
function reguaBase_(b, ctx) {
  ctx.bases = ctx.bases || {};
  if (!ctx.bases[b]) ctx.bases[b] = evLerBase_(b);
  return ctx.bases[b];
}
const reguaSaiu_ = (s) => REGUA_SAIU.test(String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase());

/** Lista de alunos de um público: [{ mat, nome, tel, email, base, ciclo, extra }] já sem quem saiu. */
function reguaPublico_(chave, ctx) {
  ctx.publicos = ctx.publicos || {};
  if (ctx.publicos[chave]) return ctx.publicos[chave];
  const p = String(chave).split(':'), tipo = p[0], param = p[1] || '';
  let l = [];
  const daBase = (b, filtro) => reguaBase_(b, ctx).filter(r => r && !reguaSaiu_(r.NOM_SITUACAO_ALUNO || r.SITUACAO_ALUNO) && filtro(r)).map(r => ({
    mat: normMatEv_(r.COD_MATRICULA || r.MATRICULA), nome: String(r.NOM_ALUNO || ''), tel: String(r.NUM_TELEF_CELULAR || r.NUM_TELEFONE || ''),
    email: String(r.END_EMAIL || ''), base: b, ciclo: '', extra: {} }));
  if (tipo === 'ativos') l = daBase(param, () => true);
  else if (tipo === 'falta_av') l = daBase(param, r => riscoProva_(r, 'AV') === 'falta');
  else if (tipo === 'falta_avs') l = daBase(param, r => !!riscoProva_(r, 'AVS'));
  else if (tipo === 'evasao_sinais') l = daBase(param, r => evIndicios_(r).length > 0);
  else if (tipo === 'renov_pendente') {
    if (!ctx.renov) { try { ctx.renov = (Renovacao_().processarAcao('carregar_alunos', { __sess: evSessao_(REGUA_EU) }) || {}).alunos || []; } catch (e) { ctx.renov = []; } }
    const cont = reguaContatosBase_(ctx);
    l = ctx.renov.filter(a => String(a.ciclo) === param && /^(pendente|em negocia)/i.test(String(a.status || ''))).map(a => {
      const mat = normMatEv_(a.matricula), c = cont[mat] || {};
      return { mat: mat, nome: String(a.nome || c.nome || ''), tel: String(a.telefone || c.tel || ''), email: String(a.email || c.email || ''),
        base: evParidade_(param), ciclo: param, extra: { rid: String(a.id || '') }, _sit: c.sit || '' };
    }).filter(x => x.mat && !reguaSaiu_(x._sit));
  } else if (tipo === 'formandos_doc' || tipo === 'formandos_aac') {
    const cont = reguaContatosBase_(ctx);
    try {
      const sh = Formandos_().aba_('students');
      const n = Math.max(sh.getLastRow() - 1, 0);
      (n ? sh.getRange(2, 1, n, 4).getValues() : []).forEach(lin => {
        if (lin[3]) return;
        let o = {}; try { o = JSON.parse(lin[1] || '{}') || {}; } catch (e) { o = {}; }
        if (o.arq) return;
        const ok = tipo === 'formandos_doc' ? (o.doc || 'pendente') === 'pendente' : (o.aacSaldo != null && Number(o.aacSaldo) < 0);
        if (!ok) return;
        const mat = normMatEv_(o.mat || lin[0]), c = cont[mat] || {};
        if (!mat || reguaSaiu_(c.sit)) return;
        l.push({ mat: mat, nome: String(o.nome || c.nome || ''), tel: String(c.tel || o.tel || ''), email: String(c.email || o.email || ''), base: c.base || '', ciclo: '', extra: {} });
      });
    } catch (e) { l = []; }
  } else if (tipo === 'estagio_pendente') {
    const cont = reguaContatosBase_(ctx);
    ((cobLerJson_('EstagioBI', { alunos: [] }) || {}).alunos || []).forEach(a => {
      if (a.tce === 'deferido') return;
      const mat = normMatEv_(a.COD_MATRICULA), c = cont[mat] || {};
      if (!mat || reguaSaiu_(c.sit)) return;
      l.push({ mat: mat, nome: String(c.nome || a.NOM_ALUNO || ''), tel: String(c.tel || ''), email: String(c.email || ''), base: c.base || '', ciclo: '', extra: {} });
    });
  }
  const vistos = {};
  l = l.filter(x => { if (!x.mat || vistos[x.mat]) return false; vistos[x.mat] = 1; return true; });
  ctx.publicos[chave] = l;
  return l;
}

function reguaTexto_(t, aluno, ctx, disp) {
  let prazo = '';
  const m = String(disp && disp.publico || '').match(/^renov_pendente:([\d.]+)/);
  if (m && /\{prazo\}/.test(t)) prazo = reguaBR_(reguaPrazo_(m[1], ctx)) || '[prazo a confirmar]';
  return String(t || '').replace(/\{nome\}/g, reguaPrimeiroNome_(aluno.nome) || 'tudo bem').replace(/\{prazo\}/g, prazo);
}

/* ── fila ───────────────────────────────────────────────────────────────────── */
function reguaFila_() {
  const sh = reguaAba_(REGUA_ABA_FILA, REGUA_CAB_FILA);
  const n = Math.max(sh.getLastRow() - 1, 0);
  const linhas = n ? sh.getRange(2, 1, n, REGUA_CAB_FILA.length).getValues() : [];
  linhas.forEach((l, i) => { l._linha = i + 2; l[RF.data] = reguaIso_(l[RF.data]); l[RF.id] = String(l[RF.id]); });
  return { sh, linhas };
}
function reguaObj_(l) {
  const o = {};
  REGUA_CAB_FILA.forEach((c, i) => { const v = l[i]; o[c] = v instanceof Date ? v.getTime() : v; });
  o.id = String(o.id); o.matricula = String(o.matricula); o.telefone = String(o.telefone || '');
  try { o.extra = JSON.parse(o.extra || '{}'); } catch (e) { o.extra = {}; }
  return o;
}
function reguaGravarLinha_(sh, l) { sh.getRange(l._linha, 1, 1, REGUA_CAB_FILA.length).setValues([REGUA_CAB_FILA.map((c, i) => l[i])]); }

/**
 * Gera a fila do dia (uma vez por dia). Ordem: disparos do dia (pela ordem), depois os follow-ups.
 * Um WhatsApp por aluno por dia. E-mails: um por aluno por disparo.
 */
function reguaGerar_(forcar) {
  const cfg = reguaCfg_();
  const hoje = reguaHoje_();
  const props = PropertiesService.getScriptProperties();
  if (!forcar && props.getProperty('regua_gerado') === hoje) return { ok: true, ja: true, data: hoje };
  if (!cfg.ligada) return { ok: true, desligada: true, data: hoje };
  if (!reguaDiaUtil_(hoje, cfg)) { props.setProperty('regua_gerado', hoje); return { ok: true, naoUtil: true, data: hoje }; }
  const lock = bloqueio_(30000);
  try {
    if (!forcar && props.getProperty('regua_gerado') === hoje) return { ok: true, ja: true, data: hoje };
    const ctx = { cfg: cfg };
    const { sh, linhas } = reguaFila_();
    // pendentes de dias anteriores expiram (mensagem com prazo não pode sair atrasada)
    linhas.forEach(l => {
      if (l[RF.data] < hoje && (l[RF.status] === 'pendente' || l[RF.status] === 'aberto' || l[RF.status] === 'aguardando')) { l[RF.status] = 'expirado'; reguaGravarLinha_(sh, l); }
    });
    const jaHoje = {}, wppHoje = {};
    linhas.forEach(l => { if (l[RF.data] === hoje) { jaHoje[l[RF.disparo] + '|' + l[RF.canal] + '|' + l[RF.matricula] + '|' + l[RF.tipo]] = 1; if (l[RF.canal] === 'wpp') wppHoje[l[RF.matricula]] = 1; } });
    const novas = [], resumo = { data: hoje, disparos: [], followups: 0, semContato: 0, duplicados: 0 };
    const agora = Date.now();
    const add = (o) => {
      const k = o.disparo + '|' + o.canal + '|' + o.matricula + '|' + o.tipo;
      if (jaHoje[k]) return false;
      if (o.canal === 'wpp') { if (wppHoje[o.matricula]) { resumo.duplicados++; return false; } wppHoje[o.matricula] = 1; }
      jaHoje[k] = 1;
      novas.push(REGUA_CAB_FILA.map(c => c === 'extra' ? JSON.stringify(o.extra || {}) : (o[c] == null ? '' : o[c])));
      return true;
    };
    const disparos = reguaDisparos_().filter(x => x.ativo).sort((a, b) => a.ordem - b.ordem);
    disparos.forEach(disp => {
      const dd = reguaDataDisparo_(disp, ctx);
      if (dd.data !== hoje) return;
      const pub = reguaPublico_(disp.publico, ctx);
      const r = { id: disp.id, titulo: disp.titulo, publico: pub.length, wpp: 0, email: 0, semTel: 0, semEmail: 0 };
      pub.forEach(a => {
        const base = { id: '', data: hoje, disparo: disp.id, tipo: 'disparo', base: a.base, matricula: a.mat, nome: a.nome, sistema: disp.sistema,
          ciclo: a.ciclo, extra: a.extra, atendente: '', status: 'pendente', obs: '' };
        if (disp.canais.indexOf('wpp') >= 0) {
          const tel = reguaFone_(a.tel);
          if (!tel) r.semTel++;
          else if (add(Object.assign({}, base, { id: 'q' + (agora + novas.length).toString(36) + Math.random().toString(36).slice(2, 5), canal: 'wpp', telefone: tel }))) r.wpp++;
        }
        if (disp.canais.indexOf('email') >= 0) {
          const em = String(a.email || '').trim().toLowerCase();
          if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) r.semEmail++;
          else if (add(Object.assign({}, base, { id: 'e' + (agora + novas.length).toString(36) + Math.random().toString(36).slice(2, 5), canal: 'email', email: em, status: 'aguardando' }))) r.email++;
        }
      });
      resumo.disparos.push(r);
    });
    // follow-ups: WhatsApp enviado há N dias úteis, sem resposta, aluno ainda no público, sem contato mais novo
    const porDisp = {}; disparos.forEach(x => { porDisp[x.id] = x; });
    const todos = linhas.concat([]);
    const ultimoEnvio = {};
    todos.forEach(l => { if (l[RF.canal] === 'wpp' && l[RF.enviado_em]) { const t = Number(l[RF.enviado_em]) || 0; if (t > (ultimoEnvio[l[RF.matricula]] || 0)) ultimoEnvio[l[RF.matricula]] = t; } });
    const emailDe = {}; listaUsuarios_().forEach(u => { emailDe[u.nome] = u.email; });
    const temFu = {}; todos.forEach(l => { if (l[RF.tipo] === 'followup' && l[RF.fu_de]) temFu[l[RF.fu_de]] = 1; });
    todos.forEach(l => {
      if (l[RF.canal] !== 'wpp' || l[RF.tipo] !== 'disparo' || l[RF.status] !== 'enviado' || temFu[l[RF.id]]) return;
      const quando = reguaDiasUteis_(l[RF.data], cfg.followup_dias, cfg);
      if (quando > hoje) return;
      if ((ultimoEnvio[l[RF.matricula]] || 0) > (Number(l[RF.enviado_em]) || 0)) return; // já houve contato mais novo
      if (reguaDiasUteis_(quando, 2, cfg) < hoje) return; // passou da janela: não manda follow-up velho
      const disp = porDisp[l[RF.disparo]];
      if (!disp) return;
      if (!reguaPublico_(disp.publico, ctx).some(a => a.mat === String(l[RF.matricula]))) return; // já resolveu (ex.: renovou)
      if (add({ id: 'f' + (agora + novas.length).toString(36) + Math.random().toString(36).slice(2, 5), data: hoje, disparo: l[RF.disparo], tipo: 'followup', canal: 'wpp',
        base: l[RF.base], matricula: String(l[RF.matricula]), nome: l[RF.nome], telefone: String(l[RF.telefone]), email: '', sistema: l[RF.sistema], ciclo: l[RF.ciclo],
        extra: (function () { try { return JSON.parse(l[RF.extra] || '{}'); } catch (e) { return {}; } })(), atendente: emailDe[String(l[RF.enviado_por] || '')] || '', status: 'pendente', fu_de: l[RF.id], obs: '' })) resumo.followups++;
    });
    if (cfg.modo_wpp === 'robo') novas.forEach(l => { if (l[RF.canal] === 'wpp') l[RF.atendente] = REGUA_ROBO; });
    if (novas.length) {
      sh.getRange(sh.getLastRow() + 1, 1, novas.length, REGUA_CAB_FILA.length).setNumberFormat('@').setValues(novas);
    }
    props.setProperty('regua_gerado', hoje);
    props.setProperty('regua_resumo_' + hoje, JSON.stringify(resumo).slice(0, 8000));
    log_('REGUA', 'sistema', 'fila de ' + hoje + ': ' + novas.length + ' mensagem(ns)');
    return { ok: true, resumo: resumo, geradas: novas.length };
  } finally { lock.releaseLock(); }
}

/* ── divisão igual entre quem está no dia ───────────────────────────────────── */
function reguaPresentes_(hoje, eu) {
  const props = PropertiesService.getScriptProperties();
  let p = {};
  try { p = JSON.parse(props.getProperty('regua_presentes') || '{}') || {}; } catch (e) { p = {}; }
  if (p.data !== hoje) p = { data: hoje, emails: {} };
  if (eu && !p.emails[eu.email]) { p.emails[eu.email] = eu.nome; props.setProperty('regua_presentes', JSON.stringify(p)); }
  return p.emails;
}

/** Reparte os WhatsApps pendentes do dia: cada presente fica com a mesma quantidade (diferença máxima de 1). */
function reguaReequilibrar_(sh, linhas, hoje, presentes, cfg) {
  const quem = Object.keys(presentes).sort();
  if (!quem.length || (cfg && cfg.modo_wpp === 'robo')) return; // com o robô ligado a equipe não recebe fila
  const pend = linhas.filter(l => l[RF.data] === hoje && l[RF.canal] === 'wpp' && l[RF.status] === 'pendente');
  const abertos = {}; linhas.forEach(l => { if (l[RF.data] === hoje && l[RF.canal] === 'wpp' && l[RF.status] === 'aberto') abertos[l[RF.atendente]] = (abertos[l[RF.atendente]] || 0) + 1; });
  const total = pend.length;
  const alvo = {}; quem.forEach((e, i) => { alvo[e] = Math.floor(total / quem.length) + (i < total % quem.length ? 1 : 0); });
  const conta = {}; quem.forEach(e => { conta[e] = 0; });
  const sobra = [];
  // follow-up fica com quem mandou a primeira mensagem, se essa pessoa estiver no dia
  pend.sort((a, b) => (a[RF.tipo] === 'followup' ? 0 : 1) - (b[RF.tipo] === 'followup' ? 0 : 1));
  pend.forEach(l => {
    const e = String(l[RF.atendente] || '');
    if (conta[e] != null && conta[e] < alvo[e]) conta[e]++; else sobra.push(l);
  });
  sobra.forEach(l => {
    const e = quem.filter(x => conta[x] < alvo[x])[0] || quem[0];
    conta[e]++;
    if (l[RF.atendente] !== e) { l[RF.atendente] = e; reguaGravarLinha_(sh, l); }
  });
}

function reguaMinhaFila_(d, eu) {
  const g = reguaGerar_(false);
  const hoje = reguaHoje_(), cfg = reguaCfg_();
  const presentes = reguaPresentes_(hoje, eu);
  const lock = bloqueio_(20000);
  let fila;
  try {
    fila = reguaFila_();
    reguaReequilibrar_(fila.sh, fila.linhas, hoje, presentes, cfg);
  } finally { lock.releaseLock(); }
  const disp = {}; reguaDisparos_().forEach(x => { disp[x.id] = x; });
  const ctx = { cfg: cfg };
  const minha = [], aguardando = [];
  let enviadasHoje = 0, restamEquipe = 0;
  const limite = reguaSomaDias_(hoje, -10);
  fila.linhas.forEach(l => {
    if (l[RF.canal] !== 'wpp') return;
    const o = reguaObj_(l);
    if (o.data === hoje && (o.status === 'pendente' || o.status === 'aberto')) restamEquipe++;
    if (o.data === hoje && o.status === 'enviado' && o.enviado_por === eu.nome) enviadasHoje++;
    const dp = disp[o.disparo] || {};
    if (o.data === hoje && o.atendente === eu.email && (o.status === 'pendente' || o.status === 'aberto')) {
      o.titulo = dp.titulo || o.disparo;
      o.texto = reguaTexto_(o.tipo === 'followup' ? cfg.followup_texto : dp.texto_wpp, { nome: o.nome }, ctx, dp);
      minha.push(o);
    } else if (o.status === 'enviado' && o.enviado_por === eu.nome && o.data >= limite && o.tipo === 'disparo') {
      o.titulo = dp.titulo || o.disparo;
      aguardando.push(o);
    }
  });
  minha.sort((a, b) => (a.tipo === 'followup') - (b.tipo === 'followup') || String(a.disparo).localeCompare(String(b.disparo)) || String(a.nome).localeCompare(String(b.nome)));
  aguardando.sort((a, b) => (Number(b.enviado_em) || 0) - (Number(a.enviado_em) || 0));
  return { ok: true, data: hoje, ligada: !!cfg.ligada, robo: cfg.modo_wpp === 'robo', util: reguaDiaUtil_(hoje, cfg), fila: cfg.modo_wpp === 'robo' ? [] : minha, aguardando: aguardando.slice(0, 300),
    enviadasHoje: enviadasHoje, restamEquipe: restamEquipe, presentes: Object.keys(presentes).map(e => presentes[e]), geracao: g };
}

function reguaAcharLinha_(id) {
  const fila = reguaFila_();
  const l = fila.linhas.filter(x => x[RF.id] === String(id || ''))[0];
  return { sh: fila.sh, l: l, linhas: fila.linhas };
}

/** Marca que o atendente abriu o WhatsApp (evita duas pessoas mandando a mesma mensagem). */
function reguaAbrir_(d, eu) {
  const lock = bloqueio_(15000);
  try {
    const { sh, l } = reguaAcharLinha_(d.id);
    if (!l) return { ok: false, erro: 'Mensagem não encontrada. Atualize a fila.' };
    if (REGUA_FINAIS.indexOf(l[RF.status]) >= 0) return { ok: false, erro: 'Esta mensagem já foi tratada por ' + (l[RF.enviado_por] || 'outra pessoa') + '.' };
    const recente = l[RF.status] === 'aberto' && l[RF.aberto_por] && l[RF.aberto_por] !== eu.nome && Date.now() - (Number(l[RF.aberto_em]) || 0) < 10 * 60000;
    if (recente) return { ok: false, erro: l[RF.aberto_por] + ' está enviando esta mensagem agora.' };
    l[RF.status] = 'aberto'; l[RF.aberto_por] = eu.nome; l[RF.aberto_em] = Date.now(); l[RF.atendente] = eu.email;
    reguaGravarLinha_(sh, l);
    return { ok: true };
  } finally { lock.releaseLock(); }
}

/** Resultado do envio: enviado | invalido | pulado. Enviado conta no sistema de origem. */
function reguaMarcar_(d, eu) {
  const res = ['enviado', 'invalido', 'pulado'].indexOf(d.resultado) >= 0 ? d.resultado : '';
  if (!res) return { ok: false, erro: 'Resultado inválido.' };
  const lock = bloqueio_(15000);
  let o;
  try {
    const { sh, l } = reguaAcharLinha_(d.id);
    if (!l) return { ok: false, erro: 'Mensagem não encontrada. Atualize a fila.' };
    if (REGUA_FINAIS.indexOf(l[RF.status]) >= 0) return { ok: true, repetido: true };
    l[RF.status] = res; l[RF.enviado_por] = eu.nome; l[RF.enviado_em] = Date.now();
    l[RF.numero_wpp] = res === 'enviado' ? wppIdValido_(d.numero_wpp) : '';
    l[RF.obs] = String(d.obs || '').slice(0, 300);
    reguaGravarLinha_(sh, l);
    o = reguaObj_(l);
  } finally { lock.releaseLock(); }
  if (res === 'enviado') { try { reguaRegistrarNoSistema_(o, eu); } catch (e) { log_('REGUA', eu.email, 'registro no sistema falhou: ' + e.message); } }
  return { ok: true };
}

/** O aluno respondeu: sai do "aguardando" e não recebe follow-up. */
function reguaRespondeu_(d, eu) {
  const lock = bloqueio_(15000);
  try {
    const { sh, l, linhas } = reguaAcharLinha_(d.id);
    if (!l) return { ok: false, erro: 'Mensagem não encontrada.' };
    l[RF.status] = 'respondeu'; l[RF.resposta_em] = Date.now();
    reguaGravarLinha_(sh, l);
    linhas.forEach(x => { if (x[RF.fu_de] === l[RF.id] && (x[RF.status] === 'pendente' || x[RF.status] === 'aberto')) { x[RF.status] = 'cancelado'; x[RF.obs] = 'aluno respondeu'; reguaGravarLinha_(sh, x); } });
    return { ok: true };
  } finally { lock.releaseLock(); }
}

function reguaRegistrarNoSistema_(o, eu) {
  const disp = reguaDisparos_().filter(x => x.id === o.disparo)[0] || {};
  const titulo = 'Régua ' + o.disparo + (o.tipo === 'followup' ? ' (follow-up)' : '') + ': ' + (disp.titulo || '');
  const canal = o.canal === 'email' ? 'email' : 'whatsapp';
  if (o.sistema === 'renovacao') {
    Renovacao_().processarAcao('registrar_envio', { __sess: evSessao_(eu), envio: { canal: canal, alunoTel: o.telefone, alunoEmail: o.email, alunoId: (o.extra || {}).rid || '',
      assunto: o.canal === 'email' ? disp.assunto : '', preview: titulo, status: 'enviado', colab: eu.nome, tplNome: titulo, ciclo: o.ciclo } });
  } else if (['provas', 'estagio', 'financeiro', 'financiamentos'].indexOf(o.sistema) >= 0) {
    acompRegistrar_(o.sistema, { reg: { id: 'rg_' + o.id, matricula: o.matricula, base: o.base, aluno: o.nome, canal: canal === 'email' ? 'E-mail' : 'WhatsApp',
      resultado: 'Mensagem da régua enviada', obs: titulo, numero_wpp: o.numero_wpp } }, eu);
  }
}

/* ── e-mails ────────────────────────────────────────────────────────────────── */
function reguaEmailHtml_(nome, corpo, cfg) {
  const e = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const par = String(corpo).split('\n').map(l => `<p style="margin:0 0 10px 0;line-height:1.6">${e(l) || '&nbsp;'}</p>`).join('');
  return `<div style="font-family:Arial,sans-serif;background:#F4F6FA;padding:24px 12px"><div style="max-width:600px;margin:0 auto;background:#fff;border-radius:10px;overflow:hidden">
<div style="background:#003B71;padding:18px 26px;color:#fff;font-size:17px;font-weight:700">Estácio · Volta Redonda<div style="font-size:12px;font-weight:400;opacity:.8">Secretaria Acadêmica</div></div>
<div style="padding:26px;color:#1A2340;font-size:14px"><p style="margin:0 0 12px 0">Olá, ${e(nome)},</p>${par}
<p style="margin:22px 0 0 0;font-size:13px;color:#555;border-top:3px solid #8DC63F;padding-top:12px">Secretaria Acadêmica · Estácio Volta Redonda<br>WhatsApp ${e(cfg.whatsapp)} · ${e(cfg.horario)}</p></div></div></div>`;
}

function reguaEmailsDoDia_(hoje, cfg) {
  const fila = reguaFila_();
  const disp = {}; reguaDisparos_().forEach(x => { disp[x.id] = x; });
  const ctx = { cfg: cfg };
  return { fila: fila, itens: fila.linhas.filter(l => l[RF.data] === hoje && l[RF.canal] === 'email' && l[RF.status] === 'aguardando').map(l => {
    const dp = disp[l[RF.disparo]] || {};
    const a = { nome: l[RF.nome] };
    return { l: l, para: String(l[RF.email]), assunto: reguaTexto_(dp.assunto, a, ctx, dp), html: reguaEmailHtml_(reguaPrimeiroNome_(l[RF.nome]), reguaTexto_(dp.corpo_email, a, ctx, dp), cfg) };
  }) };
}

/** Envio do dia (gatilho das 8h). */
function reguaEnviarEmails_() {
  const cfg = reguaCfg_(), hoje = reguaHoje_();
  if (!cfg.ligada || cfg.modo_email === 'desligado') return { ok: true, modo: cfg.modo_email, enviados: 0 };
  const lock = bloqueio_(30000);
  try {
    const { fila, itens } = reguaEmailsDoDia_(hoje, cfg);
    let n = 0, erros = 0;
    if (cfg.modo_email === 'google') {
      let cota = 0; try { cota = MailApp.getRemainingDailyQuota(); } catch (e) { cota = 0; }
      const eu = REGUA_EU;
      itens.forEach(it => {
        if (n >= cota) return;
        try {
          MailApp.sendEmail({ to: it.para, subject: it.assunto, htmlBody: it.html, name: cfg.remetente_nome, replyTo: cfg.responder_para });
          it.l[RF.status] = 'enviado'; it.l[RF.enviado_por] = 'E-mail automático'; it.l[RF.enviado_em] = Date.now(); n++;
          try { reguaRegistrarNoSistema_(reguaObj_(it.l), { email: eu.email, nome: 'E-mail automático', perfil: 'admin' }); } catch (e2) { /* registro não impede o envio */ }
        } catch (e) { it.l[RF.status] = 'erro'; it.l[RF.obs] = String(e.message).slice(0, 200); erros++; }
        reguaGravarLinha_(fila.sh, it.l);
      });
      return { ok: true, modo: 'google', enviados: n, erros: erros, restam: itens.length - n - erros };
    }
    // Power Automate: grava na planilha da fila de e-mails; o fluxo na conta Estácio envia
    const pa = reguaPlanilhaPA_();
    const linhasPA = itens.map(it => [it.l[RF.id], hoje, it.para, it.assunto, it.html, 'pendente', '']);
    if (linhasPA.length) pa.getRange(pa.getLastRow() + 1, 1, linhasPA.length, 7).setValues(linhasPA);
    itens.forEach(it => { it.l[RF.status] = 'na_fila_pa'; reguaGravarLinha_(fila.sh, it.l); n++; });
    return { ok: true, modo: 'powerautomate', naFila: n };
  } finally { lock.releaseLock(); }
}

function reguaPlanilhaPA_() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty('regua_pa_planilha');
  let ss = null;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (!ss) {
    ss = SpreadsheetApp.create('Jornada · Fila de e-mails');
    props.setProperty('regua_pa_planilha', ss.getId());
  }
  let sh = ss.getSheetByName('fila');
  if (!sh) {
    sh = ss.insertSheet('fila');
    sh.getRange(1, 1, 1, 7).setValues([['id', 'data', 'para', 'assunto', 'corpo', 'status', 'enviado_em']]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange('A:B').setNumberFormat('@');
  }
  return sh;
}

/** Lê o que o Power Automate marcou como enviado e atualiza a fila (gatilho das 18h e botão do painel). */
function reguaSincronizarPA_() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('regua_pa_planilha')) return { ok: true, atualizados: 0 };
  const pa = reguaPlanilhaPA_();
  const n = Math.max(pa.getLastRow() - 1, 0);
  if (!n) return { ok: true, atualizados: 0 };
  const st = {};
  pa.getRange(2, 1, n, 7).getValues().forEach(l => { st[String(l[0])] = { s: String(l[5] || '').toLowerCase(), t: l[6] }; });
  const lock = bloqueio_(30000);
  let k = 0;
  try {
    const fila = reguaFila_();
    fila.linhas.forEach(l => {
      if (l[RF.status] !== 'na_fila_pa' || !st[l[RF.id]]) return;
      const s = st[l[RF.id]].s;
      if (s === 'enviado' || s === 'erro') {
        l[RF.status] = s; l[RF.enviado_por] = 'E-mail automático (Outlook)';
        l[RF.enviado_em] = st[l[RF.id]].t instanceof Date ? st[l[RF.id]].t.getTime() : Date.now();
        reguaGravarLinha_(fila.sh, l); k++;
        if (s === 'enviado') { try { reguaRegistrarNoSistema_(reguaObj_(l), { email: REGUA_EU.email, nome: 'E-mail automático', perfil: 'admin' }); } catch (e) { /* ok */ } }
      }
    });
  } finally { lock.releaseLock(); }
  return { ok: true, atualizados: k };
}

/* ── painel e prévia (gestão) ───────────────────────────────────────────────── */
function reguaPainel_(d, eu) {
  const cfg = reguaCfg_(), hoje = reguaHoje_();
  const dia = reguaIso_(d.data || hoje);
  const fila = reguaFila_();
  const disp = {}; reguaDisparos_().forEach(x => { disp[x.id] = x; });
  const porDisp = {}, porAtend = {}, totais = { wpp: {}, email: {} };
  const nomes = {}; listaUsuarios_().forEach(u => { nomes[u.email] = u.nome; });
  fila.linhas.forEach(l => {
    if (l[RF.data] !== dia) return;
    const c = l[RF.canal], s = l[RF.status];
    totais[c] = totais[c] || {}; totais[c][s] = (totais[c][s] || 0) + 1;
    const k = l[RF.disparo] + (l[RF.tipo] === 'followup' ? ' · follow-up' : '');
    porDisp[k] = porDisp[k] || { disparo: l[RF.disparo], followup: l[RF.tipo] === 'followup', titulo: (disp[l[RF.disparo]] || {}).titulo || '', wpp: {}, email: {} };
    porDisp[k][c][s] = (porDisp[k][c][s] || 0) + 1;
    if (c === 'wpp') {
      const quem = s === 'pendente' || s === 'aberto' ? (nomes[l[RF.atendente]] || l[RF.atendente] || 'Sem atendente') : (l[RF.enviado_por] || nomes[l[RF.atendente]] || '—');
      porAtend[quem] = porAtend[quem] || {}; porAtend[quem][s] = (porAtend[quem][s] || 0) + 1;
    }
  });
  // respostas dos últimos 10 dias, por disparo (taxa de resposta)
  const resp = {};
  const lim = reguaSomaDias_(hoje, -30);
  fila.linhas.forEach(l => {
    if (l[RF.canal] !== 'wpp' || l[RF.tipo] !== 'disparo' || l[RF.data] < lim) return;
    if (['enviado', 'respondeu'].indexOf(l[RF.status]) < 0) return;
    const k = l[RF.disparo]; resp[k] = resp[k] || { enviados: 0, responderam: 0 };
    resp[k].enviados++; if (l[RF.status] === 'respondeu') resp[k].responderam++;
  });
  // próximos disparos (30 dias)
  const ctx = { cfg: cfg };
  const proximos = reguaDisparos_().map(x => { const dd = reguaDataDisparo_(x, ctx); return { id: x.id, titulo: x.titulo, data: dd.data, erro: dd.erro || '', canais: x.canais, ativo: x.ativo, publico: x.publico }; })
    .filter(x => (x.data && x.data >= hoje && x.data <= reguaSomaDias_(hoje, 45)) || x.erro).sort((a, b) => String(a.data).localeCompare(String(b.data)));
  let resumo = null; try { resumo = JSON.parse(PropertiesService.getScriptProperties().getProperty('regua_resumo_' + dia) || 'null'); } catch (e) { resumo = null; }
  const presentes = (function () { try { const p = JSON.parse(PropertiesService.getScriptProperties().getProperty('regua_presentes') || '{}'); return p.data === hoje ? Object.keys(p.emails).map(k => p.emails[k]) : []; } catch (e) { return []; } })();
  return { ok: true, data: dia, hoje: hoje, config: cfg, robo: reguaRoboStatus_(fila, hoje, cfg), totais: totais, porDisparo: Object.keys(porDisp).map(k => porDisp[k]), porAtendente: porAtend,
    respostas: resp, proximos: proximos, resumo: resumo, presentes: presentes, paPlanilha: PropertiesService.getScriptProperties().getProperty('regua_pa_planilha') || '' };
}

function reguaPrevia_(d, eu) {
  const lista = reguaDisparos_();
  const disp = lista.filter(x => x.id === String(d.id || ''))[0];
  if (!disp) return { ok: false, erro: 'Disparo não encontrado.' };
  const cfg = reguaCfg_(), ctx = { cfg: cfg };
  const dd = reguaDataDisparo_(disp, ctx);
  const pub = reguaPublico_(disp.publico, ctx);
  const semTel = pub.filter(a => !reguaFone_(a.tel)).length, semEmail = pub.filter(a => !/@/.test(a.email || '')).length;
  const ex = pub[0] || { nome: 'Maria Silva' };
  return { ok: true, data: dd.data, erroData: dd.erro || '', publico: pub.length, semTelefone: semTel, semEmail: semEmail,
    exemplo: { nome: reguaPrimeiroNome_(ex.nome), wpp: reguaTexto_(disp.texto_wpp, ex, ctx, disp), assunto: reguaTexto_(disp.assunto, ex, ctx, disp),
      email: disp.canais.indexOf('email') >= 0 ? reguaEmailHtml_(reguaPrimeiroNome_(ex.nome), reguaTexto_(disp.corpo_email, ex, ctx, disp), cfg) : '' } };
}

/** Contagem do dia para o relatório das 20h. */
function reguaResumoDia_(dia) {
  const fila = reguaFila_();
  const r = { wppEnviados: 0, wppPendentes: 0, respostas: 0, emails: 0, porAtendente: {} };
  fila.linhas.forEach(l => {
    if (l[RF.data] !== dia) return;
    if (l[RF.canal] === 'wpp') {
      if (l[RF.status] === 'enviado' || l[RF.status] === 'respondeu') { r.wppEnviados++; const q = l[RF.enviado_por] || '—'; r.porAtendente[q] = (r.porAtendente[q] || 0) + 1; }
      if (l[RF.status] === 'pendente' || l[RF.status] === 'aberto') r.wppPendentes++;
    } else if (l[RF.status] === 'enviado') r.emails++;
  });
  return r;
}

/* ── robô de envio (computador dedicado, WhatsApp Web do número de disparos) ──
 * O script ferramentas/robo-whatsapp.user.js (Tampermonkey) pede a próxima mensagem, abre a conversa já
 * preenchida, confere e clica em enviar, e devolve o resultado. Ele se identifica pela chave do robô
 * (gerada pelo administrador em Configuração; aqui só fica o resumo da chave).
 * O servidor controla a janela de horário, o limite diário e o intervalo; o robô só obedece.
 */
const REGUA_ROBO = 'robo';
const REGUA_ROBO_NOME = 'Robô de envio';
const REGUA_ROBO_EU = { email: 'robo@jornada', nome: REGUA_ROBO_NOME, perfil: 'admin', sistemas: ['todos'] };

function reguaHash_(t) { return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(t), Utilities.Charset.UTF_8)); }
function reguaRoboNovaChave_(eu) {
  const chave = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('regua_robo_chave', reguaHash_(chave));
  log_('REGUA', eu.email, 'gerou uma chave nova para o robô (a anterior deixou de valer)');
  return { ok: true, chave: chave };
}
function reguaRoboAutorizado_(d) {
  const h = PropertiesService.getScriptProperties().getProperty('regua_robo_chave');
  return !!(h && d && d.chave && iguais_(reguaHash_(d.chave), h));
}
function reguaHora_() { return globalThis.__reguaHora != null ? globalThis.__reguaHora : parseInt(Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'HH'), 10); }
function reguaRoboBatida_(info) {
  try { PropertiesService.getScriptProperties().setProperty('regua_robo_batida', JSON.stringify(Object.assign({ ts: Date.now() }, info || {})).slice(0, 500)); } catch (e) { /* ok */ }
}

/** Texto para o robô: ele não é uma pessoa, então "Aqui é {atendente}" vira a Secretaria. */
function reguaTextoRobo_(t) {
  return String(t || '').replace(/Aqui é \{atendente\}, da Secretaria( da Estácio Volta Redonda)?/g, 'Aqui é a Secretaria Acadêmica da Estácio Volta Redonda')
    .replace(/\{atendente\}/g, 'a equipe da Secretaria');
}

function reguaRoboProximo_(d) {
  if (!reguaRoboAutorizado_(d)) return { ok: false, erro: 'Chave do robô inválida. Gere uma nova em Régua > Configuração.' };
  const cfg = reguaCfg_(), hoje = reguaHoje_();
  const pausa = (msg, seg) => { reguaRoboBatida_({ estado: msg }); return { ok: true, pausa: msg, esperar: seg }; };
  if (!cfg.ligada) return pausa('A régua está desligada.', 600);
  if (cfg.modo_wpp !== 'robo') return pausa('O envio pelo robô está desligado (WhatsApp em modo manual).', 600);
  if (!reguaDiaUtil_(hoje, cfg)) return pausa('Hoje não é dia útil.', 1800);
  const h = reguaHora_();
  if (h < cfg.robo_inicio || h >= cfg.robo_fim) return pausa('Fora do horário de envio (' + cfg.robo_inicio + 'h às ' + cfg.robo_fim + 'h).', 600);
  reguaGerar_(false);
  const lock = bloqueio_(20000);
  try {
    const fila = reguaFila_();
    let enviados = 0;
    fila.linhas.forEach(l => {
      if (l[RF.data] !== hoje || l[RF.canal] !== 'wpp') return;
      if (l[RF.enviado_por] === REGUA_ROBO_NOME && l[RF.status] !== 'pendente' && l[RF.status] !== 'aberto') enviados++;
      // ficou aberta sem resposta do robô (computador desligou no meio): não reenvia, vira erro para conferir
      if (l[RF.status] === 'aberto' && l[RF.aberto_por] === REGUA_ROBO_NOME && Date.now() - (Number(l[RF.aberto_em]) || 0) > 15 * 60000) {
        l[RF.status] = 'erro'; l[RF.obs] = 'o robô não confirmou o envio: confira na conversa'; reguaGravarLinha_(fila.sh, l);
      }
    });
    if (enviados >= cfg.robo_limite) return pausa('Limite do dia atingido (' + cfg.robo_limite + ' mensagens).', 1800);
    const pend = fila.linhas.filter(l => l[RF.data] === hoje && l[RF.canal] === 'wpp' && l[RF.status] === 'pendente');
    if (!pend.length) return pausa('Fila do dia concluída.', 900);
    const l = pend[0];
    l[RF.status] = 'aberto'; l[RF.aberto_por] = REGUA_ROBO_NOME; l[RF.aberto_em] = Date.now(); l[RF.atendente] = REGUA_ROBO;
    reguaGravarLinha_(fila.sh, l);
    const disp = reguaDisparos_().filter(x => x.id === l[RF.disparo])[0] || {};
    const texto = reguaTextoRobo_(reguaTexto_(l[RF.tipo] === 'followup' ? cfg.followup_texto : disp.texto_wpp, { nome: l[RF.nome] }, { cfg: cfg }, disp));
    reguaRoboBatida_({ estado: 'enviando', enviados: enviados, restam: pend.length });
    return { ok: true, item: { id: l[RF.id], telefone: String(l[RF.telefone]), texto: texto, followup: l[RF.tipo] === 'followup', nome: reguaPrimeiroNome_(l[RF.nome]) },
      intervalo: [cfg.robo_intervalo_min, cfg.robo_intervalo_max], enviados: enviados, limite: cfg.robo_limite, restam: pend.length };
  } finally { lock.releaseLock(); }
}

/** Resultado vindo do robô: enviado | invalido | respondeu (follow-up que não precisou sair) | erro. */
function reguaRoboResultado_(d) {
  if (!reguaRoboAutorizado_(d)) return { ok: false, erro: 'Chave do robô inválida.' };
  const res = ['enviado', 'invalido', 'respondeu', 'erro'].indexOf(d.resultado) >= 0 ? d.resultado : 'erro';
  const cfg = reguaCfg_();
  const lock = bloqueio_(20000);
  let o = null;
  try {
    const { sh, l, linhas } = reguaAcharLinha_(d.id);
    if (!l) return { ok: false, erro: 'Mensagem não encontrada.' };
    if (l[RF.status] !== 'aberto' && l[RF.status] !== 'erro') return { ok: true, repetido: true };
    l[RF.enviado_por] = REGUA_ROBO_NOME; l[RF.enviado_em] = Date.now(); l[RF.obs] = String(d.obs || '').slice(0, 300);
    if (res === 'respondeu') {
      l[RF.status] = 'cancelado'; l[RF.obs] = 'o aluno já tinha respondido: follow-up não enviado';
      const orig = linhas.filter(x => x[RF.id] === l[RF.fu_de])[0];
      if (orig && orig[RF.status] === 'enviado') { orig[RF.status] = 'respondeu'; orig[RF.resposta_em] = Date.now(); reguaGravarLinha_(sh, orig); }
    } else {
      l[RF.status] = res;
      l[RF.numero_wpp] = res === 'enviado' ? (cfg.robo_numero || '') : '';
    }
    reguaGravarLinha_(sh, l);
    o = reguaObj_(l);
  } finally { lock.releaseLock(); }
  if (res === 'enviado') { try { reguaRegistrarNoSistema_(o, REGUA_ROBO_EU); } catch (e) { log_('REGUA', 'robô', 'registro no sistema falhou: ' + e.message); } }
  reguaRoboBatida_({ estado: res === 'enviado' ? 'aguardando o intervalo' : res });
  return { ok: true };
}

function reguaRoboStatus_(fila, hoje, cfg) {
  let b = null; try { b = JSON.parse(PropertiesService.getScriptProperties().getProperty('regua_robo_batida') || 'null'); } catch (e) { b = null; }
  let enviados = 0, restam = 0, erros = 0;
  fila.linhas.forEach(l => {
    if (l[RF.data] !== hoje || l[RF.canal] !== 'wpp') return;
    if (l[RF.enviado_por] === REGUA_ROBO_NOME && l[RF.status] === 'enviado') enviados++;
    if (l[RF.enviado_por] === REGUA_ROBO_NOME && l[RF.status] === 'erro') erros++;
    if (l[RF.status] === 'pendente' || l[RF.status] === 'aberto') restam++;
  });
  return { modo: cfg.modo_wpp, batida: b, enviados: enviados, restam: restam, erros: erros, limite: cfg.robo_limite,
    temChave: !!PropertiesService.getScriptProperties().getProperty('regua_robo_chave') };
}

/* ── gatilhos ───────────────────────────────────────────────────────────────── */
function reguaManha() { reguaGerar_(false); }
function reguaEmails() { reguaGerar_(false); reguaEnviarEmails_(); }
function reguaTarde() { reguaSincronizarPA_(); }

/** Rode uma vez no editor: cria os gatilhos da Régua (6h, 8h e 18h; nos fins de semana e feriados nada é gerado). */
function ativarRegua() {
  ScriptApp.getProjectTriggers().forEach(t => { if (['reguaManha', 'reguaEmails', 'reguaTarde'].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t); });
  [['reguaManha', 6], ['reguaEmails', 8], ['reguaTarde', 18]].forEach(p => {
    ScriptApp.newTrigger(p[0]).timeBased().everyDays(1).atHour(p[1]).inTimezone('America/Sao_Paulo').create();
  });
  reguaDisparos_(); // cria a aba com a régua dos especialistas
  return 'Gatilhos da Régua criados (6h, 8h e 18h). A régua continua desligada até a coordenação ligar na tela.';
}

function Modulo_regua() {
  return {
    acoes: {
      fila:          (d, eu) => reguaMinhaFila_(d, eu),
      abrir:         (d, eu) => reguaAbrir_(d, eu),
      marcar:        (d, eu) => reguaMarcar_(d, eu),
      respondeu:     (d, eu) => reguaRespondeu_(d, eu),
      painel:        (d, eu) => reguaPainel_(d, eu),
      disparos:      () => ({ ok: true, disparos: reguaDisparos_(), publicos: REGUA_PUBLICOS }),
      disparo_salvar:(d, eu) => reguaDisparoSalvar_(d, eu),
      previa:        (d, eu) => reguaPrevia_(d, eu),
      config:        () => ({ ok: true, config: reguaCfg_(), roboChave: !!PropertiesService.getScriptProperties().getProperty('regua_robo_chave') }),
      robo_chave:    (d, eu) => reguaRoboNovaChave_(eu),
      robo_proximo:  (d) => reguaRoboProximo_(d),
      robo_resultado:(d) => reguaRoboResultado_(d),
      config_salvar: (d, eu) => reguaCfgSalvar_(d, eu),
      gerar_agora:   (d, eu) => reguaGerar_(!!d.forcar),
      emails_enviar: () => reguaEnviarEmails_(),
      emails_sync:   () => reguaSincronizarPA_(),
    },
    gestao: ['painel', 'disparo_salvar', 'previa', 'gerar_agora', 'emails_sync'],
    admin: ['config_salvar', 'emails_enviar', 'robo_chave'],
  };
}
