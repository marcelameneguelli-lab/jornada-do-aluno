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

# 6e. (02/12/2026) Base da renovação em Excel (.xlsx), extraída do novo local, e colunas novas úteis:
#     link do portal de negociação, promessa vigente, boleto da renovação pago, aceite do contrato e
#     situação do aluno (trancado/transferido/cancelado saem da cobrança).
s=troca(s,"""        <p style="font-weight:700;font-size:14px;margin-bottom:3px">Clique ou arraste o(s) CSV aqui</p>
        <p style="font-size:12px;color:var(--ct)">ÍMPAR e/ou PAR · encoding latin1</p>
        <input type="file" id="csv-input" accept=".csv,.txt" multiple style="display:none" onchange="enfileirarCSV(this.files)">""","""        <p style="font-weight:700;font-size:14px;margin-bottom:3px">Clique ou arraste a base aqui (CSV ou Excel)</p>
        <p style="font-size:12px;color:var(--ct)">ÍMPAR e/ou PAR · .csv (latin1) ou .xlsx</p>
        <input type="file" id="csv-input" accept=".csv,.txt,.xlsx,.xls" multiple style="display:none" onchange="enfileirarCSV(this.files)">""")
s=troca(s,"""function lerCSVBase(file) {""","""// Excel (.xlsx) → o mesmo texto que o CSV teria, para seguir o caminho de sempre.
// Datas viram "aaaa-mm-dd hh:mm:ss" e números ficam sem formatação (como no CSV da base).
function xlsxParaTextoBase(file) {
  var carregar = window.XLSX ? Promise.resolve() : new Promise(function(ok, falha) {
    var sc = document.createElement('script');
    sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
    sc.onload = ok; sc.onerror = function(){ falha(new Error('Não foi possível carregar o leitor de Excel. Confira a internet.')); };
    document.head.appendChild(sc);
  });
  return carregar.then(function() { return file.arrayBuffer(); }).then(function(buf) {
    var wb = XLSX.read(buf, { type: 'array', cellDates: true });
    // aba com COD_MATRICULA (a primeira, se nenhuma tiver)
    var nomeAba = wb.SheetNames.filter(function(n) {
      var l = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' })[0] || [];
      return l.map(function(x){ return String(x).trim(); }).indexOf('COD_MATRICULA') >= 0;
    })[0] || wb.SheetNames[0];
    var linhas = XLSX.utils.sheet_to_json(wb.Sheets[nomeAba], { header: 1, defval: '', raw: true });
    var dois = function(n){ return ('0' + n).slice(-2); };
    var cel = function(v) {
      if(v instanceof Date) return v.getFullYear() + '-' + dois(v.getMonth() + 1) + '-' + dois(v.getDate()) + ' ' + dois(v.getHours()) + ':' + dois(v.getMinutes()) + ':' + dois(v.getSeconds());
      if(typeof v === 'number') return Number.isInteger(v) ? String(v) : String(Math.round(v * 1e6) / 1e6);
      return String(v == null ? '' : v).replace(/[\\r\\n\\t;"]+/g, ' ').trim();
    };
    return linhas.map(function(l){ return l.map(cel).join(';'); }).join('\\n');
  });
}

function lerCSVBase(file) {""")
s=troca(s,"""  reader.readAsText(file, 'latin1');
}

// Mostra o que vai ser importado e onde, e só grava depois do "Importar\"""","""  if(/\\.xlsx?$/i.test(file.name || '')) {
    xlsxParaTextoBase(file).then(function(txt){ reader.onload({ target: { result: txt } }); })
      .catch(function(err){ if(status) status.innerHTML = '<p style="color:var(--vm)">❌ ' + escEv(file.name) + ': ' + escEv(err.message) + '</p>'; terminarImportAtual(); });
    return;
  }
  reader.readAsText(file, 'latin1');
}

// Mostra o que vai ser importado e onde, e só grava depois do "Importar\"""")
# status: quem já trancou, transferiu ou cancelou não fica como pendente de cobrança
s=troca(s,"""  const tipoInad = row.TIPO_INADIMPLENCIA||'—';""","""  const sitAluno = String(row.NOM_SITUACAO_ALUNO||'').toUpperCase();
  if(status !== 'Renovado') {
    if(sitAluno.indexOf('TRANCAD') >= 0) status = 'Trancamento';
    else if(/TRANSFER|CANCELAD|DESIST|JUBILAD|FALECID/.test(sitAluno)) status = 'Evadido';
  }
  const tipoInad = row.TIPO_INADIMPLENCIA||'—';""")
