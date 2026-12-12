# Central de Bases mostra a última base e quem importou; Renovação arquiva ciclo e a ficha mantém o histórico
import json
from playwright.sync_api import sync_playwright
prov=json.load(open('/tmp/prov.json')); B='http://localhost:8765/'; erros=[]; n=0
def ok(m):
    global n; n+=1; print('ok ',m)
def frame(pg, nome): return [f for f in pg.frames if 'modulos/'+nome in f.url][-1]
with sync_playwright() as p:
    br=p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg=br.new_page(viewport={'width':1400,'height':900})
    pg.on('pageerror', lambda e: erros.append('PAGEERR '+str(e)))
    pg.on('dialog', lambda d: d.accept())
    pg.add_init_script("try{localStorage.setItem('jornada_gas_url','http://localhost:8765/exec')}catch(e){}")
    pg.goto(B); pg.fill('#login-email','marques.marcela@estacio.br'); pg.fill('#login-senha',prov['admin']); pg.click('#btn-entrar')
    pg.wait_for_selector('#form-troca:not([hidden])'); pg.fill('#troca-atual',prov['admin']); pg.fill('#troca-nova','Admin2026b'); pg.fill('#troca-conf','Admin2026b'); pg.click('#form-troca button.primario')
    pg.wait_for_function("document.body.dataset.tela==='app'")

    # base 2026.1 de novo, agora com o aluno P1 (que tem acionamento no 2025.2)
    pg.goto(B+'#/s/renovacao'); pg.wait_for_timeout(4000)
    rn=frame(pg,'renovacao'); rn.wait_for_function("typeof BASES!=='undefined' && BASES['2026.1'] && BASES['2026.1'].length>=4", timeout=20000)
    r=rn.evaluate("""(async function(){ var base=BASES['2026.1'].map(function(a){ return {id:a.id,nome:a.nome,matricula:a.matricula,curso:a.curso,ciclo:'2026.1',status:a.status}; });
      base.push({id:'P1',nome:'Recaptura Exemplo',matricula:'202402000301',curso:'Direito',ciclo:'2026.1',status:'Pendente'});
      return await gasGet('importar_alunos',{alunos:base,ciclo:'2026.1'},60000); })()""")
    assert r['ok'], r

    pg.goto(B+'#/bases'); pg.wait_for_selector('#ultima-base:not([hidden])', timeout=15000)
    t=pg.inner_text('#ultima-base'); assert 'Última base importada' in t and 'Renovação, ciclo 2026.1' in t and 'Marcela' in t, t
    c=pg.inner_text('#cards-bases'); assert 'importado em' in c and 'por Marcela' in c, c[:600]
    pg.screenshot(path='tela_central_ultima.png'); ok('Central de Bases mostra a última base importada e quem importou: '+t.replace('\n',' | '))

    # arquivar o ciclo 2025.2 pela tela de Configurações da Renovação
    pg.goto(B+'#/config/renovacao'); pg.wait_for_timeout(5000)
    rn=frame(pg,'renovacao'); rn.wait_for_selector('#cfg-ciclos-lista button', timeout=20000)
    lst=rn.inner_text('#cfg-ciclos-lista'); assert '2025.2' in lst and '2026.1' in lst, lst
    rn.evaluate("alterarArquivoCiclo('2025.2', true)"); rn.wait_for_function("document.getElementById('cfg-ciclos-lista').innerText.indexOf('ARQUIVADOS')>=0", timeout=15000)
    assert rn.evaluate("cicloLista().indexOf('2025.2')")==-1 and rn.evaluate("!BASES['2025.2']")
    pg.screenshot(path='tela_renov_ciclos_cfg.png'); ok('admin arquiva o 2025.2 na tela de Configurações: sai da lista e da base carregada')

    pg.goto(B+'#/s/renovacao'); pg.wait_for_timeout(5000)
    rn=frame(pg,'renovacao'); rn.wait_for_function("typeof BASES!=='undefined' && BASES['2026.1'] && BASES['2026.1'].length>=5", timeout=20000); pg.wait_for_timeout(2500)
    opts=rn.evaluate("[...document.querySelectorAll('#ciclo-sel option')].map(o=>o.value)"); assert '2025.2' not in opts and '2026.1' in opts, opts
    ok('seletor de ciclo não mostra mais o 2025.2: '+str(opts))
    rn.evaluate("window._fuCiclo='todos'; ir('followup')"); pg.wait_for_timeout(500)
    assert rn.evaluate("fuPendentes().every(function(f){ return cicloDoAc(f)!=='2025.2'; })"); ok('follow-ups de "todos os ciclos" ignoram o ciclo arquivado')
    rn.evaluate("abrirAluno('P1')"); pg.wait_for_timeout(800)
    fi=rn.evaluate("document.getElementById('m-aluno').textContent")
    assert 'outro semestre' in fi and 'Historico (1)' in fi and 'foi para SP' in fi, fi[:800]
    pg.screenshot(path='tela_renov_ficha_hist.png'); ok('ficha do aluno no 2026.1 mostra o acionamento do ciclo arquivado (histórico)')
    br.close()
print(n,'passos ok'); print('erros:', erros or 'nenhum')
