# Gera app/modulos/engajamento/index.html a partir do index.html do EngajaVR,
# trocando só a conexão e o login (passam a ser os da Jornada do Aluno).
import os
AQUI=os.path.dirname(os.path.abspath(__file__)); RAIZ=os.path.dirname(AQUI)
s=open(os.path.join(RAIZ,'_referencia/engajavr/index.html'),encoding='utf8').read()
def troca(s,a,b,n=1):
    assert s.count(a)==n,(a[:80],s.count(a)); return s.replace(a,b)
# 1. sem manifest próprio; ícone do app único
s=troca(s,"""  <script>if(location.protocol==='https:'){var l=document.createElement('link');l.rel='manifest';l.href='manifest.json';document.head.appendChild(l);}</script>""","""  <link rel="icon" type="image/png" href="../../icones/icon-192.png">""")
s=troca(s,'<link rel="apple-touch-icon" href="icon-192.png">','<link rel="apple-touch-icon" href="../../icones/icon-192.png">')
# 2. núcleo da Jornada e sessão vinda do login único, antes do script principal
s=troca(s,'<script src="https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"></script>','''<script src="https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"></script>
  <script src="../../nucleo/config.js"></script>
  <script src="../../nucleo/api.js"></script>
  <script>
  /* Jornada do Aluno: login, avisos e sessão ficam na tela base */
  window.App = (window.parent && window.parent !== window) ? window.parent.App : null;
  window.JORNADA_FERRAMENTA = (function () { var f = new URLSearchParams(location.search).get('ferramenta'); return ['calendario', 'tarefas', 'tutoriais', 'financeiro', 'estagio', 'polo'].indexOf(f) >= 0 ? f : ''; })();
  // Tela original de um sistema próprio (Financeiro, Estágio, Provas): fala só com o servidor desse sistema, na base escolhida
  window.JORNADA_SISTEMA = (function () { var q = new URLSearchParams(location.search), s = q.get('sistema'); return ['financeiro', 'estagio', 'provas'].indexOf(s) >= 0 ? s : ''; })();
  (function () {
    var b = new URLSearchParams(location.search).get('base');
    if (window.JORNADA_SISTEMA && ['impar', 'par', 'ct'].indexOf(b) >= 0) {
      try { window._jornadaBaseAnterior = localStorage.getItem('crm_active_base'); localStorage.setItem('crm_active_base', b); } catch (e) {}
    }
  })();
  (function () {
    try {
      var j = Api.Sessao.ler();
      if (j && j.me) {
        sessionStorage.setItem('engajavr_session_ok', 'true');
        sessionStorage.setItem('engajavr_session_user', JSON.stringify({ nome: j.me.nome, email: j.me.email, perfil: j.me.perfil, senha: 'jornada', primeiroAcesso: false }));
      } else {
        sessionStorage.removeItem('engajavr_session_ok'); sessionStorage.removeItem('engajavr_session_user');
        if (window.App && window.App.mostrarLogin) window.App.mostrarLogin('Entre novamente.');
      }
    } catch (e) {}
  })();
  </script>''')
