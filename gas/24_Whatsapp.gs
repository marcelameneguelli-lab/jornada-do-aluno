/**
 * NÚMEROS DE WHATSAPP DA SSA
 * Cada registro de contato feito por WhatsApp guarda por qual número da SSA foi feito (coluna numero_wpp,
 * sempre a última das abas de registro). Grava o identificador do número (não o nome): renomear um
 * número não desliga o histórico dele. Registro antigo, sem número, aparece como "Não informado".
 *
 * Planilha Central, abas criadas sozinhas:
 *   numeros_wpp:        id | nome | telefone | obs | ativo | criado_em | criado_por | atualizado_em | atualizado_por
 *   numeros_wpp_padrao: email | numero_id | atualizado_em | por      (número padrão de cada atendente)
 *
 * Ações (núcleo):
 *   wpp_lista        todos os logados: números (ativos e desativados) + o número padrão de quem pediu
 *   wpp_salvar       gestão: inclui ou edita um número (desativar = ativo:false; nunca apaga)
 *   wpp_padrao       gestão: número padrão de um atendente (vazio = sem padrão)
 *   wpp_padroes      gestão: padrões de todos os atendentes
 *   wpp_indicadores  gestão: atendimentos por número, atendente x número e % sem número, no período
 */

const CAB_WPP = ['id', 'nome', 'telefone', 'obs', 'ativo', 'criado_em', 'criado_por', 'atualizado_em', 'atualizado_por'];
const CAB_WPP_PADRAO = ['email', 'numero_id', 'atualizado_em', 'por'];
const WPP_NAO_INFORMADO = 'Não informado';

function abaWpp_(nome, cab) {
  const ss = planilhaCentral_();
  let sh = ss.getSheetByName(nome);
  if (!sh) {
    sh = ss.insertSheet(nome);
    sh.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange('A:C').setNumberFormat('@');
  }
  return sh;
}

/** Números cadastrados (cache curto: a lista é lida a cada tela aberta). */
function wppNumeros_() {
  const cache = CacheService.getScriptCache();
  const c = cache.get('wpp_numeros');
  if (c) { try { return JSON.parse(c); } catch (e) { /* refaz */ } }
  const sh = abaWpp_('numeros_wpp', CAB_WPP);
  const n = Math.max(sh.getLastRow() - 1, 0);
  const lista = (n ? sh.getRange(2, 1, n, CAB_WPP.length).getValues() : []).filter(l => l[0]).map(l => ({
    id: String(l[0]), nome: String(l[1] || ''), telefone: String(l[2] || ''), obs: String(l[3] || ''),
    ativo: !(l[4] === false || /^(nao|não|false|0|inativo)$/i.test(String(l[4]).trim())),
  }));
  try { cache.put('wpp_numeros', JSON.stringify(lista), 120); } catch (e) { /* lista grande demais para o cache */ }
  return lista;
}
function wppLimparCache_() { const c = CacheService.getScriptCache(); c.remove('wpp_numeros'); c.remove('wpp_padroes'); }

/** Identificador válido para gravar (um número cadastrado, ativo ou não); qualquer outra coisa vira vazio. */
function wppIdValido_(id) {
  id = String(id || '').trim();
  if (!id) return '';
  try { return wppNumeros_().some(n => n.id === id) ? id : ''; } catch (e) { return ''; }
}

function wppPadroes_() {
  const cache = CacheService.getScriptCache();
  const c = cache.get('wpp_padroes');
  if (c) { try { return JSON.parse(c); } catch (e) { /* refaz */ } }
  const sh = abaWpp_('numeros_wpp_padrao', CAB_WPP_PADRAO);
  const n = Math.max(sh.getLastRow() - 1, 0);
  const mapa = {};
  (n ? sh.getRange(2, 1, n, 2).getValues() : []).forEach(l => { const e = String(l[0] || '').trim().toLowerCase(); if (e) mapa[e] = String(l[1] || ''); });
  try { cache.put('wpp_padroes', JSON.stringify(mapa), 120); } catch (e) { /* ok */ }
  return mapa;
}

function wppLista_(eu) {
  const regra = PERFIS[eu.perfil] || PERFIS.atendente;
  const numeros = wppNumeros_().map(n => regra.gestao ? n : { id: n.id, nome: n.nome, telefone: n.telefone, ativo: n.ativo });
  const padrao = wppPadroes_()[String(eu.email || '').toLowerCase()] || '';
  return { ok: true, numeros: numeros, padrao: numeros.some(n => n.id === padrao && n.ativo) ? padrao : '' };
}