s=troca(s,"""    periodoAtual: (row.PERIODO_ATUAL||'').trim(),""","""    periodoAtual: (row.PERIODO_ATUAL||'').trim(),
    situacaoAluno: (row.NOM_SITUACAO_ALUNO||'').trim(),
    cobLink: (row.COB_LINK||'').trim(),
    promessaVigente: String(row.COB_PROMESSA_VIGENTE||'').trim().toUpperCase() === 'S',
    vencPromessa: (row.COB_VENCIMENTO_PROMESSA||'').trim().substring(0,10),
    boletoRenPago: String(row.BOLETO_REN_PAGO==null?'':row.BOLETO_REN_PAGO).trim() === '' ? null : String(row.BOLETO_REN_PAGO).trim() === '1',
    aceiteContrato: String(row.V_AC==null?'':row.V_AC).trim() === '' ? null : String(row.V_AC).trim() === '1',
    crGeral: (row.CR_GERAL||'').trim(),
    pctBolsaPermanencia: parseFloat(String(row.PCT_BOLSA_PERMANENCIA_ATU||'0').replace(',','.'))||0,""")
# ficha (aba Cobrança): link de negociação, promessa, boleto pago, aceite e situação
s=troca(s,"""    <div class="cob-item"><div class="lb">Venc. Negociação</div><div class="vl" style="font-size:12px">${a.dtVencNeg||'—'}</div></div>
  </div>
""","""    <div class="cob-item"><div class="lb">Venc. Negociação</div><div class="vl" style="font-size:12px">${a.dtVencNeg||'—'}</div></div>
  </div>

  <p style="font-size:11px;font-weight:700;color:var(--ct);text-transform:uppercase;letter-spacing:.4px;margin:12px 0 8px">Renovação e negociação</p>
  <div class="cob-grid">
    <div class="cob-item"><div class="lb">Boleto da renovação</div><div class="vl ${a.boletoRenPago==null?'vazio':''}" style="${a.boletoRenPago?'color:var(--vd);font-weight:700':a.boletoRenPago===false?'color:var(--vm);font-weight:700':''}">${a.boletoRenPago==null?'Não informado':a.boletoRenPago?'Pago':'Não pago'}</div></div>
    <div class="cob-item"><div class="lb">Aceite do contrato</div><div class="vl ${a.aceiteContrato==null?'vazio':''}">${a.aceiteContrato==null?'Não informado':a.aceiteContrato?'Feito':'Pendente'}</div></div>
    <div class="cob-item"><div class="lb">Promessa de pagamento</div><div class="vl">${a.promessaVigente?'Vigente'+(a.vencPromessa?' até '+a.vencPromessa.split('-').reverse().join('/'):''):'Nenhuma'}</div></div>
    <div class="cob-item"><div class="lb">Situação no sistema</div><div class="vl ${a.situacaoAluno?'':'vazio'}">${escEv(a.situacaoAluno||'Não informado')}</div></div>
  </div>
  ${a.cobLink?`<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px;background:#EEF5FC;border:1px solid #B9D4EF;border-radius:7px;padding:9px 12px;font-size:12px">
    <b>🔗 Portal de negociação</b><span style="color:var(--ct)">use {link} nas mensagens para mandar o link deste aluno</span>
    <span style="margin-left:auto;display:flex;gap:6px"><a class="btn bs bpq" href="${escEv(a.cobLink).replace(/"/g,'&quot;')}" target="_blank" rel="noopener">Abrir</a>
    <button class="btn bs bpq" data-link="${escEv(a.cobLink).replace(/"/g,'&quot;')}" onclick="navigator.clipboard.writeText(this.dataset.link).then(function(){mostrarToast('Link copiado.')})">Copiar link</button></span></div>`:''}
""")
# {link} nas mensagens (individual e em lote)
s=troca(s,"""  ['{matricula}','Matrícula'],['{prazo}','Prazo'],['{valor}','Valor a pagar'],['{divida}','Dívida total'],['{atendente}','Seu nome']
];""","""  ['{matricula}','Matrícula'],['{prazo}','Prazo'],['{valor}','Valor a pagar'],['{divida}','Dívida total'],['{atendente}','Seu nome'],['{link}','Link de negociação']
];""")
s=troca(s,"""    .replace(/\\{divida\\}/gi, fmtVal(a.divTotal))
    .replace(/\\{atendente\\}/gi, S.colab || '')""","""    .replace(/\\{divida\\}/gi, fmtVal(a.divTotal))
    .replace(/\\{link\\}/gi, a.cobLink || '')
    .replace(/\\{atendente\\}/gi, S.colab || '')""")
# lista de alunos: selos de promessa vigente e de situação (trancado/transferido)
s=troca(s,"""                ${a.pastaVermelha?'<span class="badge bvm" style="font-size:10px;margin-left:3px">&#x25CF; PRIO</span>':''}""","""                ${a.pastaVermelha?'<span class="badge bvm" style="font-size:10px;margin-left:3px">&#x25CF; PRIO</span>':''}
                ${a.promessaVigente?'<span class="badge bvd" style="font-size:10px;margin-left:3px" title="Promessa de pagamento vigente'+(a.vencPromessa?' até '+a.vencPromessa:'')+'">🤝 PROMESSA</span>':''}
                ${a.situacaoAluno && a.situacaoAluno.toUpperCase()!=='ATIVO'?'<span class="badge bcz" style="font-size:10px;margin-left:3px">'+escEv(a.situacaoAluno)+'</span>':''}""")