# 3. servidor: sempre o da Jornada (nunca a URL antiga), pela ponte do núcleo
s=troca(s,"const GAS_URL_DEFAULT = 'https://script.google.com/macros/s/AKfycbxLEMQ7c1ToIExilsDUjVRPuj238sk0c5A0rdyYT08fGrhCPpXgx3xD89jbpliBk2qI/exec';","const GAS_URL_DEFAULT = 'jornada'; // Jornada: o servidor é o da Jornada do Aluno")
s=troca(s,"let GAS_URL = localStorage.getItem('crm_gas_url') || GAS_URL_DEFAULT;","let GAS_URL = GAS_URL_DEFAULT;")
assert 'AKfycb' not in s
a=s.index('async function gasCall(action, body={}) {'); b=s.index('// ---- Sincronização de base (DB) com GAS ----')
s=s[:a]+'''async function gasCall(action, body={}) {
  // Jornada do Aluno: conexão pelo núcleo (login único). Mesmo formato de resposta do EngajaVR.
  if (!GAS_URL) return null;
  try {
    const FERR = ['getEventos', 'saveEventos', 'getTarefas', 'saveTarefas', 'getTutoriais', 'saveTutoriais', 'getAtendentes'];
    const sistema = FERR.indexOf(action) >= 0 ? 'ferramentas.' : (window.JORNADA_SISTEMA ? window.JORNADA_SISTEMA + '.' : 'engajamento.');
    const r = await Api.chamar(sistema + action, Object.assign({}, body), { timeout: 30000 });
    if (r && r.permissao === false) { if (!window.JORNADA_FERRAMENTA) showToast('⚠️ ' + (r.erro || 'Seu perfil não pode fazer isso.')); return Object.assign(r, { ok: false, error: r.erro, msg: r.erro }); }
    if (r && r.ok === false && r.erro && !r.error) { r.error = r.erro; if (!r.msg) r.msg = r.erro; }
    return r;
  } catch (e) {
    if (!e.auth) console.warn('gasCall falhou:', action, e.message);
    return null;
  }
}

'''+s[b:]
# 4. sair, PIN de admin e usuários: tudo pela Jornada
s=troca(s,"""function sairDoApp() {
  try {""","""function sairDoApp() {
  if (window.App && window.App.sair) { try { sessionStorage.removeItem(_APP_SESSION_KEY); sessionStorage.removeItem(_APP_USER_KEY); } catch(e) {} window.App.sair(); return; }
  try {""")
s=troca(s,"""function _initAdmin() {
  admRenderUsuarios();""","""function _initAdmin() {
  // Jornada: a aba Admin só aparece para o perfil admin, então o PIN não é mais pedido
  if (_podeAdmin()) _adminAutenticado = true;
  admRenderUsuarios();""")
s=troca(s,"""function admRenderUsuarios() {
  var lista = document.getElementById('adm-users-lista');
  if (!lista) return;""","""function admRenderUsuarios() {
  var lista = document.getElementById('adm-users-lista');
  if (!lista) return;
  if (window.parent && window.parent !== window) {
    lista.innerHTML = '<div style="font-size:13px;padding:10px;background:var(--bg);border-radius:6px">Usuários, senhas e perfis agora ficam na Jornada do Aluno. <a href="#" onclick="window.parent.location.hash=\\'#/usuarios\\';return false">Abrir Usuários e perfis</a></div>';
    return;
  }""")
# 4b. abrir com sessão = mesmo caminho do login (traz a base do servidor quando o computador não tem)
s=troca(s,"""  if (!_verificarSessaoApp()) {
    setTimeout(function(){
      var el = document.getElementById('lg-email');
      if (el) el.focus();
    }, 100);
  } else {
    init();
  }""","""  if (!_verificarSessaoApp()) {
    setTimeout(function(){
      var el = document.getElementById('lg-email');
      if (el) el.focus();
    }, 100);
  } else {
    if (window.JORNADA_SISTEMA) {
      // Jornada: tela original de Financeiro, Estágio ou Provas, com a base carregada do servidor
      document.body.classList.add('modo-ferramenta');
      try { if (window._jornadaBaseAnterior != null) localStorage.setItem('crm_active_base', window._jornadaBaseAnterior); } catch (e) {}
      // nesta tela só existe a página do sistema: qualquer pedido de outra página volta para ela
      var _showPageOriginal = showPage;
      showPage = function (p) { return _showPageOriginal(window.JORNADA_FERRAMENTA); };
      _concluirLogin(_usuarioLogado);
      showPage(window.JORNADA_FERRAMENTA);
    } else if (window.JORNADA_FERRAMENTA) {
      // Jornada: ferramenta da equipe (Calendário, Tarefas ou Tutoriais), sem a base de alunos
      var _nomes = { calendario: '🗓️ Calendário', tarefas: '✅ Tarefas', tutoriais: '📚 Tutoriais' };
      document.body.classList.add('modo-ferramenta');
      var _lt = document.getElementById('logo-titulo'); if (_lt) _lt.textContent = _nomes[window.JORNADA_FERRAMENTA];
      document.querySelectorAll('h2').forEach(function (h) { if (h.textContent.indexOf('Tarefas de Engajamento') >= 0) h.textContent = '✅ Tarefas da equipe'; });
      init().catch(function(){}).then(function () { showPage(window.JORNADA_FERRAMENTA); });
      setTimeout(function () { showPage(window.JORNADA_FERRAMENTA); }, 50);
    } else {
      _concluirLogin(_usuarioLogado); // Jornada: inclui a busca da base no servidor
      _jornadaModo();
    }
  }""")
