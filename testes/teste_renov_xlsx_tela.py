# Renovação: importa a base em Excel (novo local de extração) e usa as colunas novas
import json
from playwright.sync_api import sync_playwright
prov=json.load(open('/tmp/prov.json')); B='http://localhost:8765/'; erros=[]; n=0
XLSX=open('/home/claude/testes/node_modules/xlsx/dist/xlsx.full.min.js').read()
def ok(m):
    global n; n+=1; print('ok ',m)
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); ctx=br.new_context(viewport={'width':1400,'height':900}); pg=ctx.new_page()
    ctx.route('**/cdnjs.cloudflare.com/**/xlsx.full.min.js', lambda rt: rt.fulfill(status=200, content_type='application/javascript', body=XLSX))
    pg.on('pageerror', lambda e: erros.append('PAGEERR '+str(e)))
    pg.add_init_script("try{localStorage.setItem('jornada_gas_url','http://localhost:8765/exec')}catch(e){}")
    pg.goto(B); pg.fill('#login-email','marques.marcela@estacio.br'); pg.fill('#login-senha',prov['admin']); pg.click('#btn-entrar')
    pg.wait_for_selector('#form-troca:not([hidden])'); pg.fill('#troca-atual',prov['admin']); pg.fill('#troca-nova','Admin2026b'); pg.fill('#troca-conf','Admin2026b'); pg.click('#form-troca button.primario')
    pg.wait_for_function("document.body.dataset.tela==='app'"); pg.goto(B+'#/bases/renovacao'); pg.wait_for_timeout(5000)
    rn=[f for f in pg.frames if 'modulos/renovacao' in f.url][-1]; rn.wait_for_function("typeof ALUNOS!=='undefined'", timeout=20000)
    rn.wait_for_selector('#csv-input', state='attached', timeout=20000)
    assert '.xlsx' in rn.get_attribute('#csv-input','accept'); ok('campo de importação aceita Excel')
    rn.set_input_files('#csv-input','/home/claude/testes/renovacao_xlsx_ficticia.xlsx'); rn.wait_for_selector('#imp-ciclo-sel', state='attached', timeout=20000)
    assert rn.input_value('#imp-ciclo-sel')=='2026.4'; t=rn.inner_text('#imp-status'); assert '4' in t, t; ok('lê o .xlsx: 4 alunos, ciclo 2026.4 (linhas sem aluno ignoradas)')
    rn.evaluate("executarImportBase()"); rn.wait_for_function("(BASES['2026.4']||[]).length===4", timeout=30000)
    a=rn.evaluate("""(()=>{ const L=BASES['2026.4']; const g=id=>L.find(x=>x.id===id); return {r:g('209900000001'), i:g('209900000002'), t:g('209900000003'), x:g('209900000004')}; })()""")
    assert a['r']['status']=='Renovado' and a['r']['boletoRenPago']==True and a['r']['aceiteContrato']==True; ok('renovado: boleto pago e aceite feito')
    assert a['i']['cobLink'].startswith('https://') and a['i']['promessaVigente'] and a['i']['vencPromessa']=='2026-12-10' and abs(a['i']['divTotal']-1350.4)<0.01; ok('inadimplente: link de negociação, promessa até 10/12 e dívida lidos do Excel')
    assert a['t']['status']=='Trancamento' and a['x']['status']=='Evadido'; ok('trancado vira Trancamento e transferido vira Evadido (saem da cobrança)')
    msg=rn.evaluate("loteAplicar('Negocie aqui: {link}', BASES['2026.4'].find(x=>x.id==='209900000002'))"); assert msg.endswith('/abc'); ok('{link} nas mensagens vira o link de negociação do aluno')
    rn.evaluate("S.periodo='2026.4'; ALUNOS=BASES['2026.4']; abrirAluno('209900000002')"); pg.wait_for_timeout(500)
    h=rn.inner_html('#m-aluno'); assert 'Portal de negociação' in h and 'Vigente até 10/12/2026' in h and 'Não pago' in h; ok('ficha mostra boleto, aceite, promessa e o link (abrir e copiar)')
    pg.screenshot(path='/home/claude/testes/tela_renov_xlsx.png')
    br.close()
print(n,'passos ok'); print('erros:', erros or 'nenhum')