# 6f. (05/12/2026) Boas-vindas aos alunos novos: o servidor cria o follow-up na importação (25_BoasVindasNovos.gs).
#     Ficam fora dos acionamentos: entram no Follow-Up, no aviso e no contador pela mesma fuPendentes().
s=troca(s,"""function fuPendentes() {
  var base = (window._fuCiclo === 'todos') ? ACIONAMENTOS : acsCiclo();
  return base.filter(function(a){ return a.fuData && parseFuData(a.fuData) && !fuConcluido(a); });
}""","""function fuPendentes() {
  var base = (window._fuCiclo === 'todos') ? ACIONAMENTOS : acsCiclo();
  return base.filter(function(a){ return a.fuData && parseFuData(a.fuData) && !fuConcluido(a); }).concat(bvnPendentes());
}
// ── Boas-vindas aos alunos novos: quem entrou na base importada e não estava na anterior ──
// O servidor cria um follow-up para a equipe toda, no dia da importação. Some quando alguém
// conclui (OK) ou registra um acionamento do aluno.
var BVN = []; try { BVN = JSON.parse(localStorage.getItem('bvn_v1') || '[]') || []; } catch(e) { BVN = []; }
var BVN_OK = {};
function bvnCarregar() {
  if(!localStorage.getItem('gasUrl')) return Promise.resolve();
  return gasPost('novos_listar', {}).then(function(d) {
    if(!d || !d.ok || !Array.isArray(d.itens)) return;
    BVN = d.itens;
    try { localStorage.setItem('bvn_v1', JSON.stringify(BVN)); } catch(e) {}
    if(window._telaAtiva === 'followup') { try { rFollowup(); } catch(e) {} }
    try { checkAlertas(); } catch(e) {}
  }).catch(function(){});
}
function bvnPendentes() {
  var todos = window._fuCiclo === 'todos';
  return (BVN || []).filter(function(b) {
    if(!b || BVN_OK[b.id]) return false;
    if(!todos && b.ciclo !== S.periodo) return false;
    // alguém já acionou o aluno depois da importação (o servidor também conclui ao salvar o acionamento)
    return !ACIONAMENTOS.some(function(ac) { return String(ac.alunoId) === String(b.alunoId) && (Number(ac._ts) || Number(ac.id) || 0) >= (Number(b.criadoTs) || 0); });
  }).map(function(b) {
    var dt = String(b.data || '').split('-').reverse().join('/');
    return { id: b.id, alunoId: String(b.alunoId), nomeAluno: b.nome || '', colab: 'Equipe', fuPara: 'Equipe',
             fuData: dt, fuTipo: '🆕 Boas-vindas · aluno novo', fuStatus: 'Agendado', ciclo: b.ciclo,
             obs: 'Aluno novo: não estava na base importada anteriormente', data: dt, _ts: Number(b.criadoTs) || 0, _bvn: true };
  });
}
function bvnConcluir(id) {
  BVN_OK[id] = 1;
  if(!localStorage.getItem('gasUrl')) return;
  gasPost('novos_concluir', { id: id }).then(function(d) {
    if(d && d.ok) {
      BVN = BVN.filter(function(b){ return b.id !== id; });
      try { localStorage.setItem('bvn_v1', JSON.stringify(BVN)); } catch(e) {}
    } else { delete BVN_OK[id]; mostrarToast('⚠️ Não consegui concluir as boas-vindas no servidor. Tente de novo.'); try { rFollowup(); } catch(e) {} }
  }).catch(function(){ delete BVN_OK[id]; mostrarToast('⚠️ Sem conexão: as boas-vindas não foram concluídas.'); try { rFollowup(); } catch(e) {} });
}""")
s=troca(s,"""function marcarFuConcluido(id) {
  var idStr = String(id);""","""function marcarFuConcluido(id) {
  var idStr = String(id);
  if(idStr.indexOf('bvn_') === 0) { bvnConcluir(idStr); return true; }""")
# "Meus": as boas-vindas são da equipe toda
s=troca(s,"""    fu = fu.filter(f => (f.fuPara || f.colab) === S.colab);""","""    fu = fu.filter(f => f._bvn || (f.fuPara || f.colab) === S.colab);""")
s=troca(s,"""    const ehMeu = S.colab && responsavel === S.colab;""","""    const ehMeu = S.colab && responsavel === S.colab;
    if(f._bvn) return fuCardBvn(f, tipo, al, borda);""")