# 4c. menu do Engajamento sem as telas que saíram (decisão de 20/11/2026):
#     Calendário, Tarefas e Tutoriais viram ferramentas da equipe; Financeiro, Estágio e Provas viram sistemas próprios.
for linha in ['    <button class="tab" onclick="showPage(\'calendario\')">🗓️ Calendário</button>\n',
              '    <button class="tab" id="tab-tarefas" onclick="showPage(\'tarefas\')">✅ Tarefas</button>\n',
              '    <button class="tab" onclick="showPage(\'tutoriais\')">📚 Tutoriais</button>\n',
              '    <button class="tab" onclick="showPage(\'financeiro\')">💰 Financeiro</button>\n',
              '    <button class="tab" onclick="showPage(\'estagio\')">🎓 Estágio</button>\n',
              '    <button class="tab" onclick="showPage(\'polo\')">📝 Provas</button>\n']:
    s=troca(s,linha,'')
s=troca(s,'</style>','''  /* Jornada: modo ferramenta (Calendário, Tarefas, Tutoriais) sem abas, bases, contador de alunos e rodapé do EngajaVR */
  body.modo-ferramenta .tab-bar, body.modo-ferramenta .base-selector, body.modo-ferramenta #priority-bar,
  body.modo-ferramenta #top-count, body.modo-ferramenta .status-dot, body.modo-ferramenta .rodape-engajavr { display: none !important; }
</style>''')
s=troca(s,'<div style="text-align:center;padding:10px;font-size:11px;color:var(--text3);border-top:1px solid var(--border);background:var(--surface)">\n  Desenvolvido por','<div class="rodape-engajavr" style="text-align:center;padding:10px;font-size:11px;color:var(--text3);border-top:1px solid var(--border);background:var(--surface)">\n  Desenvolvido por')
# 4c3. atendente = usuário logado (sem escolher numa lista) e clicar no aluno abre a ficha (decisão de 21/11/2026)
_i=s.rfind('</body>'); s=s[:_i]+'''<style>
  #table-body tr[data-mat] { cursor: pointer; }
  #table-body tr[data-mat]:hover td { background: var(--accent-bg, #eef4ff); }
  #table-body tr[data-mat] td:nth-child(4) { color: var(--accent, #1c5fd4); text-decoration: underline; text-decoration-color: rgba(28,95,212,.35); text-underline-offset: 3px; }
  select.jornada-travado { background: #f3f6fa !important; color: #003B71 !important; font-weight: 600; pointer-events: none; }
</style>
<script>
(function () {
  function nomeLogado() {
    try { var j = JSON.parse(localStorage.getItem('jornada_sessao') || 'null'); if (j && j.me && j.me.nome) return j.me.nome; } catch (e) {}
    try { var u = JSON.parse(sessionStorage.getItem('engajavr_session_user') || 'null'); if (u && u.nome) return u.nome; } catch (e) {}
    return '';
  }
  // selects onde se registra um acionamento: sempre o usuário logado
  var TRAVAR = ['m-atend', 'lote-atend', 'est-atend-sel', 'fin-atend-sel', 'polo-atend-sel'];
  function travar() {
    var nome = nomeLogado(); if (!nome) return;
    try { localStorage.setItem('crm_last_atend', nome); } catch (e) {}
    TRAVAR.forEach(function (id) {
      var el = document.getElementById(id); if (!el) return;
      if (el.options.length !== 1 || el.value !== nome) {
        el.innerHTML = '<option value="' + nome.replace(/"/g, '&quot;') + '">' + nome.replace(/</g, '&lt;') + '</option>';
        el.value = nome;
      }
      el.classList.add('jornada-travado'); el.setAttribute('tabindex', '-1'); el.title = 'Atendente: usuário logado na Jornada';
    });
  }
  travar();
  var _open = openModal;
  openModal = function () { var r = _open.apply(this, arguments); travar(); return r; };
  setInterval(travar, 2000);
  // clicar em qualquer parte da linha do aluno abre a ficha (como na Renovação)
  var tb = document.getElementById('table-body');
  if (tb) {
    new MutationObserver(function () {
      tb.querySelectorAll('tr').forEach(function (tr) { var cb = tr.querySelector('.row-cb'); if (cb && !tr.dataset.mat) tr.dataset.mat = cb.value; });
    }).observe(tb, { childList: true });
    tb.addEventListener('click', function (ev) {
      if (ev.target.closest('input, button, a, select, label, textarea')) return;
      var tr = ev.target.closest('tr[data-mat]'); if (!tr) return;
      openModal(tr.dataset.mat);
    });
  }
})();
</script>
'''+s[_i:]
# 4c2. envio da base para o servidor pelo shell da Jornada (não é interrompido ao sair da tela; mostra o andamento)
_i=s.rfind('</body>'); s=s[:_i]+'''<script>
(function () {
  var pai = (window.parent && window.parent !== window) ? window.parent : null;
  if (!pai || !pai.App || !pai.App.enviarBase) return;
  _sincronizarBaseGAS = async function (base, db) {
    if (!db || !db.length) return;
    var r = await pai.App.enviarBase(base, db);
    if (r && r.ok && r.ts) { try { localStorage.setItem('crm_base_ts_' + base, String(r.ts)); } catch (e) {} }
    try { showToast(r && r.ok ? '✅ Base salva no servidor (' + db.length.toLocaleString('pt-BR') + ' alunos).' : '⚠️ A base não foi salva no servidor. Importe de novo.'); } catch (e) {}
  };
})();
</script>
'''+s[_i:]
# 4d. importação e área administrativa saíram de dentro do sistema (decisão de 21/11/2026):
#     ficam na Central de Bases e em Configurações da Jornada (?modo=importar&base=X ou ?modo=config).
_i=s.rfind('</body>'); s=s[:_i]+'''<style>
  html.jornada-normal #tab-importar, html.jornada-normal [onclick="showPage('admin')"] { display: none !important; }
  html.jornada-modo .tab-bar, html.jornada-modo #priority-bar, html.jornada-modo #top-count, html.jornada-modo .rodape-engajavr { display: none !important; }
  .jornada-obsoleto { display: none !important; }
</style>
<script>
/* Jornada: modo importar (Central de Bases) e modo config (Configurações) */
function _jornadaModo() {
  var q = new URLSearchParams(location.search), modo = q.get('modo');
  modo = (modo === 'importar' || modo === 'config') ? modo : '';
  var raiz = document.documentElement, pai = (window.parent && window.parent !== window) ? window.parent : null;
  // itens que não existem mais na Jornada: publicar HTML no GAS, usuários e senha próprios, conexão manual com o GAS
  ['publish-result', 'adm-user-email', 'admin-new-pin-1'].forEach(function (id) {
    var el = document.getElementById(id), card = el && el.closest('#admsub-gestao > div'); if (card) card.classList.add('jornada-obsoleto');
  });
  document.querySelectorAll('#page-importar .gas-config').forEach(function (el) { var c = el.closest('.chart-card'); if (c) c.classList.add('jornada-obsoleto'); });
  document.querySelectorAll('[onclick="adminLogout()"]').forEach(function (b) { b.classList.add('jornada-obsoleto'); });
  var _tm = document.getElementById('admin-timer-display'); if (_tm && _tm.parentNode) _tm.parentNode.classList.add('jornada-obsoleto');
  var _show = showPage;
  if (!modo) {
    raiz.classList.add('jornada-normal');
    showPage = function (p) {
      if (pai && p === 'importar') { pai.location.hash = '#/bases/engajamento?base=' + (typeof ACTIVE_BASE !== 'undefined' ? ACTIVE_BASE : 'impar'); return; }
      if (pai && p === 'admin') { pai.location.hash = '#/config/engajamento'; return; }
      if (pai && p === 'evasao') { pai.location.hash = '#/s/evasao'; return; } // Evasão virou sistema próprio
      return _show.apply(this, arguments);
    };
    return;
  }
  raiz.classList.add('jornada-modo', 'jornada-modo-' + modo);
  var tela = modo === 'importar' ? 'importar' : 'admin';
  // Central de Bases: quem tem "bases" (inclusive atendente) importa
  if (modo === 'importar' && (function () { try { return ((window.Api && Api.Sessao.ler()) || {}).me || {}; } catch (e) { return {}; } })().bases) _podeImportar = function () { return true; };
  var pode = modo === 'importar' ? _podeImportar() : _podeAdmin();
  showPage = function () { return _show(tela); };
  if (!pode) { document.querySelector('.main').innerHTML = '<div style="padding:40px;text-align:center">Seu perfil não tem acesso a esta área.</div>'; return; }
  var base = q.get('base');
  var abrir = function () { _show(tela); };
  if (base && typeof BASE_CONFIG !== 'undefined' && BASE_CONFIG[base] && base !== ACTIVE_BASE) {
    Promise.resolve(switchBase(base)).catch(function () {}).then(function () { setTimeout(abrir, 50); });
  } else setTimeout(abrir, 50);
}
</script>
'''+s[_i:]
# 4b. Evasão saiu do Engajamento: agora é o sistema Evasão da Jornada (mesmos dados, EvasaoData_<base>)
s=troca(s,'<button class="tab" onclick="showPage(\'evasao\')" id="tab-evasao">🚪 Evasão</button>','')
# 4b. situação do aluno: por padrão só os ativos (trancados, cancelados, transferidos e formados ficam fora das ações)
s=troca(s,'<script src="../../nucleo/api.js"></script>','<script src="../../nucleo/api.js"></script>\n  <script src="../../nucleo/situacao.js?v=1.9.0"></script>')
s=troca(s,"""    selSit.innerHTML = '<option value="">Todas</option>' +
      sitVals.map(s => '<option value="' + s + '"' + (s === curSit ? ' selected' : '') + '>' + s + '</option>').join('');""","""    selSit.outerHTML = Situacao.select('f-sit', sitVals, curSit || 'ativos').replace('<select ', '<select onchange="applyFilters()" ');""")
