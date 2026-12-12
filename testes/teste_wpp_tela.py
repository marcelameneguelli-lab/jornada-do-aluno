# Números de WhatsApp da SSA: tela de cadastro (gestão), padrão por atendente, campo nos registros e indicadores
import json, urllib.request
from playwright.sync_api import sync_playwright
prov=json.load(open('/tmp/prov.json')); B='http://localhost:8765/'; erros=[]; n=0
def ok(m):
    global n; n+=1; print('ok ',m)
def api(o):
    r=urllib.request.Request(B+'exec',data=json.dumps(o).encode(),headers={'Content-Type':'text/plain'}); return json.loads(urllib.request.urlopen(r).read())
def fr(pg, s):
    for i in range(40):
        l=[x for x in pg.frames if s in x.url]
        if l: return l[-1]
        pg.wait_for_timeout(300)
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg=br.new_page(viewport={'width':1400,'height':900})
    pg.on('pageerror', lambda e: erros.append('PAGEERR '+str(e)))
    pg.on('dialog', lambda d: d.accept())
    pg.add_init_script("try{localStorage.setItem('jornada_gas_url','http://localhost:8765/exec')}catch(e){}")
    pg.goto(B); pg.fill('#login-email','marques.marcela@estacio.br'); pg.fill('#login-senha',prov['admin']); pg.click('#btn-entrar')
    pg.wait_for_selector('#form-troca:not([hidden])'); pg.fill('#troca-atual',prov['admin']); pg.fill('#troca-nova','Admin2026b'); pg.fill('#troca-conf','Admin2026b'); pg.click('#form-troca button.primario')
    pg.wait_for_function("document.body.dataset.tela==='app'")
    tok=lambda: pg.evaluate("JSON.parse(localStorage.getItem('jornada_sessao')).token")
    # sem números: o campo não aparece no registro
    pg.goto(B+'#/s/provas'); pg.wait_for_timeout(2500); f=fr(pg,'sistema=provas'); f.wait_for_function("Motor.estado.alunos.length>0", timeout=15000)
    f.locator('tr[data-mat]').first.click(); f.wait_for_selector('#form-ac'); f.select_option('#form-ac [name=canal]','WhatsApp'); pg.wait_for_timeout(500)
    assert f.locator('#ac-wpp select').count()==0; ok('sem número cadastrado, o campo não aparece')
    # cadastro
    assert 'Números de WhatsApp' in pg.inner_text('#menu'); ok('menu de gestão mostra Números de WhatsApp')
    pg.goto(B+'#/whatsapp'); pg.wait_for_selector('#wpp-novo'); pg.wait_for_timeout(800)
    for nome,tel in [('SSA Geral','(24) 3333-0000'),('Financeiro',''),('Antigo','')]:
        pg.click('#wpp-novo'); pg.fill('#form-wpp [name=nome]',nome); pg.fill('#form-wpp [name=telefone]',tel); pg.click('#form-wpp button.primario'); pg.wait_for_timeout(900)
    assert pg.locator('#tab-wpp tbody tr').count()==3; ok('inclui 3 números')
    pg.click('[data-wed="2"]'); pg.fill('#form-wpp [name=nome]','Antigo Recepção'); pg.click('#form-wpp button.primario'); pg.wait_for_timeout(900)
    assert 'Antigo Recepção' in pg.inner_text('#tab-wpp'); ok('edita o nome')
    pg.click('[data-wat="2"]'); pg.wait_for_timeout(900); assert 'Desativado' in pg.inner_text('#tab-wpp'); ok('desativa sem apagar')
    pg.screenshot(path='/home/claude/testes/tela_wpp_numeros.png')
    pg.click('#wpp-abas [data-aba=padroes]'); pg.wait_for_selector('[data-wpad]')
    ops=pg.evaluate("[...document.querySelector('[data-wpad=\"marques.marcela@estacio.br\"]').options].map(o=>o.text)")
    assert 'Antigo Recepção' not in ops and 'SSA Geral' in ops, ops; ok('padrão só oferece números ativos')
    pg.select_option('[data-wpad="marques.marcela@estacio.br"]',label='SSA Geral'); pg.wait_for_timeout(900); ok('define o número padrão da atendente')
    ids={x['nome']:x['id'] for x in api({'acao':'nucleo.wpp_lista','token':tok()})['numeros']}
    # motor (Provas): campo aparece só com WhatsApp, já com o padrão, obrigatório
    pg.goto(B+'#/s/provas'); pg.wait_for_timeout(2500); f=fr(pg,'sistema=provas'); f.wait_for_function("Motor.estado.alunos.length>0", timeout=15000)
    f.locator('tr[data-mat]').first.click(); f.wait_for_selector('#form-ac')
    f.select_option('#form-ac [name=canal]','Ligação'); pg.wait_for_timeout(300); assert f.locator('#ac-wpp select').count()==0; ok('canal Ligação: campo escondido')
    f.select_option('#form-ac [name=canal]','WhatsApp'); f.wait_for_selector('#ac-wpp select')
    assert f.input_value('#ac-wpp select')==ids['SSA Geral']; ok('canal WhatsApp: campo aparece com o número padrão')
    opcoes=f.evaluate("[...document.querySelectorAll('#ac-wpp option')].map(o=>o.text)"); assert not any('Antigo' in o for o in opcoes), opcoes; ok('número desativado não aparece nas opções')
    f.select_option('#ac-wpp select',''); f.fill('#form-ac [name=obs]','Teste do número'); f.click('#btn-ac'); pg.wait_for_timeout(500)
    assert 'Escolha por qual número' in f.inner_text('#ac-erro'); ok('obrigatório quando o canal é WhatsApp')
    f.select_option('#ac-wpp select',ids['Financeiro']); pg.screenshot(path='/home/claude/testes/tela_wpp_registro.png'); f.click('#btn-ac'); pg.wait_for_timeout(1500)
    reg=[r for r in api({'acao':'provas.listar','token':tok()})['regs'] if r['obs']=='Teste do número'][0]
    assert reg['numero_wpp']==ids['Financeiro'], reg; ok('Provas grava o identificador do número escolhido')
    # disparo em lote no motor: um número para o lote todo
    f.locator('tr[data-mat] input[type=checkbox]').first.check(); f.wait_for_timeout(200)
    f.wait_for_selector('#lote-abrir'); f.select_option('#lote-canal','WhatsApp'); f.click('#lote-abrir'); f.wait_for_selector('#lote-wpp select')
    assert f.input_value('#lote-wpp select')==ids['SSA Geral'] and 'lote todo' in f.inner_text('#lote-wpp'); ok('lote do motor: um número para o lote todo, já com o padrão')
    f.click('[data-fechar]'); pg.wait_for_timeout(300)
    # Engajamento
    pg.goto(B+'#/s/engajamento'); pg.wait_for_timeout(5000); e=fr(pg,'modulos/engajamento')
    e.wait_for_function("typeof DB!=='undefined' && DB.length>0", timeout=20000)
    e.evaluate("openModal(DB[0].COD_MATRICULA)"); pg.wait_for_timeout(400)
    e.select_option('#m-tipo','WhatsApp'); e.dispatch_event('#m-tipo','change'); e.wait_for_selector('#m-wpp select')
    assert e.input_value('#m-wpp select')==ids['SSA Geral']; ok('Engajamento: campo com o padrão no acionamento individual')
    e.select_option('#m-tipo','Ligação'); e.dispatch_event('#m-tipo','change'); pg.wait_for_timeout(200); assert e.locator('#m-wpp select').count()==0; ok('Engajamento: escondido em Ligação')
    # Renovação
    pg.goto(B+'#/s/renovacao'); pg.wait_for_timeout(4000); rn=fr(pg,'modulos/renovacao'); rn.wait_for_function("typeof ALUNOS!=='undefined' && ALUNOS.length>=4", timeout=20000)
    rn.evaluate("abrirAluno('R1')"); rn.wait_for_selector('#ac-wpp select', state='attached'); print('   (renovação) visível:', rn.evaluate("getComputedStyle(document.getElementById('m-aluno')).display"), rn.evaluate("document.getElementById('ac-wpp').style.display"))
    assert rn.evaluate("document.querySelector('#ac-wpp select').value")==ids['SSA Geral']; ok('Renovação: campo com o padrão na ficha'); rn.evaluate("(v)=>{const s=document.querySelector('#ac-wpp select'); s.value=v; s.dispatchEvent(new Event('change'));}", ids['Financeiro']); rn.evaluate("document.getElementById('status-al').value='Pendente'; document.getElementById('obs-ac').value='Renovação por WhatsApp'"); rn.evaluate("salvarAcionamento()"); pg.wait_for_timeout(2500)
    r=api({'acao':'renovacao.listar_acionamentos','token':tok()}); acs=[a for a in r.get('acionamentos',[]) if 'Renovação por WhatsApp' in str(a)]
    assert acs and acs[0].get('numero_wpp')==ids['Financeiro'], json.dumps(acs,ensure_ascii=False)[:300]; ok('Renovação grava o número no acionamento')
    # Formandos
    pg.goto(B+'#/s/formandos'); pg.wait_for_timeout(5000); fo=fr(pg,'modulos/formandos')
    fo.wait_for_function("students && students.size>0", timeout=20000); fo.evaluate("openDrawer([...students.keys()][0])"); fo.wait_for_selector('#c-wpp select')
    assert fo.input_value('#c-wpp select')==ids['SSA Geral']; fo.select_option('#c-canal','Telefone'); fo.dispatch_event('#c-canal','change'); pg.wait_for_timeout(200)
    assert fo.locator('#c-wpp select').count()==0; ok('Formandos: campo com o padrão e escondido em Telefone')
    fo.select_option('#c-canal','WhatsApp'); fo.dispatch_event('#c-canal','change'); fo.fill('#c-resumo','Formando por WhatsApp'); fo.evaluate("saveContact()"); pg.wait_for_timeout(2500)
    # Indicadores
    pg.goto(B+'#/whatsapp'); pg.wait_for_selector('#wpp-abas'); pg.click('#wpp-abas [data-aba=indicadores]'); pg.wait_for_selector('.cards-wpp', timeout=20000)
    t=pg.inner_text('#wpp-ind'); assert 'SSA Geral' in t and 'Financeiro' in t and 'Não informado' in t and 'sem número informado' in t, t[:400]
    assert pg.locator('#tab-wpp-cruz tbody tr').count()>=1; ok('indicadores: por número, atendente x número e % sem número')
    pg.screenshot(path='/home/claude/testes/tela_wpp_indicadores.png', full_page=True)
    br.close()
print(n,'passos ok'); print('erros:', [x for x in erros if 'cdnjs' not in x] or 'nenhum')
