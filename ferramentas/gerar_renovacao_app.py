# Gera app/modulos/renovacao/index.html a partir do index.html do RenovaVR,
# trocando só a conexão e o login (passam a ser os da Jornada do Aluno).
import os
AQUI=os.path.dirname(os.path.abspath(__file__)); RAIZ=os.path.dirname(AQUI)
s=open(os.path.join(RAIZ,'_referencia/renovavr/index.html'),encoding='utf8').read()
def troca(s,a,b,n=1):
    assert s.count(a)==n,(a[:80],s.count(a)); return s.replace(a,b)
# 1. cabeçalho: ícones do app único, sem manifest próprio
s=troca(s,'<link rel="manifest" href="manifest.json">','')
s=troca(s,'<link rel="icon" type="image/png" sizes="32x32" href="icons/favicon-32.png">','<link rel="icon" type="image/png" href="../../icones/icon-192.png">')
s=troca(s,'<link rel="icon" type="image/png" sizes="16x16" href="icons/favicon-16.png">','')
s=troca(s,'<link rel="apple-touch-icon" href="icons/icon-180.png">','<link rel="apple-touch-icon" href="../../icones/icon-192.png">')
# 2. núcleo da Jornada + sessão vinda do login único, antes de qualquer script do RenovaVR
i=s.index('<script>')
s=s[:i]+'''<script src="../../nucleo/config.js"></script>
<script src="../../nucleo/api.js"></script>
<script>
/* Jornada do Aluno: login, avisos e sessão ficam na tela base */
window.App = (window.parent && window.parent !== window) ? window.parent.App : null;
(function () {
  try {
    var j = Api.Sessao.ler();
    if (j && j.me) localStorage.setItem('sessao', JSON.stringify({ token: 'jornada-sessao-unica-' + j.exp, exp: j.exp, nome: j.me.nome, email: j.me.email, perfil: j.me.perfil }));
    else localStorage.removeItem('sessao');
    // "gasUrl" só indica ao RenovaVR que há servidor; as chamadas vão pela ponte (jsonpGas abaixo)
    localStorage.setItem('gasUrl', 'jornada'); localStorage.setItem('gasUrlVersao', 'jornada');
  } catch (e) {}
})();
</script>
'''+s[i:]
# 3. ponte: toda chamada vai para o servidor único como "renovacao.<ação>"
a=s.index('function jsonpGas(acao, payload, timeoutMs) {'); b=s.index('function gasPost(acao, dados)')
s=s[:a]+'''function jsonpGas(acao, payload, timeoutMs) {
  // Jornada do Aluno: conexão pelo núcleo (login único), sempre na URL do servidor da Jornada.
  var p = Object.assign({}, payload || {}); delete p.token; delete p._viaGet;
  if (acao === 'login') return Promise.resolve({ ok: false, erro: 'Entre pela tela da Jornada do Aluno.' });
  if (acao === 'logout') return Promise.resolve({ ok: true });
  if (acao === 'trocar_senha') {
    return Api.chamar('nucleo.trocar_senha', { atual: p.atual, nova: p.nova }).then(function (r) {
      if (r && r.ok) { var s = Api.Sessao.ler() || {}; Api.Sessao.gravar(Object.assign(s, { token: r.token, exp: r.exp })); }
      else if (r && !r.erro) r.erro = 'Não foi possível trocar a senha.';
      if (r && r.erro === 'senha_atual') r.erro = 'A senha atual não confere.';
      if (r && r.erro === 'senha_fraca') r.erro = r.detalhe || 'Escolha uma senha mais forte.';
      return r;
    });
  }
  return Api.chamar('renovacao.' + acao, p, { timeout: Math.max(timeoutMs || 0, 40000) }).then(function (r) {
    if (r && r.auth === false) { try { sessaoExpirou(); } catch (e) {} }
    return r;
  }, function (e) {
    if (e && e.auth) { try { sessaoExpirou(); } catch (x) {} return { ok: false, auth: false, erro: e.message }; }
    throw e;
  });
}

'''+s[b:]
# 4. a única chamada direta ao servidor (relatório por e-mail) passa pela ponte
s=troca(s,"""    fetch(gasUrl, { method:'POST', body: JSON.stringify({
      acao: 'enviar_email',
      destino: S.adminEmail,
      assunto: `[Estácio] Relatório de Produtividade — ${new Date().toLocaleDateString('pt-BR')}`,
      corpo
    })})
    .then(r=>r.json())""","""    gasPost('enviar_email', {
      destino: S.adminEmail,
      assunto: `[Estácio] Relatório de Produtividade — ${new Date().toLocaleDateString('pt-BR')}`,
      corpo
    })""")