s=troca(s,"    if (sit && rSit !== sit) return false;","    if (!Situacao.passa(rSit, sit || 'ativos')) return false;")
# 4c. troca de base no meio de uma sincronização (Ímpar ↔ Par): a resposta de uma base não pode cair na outra.
#     Antes, a base baixada no início (Ímpar) chegava depois da troca para Par e era gravada e publicada como Par.
s=troca(s,"""      _carregarBaseGAS(ACTIVE_BASE).then(function(dados) {
        if (dados && dados.length > 0) {
          DB = dados; FILTERED = [...DB];
          saveDB(DB).catch(function(){});
          // Salva timestamp local da versão recebida
          try { localStorage.setItem('crm_base_ts_' + ACTIVE_BASE, String(Date.now())); } catch(e) {}
          updateTopCount(); applyFilters(); renderDashboard();""","""      var _baseIni = ACTIVE_BASE;
      _carregarBaseGAS(_baseIni).then(function(dados) {
        if (dados && dados.length > 0) {
          // grava na base que foi pedida, mesmo que a pessoa já tenha trocado de base
          saveDB(dados, BASE_CONFIG[_baseIni].storageDB).catch(function(){});
          try { localStorage.setItem('crm_base_ts_' + _baseIni, String(Date.now())); } catch(e) {}
          if (ACTIVE_BASE !== _baseIni) return;
          DB = dados; FILTERED = [...DB];
          updateTopCount(); applyFilters(); renderDashboard();""")
