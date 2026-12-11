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

    # um follow-up comum (não é boas-vindas) para provar que o atalho filtra
    pg.goto(B+'#/s/renovacao'); pg.wait_for_timeout(4000)
    rn=frame(pg,'renovacao'); rn.wait_for_function("typeof BASES!=='undefined' && BASES['2026.1'] && BASES['2026.1'].length>=6", timeout=20000)
    alvo=rn.evaluate("BASES['2026.1'].find(function(a){return a.id!=='NOVO1'&&a.id!=='NOVO2';}).id")
    rn.evaluate("id=>{ abrirAluno(id); }", alvo); pg.wait_for_timeout(500)
    rn.evaluate("""(function(){ document.getElementById('status-al').value='Em Contato'; document.getElementById('tipo-ac').value='Ligação'; document.getElementById('obs-ac').value='Retorno combinado';
      var h=new Date(); var d=String(h.getDate()).padStart(2,'0')+'/'+String(h.getMonth()+1).padStart(2,'0')+'/'+h.getFullYear();
      var fd=document.getElementById('fu-data'); if(fd){ fd.value = fd.type==='date' ? h.toISOString().slice(0,10) : d; }
      salvarAcionamento(); })()"""); pg.wait_for_timeout(2500)
    comum=rn.evaluate("fuPendentes().filter(function(f){return !f._bvn;}).length")
    assert comum>=1, comum; ok(f'existe follow-up comum na Renovação ({comum})')

    # Renovação: clicar no alerta abre só as boas-vindas
    pg.goto(B+'#/inicio'); pg.wait_for_selector('#aviso-novos:not([hidden]) a', timeout=10000)
    pg.click('#aviso-novos a:has-text("Renovação")'); pg.wait_for_timeout(5000)
    rn=frame(pg,'renovacao'); assert 'tela=boasvindas' in rn.url, rn.url
    try: rn.wait_for_function("window._telaAtiva==='followup' && document.querySelectorAll('.fu-bvn').length===2", timeout=20000)
    except Exception:
        cards=rn.evaluate("document.querySelectorAll('#tela-followup .tw, #tela-followup [onclick^=\"concluirFu\"]').length")
    so=rn.evaluate("fuPendentes().length")
    h=rn.inner_text('#tela-followup h2'); assert '(2)' in h, h
    assert rn.evaluate("document.getElementById('fu-filtro-tipo').value")=='bvn'
    pg.screenshot(path='tela_bvn_link_renov.png'); ok(f'alerta abre o Follow-Up da Renovação só com os 2 alunos novos (havia {so} pendentes no total)')
    rn.evaluate("var e=document.getElementById('fu-filtro-tipo'); e.value=''; e.onchange()"); pg.wait_for_timeout(300)
    assert str(so) in rn.inner_text('#tela-followup h2'); ok('trocar para "Todos os tipos" volta a mostrar todos')
    rn.evaluate("ir('dash')"); rn.evaluate("ir('followup')"); assert rn.evaluate("document.getElementById('fu-filtro-tipo').value")==''; ok('saindo e voltando, o Follow-Up abre normal')

    # Engajamento
    r=pg.evaluate("""(async function(){ var b=await Api.chamar('engajamento.carregarBase',{base:'impar'}); var d=(b.dados||b.data||[]).slice();
      d.push({COD_MATRICULA:'202612999001',NOM_ALUNO:'NOVA ALUNA ENGAJA',NOM_CURSO:'DIREITO'});
      return await Api.chamar('engajamento.salvarBase',{base:'impar',dados:d,parte:0,total:1}); })()""")
    assert r['ok'] and r['novos']==1, r
    pg.evaluate("""(async function(){ var r=await Api.chamar('engajamento.getFollowups',{base:'impar'}); var f=r.data||{}; (f['900001']=f['900001']||[]).push({date:'2026-12-01',motivo:'Retorno comum',obs:'',done:false,created:'01/12/2026',atend:'Marcela'}); await Api.chamar('engajamento.saveFollowup',{base:'impar',followups:f}); })()""")
    pg.goto(B+'#/inicio'); pg.wait_for_selector('#aviso-novos:not([hidden]) a', timeout=10000)
    pg.click('#aviso-novos a:has-text("Engajamento")'); pg.wait_for_timeout(9000)
    en=frame(pg,'engajamento'); assert 'tela=boasvindas' in en.url
    assert en.evaluate("document.getElementById('page-followup').classList.contains('active')")
    assert en.evaluate("document.getElementById('fu-tipo-filter').value")=='bvn'
    t=en.evaluate("document.getElementById('fu-list').textContent"); assert 'Nova Aluna Engaja' in t and 'Retorno comum' not in t, t[:500]
    pg.screenshot(path='tela_bvn_link_eng.png'); ok('alerta abre o Follow-up do Engajamento só com o aluno novo')
    en.evaluate("var e=document.getElementById('fu-tipo-filter'); e.value=''; renderFollowup()")
    assert 'Retorno comum' in en.evaluate("document.getElementById('fu-list').textContent"); ok('"Todos os motivos" mostra os demais follow-ups')
    br.close()
print(n,'passos ok'); print('erros:', erros or 'nenhum')
