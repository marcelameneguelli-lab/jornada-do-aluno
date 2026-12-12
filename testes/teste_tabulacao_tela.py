# Renovação: tabulação obrigatória a cada acionamento, trecho da mensagem do envio em lote no histórico,
# selo de promessa só para quem não renovou
import json
from playwright.sync_api import sync_playwright
prov=json.load(open('/tmp/prov.json')); B='http://localhost:8765/'; erros=[]; n=0
def ok(m):
    global n; n+=1; print('ok ',m)
def frame(pg, nome): return [f for f in pg.frames if 'modulos/'+nome in f.url][-1]
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg=br.new_page(viewport={'width':1400,'height':900})
    pg.on('pageerror', lambda e: erros.append('PAGEERR '+str(e)))
    pg.add_init_script("try{localStorage.setItem('jornada_gas_url','http://localhost:8765/exec')}catch(e){}")
    pg.goto(B); pg.fill('#login-email','marques.marcela@estacio.br'); pg.fill('#login-senha',prov['admin']); pg.click('#btn-entrar')
    pg.wait_for_selector('#form-troca:not([hidden])'); pg.fill('#troca-atual',prov['admin']); pg.fill('#troca-nova','Admin2026b'); pg.fill('#troca-conf','Admin2026b'); pg.click('#form-troca button.primario')
    pg.wait_for_function("document.body.dataset.tela==='app'")
    pg.goto(B+'#/s/renovacao'); pg.wait_for_timeout(4000)
    rn=frame(pg,'renovacao'); rn.wait_for_function("typeof BASES!=='undefined' && BASES['2026.1'] && BASES['2026.1'].length>=4", timeout=20000)
    alvo=rn.evaluate("BASES['2026.1'][0].id")

    # tabulação obrigatória
    rn.evaluate("id=>abrirAluno(id)", alvo); pg.wait_for_timeout(500)
    rn.evaluate("tab(document.querySelector('[onclick*=\"ta-ac\"]'),'ta-ac')")
    assert rn.evaluate("document.getElementById('status-al').value")=='' and rn.evaluate("!!document.getElementById('status-al').closest('#ta-ac')")
    n0=rn.evaluate("ACIONAMENTOS.length")
    rn.evaluate("document.getElementById('tipo-ac').value='Ligação'; document.getElementById('obs-ac').value='Liguei, vai pensar'; salvarAcionamento()"); pg.wait_for_timeout(800)
    assert rn.evaluate("ACIONAMENTOS.length")==n0 and rn.evaluate("getComputedStyle(document.getElementById('tab-erro')).display")!='none'
    pg.screenshot(path='tela_tabulacao_obrig.png'); ok('sem tabulação não registra e avisa no próprio formulário')
    rn.evaluate("document.getElementById('status-al').value='Em negociação'; salvarAcionamento()"); pg.wait_for_timeout(2500)
    assert rn.evaluate("ACIONAMENTOS.length")==n0+1
    st=rn.evaluate("id=>BASES['2026.1'].find(a=>a.id===id).status", alvo); assert st=='Em negociação', st
    ok('com a tabulação escolhida registra e muda o status do aluno')
    rn.evaluate("id=>abrirAluno(id)", alvo); pg.wait_for_timeout(500)
    assert rn.evaluate("document.getElementById('status-al').value")==''; ok('no acionamento seguinte a tabulação começa vazia de novo')
    rn.evaluate("document.getElementById('status-al').value='Evadido'; toggleObjecaoBox()")
    assert rn.evaluate("getComputedStyle(document.getElementById('objecao-box')).display")=='block'; ok('Evadido mostra a objeção junto da tabulação')
    rn.evaluate("fecharModal&&fecharModal('m-aluno')") if rn.evaluate("typeof fecharModal==='function'") else None

    # envio em lote: trecho da mensagem
    a2=rn.evaluate("BASES['2026.1'][1]")
    rn.evaluate("a=>{ LOTE = LOTE || {}; loteRegistrar(a, 'email', 'Olá! Sua renovação do semestre está aberta. Acesse o portal do aluno e garanta sua vaga até sexta-feira.', 'Mensagem livre'); }", a2); pg.wait_for_timeout(300)
    ob=rn.evaluate("id=>ACIONAMENTOS.filter(a=>a.alunoId===id).slice(-1)[0].obs", a2['id'])
    assert 'Envio em lote: Mensagem livre · "Olá! Sua renovação do semestre está aberta' in ob, ob; ok('envio em lote grava o trecho da mensagem: '+ob[:80])
    # registro antigo (sem trecho): o histórico busca a mensagem do envio
    rn.evaluate("""a=>{ var ts=Date.now()*10; ENVIOS.push({id:ts,alunoId:a.id,canal:'email',tplNome:'Mensagem livre',msg:'Mensagem antiga enviada pela mala direta do Outlook',data:'01/12/2026',hora:'10:00',status:'enviado'});
      ACIONAMENTOS.push({id:ts+1,alunoId:a.id,nomeAluno:a.nome,tipo:'E-mail',colab:'Marcela',obs:'Envio em lote: Mensagem livre',data:'01/12/2026',hora:'10:00',fuData:'',fuTipo:'',fuStatus:'OK',stAl:a.status,_ts:Date.now()}); }""", a2)
    rn.evaluate("id=>abrirAluno(id)", a2['id']); pg.wait_for_timeout(500)
    tx=rn.evaluate("document.getElementById('m-aluno').textContent")
    assert 'Mensagem antiga enviada pela mala direta' in tx and 'Olá! Sua renovação' in tx, tx[:500]
    pg.screenshot(path='tela_lote_trecho.png'); ok('histórico da ficha mostra o trecho também dos envios antigos')

    # promessa
    r=rn.evaluate("""(function(){ var b=BASES['2026.1']; b[2].promessaVigente=true; b[2].condicao='ALUNO RENOVADO'; b[2].status='Renovado'; b[3].promessaVigente=true; b[3].status='Pendente'; ir('alunos'); rAlunos();
      var txt=document.getElementById('tela-alunos').innerText; return {ren: txt.split(b[2].nome)[1].split('\\n').slice(0,3).join(' '), pend: txt.split(b[3].nome)[1].split('\\n').slice(0,3).join(' ')}; })()""")
    assert 'PROMESSA' not in r['ren'] and 'PROMESSA' in r['pend'], r; ok('selo de promessa só aparece para quem não renovou')
    br.close()
print(n,'passos ok'); print('erros:', erros or 'nenhum')