s=troca(s,"""async function syncFromRemote() {""","""var _syncRodando = false;
async function syncFromRemote() {
  // não sincroniza com a aba escondida nem duas vezes ao mesmo tempo (alivia o servidor)
  if (_syncRodando || (document.hidden && syncFromRemote._ja)) return;
  syncFromRemote._ja = true; _syncRodando = true;
  try { return await _syncFromRemote(); } finally { _syncRodando = false; }
}
async function _syncFromRemote() {
  const _baseSync = ACTIVE_BASE;
  const _trocouBase = () => ACTIVE_BASE !== _baseSync;""")
s=troca(s,"""    if (hr && hr.ok && hr.data) {""","""    // a pessoa trocou de base enquanto esperava o servidor: descarta esta resposta
    if (_trocouBase()) { if (dot) dot.className = 'sync-dot'; return; }
    if (hr && hr.ok && hr.data) {""",1)
s=troca(s,"""        entries.forEach(a => {
          const k = a.id || ((a.datetime||'') + '|' + (a.atend||''));
          if (!gasIds.has(k)) {""","""        entries.forEach(a => {
          const k = a.id || ((a.datetime||'') + '|' + (a.atend||''));
          if (a.base && a.base !== _baseSync) return; // acionamento de outra base não entra aqui
          if (!gasIds.has(k)) {""")