function wppSalvar_(d, eu) {
  const x = d.numero || {};
  const nome = String(x.nome || '').trim().slice(0, 80);
  if (!nome) return { ok: false, erro: 'Informe o nome ou a finalidade do número (ex.: SSA Geral).' };
  const telefone = String(x.telefone || '').trim().slice(0, 30), obs = String(x.obs || '').trim().slice(0, 300);
  const ativo = x.ativo !== false;
  const lock = bloqueio_(15000);
  try {
    const sh = abaWpp_('numeros_wpp', CAB_WPP);
    const n = Math.max(sh.getLastRow() - 1, 0);
    const linhas = n ? sh.getRange(2, 1, n, 2).getValues() : [];
    const agora = new Date();
    const repetido = linhas.some(l => String(l[0]) !== String(x.id || '') && String(l[1]).trim().toLowerCase() === nome.toLowerCase());
    if (repetido) return { ok: false, erro: 'Já existe um número com esse nome.' };
    if (x.id) {
      for (let i = 0; i < linhas.length; i++) {
        if (String(linhas[i][0]) === String(x.id)) {
          sh.getRange(i + 2, 2, 1, 4).setValues([[nome, telefone, obs, ativo ? 'sim' : 'não']]);
          sh.getRange(i + 2, 8, 1, 2).setValues([[agora, eu.nome]]);
          wppLimparCache_();
          log_('WPP', eu.email, (ativo ? 'editou ' : 'desativou ') + nome);
          return { ok: true, id: String(x.id) };
        }
      }
      return { ok: false, erro: 'Número não encontrado.' };
    }
    const id = 'w' + agora.getTime().toString(36) + Math.random().toString(36).slice(2, 5);
    sh.appendRow([id, nome, telefone, obs, ativo ? 'sim' : 'não', agora, eu.nome, agora, eu.nome]);
    wppLimparCache_();
    log_('WPP', eu.email, 'incluiu ' + nome);
    return { ok: true, id: id };
  } finally { lock.releaseLock(); }
}

function wppPadrao_(d, eu) {
  const email = String(d.email || '').trim().toLowerCase();
  if (!email) return { ok: false, erro: 'Atendente não informado.' };
  if (!listaUsuarios_().some(u => String(u.email).toLowerCase() === email)) return { ok: false, erro: 'Usuário não encontrado.' };
  const numero = String(d.numero_id || '').trim();
  if (numero && !wppNumeros_().some(n => n.id === numero && n.ativo)) return { ok: false, erro: 'Escolha um número ativo.' };
  const lock = bloqueio_(15000);
  try {
    const sh = abaWpp_('numeros_wpp_padrao', CAB_WPP_PADRAO);
    const n = Math.max(sh.getLastRow() - 1, 0);
    const emails = n ? sh.getRange(2, 1, n, 1).getValues() : [];
    const linha = [email, numero, new Date(), eu.nome];
    let feito = false;
    for (let i = 0; i < emails.length; i++) {
      if (String(emails[i][0]).trim().toLowerCase() === email) { sh.getRange(i + 2, 1, 1, 4).setValues([linha]); feito = true; break; }
    }
    if (!feito) sh.appendRow(linha);
    wppLimparCache_();
    return { ok: true };
  } finally { lock.releaseLock(); }
}