# card próprio: mostra que é aluno novo e leva à ficha para acionar
s=troca(s,"""  function coluna(titulo, icone, cor, lista, tipo) {""","""  function fuCardBvn(f, tipo, al, borda) {
    const nome = al ? al.nome : (f.nomeAluno || 'Aluno #' + f.alunoId);
    const idAttr = al ? al.id : '';
    const outroCiclo = f.ciclo !== S.periodo;
    return `<div class="fu-bvn" style="background:#fff;border:1px solid var(--cbr);border-left:4px solid ${borda};border-radius:10px;padding:11px 13px;margin-bottom:8px">
      <div style="font-weight:700;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escEv(nome)}</div>
      <div style="font-size:11px;color:var(--ct);margin-top:1px">🆕 Boas-vindas · aluno novo · ${escEv(f.fuData)}${outroCiclo?` · <span class="badge bla" style="font-size:9px">${escEv(f.ciclo)}</span>`:''}</div>
      <div style="margin-top:4px"><span class="badge baz" style="font-size:10px">Para: Equipe</span></div>
      <div style="display:flex;gap:6px;margin-top:9px;flex-wrap:wrap">
        ${al && !outroCiclo?`<button class="btn bp bpq" onclick="abrirAluno('${idAttr}')">📞 Acionar</button>`:''}
        ${al && !outroCiclo?`<button class="btn bwa bpq" onclick="abrirEnvioRapido('${idAttr}','wpp')">WPP</button>`:''}
        ${outroCiclo?`<button class="btn bs bpq" onclick="trocarCiclo('${escEv(f.ciclo)}')">Ir para ${escEv(f.ciclo)}</button>`:''}
        <button class="btn bv bpq" onclick="concluirFu('${String(f.id).replace(/[^\\w.-]/g,'')}')">&#10003; OK</button>
      </div>
    </div>`;
  }

  function coluna(titulo, icone, cor, lista, tipo) {""")
# busca as boas-vindas ao abrir o Follow-Up e o Dashboard
s=troca(s,"""  try { checkAlertas(); } catch(e) { console.error('[ir] checkAlertas:', e); }""","""  try { checkAlertas(); } catch(e) { console.error('[ir] checkAlertas:', e); }
  if(t === 'followup' || t === 'dash') bvnCarregar();""")
# aviso depois da importação
s=troca(s,"""      else if(d && d.ok) conferir(3);""","""      else if(d && d.ok) conferir(3);
      if(d && d.ok && d.novos > 0) {
        mostrarToast('🆕 ' + d.novos + ' aluno(s) novo(s) na base: follow-up de boas-vindas criado para a equipe.');
        var nv = document.getElementById('imp-novos');
        if(!nv) { var cf = document.getElementById('imp-confirma'); if(cf) { nv = document.createElement('p'); nv.id = 'imp-novos'; nv.style.cssText = 'font-size:12px;font-weight:700;margin-top:4px;color:#1a7f37'; cf.parentNode.insertBefore(nv, cf.nextSibling); } }
        if(nv) nv.textContent = '🆕 ' + d.novos + ' aluno(s) novo(s) em relação à última base importada: follow-up de boas-vindas criado para a equipe (menu Follow-Up).';
        bvnCarregar();
      }""")

# 6g. (11/12/2026) alerta da tela inicial abre o Follow-Up só com as boas-vindas (?tela=boasvindas),
#     e o Follow-Up ganha o filtro "Só boas-vindas (alunos novos)".
s=troca(s,"""  if(filtroAtual === 'meus' && S.colab) {
    fu = fu.filter(f => f._bvn || (f.fuPara || f.colab) === S.colab);
  }""","""  if(filtroAtual === 'meus' && S.colab) {
    fu = fu.filter(f => f._bvn || (f.fuPara || f.colab) === S.colab);
  }
  const soBvn = !!window._fuSoBvn;
  if(soBvn) fu = fu.filter(f => f._bvn);""")
s=troca(s,"""    <select onchange="window._fuFiltro=this.value;rFollowup()" style="font-size:12px;padding:5px 8px;border-radius:6px;border:1px solid var(--cbr)">
      <option value="todos" ${filtroAtual==='todos'?'selected':''}>Todos os atendentes</option>
      <option value="meus" ${filtroAtual==='meus'?'selected':''}>Somente os meus</option>
    </select>""","""    <select onchange="window._fuFiltro=this.value;rFollowup()" style="font-size:12px;padding:5px 8px;border-radius:6px;border:1px solid var(--cbr)">
      <option value="todos" ${filtroAtual==='todos'?'selected':''}>Todos os atendentes</option>
      <option value="meus" ${filtroAtual==='meus'?'selected':''}>Somente os meus</option>
    </select>
    <select id="fu-filtro-tipo" onchange="window._fuSoBvn=this.value==='bvn';rFollowup()" style="font-size:12px;padding:5px 8px;border-radius:6px;border:1px solid var(--cbr)">
      <option value="" ${soBvn?'':'selected'}>Todos os tipos</option>
      <option value="bvn" ${soBvn?'selected':''}>🆕 Só boas-vindas (alunos novos)</option>
    </select>""")