s=troca(s,"""    const frSync = await gasCall('getFollowups', { base: ACTIVE_BASE });""","""    const frSync = _trocouBase() ? null : await gasCall('getFollowups', { base: _baseSync });
    if (_trocouBase()) { if (dot) dot.className = 'sync-dot'; return; }""")
# 4d. número do WhatsApp da SSA nos acionamentos (individual, lote e disparo financeiro).
#     Só aparece quando o canal é WhatsApp e há números cadastrados; obrigatório nesse caso.
s=troca(s,'<script src="../../nucleo/situacao.js?v=1.9.0"></script>','<script src="../../nucleo/situacao.js?v=1.9.0"></script>\n  <script src="../../nucleo/wpp.js?v=1.10.0"></script>')
s=troca(s,"""            <option value="SMS">📱 SMS</option>
          </select>
        </div>
      </div>
      <div id="msg-preview-area\"""","""            <option value="SMS">📱 SMS</option>
          </select>
        </div>
      </div>
      <div class="field" id="m-wpp" style="display:none;margin:4px 0 10px"></div>
      <div id="msg-preview-area\"""")
s=troca(s,"""  document.getElementById('m-tipo').value = '';""","""  document.getElementById('m-tipo').value = '';
  if (window.Wpp) window._campoWppEng = Wpp.campo(document.getElementById('m-wpp'), { canal: function () { return document.getElementById('m-tipo').value; }, estiloSelect: 'width:100%;padding:7px 10px;border:1px solid var(--border);border-radius:6px;font-size:13px;background:var(--surface);margin-top:4px', estiloLabel: 'display:block;font-size:12px;font-weight:600' });""")
s=troca(s,"""function updateMsgPreview() {
  const canal = document.getElementById('m-tipo').value;""","""function updateMsgPreview() {
  if (window._campoWppEng) window._campoWppEng.atualizar();
  const canal = document.getElementById('m-tipo').value;""")
s=troca(s,"""  if (!obs)   { showModalErro('Preencha as observações do atendimento — é obrigatório.'); document.getElementById('m-obs').focus(); return; }""","""  if (!obs)   { showModalErro('Preencha as observações do atendimento — é obrigatório.'); document.getElementById('m-obs').focus(); return; }
  var _erroWpp = window._campoWppEng ? window._campoWppEng.validar() : '';
  if (_erroWpp) { showModalErro(_erroWpp); return; }""")