function wppPadroesLista_() {
  const p = wppPadroes_();
  return { ok: true, padroes: p, usuarios: listaUsuarios_().filter(u => u.ativo).map(u => ({ nome: u.nome, email: u.email, perfil: u.perfil }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')) };
}

/** Garante o cabeçalho "numero_wpp" numa coluna fixa (a última) de uma aba de registro. */
function wppGarantirColuna_(sh, col) {
  try {
    if (!sh || !sh.getRange) return;
    const c = sh.getRange(1, col);
    if (String(c.getValue()) !== 'numero_wpp') c.setValue('numero_wpp').setFontWeight('bold');
  } catch (e) { /* aba cheia: o número fica no histórico mesmo assim */ }
}

/* ───────────── indicadores ───────────── */

const WPP_NOMES_SISTEMA = { engajamento: 'Engajamento', provas: 'Provas', estagio: 'Estágio', financeiro: 'Cobrança',
  financiamentos: 'Financiamentos', nps: 'NPS', renovacao: 'Renovação', formandos: 'Formandos' };
const ehCanalWpp_ = (c) => /whats|wpp|zap/i.test(String(c || ''));

/** Registros de WhatsApp de todos os sistemas no período: [{ ts, atendente, sistema, numero }] */
function wppRegistros_(de, ate) {
  const out = [];
  const add = (ts, atendente, sistema, numero) => { if (ts >= de && ts <= ate) out.push({ ts: ts, atendente: String(atendente || 'Sem nome'), sistema: sistema, numero: String(numero || '') }); };
  // Engajamento: histórico de cada base (é de onde os sistemas leem)
  BASES_ENGAJAMENTO.forEach(b => {
    let h = {};
    try { h = JSON.parse(Engajamento_().storeGet('HistoryJSON_' + b) || '{}') || {}; } catch (e) { h = {}; }
    Object.keys(h).forEach(mat => (h[mat] || []).forEach(a => {
      if (a && ehCanalWpp_(a.canal || a.tipo)) add(riscoDataTs_(a.datetime || a.date), a.atend, 'engajamento', a.numero_wpp);
    }));
  });
  // Sistemas do motor (Provas, Estágio, Cobrança, Financiamentos, NPS)
  ['provas', 'estagio', 'financeiro', 'financiamentos', 'nps'].forEach(sis => {
    try {
      const sh = planilhaDo_(sis).getSheetByName('acomp_' + sis);
      if (!sh) return;
      const n = Math.max(sh.getLastRow() - 1, 0), ncol = CAB_ACOMP.length; // numero_wpp é a última
      (n ? sh.getRange(2, 1, n, ncol).getValues() : []).forEach(l => {
        if (l[0] && ehCanalWpp_(l[5])) add(l[10] instanceof Date ? l[10].getTime() : Number(l[10]) || 0, l[4], sis, l[ncol - 1]);
      });
    } catch (e) { /* sistema sem aba ainda */ }
  });
  // Renovação: aba Acionamentos (Colaborador, Tipo, _ts; numero_wpp na coluna 16)
  try {
    const sh = planilhaDo_('renovacao').getSheetByName('Acionamentos');
    const n = sh ? Math.max(sh.getLastRow() - 1, 0) : 0;
    (n ? sh.getRange(2, 1, n, 16).getValues() : []).forEach(l => {
      if (!l[0] || !ehCanalWpp_(l[4])) return;
      const ts = Number(l[12]) || riscoDataTs_(l[10]);
      add(ts, l[3], 'renovacao', l[15]);
    });
  } catch (e) { /* sem acesso à planilha da Renovação */ }
  // Formandos: contatos registrados na ficha (documento JSON com numero_wpp)
  try {
    const sh = Formandos_().aba_('contacts');
    const n = Math.max(sh.getLastRow() - 1, 0);
    (n ? sh.getRange(2, 1, n, 4).getValues() : []).forEach(l => {
      if (Number(l[3]) === 1) return;
      let c = null; try { c = JSON.parse(l[1]); } catch (e) { return; }
      if (c && ehCanalWpp_(c.canal)) add(Number(c.ts) || 0, c.who, 'formandos', c.numero_wpp);
    });
  } catch (e) { /* sem acesso à planilha dos Formandos */ }
  return out;
}

function wppIndicadores_(d) {
  const iso = (t) => { const m = String(t || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  const hoje = new Date();
  const ini = iso(d.de) || new Date(hoje.getFullYear(), hoje.getMonth(), 1);
  const fim = iso(d.ate) || hoje;
  const de = new Date(ini.getFullYear(), ini.getMonth(), ini.getDate()).getTime();
  const ate = new Date(fim.getFullYear(), fim.getMonth(), fim.getDate(), 23, 59, 59, 999).getTime();
  const numeros = wppNumeros_();
  const nomeDe = (id) => { if (!id) return WPP_NAO_INFORMADO; const n = numeros.filter(x => x.id === id)[0]; return n ? n.nome : 'Número removido'; };
  const regs = wppRegistros_(de, ate);
  const porNumero = {}, porSistema = {}, cruz = {};
  regs.forEach(r => {
    const k = r.numero || '';
    porNumero[k] = (porNumero[k] || 0) + 1;
    porSistema[r.sistema] = (porSistema[r.sistema] || 0) + 1;
    if (!cruz[r.atendente]) cruz[r.atendente] = {};
    cruz[r.atendente][k] = (cruz[r.atendente][k] || 0) + 1;
  });
  const sem = porNumero[''] || 0;
  return {
    ok: true, de: Utilities.formatDate(new Date(de), Session.getScriptTimeZone(), 'yyyy-MM-dd'), ate: Utilities.formatDate(new Date(ate), Session.getScriptTimeZone(), 'yyyy-MM-dd'),
    total: regs.length, semNumero: sem, pctSemNumero: regs.length ? Math.round(sem / regs.length * 1000) / 10 : 0,
    numeros: numeros.map(n => ({ id: n.id, nome: n.nome, ativo: n.ativo })),
    porNumero: Object.keys(porNumero).map(k => ({ id: k, nome: nomeDe(k), ativo: !k || numeros.some(n => n.id === k && n.ativo), total: porNumero[k] })).sort((a, b) => b.total - a.total),
    porSistema: Object.keys(porSistema).map(k => ({ sistema: WPP_NOMES_SISTEMA[k] || k, total: porSistema[k] })).sort((a, b) => b.total - a.total),
    atendentes: Object.keys(cruz).sort((a, b) => a.localeCompare(b, 'pt-BR')).map(a => ({ atendente: a, porNumero: cruz[a], total: Object.keys(cruz[a]).reduce((t, k) => t + cruz[a][k], 0) })),
  };
}

function acoesWpp_() {
  return {
    wpp_lista:       (d, eu) => wppLista_(eu),
    wpp_salvar:      (d, eu) => wppSalvar_(d, eu),
    wpp_padrao:      (d, eu) => wppPadrao_(d, eu),
    wpp_padroes:     () => wppPadroesLista_(),
    wpp_indicadores: (d) => wppIndicadores_(d),
  };
}
const ACOES_WPP_GESTAO = ['wpp_salvar', 'wpp_padrao', 'wpp_padroes', 'wpp_indicadores'];
