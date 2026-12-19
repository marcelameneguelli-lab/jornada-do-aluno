import json, time, urllib.request
from playwright.sync_api import sync_playwright
prov=json.load(open('/tmp/prov.json')); B='http://localhost:8765/'; erros=[]; n=0
def ok(m):
    global n; n+=1; print('ok ',m)
SHIM = """
window.GM_getValue=(k)=>{ const v=localStorage.getItem('gm_'+k); return v===null?undefined:JSON.parse(v); };
window.GM_setValue=(k,v)=>localStorage.setItem('gm_'+k, JSON.stringify(v));
window.GM_xmlhttpRequest=(o)=>{ fetch(o.url,{method:o.method,headers:o.headers,body:o.data}).then(r=>r.text()).then(t=>o.onload({responseText:t})).catch(()=>o.onerror&&o.onerror()); };
localStorage.setItem('gm_regua_url', JSON.stringify('http://localhost:8765/exec'));
localStorage.setItem('gm_regua_chave', JSON.stringify('%s'));
""" % prov['chave']
script=open('/home/claude/jornada-do-aluno/ferramentas/robo-whatsapp.user.js').read()
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg=br.new_page(viewport={'width':1200,'height':800})
    pg.on('pageerror', lambda e: erros.append('PAGEERR '+str(e)))
    pg.add_init_script(SHIM)
    pg.add_init_script("document.addEventListener('DOMContentLoaded',()=>{ const s=document.createElement('script'); s.textContent=%s; document.body.appendChild(s); });" % json.dumps(script))
    pg.goto(B+'wa/')
    pg.wait_for_selector('#regua-robo'); ok('painel do robô aparece no WhatsApp Web')
    fim=time.time()+120; st=[]
    while time.time()<fim:
        d=json.loads(urllib.request.urlopen(B+'wa/_fila').read())
        st=[l[14] for l in d[1:] if l[4]=='wpp']
        if st and all(s in ('enviado','invalido','erro') for s in st): break
        time.sleep(2)
    print('status:', st)
    assert st.count('enviado')==4 and st.count('invalido')==1, st; ok('enviou 4, marcou 1 número inválido, sem intervenção')
    d=json.loads(urllib.request.urlopen(B+'wa/_fila').read())
    assert all(l[17]=='Robô de envio' for l in d[1:] if l[4]=='wpp'); ok('tudo registrado como Robô de envio')
    pg.wait_for_timeout(3000); txt=pg.inner_text('#regua-robo'); assert 'concluída' in txt or 'Sem mensagens' in txt or 'próxima' in txt, txt; ok('robô espera quando a fila acaba: '+txt.split(chr(10))[1][:60])
    pg.screenshot(path='/home/claude/testes/tela_robo.png')
    pg.click('#rr-pausa'); assert 'Continuar' in pg.inner_text('#rr-pausa'); ok('pausar funciona')
    br.close()
print(n,'passos ok'); print('erros:', erros or 'nenhum')