s=troca(s,"""    matricula: CURRENT_MAT,
    nomeAluno: _r0.NOM_ALUNO || '',
    base: ACTIVE_BASE
  };""","""    matricula: CURRENT_MAT,
    nomeAluno: _r0.NOM_ALUNO || '',
    base: ACTIVE_BASE,
    numero_wpp: window._campoWppEng ? window._campoWppEng.valor() : ''
  };""")
s=troca(s,"""          <input type="text" id="lote-obs" placeholder="Ex: Disparo em lote — campanha maio/2026">
        </div>""","""          <input type="text" id="lote-obs" placeholder="Ex: Disparo em lote — campanha maio/2026">
        </div>
        <div class="lote-field" id="lote-wpp" style="margin-top:10px;display:none"></div>""")
s=troca(s,"""function abrirLoteModal(titulo) {""","""function abrirLoteModal(titulo) {
  if (window.Wpp) window._campoWppLote = Wpp.campo(document.getElementById('lote-wpp'), { canal: function () { return _LOTE_CANAL; }, rotulo: 'Número do WhatsApp da SSA (vale para o lote todo)', estiloSelect: 'width:100%;padding:7px 10px;border:1px solid var(--border);border-radius:6px;font-size:13px;background:var(--surface);margin-top:4px' });""")
s=troca(s,"""  atualizarPreviewLote();
}

function aplicarModeloLote() {""","""  atualizarPreviewLote();
  if (window._campoWppLote) window._campoWppLote.atualizar();
}

function aplicarModeloLote() {""")
s=troca(s,"""  if (!canal)  { resEl.className='lote-result err'; resEl.style.display='block'; resEl.textContent='Selecione o canal.'; return; }""","""  if (!canal)  { resEl.className='lote-result err'; resEl.style.display='block'; resEl.textContent='Selecione o canal.'; return; }
  var _erroWppLote = window._campoWppLote ? window._campoWppLote.validar() : '';
  if (_erroWppLote) { resEl.className='lote-result err'; resEl.style.display='block'; resEl.textContent=_erroWppLote; return; }
  var _numeroWppLote = window._campoWppLote ? window._campoWppLote.valor() : '';""")
s=troca(s,"""      matricula: r.COD_MATRICULA,
      base: ACTIVE_BASE
    };
    HISTORY[r.COD_MATRICULA].push(entry);
    loteEntries.push(entry);""","""      matricula: r.COD_MATRICULA,
      base: ACTIVE_BASE,
      numero_wpp: /whats/i.test(canal) ? _numeroWppLote : ''
    };
    HISTORY[r.COD_MATRICULA].push(entry);
    loteEntries.push(entry);""")
s=troca(s,"""              <option value="WhatsApp">💬 WhatsApp</option>
            </select>
          </div>""","""              <option value="WhatsApp">💬 WhatsApp</option>
            </select>
            <div id="fin-wpp" style="display:none;margin-top:6px"></div>
          </div>""")
s=troca(s,"""function atualizarTemplateFin() {""","""function _wppFin() {
  if (window.Wpp && !window._campoWppFin) window._campoWppFin = Wpp.campo(document.getElementById('fin-wpp'), { canal: function () { return (document.getElementById('fin-canal-sel') || {}).value || ''; }, rotulo: 'Número do WhatsApp da SSA', estiloSelect: 'width:100%;margin-top:4px', classeSelect: 'search-input', estiloLabel: 'display:block;font-size:11px;font-weight:700;color:var(--text3);text-transform:uppercase' });
  if (window._campoWppFin) window._campoWppFin.atualizar();
}
function atualizarTemplateFin() {
  _wppFin();""")
s=troca(s,"""  if (!tpl)   { showToast('Digite a mensagem antes de disparar.'); return; }""","""  if (!tpl)   { showToast('Digite a mensagem antes de disparar.'); return; }
  _wppFin();
  var _erroWppFin = window._campoWppFin ? window._campoWppFin.validar() : '';
  if (_erroWppFin) { showToast(_erroWppFin); return; }
  var _numeroWppFin = window._campoWppFin ? window._campoWppFin.valor() : '';""")
