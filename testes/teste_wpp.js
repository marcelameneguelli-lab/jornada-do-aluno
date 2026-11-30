// Números de WhatsApp da SSA: cadastro, número padrão, campo numero_wpp nos registros e indicadores
const { criar } = require('./mock_gas'); const assert=require('assert'); const fs=require('fs');
const D='/home/claude/jornada/gas/';
const g = criar(fs.readdirSync(D).filter(f=>f.endsWith('.gs')).sort().map(f=>D+f));
const post=o=>JSON.parse(g.doPost({postData:{contents:JSON.stringify(o)}}).t);
let ok=0; const t=(n,f)=>{ try{ f(); ok++; console.log('ok  '+n);}catch(e){ console.log('FALHOU '+n+': '+e.stack.split('\n').slice(0,2).join(' ')); process.exitCode=1; } };
g.configurar(); const sh=g._ss.getSheetByName('usuarios');
sh.appendRow(['Marcela','marques.marcela@estacio.br','admin','todos','sim']);
sh.appendRow(['Yasmin','yasmin@estacio.br','coordenador','todos','sim']);
sh.appendRow(['Felipe','felipe@estacio.br','atendente','engajamento,provas,financeiro,renovacao,formandos','sim']);
g.gerarSenhas();
const login=(email,l,nova)=>{ const p=sh.d[l-1][6]; const e=post({acao:'nucleo.entrar',email,senha:p}); return post({acao:'nucleo.trocar_senha',token:e.token,atual:p,nova}).token; };
const tM=login('marques.marcela@estacio.br',2,'Senha2026a'), tY=login('yasmin@estacio.br',3,'Senha2026b'), tF=login('felipe@estacio.br',4,'Senha2026c');
g.renovacao_configurarPlanilha();
post({acao:'engajamento.salvarBase',token:tM,base:'impar',dados:[{COD_MATRICULA:'202501000001',NOM_ALUNO:'Ana',NOM_SITUACAO_ALUNO:'ATIVO',INADIMPLENTE:'S',VAL_DIVIDA:'500,00',NUM_TELEF_CELULAR:'24999990001'}],parte:0,total:1});
const hoje=new Date(); const iso=(d)=>new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);
let geral, fin;

t('sem número cadastrado: lista vazia e registro segue igual', ()=>{
  const l=post({acao:'nucleo.wpp_lista',token:tF}); assert(l.ok); assert.deepEqual(l.numeros,[]); assert.equal(l.padrao,'');
  const r=post({acao:'provas.registrar',token:tF,reg:{matricula:'202501000001',base:'impar',canal:'WhatsApp',resultado:'Agendou',obs:'antes do cadastro'}}); assert(r.ok,JSON.stringify(r)); });
t('atendente não cadastra número', ()=>{ assert.equal(post({acao:'nucleo.wpp_salvar',token:tF,numero:{nome:'X'}}).permissao,false); });
t('coordenação inclui números (nome obrigatório, sem repetir nome)', ()=>{
  assert.equal(post({acao:'nucleo.wpp_salvar',token:tY,numero:{nome:''}}).ok,false);
  geral=post({acao:'nucleo.wpp_salvar',token:tY,numero:{nome:'SSA Geral',telefone:'(24) 3333-0000',obs:'principal'}}).id;
  fin=post({acao:'nucleo.wpp_salvar',token:tM,numero:{nome:'Financeiro'}}).id;
  assert(geral && fin && geral!==fin);
  assert.equal(post({acao:'nucleo.wpp_salvar',token:tM,numero:{nome:'ssa geral'}}).ok,false);
  const aba=g._ss.getSheetByName('numeros_wpp'); assert.deepEqual(aba.d[0].slice(0,5),['id','nome','telefone','obs','ativo']); assert.equal(aba.d.length,3); });
