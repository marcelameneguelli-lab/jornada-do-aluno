# Boas-vindas aos alunos novos: importação cria follow-up, aviso na tela inicial, OK e acionamento concluem
import json
from playwright.sync_api import sync_playwright
prov=json.load(open('/tmp/prov.json')); B='http://localhost:8765/'; erros=[]; n=0
def ok(m):
    global n; n+=1; print('ok ',m)
def frame(pg, nome):
    return [f for f in pg.frames if 'modulos/'+nome in f.url][-1]
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg=br.new_page(viewport={'width':1400,'height':900})
    pg.on('pageerror', lambda e: erros.append('PAGEERR '+str(e)))
    pg.add_init_script("try{localStorage.setItem('jornada_gas_url','http://localhost:8765/exec')}catch(e){}")
    pg.goto(B); pg.fill('#login-email','marques.marcela@estacio.br'); pg.fill('#login-senha',prov['admin']); pg.click('#btn-entrar')
    pg.wait_for_selector('#form-troca:not([hidden])'); pg.fill('#troca-atual',prov['admin']); pg.fill('#troca-nova','Admin2026b'); pg.fill('#troca-conf','Admin2026b'); pg.click('#form-troca button.primario')
    pg.wait_for_function("document.body.dataset.tela==='app'")
    # a base fictícia do servidor de teste já traz 1 aluno novo no ciclo 2025.2 (P1): conclui antes de começar
    pg.wait_for_timeout(1500)
    pre=pg.evaluate("Api.chamar('renovacao.novos_listar',{}).then(function(d){return d.itens;})")
    for it in pre: pg.evaluate("id=>Api.chamar('renovacao.novos_concluir',{id:id})", it['id'])
    pg.evaluate("""(async function(){ for (const b of ['impar','par','ct']) { const r=await Api.chamar('engajamento.getFollowups',{base:b}); const f=r.data||{};
      Object.keys(f).forEach(m=>f[m].forEach(x=>{ if(x.auto==='bvn') x.done=true; })); await Api.chamar('engajamento.saveFollowup',{base:b,followups:f}); } })()""")
    pg.goto(B+'#/s/renovacao'); pg.wait_for_timeout(500); pg.goto(B+'#/inicio'); pg.wait_for_timeout(2000)
    assert pg.is_hidden('#aviso-novos'), pg.inner_text('#aviso-novos'); ok(f'sem alunos novos, a tela inicial não mostra o alerta (preparação concluiu {len(pre)})')

    # Renovação: base do ciclo 2026.1 de novo, com dois alunos que não estavam
    pg.goto(B+'#/s/renovacao'); pg.wait_for_timeout(4000)
    rn=frame(pg,'renovacao'); rn.wait_for_function("typeof BASES!=='undefined' && BASES['2026.1'] && BASES['2026.1'].length>=4", timeout=20000)
    r=rn.evaluate("""(async function(){ var base=BASES['2026.1'].map(function(a){ return {id:a.id,nome:a.nome,matricula:a.matricula,curso:a.curso,ciclo:'2026.1',status:a.status}; });
      base.push({id:'NOVO1',nome:'Calouro Um',matricula:'202612000001',curso:'Direito',ciclo:'2026.1',status:'Pendente'});
      base.push({id:'NOVO2',nome:'Calouro Dois',matricula:'202612000002',curso:'Direito',ciclo:'2026.1',status:'Pendente'});
      return await gasGet('importar_alunos',{alunos:base,ciclo:'2026.1'},60000); })()""")
    assert r['ok'] and r['novos']==2, r; ok('importar a base com 2 alunos que não estavam cria 2 follow-ups de boas-vindas')

    pg.goto(B+'#/inicio'); pg.wait_for_selector('#aviso-novos:not([hidden])', timeout=10000)
    t=pg.inner_text('#aviso-novos'); assert 'Alunos novos aguardando boas-vindas' in t and 'Renovação: 2' in t, t
    pg.screenshot(path='tela_bvn_inicio.png'); ok('tela inicial avisa: '+t.replace('\n',' | '))

    pg.goto(B+'#/s/renovacao'); pg.wait_for_timeout(4000)
    rn=frame(pg,'renovacao'); rn.wait_for_function("typeof BASES!=='undefined' && BASES['2026.1'] && BASES['2026.1'].length>=6", timeout=20000)
    rn.evaluate("window._fuCiclo='atual'; ir('followup')"); rn.wait_for_function("document.querySelectorAll('.fu-bvn').length===2", timeout=15000)
    txt=rn.inner_text('#tela-followup'); assert 'Calouro Um' in txt and 'Boas-vindas' in txt and 'Para: Equipe' in txt, txt[:400]
    assert rn.evaluate("ACIONAMENTOS.every(function(a){return String(a.id).indexOf('bvn_')!==0;})");
    pg.screenshot(path='tela_bvn_followup.png'); ok('Follow-Up da Renovação mostra os 2 alunos novos (para a equipe, em Hoje), fora dos acionamentos')
    rn.evaluate("window._fuFiltro='meus'; rFollowup()"); assert rn.evaluate("document.querySelectorAll('.fu-bvn').length")==2; rn.evaluate("window._fuFiltro='todos'; rFollowup()")
    ok('filtro "Meus" também mostra as boas-vindas (são da equipe toda)')

    rn.evaluate("""(function(){ var b=[...document.querySelectorAll('.fu-bvn')].find(function(c){return c.innerText.indexOf('Calouro Um')>=0;}); b.querySelector('button.bv').click(); })()""")
    rn.wait_for_function("document.querySelectorAll('.fu-bvn').length===1", timeout=10000); pg.wait_for_timeout(1500)
    srv=rn.evaluate("gasPost('novos_listar',{}).then(function(d){return d.itens.map(function(i){return i.nome;});})")
    assert srv==['Calouro Dois'], srv; ok('OK conclui no servidor (sobra só Calouro Dois)')

    rn.evaluate("abrirAluno('NOVO2')"); pg.wait_for_timeout(500)
    rn.evaluate("document.getElementById('status-al').value='Em Contato'; document.getElementById('tipo-ac').value='Ligação'; document.getElementById('obs-ac').value='Boas-vindas feitas'; salvarAcionamento()"); pg.wait_for_timeout(2500)
    rn.evaluate("ir('followup')"); pg.wait_for_timeout(1500)
    assert rn.evaluate("document.querySelectorAll('.fu-bvn').length")==0
    srv=rn.evaluate("gasPost('novos_listar',{}).then(function(d){return d.itens.length;})"); assert srv==0, srv
    ok('acionamento do aluno conclui as boas-vindas (na tela e no servidor)')

    # Engajamento: base Ímpar de novo com um aluno a mais
    r=pg.evaluate("""(async function(){ var b=await Api.chamar('engajamento.carregarBase',{base:'impar'}); var d=(b.dados||b.data||[]).slice();
      d.push({COD_MATRICULA:'202612999001',NOM_ALUNO:'NOVA ALUNA ENGAJA',NOM_CURSO:'DIREITO'});
      return await Api.chamar('engajamento.salvarBase',{base:'impar',dados:d,parte:0,total:1}); })()""")
    assert r['ok'] and r['novos']==1, r; ok('base do Engajamento com 1 aluno a mais cria 1 follow-up')
    pg.goto(B+'#/inicio'); pg.wait_for_selector('#aviso-novos:not([hidden])', timeout=10000)
    t=pg.inner_text('#aviso-novos'); assert 'Engajamento: 1' in t and 'Renovação' not in t, t; ok('tela inicial avisa só o Engajamento agora')
    pg.goto(B+'#/s/engajamento'); pg.wait_for_timeout(5000)
    en=frame(pg,'engajamento'); en.wait_for_function("typeof FOLLOWUPS!=='undefined' && FOLLOWUPS['202612999001'] && FOLLOWUPS['202612999001'].length", timeout=30000)
    en.evaluate("showPage('followup')"); pg.wait_for_timeout(1500)
    t=en.inner_text('#page-followup'); assert 'Boas-vindas' in t and 'Equipe' in t, t[:600]
    pg.screenshot(path='tela_bvn_engajamento.png'); ok('Follow-up do Engajamento mostra o aluno novo (atendente: Equipe)')
    br.close()
print(n,'passos ok'); print('erros:', erros or 'nenhum')
