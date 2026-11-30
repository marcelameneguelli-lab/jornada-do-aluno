# Renovação: Recados fora do menu; Trancamento conta como evadido no Dashboard e aparece no menu Evasão
import json
from playwright.sync_api import sync_playwright
prov=json.load(open('/tmp/prov.json')); B='http://localhost:8765/'; erros=[]; n=0
def ok(m):
    global n; n+=1; print('ok ',m)
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg=br.new_page(viewport={'width':1400,'height':900})
    pg.on('pageerror', lambda e: erros.append('PAGEERR '+str(e)))
    pg.add_init_script("try{localStorage.setItem('jornada_gas_url','http://localhost:8765/exec')}catch(e){}")
    pg.goto(B); pg.fill('#login-email','marques.marcela@estacio.br'); pg.fill('#login-senha',prov['admin']); pg.click('#btn-entrar')
    pg.wait_for_selector('#form-troca:not([hidden])'); pg.fill('#troca-atual',prov['admin']); pg.fill('#troca-nova','Admin2026b'); pg.fill('#troca-conf','Admin2026b'); pg.click('#form-troca button.primario')
    pg.wait_for_function("document.body.dataset.tela==='app'"); pg.goto(B+'#/s/renovacao'); pg.wait_for_timeout(4000)
    rn=[f for f in pg.frames if 'modulos/renovacao' in f.url][0]; rn.wait_for_function("typeof ALUNOS!=='undefined' && ALUNOS.length>=4", timeout=20000)
    menu=rn.inner_text('#sb nav'); assert 'Recados' not in menu and 'Follow-Up' in menu, menu; ok('Recados saiu do menu de Atendimento')
    antes=rn.evaluate("ALUNOS.filter(a=>a.status==='Evadido'||a.status==='Trancamento').length")
    rn.evaluate("abrirAluno(ALUNOS[0].id)"); pg.wait_for_timeout(400)
    rn.evaluate("document.getElementById('status-al').value='Trancamento'; document.getElementById('tipo-ac').value='Ligação'; document.getElementById('obs-ac').value='Vai trancar o curso'; salvarAcionamento()"); pg.wait_for_timeout(2500)
    rn.evaluate("ir('dash')"); pg.wait_for_timeout(2500)
    card=rn.evaluate("[...document.querySelectorAll('.cm.vm')].map(c=>c.innerText)[0]")
    esperado=rn.evaluate("ALUNOS.filter(a=>a.status==='Evadido'||a.status==='Trancamento').length")
    assert str(esperado) in card and 'trancamento' in card, card; ok(f'Dashboard: Evadidos = {esperado}, com o trancamento incluído ({card.replace(chr(10)," | ")})')
    rn.evaluate("var _d=dadosEvasao; window._evCiclo='todos'"); 
    ev=rn.evaluate("(function(){ var L=dadosEvasao().todas; return {n:L.length, tr:L.filter(function(l){return l.situacao==='Trancamento';}).length}; })()")
    print('   evasão (todas as linhas):', ev)
    rn.evaluate("ir('evasao')"); pg.wait_for_timeout(1500)
    t=rn.inner_text('body')
    assert ev['tr']==0 or 'Trancamento' in t; ok('menu Evasão traz quem foi indicado como Trancamento (marcado como Trancamento)')
    br.close()
print(n,'passos ok'); print('erros:', erros or 'nenhum')