s=troca(s,"""  ? '<div class="tw" style="padding:40px;text-align:center;color:var(--ct);font-size:14px">&#10003; Nenhum follow-up pendente!</div>'""","""  ? '<div class="tw" style="padding:40px;text-align:center;color:var(--ct);font-size:14px">&#10003; ' + (soBvn ? 'Nenhum aluno novo aguardando boas-vindas!' : 'Nenhum follow-up pendente!') + '</div>'""")
# o filtro vale enquanto a pessoa está no Follow-Up
s=troca(s,"""  if(t === 'followup' || t === 'dash') bvnCarregar();""","""  if(t === 'followup' || t === 'dash') bvnCarregar();
  if(t !== 'followup') window._fuSoBvn = false;""")
s=troca(s,"""  try { checkAlertas(); ir('dash'); } catch(e) { console.error('ir dash:', e); }""","""  try { checkAlertas(); telaInicialJornada(); } catch(e) { console.error('ir dash:', e); }""")
s=troca(s,"""  if(!podeVer(window._telaAtiva || 'dash')) ir('dash');
  else { try { ir(window._telaAtiva || 'dash'); } catch(e) {} }
}""","""  if(!window._bvnAbriu && /[?&]tela=boasvindas/.test(location.search)) { try { telaInicialJornada(); } catch(e) {} return; }
  if(!podeVer(window._telaAtiva || 'dash')) ir('dash');
  else { try { ir(window._telaAtiva || 'dash'); } catch(e) {} }
}""")
s=troca(s,"""function bvnConcluir(id) {""","""// veio do alerta da tela inicial (?tela=boasvindas): abre o Follow-Up só com os alunos novos, de todos os ciclos
function telaInicialJornada() {
  var t = ''; try { t = new URLSearchParams(location.search).get('tela') || ''; } catch(e) {}
  if(t === 'boasvindas' && !window._bvnAbriu) {
    window._bvnAbriu = true;
    window._fuCiclo = 'todos'; window._fuFiltro = 'todos';
    ir('followup'); window._fuSoBvn = true; rFollowup();
    return;
  }
  ir('dash');
}
function bvnConcluir(id) {""")

# 6h. (12/12/2026) Ciclos arquivados (2026.2 e 2026.3): somem da lista de ciclos, da base carregada
#     e dos follow-ups de "todos os ciclos". Os acionamentos continuam na ficha do aluno (Histórico).
s=troca(s,"""function cicloLista() {
  var s = {};
  Object.keys(BASES).forEach(function(c){ if(BASES[c] && BASES[c].length) s[c] = 1; });
  Object.keys(getCicloCfg()).forEach(function(c){ if(/^\\d{4}\\.\\d$/.test(c)) s[c] = 1; });
  if(S.periodo) s[S.periodo] = 1;
  return Object.keys(s).sort();
}""","""function cicloLista() {
  var s = {};
  Object.keys(BASES).forEach(function(c){ if(BASES[c] && BASES[c].length) s[c] = 1; });
  Object.keys(getCicloCfg()).forEach(function(c){ if(/^\\d{4}\\.\\d$/.test(c)) s[c] = 1; });
  if(S.periodo) s[S.periodo] = 1;
  return Object.keys(s).filter(function(c){ return !ehArquivado(c); }).sort();
}
// ── Ciclos arquivados: lista em Configuracoes (ciclos_arquivados), aba vira Arquivo_Alunos_<ciclo> ──
function ciclosArquivados() { try { return JSON.parse(localStorage.getItem('ciclos_arq') || '[]') || []; } catch(e) { return []; } }
function ehArquivado(c) { return !!c && ciclosArquivados().indexOf(normCiclo(c)) >= 0; }
function aplicarArquivados(valor) {
  var arr = Array.isArray(valor) ? valor : (function(){ try { return JSON.parse(valor || '[]') || []; } catch(e) { return []; } })();
  arr = arr.map(normCiclo).filter(function(c){ return /^\\d{4}\\.\\d$/.test(c); });
  var antes = localStorage.getItem('ciclos_arq') || '[]';
  try { localStorage.setItem('ciclos_arq', JSON.stringify(arr)); } catch(e) {}
  var mudou = false;
  arr.forEach(function(c){ if(BASES[c]) { delete BASES[c]; mudou = true; } });
  if(ehArquivado(S.periodo)) {
    var resto = cicloLista();
    if(resto.length) { trocarCiclo(resto[resto.length - 1], true); mudou = true; }
  }
  if(mudou) { _idxCiclos = null; try { salvarDados(); } catch(e) {} }
  if(mudou || antes !== JSON.stringify(arr)) {
    try { renderSeletorCiclo(); } catch(e) {}
    var fn = { dash: rDash, alunos: rAlunos, followup: rFollowup }[window._telaAtiva || 'dash'];
    if(fn) { try { fn(); } catch(e) {} }
  }
}
// limpa o cache local logo ao abrir (antes de chegar a configuração do servidor)
setTimeout(function(){ try { if(ciclosArquivados().length) aplicarArquivados(ciclosArquivados()); } catch(e) {} }, 0);""")
s=troca(s,"""    try {
      // Cada atendente escolhe o ciclo que está trabalhando. Prazo e meta""","""    try { aplicarArquivados(cfg.ciclos_arquivados || '[]'); } catch(e) {}
    try {
      // Cada atendente escolhe o ciclo que está trabalhando. Prazo e meta""")