# 5. nunca voltar para a URL do servidor antigo
s=troca(s,"  var GAS_URL_PADRAO = 'https://script.google.com/macros/s/AKfycbzUWA01ltHC3VBSKJZrr1F7D-6u_9LC67itv9KxkTJGFWRaJ7awdftYR1dr6yfuEYL__g/exec';","  var GAS_URL_PADRAO = ''; // Jornada: o servidor é o da Jornada do Aluno")
assert 'AKfycbzUWA01' not in s
# 6. login, troca de senha, sair e usuários: telas da Jornada
s=troca(s,"function mostrarLogin(msg) {\n","function mostrarLogin(msg) {\n  if (window.App && window.App.mostrarLogin) { window.App.mostrarLogin(msg || 'Entre novamente.'); return; }\n")
s=troca(s,"function mostrarTrocaSenha(voluntaria) {\n","function mostrarTrocaSenha(voluntaria) {\n  if (window.App && window.App.pedirTrocaSenha) { window.App.pedirTrocaSenha(!voluntaria); return; }\n")
s=troca(s,"""    try { sessionStorage.removeItem('sessao'); } catch(e) {}
    location.reload();""","""    try { sessionStorage.removeItem('sessao'); } catch(e) {}
    if (window.App && window.App.sair) window.App.sair(); else location.reload();""")