s=troca(s,"""      return { COD_MATRICULA: r.COD_MATRICULA, NOM_ALUNO: r.NOM_ALUNO, canal: canal,""","""      return { COD_MATRICULA: r.COD_MATRICULA, NOM_ALUNO: r.NOM_ALUNO, canal: canal, numero_wpp: /whats/i.test(canal) ? _numeroWppFin : '',""")
# 4e. (11/12/2026) alerta "Alunos novos aguardando boas-vindas" da tela inicial: abre o Follow-up só com eles
#     (?tela=boasvindas). O filtro também fica no Follow-up para usar a qualquer momento.
s=troca(s,"""      <select id="fu-atend-filter" onchange="renderFollowup()" style="height:28px;padding:0 8px;border:1px solid var(--border);border-radius:6px;font-size:12px;background:var(--surface)">
        <option value="">Todos os atendentes</option>
      </select>""","""      <select id="fu-atend-filter" onchange="renderFollowup()" style="height:28px;padding:0 8px;border:1px solid var(--border);border-radius:6px;font-size:12px;background:var(--surface)">
        <option value="">Todos os atendentes</option>
      </select>
      <select id="fu-tipo-filter" onchange="renderFollowup()" style="height:28px;padding:0 8px;border:1px solid var(--border);border-radius:6px;font-size:12px;background:var(--surface)">
        <option value="">Todos os motivos</option>
        <option value="bvn">🆕 Só boas-vindas (alunos novos)</option>
      </select>""")
s=troca(s,"""  let items = allItems.filter(({fu, fuDateISO}) => {
    if (atendFilter && (fu.atend || '') !== atendFilter) return false;""","""  var _tipoFuEl = document.getElementById('fu-tipo-filter');
  var _soBvn = !!(_tipoFuEl && _tipoFuEl.value === 'bvn');
  let items = allItems.filter(({fu, fuDateISO}) => {
    if (_soBvn && fu.auto !== 'bvn') return false;
    if (atendFilter && (fu.atend || '') !== atendFilter) return false;""")
s=troca(s,"""      if (pai && p === 'evasao') { pai.location.hash = '#/s/evasao'; return; } // Evasão virou sistema próprio
      return _show.apply(this, arguments);
    };
    return;""","""      if (pai && p === 'evasao') { pai.location.hash = '#/s/evasao'; return; } // Evasão virou sistema próprio
      return _show.apply(this, arguments);
    };
    if (q.get('tela') === 'boasvindas') {
      // veio do alerta da tela inicial: Follow-up só com os alunos novos, de todos os atendentes
      var _abrirBv = function () {
        var t = document.getElementById('fu-tipo-filter'); if (t) t.value = 'bvn';
        var a = document.getElementById('fu-atend-filter'); if (a) a.value = '';
        var f = document.getElementById('fu-filter'); if (f) f.value = 'todos';
        _show('followup');
      };
      setTimeout(_abrirBv, 50);
      // a base e os follow-ups do servidor chegam depois: mostra de novo se a pessoa ainda estiver no Follow-up
      var _nBv = 0, _itBv = setInterval(function () {
        var pg = document.getElementById('page-followup'), t = document.getElementById('fu-tipo-filter');
        if (++_nBv > 20 || !pg || !pg.classList.contains('active')) { clearInterval(_itBv); return; }
        try { renderFollowup(); } catch (e) {}
        if (document.querySelectorAll('#fu-list tbody tr').length) clearInterval(_itBv); // já chegou: para de redesenhar
      }, 1500);
    }
    return;""")

# 5. service worker é o da Jornada
s=troca(s,"if ('serviceWorker' in navigator && location.protocol === 'https:') {","if (false) { // Jornada: service worker único na tela base")
os.makedirs(os.path.join(RAIZ,'app/modulos/engajamento'),exist_ok=True)
open(os.path.join(RAIZ,'app/modulos/engajamento/index.html'),'w',encoding='utf8').write(s)
print('ok',len(s))
