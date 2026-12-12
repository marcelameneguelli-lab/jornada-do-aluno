// Boas-vindas aos alunos novos: quem entra diferente na base da Renovação ou do Engajamento ganha follow-up
const { criar } = require('./mock_gas'); const assert=require('assert'); const fs=require('fs');
const D='/home/claude/jornada/gas/';
const g = criar(fs.readdirSync(D).filter(f=>f.endsWith('.gs')).sort().map(f=>D+f));
const post=o=>JSON.parse(g.doPost({postData:{contents:JSON.stringify(o)}}).t);
let ok=0; const t=(n,f)=>{ try{ f(); ok++; console.log('ok  '+n);}catch(e){ console.log('FALHOU '+n+': '+e.stack.split('\n').slice(0,2).join(' ')); process.exitCode=1; } };
g.configurar(); const sh=g._ss.getSheetByName('usuarios');
sh.appendRow(['Marcela','marques.marcela@estacio.br','admin','todos','sim']);
sh.appendRow(['Felipe','felipe@estacio.br','atendente','renovacao,engajamento','sim']);
g.gerarSenhas();
const login=(email,l,nova)=>{ const p=sh.d[l-1][6]; const e=post({acao:'nucleo.entrar',email,senha:p}); return post({acao:'nucleo.trocar_senha',token:e.token,atual:p,nova}).token; };
const tM=login('marques.marcela@estacio.br',2,'Senha2026a'), tF=login('felipe@estacio.br',3,'Senha2026b');
g.renovacao_configurarPlanilha();

// ── Renovação ──
const al=(ids,ciclo)=>ids.map(i=>({id:'A'+i, nome:'Aluno '+i, matricula:'2026000'+i, curso:'Direito', ciclo, status:'Pendente'}));
const imp=(ids,ciclo)=>{ const r=post({acao:'renovacao.importar_alunos',token:tM,alunos:al(ids,ciclo),ciclo}); assert(r.ok,JSON.stringify(r)); return r; };
const listar=()=>{ const r=post({acao:'renovacao.novos_listar',token:tF}); assert(r.ok,JSON.stringify(r)); return r.itens; };
t('Renovação: primeira base de todas não gera follow-up (nada para comparar)', ()=>{ const r=imp([1,2,3],'2026.4'); assert.equal(r.novos,0); assert.equal(listar().length,0); });
t('Renovação: reimportar o mesmo ciclo marca só quem entrou', ()=>{
  const r=imp([1,2,3,4,5],'2026.4'); assert.equal(r.novos,2);
  const it=listar(); assert.deepEqual(it.map(i=>i.alunoId).sort(),['A4','A5']);
  assert.equal(it[0].ciclo,'2026.4'); assert.equal(it[0].nome.indexOf('Aluno'),0);
  assert(/^\d{4}-\d{2}-\d{2}$/.test(it[0].data)); });
t('Renovação: importar de novo não duplica follow-up em aberto', ()=>{ imp([1,2,3],'2026.4'); const r=imp([1,2,3,4,5],'2026.4'); assert.equal(r.novos,0); assert.equal(listar().length,2); });
t('Renovação: primeiro ciclo ímpar não compara com o par (nenhum anterior do mesmo tipo)', ()=>{
  const r=imp([11,12,13,14],'2026.3'); assert.equal(r.novos,0); assert(!listar().some(i=>i.ciclo==='2026.3')); });
t('Renovação: ciclo novo compara com o anterior do mesmo tipo, mesmo arquivado (2027.1 com 2026.3, não com 2026.4)', ()=>{
  imp([1,2,3,4,5],'2026.4'); // última importação é a do ciclo par
  assert(post({acao:'renovacao.arquivar_ciclo',token:tM,ciclo:'2026.3'}).ok);
  const r=imp([11,12,13,14,6],'2027.1'); assert.equal(r.novos,1);
  assert(listar().some(i=>i.alunoId==='A6' && i.ciclo==='2027.1')); assert(!listar().some(i=>i.alunoId==='A11')); });
t('Renovação: ciclo par novo compara com o par anterior (2027.2 com 2026.4)', ()=>{
  const r=imp([1,2,3,4,5,15],'2027.2'); assert.equal(r.novos,1); assert(listar().some(i=>i.alunoId==='A15' && i.ciclo==='2027.2')); });
t('Renovação: botão OK conclui e registra quem concluiu', ()=>{
  const id=listar().find(i=>i.alunoId==='A4').id;
  const r=post({acao:'renovacao.novos_concluir',token:tF,id}); assert(r.ok,JSON.stringify(r));
  assert(!listar().some(i=>i.id===id));
  const lin=g._ss.getSheetByName('Boas-vindas Novos').d.find(l=>l[0]===id); assert.equal(lin[7],'OK'); assert.equal(lin[8],'Felipe'); assert.equal(lin[10],'manual'); });