s=troca(s,"""function abrirAtendentes() {
""","""function abrirAtendentes() {
  if (window.parent && window.parent !== window) { window.parent.location.hash = '#/usuarios'; return; }
""")
# 6b. importação e configurações saíram de dentro do sistema (decisão de 21/11/2026):
#     ficam na Central de Bases e em Configurações da Jornada, que abrem esta mesma tela em ?modo=importar ou ?modo=config.
_i=s.rfind('</body>'); s=s[:_i]+'''<style>
  html.jornada-normal #sb a[onclick="ir('importar')"], html.jornada-normal #menu-config, html.jornada-normal #menu-admin { display: none !important; }
  html.jornada-modo #sb { display: none !important; }
  #jornada-barra-modo { display: none; }
  html.jornada-modo-config #jornada-barra-modo { display: flex; gap: 8px; align-items: center; padding: 8px 18px; background: #eef3f9; border-bottom: 1px solid #d5deea; font-size: 13px; }
</style>
<script>
/* Jornada: modo importar (Central de Bases) e modo config (Configurações) */
(function () {
  var modo = new URLSearchParams(location.search).get('modo');
  modo = (modo === 'importar' || modo === 'config') ? modo : '';
  window.JORNADA_MODO = modo;
  var raiz = document.documentElement;
  var irOriginal = ir;
  if (!modo) {
    raiz.classList.add('jornada-normal');
    // atalhos internos para Importar e Configurações levam para a área central da Jornada
    ir = function (t) {
      var pai = (window.parent && window.parent !== window) ? window.parent : null;
      if (pai && t === 'importar') { pai.location.hash = '#/bases/renovacao'; return; }
      if (pai && t === 'config') { pai.location.hash = '#/config/renovacao'; return; }
      return irOriginal(t);
    };
    return;
  }
  raiz.classList.add('jornada-modo', 'jornada-modo-' + modo);
  // nesta tela só existe a parte pedida: qualquer navegação volta para ela
  ir = function () { return irOriginal(modo); };
  if (modo === 'config') {
    var barra = document.createElement('div');
    barra.id = 'jornada-barra-modo';
    barra.innerHTML = '<span>Metas, ritmo e prazos da Renovação.</span><button class="btn bs bpq" onclick="abrirAdmin()">🔐 Painel do administrador</button>';
    var app = document.getElementById('app'); app.parentNode.insertBefore(barra, app);
  }
  var tentativas = 0;
  var abrir = function () {
    tentativas++;
    try {
      if (typeof S !== 'undefined' && S && S.perfil) {
        if (modo === 'importar' && (function () { try { return ((window.Api && Api.Sessao.ler()) || {}).me || {}; } catch (e) { return {}; } })().bases) {
          // Central de Bases: quem tem "bases" (inclusive atendente) importa nesta tela
          var _telas = TELAS_PERFIL[S.perfil] || TELAS_PERFIL.atendente;
          if (Array.isArray(_telas) && _telas.indexOf('importar') < 0) _telas.push('importar');
        }
        if (podeVer(modo)) irOriginal(modo);
        else document.getElementById('app').innerHTML = '<div style="padding:40px;text-align:center">Seu perfil não tem acesso a esta área.</div>';
        return;
      }
    } catch (e) {}
    if (tentativas < 30) setTimeout(abrir, 400);
  };
  window.addEventListener('load', function () { setTimeout(abrir, 300); });
})();
</script>
'''+s[_i:]
# 6b. importação da base: o servidor pode levar mais de 40 s (grava a aba do ciclo e a consolidada).
#     Espera até 5,5 min e, se a resposta não chegar, confere no servidor antes de dizer que falhou.
s=troca(s,"""  gasPost('importar_alunos', { alunos: novos, ciclo: cicloImp })""","""  gasGet('importar_alunos', { alunos: novos, ciclo: cicloImp }, 330000)""")
s=troca(s,"""    .catch(function(err){ fim(false, '✗ Falha ao enviar para o servidor: ' + escEv(err.message)); });
}""","""    .catch(function(err){
      // a resposta não chegou, mas o servidor pode ter gravado: confere por até 3 minutos
      setMsg('⏳ O servidor está demorando para responder. Conferindo se a base foi gravada...');
      conferir(18);
    });
}""")
# 6c. número do WhatsApp da SSA nos acionamentos (registro na ficha, envio por modelo e envio em lote).
#     Só aparece quando o canal é WhatsApp e há números cadastrados; obrigatório nesse caso.
s=troca(s,'<script src="../../nucleo/api.js"></script>\n<script>\n/* Jornada do Aluno: login','<script src="../../nucleo/api.js"></script>\n<script src="../../nucleo/wpp.js?v=1.10.0"></script>\n<script>\n/* Jornada do Aluno: login')
s=troca(s,"""      <select id="tipo-ac"><option>WhatsApp</option><option>Ligação</option><option>E-mail</option><option>Presencial</option></select>
    </div>""","""      <select id="tipo-ac" onchange="window._campoWppRenov&&window._campoWppRenov.atualizar()"><option>WhatsApp</option><option>Ligação</option><option>E-mail</option><option>Presencial</option></select>
      <div id="ac-wpp" style="display:none;margin-top:8px"></div>
    </div>""")
s=troca(s,"""  abModal('m-aluno');
}

function formatarCpf""","""  if (window.Wpp) window._campoWppRenov = Wpp.campo(document.getElementById('ac-wpp'), { canal: function () { return (document.getElementById('tipo-ac') || {}).value || ''; }, estiloSelect: 'width:100%;margin-top:4px', estiloLabel: 'display:block;font-size:12px;font-weight:600' });
  abModal('m-aluno');
}

function formatarCpf""")
s=troca(s,"""  if(!obs) {
    if(obsEl) { obsEl.classList.add('obs-required'); obsEl.focus(); }""","""  var _erroWpp = window._campoWppRenov ? window._campoWppRenov.validar() : '';
  if(_erroWpp) { mostrarToast('&#9888;️ ' + _erroWpp); window._salvandoAcionamento = false; return; }
  if(!obs) {
    if(obsEl) { obsEl.classList.add('obs-required'); obsEl.focus(); }""")
s=troca(s,"""  const novoAc = {id:_tsAc, alunoId:a.id, nomeAluno:a.nome||'', tipo, colab, obs:obsFinal, objecao, objecaoDet, fuData, fuTipo,""","""  const novoAc = {id:_tsAc, alunoId:a.id, nomeAluno:a.nome||'', tipo, colab, obs:obsFinal, objecao, objecaoDet, fuData, fuTipo,
    numero_wpp: window._campoWppRenov ? window._campoWppRenov.valor() : '',""")