s=troca(s,"""function fuPendentes() {
  var base = (window._fuCiclo === 'todos') ? ACIONAMENTOS : acsCiclo();""","""function fuPendentes() {
  var base = (window._fuCiclo === 'todos') ? ACIONAMENTOS.filter(function(a){ return !ehArquivado(cicloDoAc(a)); }) : acsCiclo();""")
s=troca(s,"""    if(!todos && b.ciclo !== S.periodo) return false;""","""    if(!todos && b.ciclo !== S.periodo) return false;
    if(ehArquivado(b.ciclo)) return false;""")
# Configurações: seção para arquivar e reativar ciclos (admin)
s=troca(s,"""<!-- ═══ METAS POR MODALIDADE E BU ═══════════════════════════════ -->""","""${S.perfil==='admin'?`<div class="tw" id="cfg-ciclos"><div class="th2"><strong>🗃️ Ciclos da Renovação</strong></div><div style="padding:18px">
  <div style="font-size:12px;color:var(--ct);margin-bottom:10px">Arquivar tira o ciclo da lista de ciclos, dos follow-ups e da base carregada (a Renovação fica mais leve). Nada é apagado: a aba vira <b>Arquivo_Alunos_ciclo</b> na planilha e os acionamentos continuam no histórico da ficha de cada aluno que aparecer em outro ciclo. Dá para reativar quando quiser.</div>
  <div id="cfg-ciclos-lista" style="font-size:13px">Carregando...</div>
</div></div>`:''}

<!-- ═══ METAS POR MODALIDADE E BU ═══════════════════════════════ -->""")
s=troca(s,"""function rConfig() {""","""function desenharCiclosCfg(info) {
  var box = document.getElementById('cfg-ciclos-lista');
  if(!box) return;
  if(!info || !info.ok) { box.innerHTML = '<span style="color:var(--vm)">Não foi possível consultar os ciclos.</span>'; return; }
  var ativos = Object.keys(info.ativos || {}).sort();
  var linha = function(c, total, arquivado) {
    return '<div style="display:flex;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid var(--cbr)">'
      + '<span style="min-width:150px"><b>' + escEv(c) + '</b> · ' + tipoCiclo(c) + (c === S.periodo ? ' <span class="badge baz" style="font-size:10px">em uso</span>' : '') + '</span>'
      + '<span style="min-width:110px;color:var(--ct)">' + Number(total || 0).toLocaleString('pt-BR') + ' alunos</span>'
      + (arquivado
        ? '<span class="badge bla" style="font-size:10px">arquivado</span><button class="btn bs bpq" onclick="alterarArquivoCiclo(\\'' + c + '\\', false)">Reativar</button>'
        : '<button class="btn bs bpq" onclick="alterarArquivoCiclo(\\'' + c + '\\', true)">🗃️ Arquivar</button>')
      + '</div>';
  };
  box.innerHTML = (ativos.length ? ativos.map(function(c){ return linha(c, info.ativos[c], false); }).join('') : '<div style="color:var(--ct)">Nenhum ciclo ativo.</div>')
    + ((info.arquivados || []).length ? '<div style="margin-top:12px;font-weight:700;font-size:12px;color:var(--ct)">ARQUIVADOS</div>' + info.arquivados.map(function(a){ return linha(a.ciclo, a.total, true); }).join('') : '');
}
function carregarCiclosCfg() {
  if(!localStorage.getItem('gasUrl') || !document.getElementById('cfg-ciclos-lista')) return;
  gasPost('ciclos_info', {}).then(desenharCiclosCfg).catch(function(){ desenharCiclosCfg(null); });
}
function alterarArquivoCiclo(c, arquivar) {
  var msg = arquivar
    ? 'Arquivar o ciclo ' + c + '?\\n\\nEle sai da lista de ciclos, dos follow-ups e da base carregada. Nada é apagado: os acionamentos continuam na ficha dos alunos e dá para reativar depois.'
    : 'Reativar o ciclo ' + c + '? Ele volta para a lista de ciclos e a base é carregada de novo.';
  if(!confirm(msg)) return;
  var box = document.getElementById('cfg-ciclos-lista'); if(box) box.style.opacity = '.5';
  gasPost(arquivar ? 'arquivar_ciclo' : 'reativar_ciclo', { ciclo: c }).then(function(d) {
    if(box) box.style.opacity = '';
    if(!d || !d.ok) { mostrarToast('⚠️ ' + ((d && d.erro) || 'Não foi possível alterar o ciclo.')); return; }
    aplicarArquivados((d.arquivados || []).map(function(a){ return a.ciclo; }));
    desenharCiclosCfg(d);
    mostrarToast(arquivar ? '🗃️ Ciclo ' + c + ' arquivado.' : 'Ciclo ' + c + ' reativado. A base volta na próxima sincronização.');
    if(!arquivar) { try { if(window.iniciarSincronizacao) window.iniciarSincronizacao(); } catch(e) {} }
  }).catch(function(e) { if(box) box.style.opacity = ''; mostrarToast('⚠️ Sem conexão: o ciclo não foi alterado.'); });
}
function rConfig() {""")

