/**
 * Jornada do Aluno · Boas-vindas aos alunos novos (1.11.0)
 *
 * A cada importação da base da Renovação ou do Engajamento, quem não estava na última base
 * importada ganha um follow-up de boas-vindas para a equipe toda, agendado para o dia da importação.
 *
 * Base anterior: a importação anterior da MESMA base (mesmo ciclo na Renovação, mesmo semestre no
 * Engajamento). Ciclo novo da Renovação compara com o ciclo anterior do mesmo tipo (ímpar com ímpar,
 * par com par, mesmo arquivado). Engajamento sem base anterior: a última base importada do sistema.
 * Sem base anterior, ninguém é marcado como novo.
 *
 * Onde ficam:
 *   Renovação    aba "Boas-vindas Novos" da planilha Central (os acionamentos da Renovação não mudam)
 *                e aparecem no Follow-Up da Renovação junto dos outros.
 *   Engajamento  follow-up do próprio Engajamento (FollowupsJSON_<base>), com auto: 'bvn'.
 *
 * Conclusão: botão OK/Concluir do Follow-Up, ou sozinho quando alguém registra um acionamento do aluno.
 *
 * Ações do núcleo:
 *   novos_resumo   pendentes por sistema (aviso na tela inicial)
 * Ações da Renovação (11_Renovacao): novos_listar, novos_concluir
 */

const BVN_ABA = 'Boas-vindas Novos';
const BVN_CAB = ['id', 'sistema', 'base', 'id_aluno', 'nome', 'criado_em', 'data', 'status', 'concluido_por', 'concluido_em', 'como'];
const BVN_MOTIVO = '🆕 Boas-vindas · aluno novo';
const BVN_PARA = 'Equipe';
const BVN_BASES_ENG = { impar: 'crm_base_impar', par: 'crm_base_par', ct: 'crm_base_ct' };

function bvnHojeIso_() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'); }
function bvnHojeBR_() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd/MM/yyyy'); }
function bvnUltimaBase_(sis) { return PropertiesService.getScriptProperties().getProperty('bvn_ultima_' + sis) || ''; }
function bvnMarcarUltima_(sis, base) { PropertiesService.getScriptProperties().setProperty('bvn_ultima_' + sis, String(base)); }

/** Quem está em "depois" e não estava em "antes". Sem base anterior, ninguém é novo. */
function bvnNovos_(antes, depois) {
  if (!antes || !antes.length) return [];
  const ja = {};
  antes.forEach(id => { ja[String(id).trim()] = 1; });
  const vistos = {};
  return (depois || []).filter(a => {
    const id = String(a && a.id || '').trim();
    if (!id || ja[id] || vistos[id]) return false;
    vistos[id] = 1;
    return true;
  });
}

// ── Renovação ───────────────────────────────────────────────────────────────

