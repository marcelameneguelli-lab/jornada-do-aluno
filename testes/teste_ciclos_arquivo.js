// Ciclos arquivados da Renovação e registro de quem importou cada base (Central de Bases)
const { criar } = require('./mock_gas'); const assert=require('assert'); const fs=require('fs');
const D='/home/claude/jornada/gas/';
const g = criar(fs.readdirSync(D).filter(f=>f.endsWith('.gs')).sort().map(f=>D+f));
const post=o=>JSON.parse(g.doPost({postData:{contents:JSON.stringify(o)}}).t);
let ok=0; const t=(n,f)=>{ try{ f(); ok++; console.log('ok  '+n);}catch(e){ console.log('FALHOU '+n+': '+e.stack.split('\n').slice(0,2).join(' ')); process.exitCode=1; } };
g.configurar(); const sh=g._ss.getSheetByName('usuarios');
sh.appendRow(['Marcela','marques.marcela@estacio.br','admin','todos','sim']);
sh.appendRow(['Felipe','felipe@estacio.br','atendente','renovacao,engajamento','sim']);
sh.appendRow(['Coord','coord@estacio.br','coordenador','todos','sim']);
g.gerarSenhas();
const login=(email,l,nova)=>{ const p=sh.d[l-1][6]; const e=post({acao:'nucleo.entrar',email,senha:p}); return post({acao:'nucleo.trocar_senha',token:e.token,atual:p,nova}).token; };
const tM=login('marques.marcela@estacio.br',2,'Senha2026a'), tF=login('felipe@estacio.br',3,'Senha2026b'), tC=login('coord@estacio.br',4,'Senha2026c');
g.renovacao_configurarPlanilha();
const al=(ids,ciclo)=>ids.map(i=>({id:'M'+i, nome:'Aluno '+i, matricula:'M'+i, curso:'Direito', ciclo, status:'Pendente'}));
const imp=(ids,ciclo,tk)=>post({acao:'renovacao.importar_alunos',token:tk||tM,alunos:al(ids,ciclo),ciclo});

t('importa três ciclos', ()=>{ ['2026.2','2026.3','2026.4'].forEach(c=>assert(imp([1,2,3],c).ok)); });
t('acionamento no ciclo 2026.2 para o aluno M1', ()=>{
  assert(post({acao:'renovacao.salvar_acionamento',token:tM,acionamento:{id:'a22',alunoId:'M1',nomeAluno:'Aluno 1',tipo:'Ligação',ciclo:'2026.2'}}).ok); });
t('atendente não arquiva ciclo', ()=>{ const r=post({acao:'renovacao.arquivar_ciclo',token:tF,ciclo:'2026.2'}); assert.equal(r.ok,false); });
t('admin arquiva 2026.2 e 2026.3: abas renomeadas, nada apagado', ()=>{
  let r=post({acao:'renovacao.arquivar_ciclo',token:tM,ciclo:'2026.2'}); assert(r.ok,JSON.stringify(r));
  r=post({acao:'renovacao.arquivar_ciclo',token:tM,ciclo:'2026.3'}); assert(r.ok,JSON.stringify(r));
  assert.deepEqual(Object.keys(r.ativos),['2026.4']); assert.deepEqual(r.arquivados.map(a=>a.ciclo),['2026.2','2026.3']); assert.equal(r.arquivados[0].total,3);
  assert(!g._ss.getSheetByName('Alunos_2026.2')); assert(g._ss.getSheetByName('Arquivo_Alunos_2026.2')); });
t('carregar alunos e totais não trazem os arquivados', ()=>{
  const r=post({acao:'renovacao.carregar_alunos',token:tF}); assert(r.ok!==false,JSON.stringify(r).slice(0,200));
  assert.deepEqual(Object.keys(r.totaisCiclo),['2026.4']); assert(r.alunos.every(a=>a.ciclo==='2026.4')); });
t('acionamentos do ciclo arquivado continuam (histórico da ficha)', ()=>{
  const r=post({acao:'renovacao.listar_acionamentos',token:tF,alunoId:'M1'}); assert(r.acionamentos.some(a=>a['ID Acionamento']==='a22' || a.id==='a22' || String(a['Ciclo'])==='2026.2'),JSON.stringify(r).slice(0,300)); });
t('config informa os ciclos arquivados', ()=>{ const c=post({acao:'renovacao.config',token:tF}); const v=c.ciclos_arquivados||(c.config||{}).ciclos_arquivados; assert.deepEqual(JSON.parse(v),['2026.2','2026.3']); });
t('importar num ciclo arquivado é bloqueado', ()=>{ const r=imp([9],'2026.3'); assert.equal(r.ok,false); assert(/arquivado/.test(r.erro)); assert(g._ss.getSheetByName('Arquivo_Alunos_2026.3').d.length===4); });
t('reativar devolve a aba', ()=>{ const r=post({acao:'renovacao.reativar_ciclo',token:tM,ciclo:'2026.3'}); assert(r.ok); assert.deepEqual(Object.keys(r.ativos),['2026.3','2026.4']); assert(g._ss.getSheetByName('Alunos_2026.3')); });

// ── Central de Bases: quem importou ──
t('registro: Renovação guarda quem importou cada ciclo', ()=>{
  assert(imp([1,2,3,4],'2026.4',tC).ok);
  const r=post({acao:'nucleo.bases_resumo',token:tM}); assert(r.ok,JSON.stringify(r));
  const i=r.importacoes['renovacao:2026.4']; assert.equal(i.quem,'Coord'); assert.equal(i.total,4); assert(i.ts>0);
  assert.deepEqual(r.renovacaoArquivados.map(a=>a.ciclo),['2026.2']); });
t('registro: Engajamento só conta na última parte', ()=>{
  const dados=[{COD_MATRICULA:'1'},{COD_MATRICULA:'2'},{COD_MATRICULA:'3'}];
  assert(post({acao:'engajamento.salvarBase',token:tF,base:'par',dados:dados.slice(0,2),parte:0,total:2}).ok);
  let r=post({acao:'nucleo.bases_resumo',token:tM}); assert(!r.importacoes['engajamento:par']);
  assert(post({acao:'engajamento.salvarBase',token:tF,base:'par',dados:dados.slice(2),parte:1,total:2}).ok);
  r=post({acao:'nucleo.bases_resumo',token:tM}); assert.equal(r.importacoes['engajamento:par'].quem,'Felipe'); });
t('registro: importação que falha não conta', ()=>{ const antes=post({acao:'nucleo.bases_resumo',token:tM}).importacoes; const x=imp([9],'2026.2',tC); assert.equal(x.ok,false); const r=post({acao:'nucleo.bases_resumo',token:tM}); assert.deepEqual(r.importacoes['renovacao:2026.2'],antes['renovacao:2026.2']); assert.equal(r.importacoes['renovacao:2026.2'].quem,'Marcela'); });
console.log(ok+' testes de ciclos arquivados e registro de importação passaram');