s=troca(s,"""  if(t !== 'followup') window._fuSoBvn = false;""","""  if(t !== 'followup') window._fuSoBvn = false;
  if(t === 'config') setTimeout(carregarCiclosCfg, 0);""")

# 6i. (12/12/2026)
#   a) envio em lote grava um trecho da mensagem no acionamento, e o histórico mostra o trecho
#      também dos envios antigos (busca a mensagem no registro do envio)
#   b) selo "🤝 PROMESSA" não aparece para aluno já renovado
#   c) tabulação obrigatória: o status sai da aba de dados e entra no formulário do acionamento,
#      sem nada escolhido; não registra sem escolher (mesmo que o status não tenha mudado)
s=troca(s,"""    colab:S.colab||'Envio em lote', obs:'Envio em lote: '+tplNome, data:hoje, hora:hora,""","""    colab:S.colab||'Envio em lote', obs:'Envio em lote: '+tplNome+' · "'+trechoMsg(msg)+'"', data:hoje, hora:hora,""")
s=troca(s,"""function loteRegistrar(a, canal, msg, tplNome) {""","""// trecho curto da mensagem enviada, para o histórico do aluno
function trechoMsg(msg, n) {
  n = n || 140;
  var t = String(msg || '').replace(/\\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n - 1) + '…' : t;
}
// observação do acionamento; envio em lote antigo (sem trecho) busca a mensagem no registro do envio
function obsAcTexto(ac) {
  var o = String(ac && ac.obs || '');
  if(acEhLote(ac) && o.indexOf(' · "') < 0) {
    var idEnv = Number(ac.id) - 1;
    var env = ENVIOS.find(function(e){ return Number(e.id) === idEnv; })
      || ENVIOS.find(function(e){ return String(e.alunoId) === String(ac.alunoId) && e.data === ac.data && e.msg && ('Envio em lote: ' + e.tplNome) === o; });
    if(env && env.msg) o += ' · "' + trechoMsg(env.msg) + '"';
  }
  return o;
}
function loteRegistrar(a, canal, msg, tplNome) {""")
s=troca(s,"""          <span style="font-size:12px">${ac.obs||'—'}</span>""","""          <span style="font-size:12px">${escEv(obsAcTexto(ac))||'—'}</span>""")
s=troca(s,"""        <span style="flex:1">${escEv(ac.data)} · ${escEv(ac.colab)} · ${escEv(ac.tipo)}${ac.obs?' · '+escEv(ac.obs):''}</span>""","""        <span style="flex:1">${escEv(ac.data)} · ${escEv(ac.colab)} · ${escEv(ac.tipo)}${ac.obs?' · '+escEv(obsAcTexto(ac)):''}</span>""")
s=troca(s,"""      + (ac.obs ? '<div style="font-size:11px;color:var(--tx);margin-top:2px;font-style:italic">&ldquo;' + (ac.obs||'').substring(0,80) + '&rdquo;</div>' : '')""","""      + (ac.obs ? '<div style="font-size:11px;color:var(--tx);margin-top:2px;font-style:italic">&ldquo;' + escEv(acEhLote(ac) ? obsAcTexto(ac) : (ac.obs||'').substring(0,80)) + '&rdquo;</div>' : '')""")
# b) promessa só para quem ainda não renovou
s=troca(s,"""                ${a.promessaVigente?'<span class="badge bvd\"""","""                ${a.promessaVigente&&a.status!=='Renovado'&&!csvRenovado(a)?'<span class="badge bvd\"""")
# c) tabulação no formulário do acionamento
s=troca(s,"""  <div class="fg" style="margin-top:12px">
    <label>Status atual</label>
    <select id="status-al" onchange="toggleObjecaoBox()">
      ${['Pendente','Em negociação','Renovado','Evadido','Trancamento'].map(s=>`<option ${a.status===s?'selected':''}>${s}</option>`).join('')}
    </select>
    ${htmlObjecaoBox(a)}
  </div>""","""  <div class="fg" style="margin-top:12px">
    <label>Status atual</label>
    <div><span class="badge ${a.status==='Renovado'?'bvd':a.status==='Em negociação'?'bla':'bcz'}">${escEv(a.status||'Pendente')}</span>
      <span style="font-size:11px;color:var(--ct);margin-left:6px">Muda pela tabulação, na aba Acionamento.</span></div>
  </div>""")