function bvnAba_() {
  const ss = planilhaCentral_();
  let sh = ss.getSheetByName(BVN_ABA);
  if (!sh) {
    sh = ss.insertSheet(BVN_ABA);
    sh.getRange(1, 1, 1, BVN_CAB.length).setValues([BVN_CAB]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange('A:K').setNumberFormat('@');
  }
  return sh;
}

function bvnLinhas_() {
  const sh = bvnAba_();
  const n = sh.getLastRow() - 1;
  if (n <= 0) return { sh, linhas: [] };
  return { sh, linhas: sh.getRange(2, 1, n, BVN_CAB.length).getValues() };
}

/** Alunos com boas-vindas em aberto (cache curto: é consultado a cada acionamento salvo). */
function bvnAbertosRenovacao_() {
  const cache = CacheService.getScriptCache();
  const c = cache.get('bvn_abertos_renovacao');
  if (c) { try { return JSON.parse(c); } catch (e) { /* refaz */ } }
  const ids = {};
  bvnLinhas_().linhas.forEach(l => { if (l[1] === 'renovacao' && l[7] === 'Agendado') ids[String(l[3])] = 1; });
  const lista = Object.keys(ids);
  try { cache.put('bvn_abertos_renovacao', JSON.stringify(lista), 21600); } catch (e) { /* lista grande: lê da aba */ }
  return lista;
}
function bvnLimparCacheRenovacao_() { try { CacheService.getScriptCache().remove('bvn_abertos_renovacao'); } catch (e) {} }

/** Cria os follow-ups de boas-vindas dos alunos novos de um ciclo. Quem já tem um em aberto não ganha outro. */
function bvnCriarRenovacao_(novos, ciclo) {
  if (!novos || !novos.length) return 0;
  const { sh, linhas } = bvnLinhas_();
  const abertos = {};
  linhas.forEach(l => { if (l[1] === 'renovacao' && l[7] === 'Agendado') abertos[String(l[3])] = 1; });
  const ts = Date.now(), hoje = bvnHojeIso_();
  const novas = novos.filter(a => !abertos[String(a.id)]).map((a, i) => [
    'bvn_' + ts + '_' + i, 'renovacao', String(ciclo), String(a.id), String(a.nome || ''), String(ts), hoje, 'Agendado', '', '', '',
  ]);
  if (!novas.length) return 0;
  const linha = sh.getLastRow() + 1;
  sh.getRange(linha, 1, novas.length, BVN_CAB.length).setNumberFormat('@');
  sh.getRange(linha, 1, novas.length, BVN_CAB.length).setValues(novas);
  bvnLimparCacheRenovacao_();
  return novas.length;
}

/** Follow-ups de boas-vindas em aberto da Renovação (todos os ciclos). */
function bvnListarRenovacao_() {
  const itens = bvnLinhas_().linhas
    .filter(l => l[1] === 'renovacao' && l[7] === 'Agendado')
    .map(l => ({ id: String(l[0]), ciclo: String(l[2]), alunoId: String(l[3]), nome: String(l[4]), criadoTs: Number(l[5]) || 0, data: String(l[6]) }));
  return { ok: true, itens };
}

/** Conclui um follow-up de boas-vindas (botão OK). */
function bvnConcluir_(id, quem) {
  const { sh, linhas } = bvnLinhas_();
  for (let i = 0; i < linhas.length; i++) {
    if (String(linhas[i][0]) !== String(id)) continue;
    if (linhas[i][7] !== 'OK') sh.getRange(i + 2, 8, 1, 4).setValues([['OK', quem || '', new Date().toISOString(), 'manual']]);
    bvnLimparCacheRenovacao_();
    return { ok: true, id: String(id) };
  }
  return { ok: false, erro: 'Follow-up de boas-vindas não encontrado.' };
}

/** Acionamento registrado para o aluno: as boas-vindas em aberto dele ficam concluídas. */
function bvnConcluirAlunoRenovacao_(alunoId, quem) {
  alunoId = String(alunoId || '');
  if (!alunoId || bvnAbertosRenovacao_().indexOf(alunoId) < 0) return 0;
  const { sh, linhas } = bvnLinhas_();
  let n = 0;
  linhas.forEach((l, i) => {
    if (l[1] === 'renovacao' && l[7] === 'Agendado' && String(l[3]) === alunoId) {
      sh.getRange(i + 2, 8, 1, 4).setValues([['OK', quem || '', new Date().toISOString(), 'acionamento']]);
      n++;
    }
  });
  if (n) bvnLimparCacheRenovacao_();
  return n;
}

/**
 * Chamado pela importação da Renovação, antes de apagar a aba do ciclo.
 * Devolve os IDs da base anterior:
 *   1. a importação anterior do MESMO ciclo (base atualizada);
 *   2. se o ciclo é novo, o ciclo anterior do MESMO TIPO (ímpar .1/.3 com ímpar, par .2/.4 com par),
 *      mesmo arquivado: 2027.1 compara com 2026.3, não com o 2026.4 que tem outros alunos.
 * Sem ciclo anterior do mesmo tipo, ninguém é marcado como novo.
 */
function bvnIdsAntesRenovacao_(ss, aba, ciclo) {
  const ler = (sh) => {
    const n = sh ? sh.getLastRow() - 1 : 0;
    return n > 0 ? sh.getRange(2, 1, n, 1).getValues().map(r => String(r[0]).trim()).filter(String) : [];
  };
  const ids = ler(aba);
  if (ids.length) return ids;
  const par = Number(String(ciclo).slice(-1)) % 2;
  let melhor = null;
  ss.getSheets().forEach(sh => {
    const m = /^(?:Arquivo_)?Alunos_(\d{4}\.\d)$/.exec(sh.getName());
    if (!m) return;
    const c = m[1];
    if (c >= ciclo || Number(c.slice(-1)) % 2 !== par) return;
    if (!melhor || c > melhor.c || (c === melhor.c && sh.getName().indexOf('Arquivo_') < 0)) melhor = { c, sh };
  });
  return melhor ? ler(melhor.sh) : [];
}

/** Chamado pela importação da Renovação depois de gravar a base. Devolve quantos follow-ups foram criados. */
function bvnDepoisImportarRenovacao_(antes, alunos, ciclo) {
  try {
    bvnMarcarUltima_('renovacao', ciclo);
    const novos = bvnNovos_(antes, (alunos || []).map(a => ({ id: a.id, nome: a.nome })));
    return bvnCriarRenovacao_(novos, ciclo);
  } catch (e) {
    Logger.log('Boas-vindas aos novos (Renovação): ' + e.message);
    return 0;
  }
}

// ── Engajamento ─────────────────────────────────────────────────────────────

function bvnFuEngajamento_(mat, hojeIso, hojeBR) {
  return { date: hojeIso, motivo: BVN_MOTIVO, obs: 'Aluno novo na base importada em ' + hojeBR + '.', done: false, created: hojeBR, atend: BVN_PARA, auto: 'bvn' };
}
function bvnUidFu_(f) { return (f.created || '') + '|' + (f.date || '') + '|' + (f.atend || '') + '|' + (f.motivo || ''); }

/**
 * Chamado pelo salvarBase do Engajamento na última parte, antes de gravar a base nova.
 * rawAntigo: a base que estava salva; S: { storeGet, storeSet }.
 */
function bvnDepoisImportarEngajamento_(base, rawAntigo, registros, S) {
  try {
    const mats = (raw) => { try { const a = raw ? JSON.parse(raw) : []; return Array.isArray(a) ? a.map(r => String(r && r.COD_MATRICULA || '').trim()).filter(String) : []; } catch (e) { return []; } };
    let antes = mats(rawAntigo);
    if (!antes.length) {
      const outra = bvnUltimaBase_('engajamento');
      if (outra && outra !== base && BVN_BASES_ENG[outra]) antes = mats(S.storeGet(BVN_BASES_ENG[outra]));
    }
    bvnMarcarUltima_('engajamento', base);
    const novos = bvnNovos_(antes, (registros || []).map(r => ({ id: r && r.COD_MATRICULA, nome: r && r.NOM_ALUNO })));
    if (!novos.length) return 0;
    const lock = bloqueio_(20000);
    try {
      const chave = 'FollowupsJSON_' + base;
      let fus = {};
      try { fus = JSON.parse(S.storeGet(chave) || '{}') || {}; } catch (e) { fus = {}; }
      const hojeIso = bvnHojeIso_(), hojeBR = bvnHojeBR_();
      let n = 0;
      novos.forEach(a => {
        const mat = String(a.id).trim();
        const lista = fus[mat] || (fus[mat] = []);
        if (lista.some(f => f && f.auto === 'bvn' && !f.done)) return;
        lista.push(bvnFuEngajamento_(mat, hojeIso, hojeBR));
        n++;
      });
      if (n) { S.storeSet(chave, JSON.stringify(fus)); bvnLimparCacheEngajamento_(base); }
      return n;
    } finally { lock.releaseLock(); }
  } catch (e) {
    Logger.log('Boas-vindas aos novos (Engajamento): ' + e.message);
    return 0;
  }
}

/**
 * saveFollowup do Engajamento: quem salva manda a lista inteira. Boas-vindas criadas no servidor
 * depois que a pessoa carregou a lista não podem sumir, e as já concluídas não podem reabrir.
 */
function bvnMesclarFollowups_(servidor, cliente) {
  cliente = cliente || {};
  Object.keys(servidor || {}).forEach(mat => {
    (servidor[mat] || []).forEach(f => {
      if (!f || f.auto !== 'bvn') return;
      const lista = cliente[mat] || (cliente[mat] = []);
      const i = lista.findIndex(x => x && bvnUidFu_(x) === bvnUidFu_(f));
      if (i < 0) lista.push(f);
      else if (f.done && !lista[i].done) lista[i] = f;
    });
  });
  return cliente;
}

function bvnAbertosEngajamento_(base, S) {
  const cache = CacheService.getScriptCache(), k = 'bvn_abertos_eng_' + base;
  const c = cache.get(k);
  if (c) { try { return JSON.parse(c); } catch (e) { /* refaz */ } }
  let fus = {};
  try { fus = JSON.parse(S.storeGet('FollowupsJSON_' + base) || '{}') || {}; } catch (e) { fus = {}; }
  const lista = Object.keys(fus).filter(m => (fus[m] || []).some(f => f && f.auto === 'bvn' && !f.done));
  try { cache.put(k, JSON.stringify(lista), 21600); } catch (e) { /* lista grande */ }
  return lista;
}
function bvnLimparCacheEngajamento_(base) { try { CacheService.getScriptCache().remove('bvn_abertos_eng_' + base); } catch (e) {} }

/** Acionamento do Engajamento registrado: as boas-vindas em aberto do aluno ficam concluídas. */
function bvnConcluirAlunoEngajamento_(base, mat, quem, S) {
  mat = String(mat || '').trim();
  if (!mat || bvnAbertosEngajamento_(base, S).indexOf(mat) < 0) return 0;
  const chave = 'FollowupsJSON_' + base;
  let fus = {};
  try { fus = JSON.parse(S.storeGet(chave) || '{}') || {}; } catch (e) { return 0; }
  let n = 0;
  (fus[mat] || []).forEach(f => {
    if (f && f.auto === 'bvn' && !f.done) { f.done = true; f.concluidoPor = quem || ''; f.concluidoEm = bvnHojeBR_(); n++; }
  });
  if (n) { S.storeSet(chave, JSON.stringify(fus)); bvnLimparCacheEngajamento_(base); }
  return n;
}

// ── Núcleo: aviso na tela inicial ──────────────────────────────────────────

function bvnResumo_() {
  const r = { ok: true, renovacao: 0, engajamento: 0 };
  try { r.renovacao = bvnAbertosRenovacao_().length; } catch (e) { /* sem aba ainda */ }
  try {
    const E = Engajamento_();
    const S = { storeGet: E.storeGet, storeSet: E.storeSet };
    Object.keys(BVN_BASES_ENG).forEach(b => { r.engajamento += bvnAbertosEngajamento_(b, S).length; });
  } catch (e) { /* Engajamento indisponível */ }
  return r;
}

function acoesBvn_() {
  return { novos_resumo: () => bvnResumo_() };
}