t('Renovação: acionamento do aluno conclui as boas-vindas sozinho', ()=>{
  const r=post({acao:'renovacao.salvar_acionamento',token:tF,acionamento:{id:'ac1',alunoId:'A5',nomeAluno:'Aluno 5',tipo:'Ligação',ciclo:'2026.4'}}); assert(r.ok,JSON.stringify(r));
  assert(!listar().some(i=>i.alunoId==='A5'));
  const lin=g._ss.getSheetByName('Boas-vindas Novos').d.find(l=>l[3]==='A5'); assert.equal(lin[10],'acionamento'); });
t('Renovação: acionamentos não mudam (nenhuma linha criada pelo sistema)', ()=>{
  const ac=g._ss.getSheetByName('Acionamentos').d.slice(1); assert.equal(ac.length,1); assert.equal(ac[0][0],'ac1'); });

// ── Engajamento ──
const base=(mats)=>mats.map(m=>({COD_MATRICULA:String(m),NOM_ALUNO:'Aluno '+m}));
const enviar=(b,mats)=>{ const dados=base(mats), C=2, P=Math.ceil(dados.length/C); let r; for(let i=0;i<P;i++){ r=post({acao:'engajamento.salvarBase',token:tM,base:b,dados:dados.slice(i*C,(i+1)*C),parte:i,total:P}); assert(r.ok,JSON.stringify(r)); } return r; };
const fus=(b)=>post({acao:'engajamento.getFollowups',token:tF,base:b}).data;
const abertos=(b)=>{ const f=fus(b); return Object.keys(f).filter(m=>f[m].some(x=>x.auto==='bvn'&&!x.done)).sort(); };
t('Engajamento: primeira base não gera follow-up', ()=>{ const r=enviar('impar',[101,102,103]); assert.equal(r.novos,0); assert.deepEqual(abertos('impar'),[]); });
t('Engajamento: base nova da Ímpar marca só quem entrou', ()=>{
  const r=enviar('impar',[101,102,103,104,105]); assert.equal(r.novos,2); assert.deepEqual(abertos('impar'),['104','105']);
  const f=fus('impar')['104'][0]; assert.equal(f.atend,'Equipe'); assert(/Boas-vindas/.test(f.motivo)); assert.equal(f.done,false); assert(/^\d{4}-\d{2}-\d{2}$/.test(f.date)); });
t('Engajamento: primeira Par compara com a última base importada (Ímpar)', ()=>{
  const r=enviar('par',[101,102,103,104,105,201]); assert.equal(r.novos,1); assert.deepEqual(abertos('par'),['201']); assert.deepEqual(abertos('impar'),['104','105']); });
t('Engajamento: quem salva a lista antiga não apaga as boas-vindas do servidor', ()=>{
  const r=post({acao:'engajamento.saveFollowup',token:tF,base:'impar',followups:{'101':[{date:'2026-12-10',motivo:'Retorno',obs:'',done:false,created:'01/12/2026',atend:'Felipe'}]}}); assert(r.ok,JSON.stringify(r));
  const f=fus('impar'); assert.equal(f['101'].length,1); assert.deepEqual(abertos('impar'),['104','105']); });
t('Engajamento: concluir pelo botão fica concluído mesmo com lista antiga depois', ()=>{
  const f=fus('impar'); f['104'][0].done=true;
  assert(post({acao:'engajamento.saveFollowup',token:tF,base:'impar',followups:f}).ok);
  const velha=fus('impar'); velha['104'][0].done=false; // outra pessoa com a lista de antes
  assert(post({acao:'engajamento.saveFollowup',token:tM,base:'impar',followups:velha}).ok);
  assert.deepEqual(abertos('impar'),['105']); });
t('Engajamento: acionamento do aluno conclui as boas-vindas sozinho', ()=>{
  assert(post({acao:'engajamento.saveAction',token:tF,id:'e1',matricula:'105',canal:'Ligação',motivo:'Engajamento',base:'impar'}).ok);
  assert.deepEqual(abertos('impar'),[]); const x=fus('impar')['105'][0]; assert.equal(x.done,true); assert.equal(x.concluidoPor,'Felipe'); });

// ── Aviso na tela inicial ──
t('resumo conta os pendentes de cada sistema', ()=>{
  const r=post({acao:'nucleo.novos_resumo',token:tF}); assert(r.ok,JSON.stringify(r)); assert.equal(r.renovacao,2); assert.equal(r.engajamento,1); });
console.log(ok+' testes de boas-vindas aos novos passaram');