s=troca(s,"""${canal==='wpp'?`<div style="background:#E8FBF0;border:1px solid #25D366;border-radius:8px;padding:11px;font-size:13px">""","""<div class="fg" id="envio-wpp" style="display:none"></div>
${canal==='wpp'?`<div style="background:#E8FBF0;border:1px solid #25D366;border-radius:8px;padding:11px;font-size:13px">""")
s=troca(s,"""  abModal('m-envio');
}""","""  if (window.Wpp) window._campoWppEnvio = Wpp.campo(document.getElementById('envio-wpp'), { canal: function () { return envioCtx.canal === 'wpp' ? 'WhatsApp' : envioCtx.canal; }, estiloSelect: 'width:100%;margin-top:4px', estiloLabel: 'display:block;font-size:12px;font-weight:600' });
  abModal('m-envio');
}""")
s=troca(s,"""  const destManual = document.getElementById('dest-manual')?.value || '';""","""  var _erroWppEnv = window._campoWppEnvio ? window._campoWppEnvio.validar() : '';
  if(_erroWppEnv) { mostrarToast('&#9888;️ ' + _erroWppEnv); return; }
  const destManual = document.getElementById('dest-manual')?.value || '';""")
s=troca(s,"""    fuData:'', fuTipo:'', fuStatus:'OK', stAl:a.status, _ts:_ts+1 };""","""    fuData:'', fuTipo:'', fuStatus:'OK', stAl:a.status, _ts:_ts+1, numero_wpp: canal==='wpp' && window._campoWppEnvio ? window._campoWppEnvio.valor() : '' };""")
s=troca(s,"""  </select>
</div>
${c==='email' ? `<div class="fg" style="margin-top:10px">""","""  </select>
</div>
<div class="fg" id="lote-wpp" style="margin-top:10px;display:none"></div>
${c==='email' ? `<div class="fg" style="margin-top:10px">""")
s=troca(s,"""  var sel = document.getElementById('lote-tpl');
  if(LOTE.preset) {""","""  if (window.Wpp) window._campoWppLote = Wpp.campo(document.getElementById('lote-wpp'), { canal: function () { return LOTE.canal === 'wpp' ? 'WhatsApp' : LOTE.canal; }, rotulo: 'Número do WhatsApp da SSA (vale para o lote todo)', estiloSelect: 'width:100%;margin-top:4px', estiloLabel: 'display:block;font-size:12px;font-weight:700' });
  var sel = document.getElementById('lote-tpl');
  if(LOTE.preset) {""")
s=troca(s,"""  if(!r.validos.length) { mostrarToast('&#9888;️ Nenhum aluno para receber.'); return; }
  var selTpl = document.getElementById('lote-tpl');""","""  if(!r.validos.length) { mostrarToast('&#9888;️ Nenhum aluno para receber.'); return; }
  var _erroWppLote = window._campoWppLote ? window._campoWppLote.validar() : '';
  if(_erroWppLote) { mostrarToast('&#9888;️ ' + _erroWppLote); return; }
  LOTE.numero_wpp = window._campoWppLote ? window._campoWppLote.valor() : '';
  var selTpl = document.getElementById('lote-tpl');""")
s=troca(s,"""    fuData:'', fuTipo:'', fuStatus:'OK', stAl:a.status, _ts:Date.now() };
  ACIONAMENTOS.push(ac); pushAcionamentoGAS(ac);""","""    fuData:'', fuTipo:'', fuStatus:'OK', stAl:a.status, _ts:Date.now(), numero_wpp: canal==='wpp' ? (LOTE.numero_wpp || '') : '' };
  ACIONAMENTOS.push(ac); pushAcionamentoGAS(ac);""")