t('atendente vê os números (sem observação) e o padrão vazio', ()=>{ const l=post({acao:'nucleo.wpp_lista',token:tF}); assert.equal(l.numeros.length,2); assert(!('obs' in l.numeros[0])); assert.equal(l.padrao,''); });
t('número padrão por atendente', ()=>{
  assert.equal(post({acao:'nucleo.wpp_padrao',token:tF,email:'felipe@estacio.br',numero_id:geral}).permissao,false);
  assert.equal(post({acao:'nucleo.wpp_padrao',token:tY,email:'felipe@estacio.br',numero_id:'inexistente'}).ok,false);
  assert(post({acao:'nucleo.wpp_padrao',token:tY,email:'felipe@estacio.br',numero_id:geral}).ok);
  assert.equal(post({acao:'nucleo.wpp_lista',token:tF}).padrao,geral);
  const p=post({acao:'nucleo.wpp_padroes',token:tY}); assert.equal(p.padroes['felipe@estacio.br'],geral); assert(p.usuarios.some(u=>u.email==='felipe@estacio.br')); });
t('motor (Provas): grava numero_wpp na última coluna só quando o canal é WhatsApp', ()=>{
  assert(post({acao:'provas.registrar',token:tF,reg:{matricula:'202501000001',base:'impar',canal:'WhatsApp',numero_wpp:fin,resultado:'Agendou',obs:'pelo financeiro'}}).ok);
  assert(post({acao:'provas.registrar',token:tF,reg:{matricula:'202501000001',base:'impar',canal:'Ligação',numero_wpp:fin,resultado:'Agendou',obs:'ligação'}}).ok);
  assert(post({acao:'provas.registrar',token:tF,reg:{matricula:'202501000001',base:'impar',canal:'WhatsApp',numero_wpp:'forjado',resultado:'Agendou',obs:'id inválido'}}).ok);
  const aba=g._ss.getSheetByName('acomp_provas'); const cab=aba.d[0]; assert.equal(cab[13],'numero_wpp'); assert.equal(cab.indexOf('numero_wpp'),cab.length-1);
  const linhas=aba.d.slice(1); assert.equal(linhas[0][13]||'',''); assert.equal(linhas[1][13],fin); assert.equal(linhas[2][13],''); assert.equal(linhas[3][13],'');
  const regs=post({acao:'provas.listar',token:tF}).regs; assert.equal(regs.find(x=>x.obs==='pelo financeiro').numero_wpp,fin); });
t('Engajamento: acionamento individual e em lote guardam o número', ()=>{
  assert(post({acao:'engajamento.saveAction',token:tF,id:'e1',matricula:'202501000001',atend:'Felipe',canal:'WhatsApp',numero_wpp:geral,motivo:'academico',obs:'oi',base:'impar'}).ok);
  assert(post({acao:'engajamento.saveActionLote',token:tF,base:'impar',numero_wpp:geral,entries:[{matricula:'202501000001',atend:'Felipe',canal:'WhatsApp',obs:'lote',datetime:'01/01/2026 10:00'},{matricula:'202501000001',atend:'Felipe',canal:'E-mail',obs:'lote email'}]}).ok);
  const h=post({acao:'engajamento.getHistory',token:tF,base:'impar'}).data['202501000001'];
  assert.equal(h.find(a=>a.id==='e1').numero_wpp,geral); assert.equal(h.find(a=>a.obs==='lote').numero_wpp,geral); assert.equal(h.find(a=>a.obs==='lote email').numero_wpp,'');
  const ac=g._ss.getSheetByName('Acionamentos'); assert.equal(ac.d[0][9],'numero_wpp'); assert(ac.d.some(l=>l[8]==='e1'&&l[9]===geral)); });