s=troca(s,"""  <div class="fg">
    <label>Observações <span style="color:var(--vm);font-size:11px">★ obrigatório</span></label>
    <textarea
      id="obs-ac\"""","""  <div class="fg" id="tab-ac-box">
    <label>Tabulação deste acionamento <span style="color:var(--vm);font-size:11px">★ obrigatório</span></label>
    <select id="status-al" onchange="toggleObjecaoBox();this.style.border='';var e=document.getElementById('tab-erro');if(e)e.style.display='none'" style="max-width:340px">
      <option value="">Escolha o resultado deste contato...</option>
      ${['Pendente','Em negociação','Renovado','Evadido','Trancamento'].map(s=>`<option>${s}</option>`).join('')}
    </select>
    <div style="font-size:11px;color:var(--ct);margin-top:3px">Status atual do aluno: <b>${escEv(a.status||'Pendente')}</b>. Escolha a cada acionamento, mesmo que não tenha mudado.</div>
    <div id="tab-erro" style="display:none;font-size:12px;color:var(--vm);font-weight:700;margin-top:3px">Escolha a tabulação antes de registrar.</div>
    ${htmlObjecaoBox(Object.assign({}, a, { status: '' }))}
  </div>

  <div class="fg">
    <label>Observações <span style="color:var(--vm);font-size:11px">★ obrigatório</span></label>
    <textarea
      id="obs-ac\"""")
s=troca(s,"""  var _erroWpp = window._campoWppRenov ? window._campoWppRenov.validar() : '';
  if(_erroWpp) { mostrarToast('&#9888;️ ' + _erroWpp); window._salvandoAcionamento = false; return; }""","""  var _erroWpp = window._campoWppRenov ? window._campoWppRenov.validar() : '';
  if(_erroWpp) { mostrarToast('&#9888;️ ' + _erroWpp); window._salvandoAcionamento = false; return; }
  // ★ TABULAÇÃO OBRIGATÓRIA a cada acionamento
  var _tabEl = document.getElementById('status-al');
  if(_tabEl && !_tabEl.value) {
    _tabEl.style.border = '2px solid var(--vm)';
    var _te = document.getElementById('tab-erro'); if(_te) _te.style.display = 'block';
    try { _tabEl.scrollIntoView({ block: 'center' }); _tabEl.focus(); } catch(e) {}
    mostrarToast('&#9888;️ Escolha a tabulação deste acionamento (resultado do contato) antes de registrar.');
    window._salvandoAcionamento = false; return;
  }""")

# 6j. (12/12/2026) Alunos: sem filtro e sem coluna de Risco e Propensão (a ficha continua mostrando)
s=troca(s,"""    <select title="Risco" onchange="S.fil.risco=this.value;S.pg=1;rAlunos()">
      ${opt(riscos,'risco','Risco')}
    </select>

""","")
s=troca(s,"""    <select title="Propensão Renovação" onchange="S.fil.propensao=this.value;S.pg=1;rAlunos()">
      ${opt(propensoes,'propensao','Propensao')}
    </select>

""","")
s=troca(s,"""          <th>Risco</th>
          <th>Propensão</th>
""","")
s=troca(s,"""              <td><span style="font-weight:700;font-size:12px;color:${riscoColor}">${(a.risco||'—').replace(' RISCO','')}</span></td>
              <td style="font-size:11px;color:${propColor}">${a.propensao||'—'}</td>
""","")
s=troca(s,"""          ? `<tr><td colspan="12" style="text-align:center;padding:32px;color:var(--ct)">Nenhum aluno encontrado com os filtros selecionados.</td></tr>`""","""          ? `<tr><td colspan="10" style="text-align:center;padding:32px;color:var(--ct)">Nenhum aluno encontrado com os filtros selecionados.</td></tr>`""")
# filtro salvo de antes não pode continuar escondido filtrando a lista
s=troca(s,"""function rAlunos() {
  try { sincronizarStatusAlunos(); } catch(e) {}""","""function rAlunos() {
  try { sincronizarStatusAlunos(); } catch(e) {}
  if(S.fil) { S.fil.risco = ''; S.fil.propensao = ''; }""")

# 7. service worker é o da Jornada
s=troca(s,"// ═══ PWA — registrar o Service Worker (permite instalar como app) ═══\nif('serviceWorker' in navigator) {","// ═══ PWA: o service worker é o da Jornada (tela base) ═══\nif(false) {")
os.makedirs(os.path.join(RAIZ,'app/modulos/renovacao'),exist_ok=True)
open(os.path.join(RAIZ,'app/modulos/renovacao/index.html'),'w',encoding='utf8').write(s)
print('ok',len(s))