# 6d. (30/11/2026) Recados saem do menu de Atendimento; aluno indicado como Trancamento conta como evadido
#     no Dashboard e aparece no menu Evasão (Gestão), marcado como trancamento.
s=troca(s,"""    <a onclick="abrirRecados()" title="Recados pendentes para você"><span class="ic">📌</span> Recados <span class="sb-badge la" id="nd-recados" style="display:none"></span></a>
""","")
s=troca(s,"""  const eva  = alunosPer.filter(a=>a.status==='Evadido').length;""","""  const eva  = alunosPer.filter(a=>a.status==='Evadido'||a.status==='Trancamento').length;
  const evaTranc = alunosPer.filter(a=>a.status==='Trancamento').length;""")
s=troca(s,"""  <div class="cm vm"><div class="lb">Evadidos</div><div class="vl">${eva}</div><div class="sb2">Monitorar</div></div>""","""  <div class="cm vm"><div class="lb">Evadidos</div><div class="vl">${eva}</div><div class="sb2">${evaTranc ? 'inclui ' + evaTranc + ' trancamento' + (evaTranc > 1 ? 's' : '') : 'Monitorar'}</div></div>""")
s=troca(s,"""  const evadidos     = ALUNOS.filter(a=>a.status==='Evadido').length;""","""  const evadidos     = ALUNOS.filter(a=>a.status==='Evadido'||a.status==='Trancamento').length;""")
s=troca(s,"""      if(st !== 'Evadido') return;""","""      if(st !== 'Evadido' && st !== 'Trancamento') return; // trancamento indicado também é evasão""")
s=troca(s,"""        origem: u && u.st === 'Evadido' ? 'CRM' : 'Base CSV',""","""        situacao: st,
        origem: u && u.st === st ? 'CRM' : 'Base CSV',""")
s=troca(s,"""  <div class="ev-kpi"><div class="l">Evadidos</div><div class="n" style="color:var(--vm)">${L.length}</div><div class="l">${fmtPct(pct2(L.length, D.baseTotal))} da base (${D.baseTotal})</div></div>""","""  <div class="ev-kpi"><div class="l">Evadidos</div><div class="n" style="color:var(--vm)">${L.length}</div><div class="l">${fmtPct(pct2(L.length, D.baseTotal))} da base (${D.baseTotal})${L.filter(function(l){return l.situacao==='Trancamento';}).length ? ' · ' + L.filter(function(l){return l.situacao==='Trancamento';}).length + ' por trancamento' : ''}</div></div>""")
s=troca(s,"""+(window._evCiclo==='todos'?' · '+l.ciclo:'')+' · '+l.origem+'</span></td>'""","""+(window._evCiclo==='todos'?' · '+l.ciclo:'')+' · '+l.origem+'</span>'+(l.situacao==='Trancamento'?' <span class="badge bcz" style="font-size:10px">Trancamento</span>':'')+'</td>'""")
s=troca(s,"""  var hd = ['Ciclo','Matrícula','Nome','Curso','BU','Modalidade','Período','Safra','Objeção','Detalhe','Atendente','Data registro','Dívida total','Origem'];""","""  var hd = ['Ciclo','Matrícula','Nome','Curso','BU','Modalidade','Período','Safra','Objeção','Detalhe','Atendente','Data registro','Dívida total','Origem','Situação'];""")
s=troca(s,"""    return [l.ciclo,l.id,l.nome,l.curso,l.bu,l.modalidade,l.periodo,l.safra,l.objecao||'Não registrada',l.detalhe,l.colab,l.data,fmtVal(l.divTotal),l.origem].map(q).join(';');""","""    return [l.ciclo,l.id,l.nome,l.curso,l.bu,l.modalidade,l.periodo,l.safra,l.objecao||'Não registrada',l.detalhe,l.colab,l.data,fmtVal(l.divTotal),l.origem,l.situacao||'Evadido'].map(q).join(';');""")

# 7. service worker é o da Jornada
s=troca(s,"// ═══ PWA — registrar o Service Worker (permite instalar como app) ═══\nif('serviceWorker' in navigator) {","// ═══ PWA: o service worker é o da Jornada (tela base) ═══\nif(false) {")
os.makedirs(os.path.join(RAIZ,'app/modulos/renovacao'),exist_ok=True)
open(os.path.join(RAIZ,'app/modulos/renovacao/index.html'),'w',encoding='utf8').write(s)
print('ok',len(s))