t('Renovação: acionamento por WhatsApp grava o número na coluna 16', ()=>{
  assert(post({acao:'renovacao.salvar_acionamento',token:tF,acionamento:{id:'r1',alunoId:'A1',nomeAluno:'Aluno 1',tipo:'WhatsApp',numero_wpp:fin,obs:'renov',ciclo:'2026.1'}}).ok);
  const ab=g._ss.getSheetByName('Acionamentos'); // mock: planilha única
  const l=ab.d.find(x=>String(x[0])==='r1'); assert.equal(l[15],fin); assert.equal(ab.d[0][15],'numero_wpp'); });
t('Cobrança: promessa por WhatsApp leva o número para o acionamento', ()=>{
  const d=new Date(Date.now()+2*864e5); const p=post({acao:'financeiro.promessa',token:tF,base:'impar',promessa:{mat:'202501000001',nome:'Ana',data:iso(d),valor:'100',canal:'WhatsApp',numero_wpp:geral}}); assert(p.ok,JSON.stringify(p));
  const reg=post({acao:'financeiro.listar',token:tF}).regs.find(x=>x.resultado==='Prometeu pagar'); assert.equal(reg.numero_wpp,geral); });
t('Formandos: contato guarda só número cadastrado', ()=>{
  assert(post({acao:'formandos.ops',token:tF,ops:[{op:'set',col:'contacts',id:'c1',data:{ts:Date.now(),sid:'1',canal:'WhatsApp',numero_wpp:fin,resumo:'ok'}},{op:'set',col:'contacts',id:'c2',data:{ts:Date.now(),sid:'1',canal:'WhatsApp',numero_wpp:'forjado',resumo:'x'}}]}).ok);
  const c1=post({acao:'formandos.get',token:tF,col:'contacts',id:'c1'}); const c2=post({acao:'formandos.get',token:tF,col:'contacts',id:'c2'});
  assert.equal((c1.data||c1.doc||{}).numero_wpp,fin,JSON.stringify(c1)); assert.equal((c2.data||c2.doc||{}).numero_wpp,'',JSON.stringify(c2)); });
t('renomear e desativar não perdem o histórico; desativado some da lista ativa mas fica nos indicadores', ()=>{
  assert(post({acao:'nucleo.wpp_salvar',token:tY,numero:{id:fin,nome:'Financeiro ADM',ativo:false}}).ok);
  const l=post({acao:'nucleo.wpp_lista',token:tF}); assert.equal(l.numeros.find(n=>n.id===fin).ativo,false); assert.equal(l.numeros.find(n=>n.id===fin).nome,'Financeiro ADM');
  assert.equal(post({acao:'nucleo.wpp_padrao',token:tY,email:'felipe@estacio.br',numero_id:fin}).ok,false); });
t('indicadores: por número, atendente x número e % sem número', ()=>{
  assert.equal(post({acao:'nucleo.wpp_indicadores',token:tF}).permissao,false);
  const r=post({acao:'nucleo.wpp_indicadores',token:tY,de:'2020-01-01',ate:iso(hoje)}); assert(r.ok,JSON.stringify(r));
  const por=Object.fromEntries(r.porNumero.map(n=>[n.nome,n.total]));
  // WhatsApp: provas 3 (sem, fin, inválido=sem), engaj 2 (geral), renovação 1 (fin), cobrança 1 (geral), formandos 2 (fin, sem)
  assert.equal(r.total,9,JSON.stringify(r)); assert.equal(por['SSA Geral'],3); assert.equal(por['Financeiro ADM'],3); assert.equal(por['Não informado'],3);
  assert.equal(r.pctSemNumero,33.3); assert.equal(r.porNumero.find(n=>n.nome==='Financeiro ADM').ativo,false);
  const fel=r.atendentes.find(a=>a.atendente==='Felipe'); assert.equal(fel.total,9); assert.equal(fel.porNumero[geral],3);
  const vazio=post({acao:'nucleo.wpp_indicadores',token:tY,de:'2020-01-01',ate:'2020-01-31'}); assert.equal(vazio.total,0); assert.equal(vazio.pctSemNumero,0); });
console.log(ok+' testes dos números de WhatsApp passaram');
