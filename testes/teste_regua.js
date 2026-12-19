const { criar } = require('./mock_gas'); const assert=require('assert'); const fs=require('fs');
const D='/home/claude/jornada/gas/';
const g = criar(fs.readdirSync(D).filter(f=>f.endsWith('.gs')).sort().map(f=>D+f));
const post=o=>JSON.parse(g.doPost({postData:{contents:JSON.stringify(o)}}).t);
let ok=0; const t=(n,f)=>{ try{ f(); ok++; console.log('ok  '+n);}catch(e){ console.log('FALHOU '+n+': '+e.stack.split('\n').slice(0,3).join(' ')); process.exitCode=1; } };
g.configurar(); g.renovacao_configurarPlanilha(); const sh=g._ss.getSheetByName('usuarios');
sh.appendRow(['Marcela','marques.marcela@estacio.br','admin','todos','sim']);
sh.appendRow(['Felipe','felipe@estacio.br','atendente','regua,renovacao','sim']);
sh.appendRow(['Alice','alice@estacio.br','atendente','regua','sim']);
sh.appendRow(['Yasmin','yasmin@estacio.br','atendente','provas','sim']);
g.gerarSenhas();
const login=(email,linha,nova)=>{ const p=sh.d[linha-1][6]; const e=post({acao:'nucleo.entrar',email,senha:p}); return post({acao:'nucleo.trocar_senha',token:e.token,atual:p,nova}).token; };
const tM=login('marques.marcela@estacio.br',2,'Senha2026a'), tF=login('felipe@estacio.br',3,'Senha2026b'), tA=login('alice@estacio.br',4,'Senha2026c'), tY=login('yasmin@estacio.br',5,'Senha2026d');
const b=(m,x)=>Object.assign({COD_MATRICULA:m,NOM_ALUNO:'ALUNO '+m.slice(-2)+' SILVA',NOM_CURSO:'Direito',NOM_SITUACAO_ALUNO:'MATRICULADO',NUM_TELEF_CELULAR:'(24) 99999-00'+m.slice(-2),END_EMAIL:'a'+m.slice(-2)+'@mail.com'},x);
post({acao:'engajamento.salvarBase',token:tM,base:'par',parte:0,total:1,dados:[
  b('202602000001',{STATUS_AGEND_AV:'FALTA AGENDAR 1 DISCIPLINA'}),
  b('202602000002',{NOM_SITUACAO_ALUNO:'CANCELADO'}),
  b('202602000003',{SOLICITAR_HE:'1'}),
  b('202602000004',{NUM_TELEF_CELULAR:'',END_EMAIL:''}),
  b('202602000005',{}), b('202602000006',{}), b('202602000007',{})]});
const al=(id,m,ciclo,st)=>({id,nome:'Aluno '+m.slice(-2)+' Silva',matricula:m,telefone:'24 98888-77'+m.slice(-2),email:'r'+m.slice(-2)+'@mail.com',curso:'Direito',modalidade:'Presencial',ciclo,status:st});
post({acao:'renovacao.importar_alunos',token:tM,ciclo:'2026.4',alunos:[al('R1','202602000001','2026.4','Pendente'),al('R2','202602000002','2026.4','Pendente'),
  al('R3','202602000003','2026.4','Renovado'),al('R5','202602000005','2026.4','Pendente'),al('R6','202602000006','2026.4','Em negociação'),al('R7','202602000007','2026.4','Pendente')]});
post({acao:'renovacao.importar_alunos',token:tM,ciclo:'2027.1',alunos:[al('S1','202701000001','2027.1','Pendente')]});
post({acao:'renovacao.salvar_config',token:tM,chave:'ciclo_cfg',valor:JSON.stringify({'2027.1':{prazo:'26/02/2027'},'2026.4':{prazo:'22/01/2027'}})});
const fila=()=>g._ss.getSheetByName('regua_fila').d.slice(1);
let r;
t('régua vem semeada com os disparos dos especialistas', ()=>{ r=post({acao:'regua.disparos',token:tF}); assert(r.ok); assert(r.disparos.length>=25); assert(r.disparos.some(d=>d.id==='R8'&&d.data==='prazo:2027.1:-7')); });
t('quem não tem o sistema não acessa', ()=>{ assert.equal(post({acao:'regua.fila',token:tY}).permissao,false); });
t('desligada: nada é gerado', ()=>{ g.__reguaHoje='2027-01-04'; r=post({acao:'regua.fila',token:tF}); assert(r.ok); assert.equal(r.ligada,false); assert.equal(fila().length,0); });
t('atendente não liga a régua; admin liga', ()=>{ assert.equal(post({acao:'regua.config_salvar',token:tF,config:{ligada:true}}).permissao,false);
  assert(post({acao:'regua.config_salvar',token:tM,config:{ligada:true,whatsapp:'(24) 3333-0000',horario:'seg a sex, 9h às 19h'}}).ok); });
t('04/01: disparo 2 só para pendentes do 2026.4, sem cancelado nem renovado, WhatsApp + e-mail', ()=>{
  g.PropertiesService.getScriptProperties().deleteProperty('regua_gerado');
  r=post({acao:'regua.fila',token:tF}); assert(r.ok,JSON.stringify(r));
  const w=fila().filter(l=>l[4]==='wpp').map(l=>l[6]).sort(); assert.deepEqual(w,['202602000001','202602000005','202602000006','202602000007']);
  const e=fila().filter(l=>l[4]==='email'); assert.equal(e.length,4); assert(e.every(l=>l[14]==='aguardando')); });
t('telefone sai no formato do WhatsApp e a mensagem já vem com o primeiro nome', ()=>{ const m=r.fila[0]; assert(/^5524988887/.test(m.telefone)); assert(/^Feliz 2027, Aluno!/.test(m.texto)); assert(m.texto.indexOf('{atendente}')>=0); });
t('divisão igual entre quem abriu a fila no dia (2 e 2)', ()=>{ const rA=post({acao:'regua.fila',token:tA}); r=post({acao:'regua.fila',token:tF}); assert.equal(rA.fila.length+r.fila.length,4); assert.equal(r.fila.length,2); assert.equal(post({acao:'regua.fila',token:tA}).fila.length,2); });
t('abrir trava a mensagem para outra pessoa', ()=>{ const id=r.fila[0].id; assert(post({acao:'regua.abrir',token:tF,id}).ok); const x=post({acao:'regua.abrir',token:tA,id}); assert.equal(x.ok,false); assert(/Felipe/.test(x.erro)); });
t('enviado: sai da fila, vai para aguardando resposta e conta na Renovação (Envios)', ()=>{ const id=r.fila[0].id; assert(post({acao:'regua.marcar',token:tF,id,resultado:'enviado'}).ok);
  const env=g._ss.getSheetByName('Envios').d.slice(1); assert(env.some(l=>/Régua 2/.test(l[8]||'')&&l[6]==='Felipe'));
  const n=post({acao:'regua.fila',token:tF}); assert.equal(n.fila.length,1); assert.equal(n.aguardando.length,1); assert.equal(n.enviadasHoje,1); });
t('Felipe manda a segunda; o restante se reparte; Alice marca número inválido e Felipe envia a última', ()=>{ const f=post({acao:'regua.fila',token:tF}).fila[0]; post({acao:'regua.marcar',token:tF,id:f.id,resultado:'enviado'});
  const a=post({acao:'regua.fila',token:tA}).fila; assert.equal(a.length,1); post({acao:'regua.marcar',token:tA,id:a[0].id,resultado:'invalido'});
  const fF=post({acao:'regua.fila',token:tF}).fila, fA=post({acao:'regua.fila',token:tA}).fila; assert.equal(fF.length+fA.length,1); const dono=fF.length?tF:tA; post({acao:'regua.marcar',token:dono,id:(fF[0]||fA[0]).id,resultado:'enviado'}); g.__ultimoDono=fF.length?'F':'A';
  assert.equal(fila().filter(l=>l[4]==='wpp'&&l[14]==='enviado').length,3); assert.equal(post({acao:'regua.fila',token:tA}).fila.length,0); });
t('um aluno respondeu: Felipe marca e ele não recebe follow-up', ()=>{ const ag=post({acao:'regua.fila',token:tF}).aguardando; assert(ag.length>=2); assert(post({acao:'regua.respondeu',token:tF,id:ag[0].id}).ok); g.__respondeu=ag[0].matricula; });
t('e-mail pelo Google: sai às 9h com resposta para o e-mail da Estácio', ()=>{ post({acao:'regua.config_salvar',token:tM,config:{modo_email:'google'}}); g._emails=0; g.reguaEmails();
  assert.equal(g._emails,4); assert.equal(g._ultimoEmail.replyTo,'marques.marcela@estacio.br'); assert(/Olá, Aluno,/.test(g._ultimoEmail.htmlBody)); assert(/3333-0000/.test(g._ultimoEmail.htmlBody));
  assert(fila().filter(l=>l[4]==='email').every(l=>l[14]==='enviado')); });
t('05/01: disparo 3 é só e-mail para os ativos da base Par (sem cancelado, sem quem não tem e-mail)', ()=>{ g.__reguaHoje='2027-01-05';
  post({acao:'regua.config_salvar',token:tM,config:{modo_email:'desligado'}});
  post({acao:'regua.fila',token:tF}); const e=fila().filter(l=>l[1]==='2027-01-05'); assert(e.every(l=>l[4]==='email')); assert.deepEqual(e.map(l=>l[6]).sort(),['202602000001','202602000003','202602000005','202602000006','202602000007']); });
t('06/01: follow-up de quem não respondeu e segue pendente; R4 para a 2027.1; quem respondeu fica de fora', ()=>{ g.__reguaHoje='2027-01-06';
  r=post({acao:'regua.fila',token:tF}); const hoje=fila().filter(l=>l[1]==='2027-01-06'&&l[4]==='wpp');
  const fu=hoje.filter(l=>l[3]==='followup').map(l=>l[6]); assert.equal(fu.length,2); assert(fu.indexOf(g.__respondeu)<0);
  assert(hoje.some(l=>l[2]==='R4'&&l[6]==='202701000001'));
  const f=r.fila.concat(post({acao:'regua.fila',token:tA}).fila).filter(x=>x.tipo==='followup')[0]; assert(/consegue me dar um retorno/.test(f.texto)); });
t('follow-up fica com quem mandou a primeira mensagem', ()=>{ const l=fila().filter(l=>l[1]==='2027-01-06'&&l[3]==='followup')[0]; const orig=fila().filter(x=>x[0]===l[21])[0]; const em={Felipe:'felipe@estacio.br',Alice:'alice@estacio.br'}[orig[17]]; assert.equal(l[13],em); });
t('mensagens do dia anterior que ninguém mandou expiram', ()=>{ g.__reguaHoje='2027-01-07'; g.PropertiesService.getScriptProperties().deleteProperty('regua_gerado'); post({acao:'regua.fila',token:tF});
  assert(fila().filter(l=>l[1]==='2027-01-06').every(l=>['enviado','respondeu','expirado','invalido'].indexOf(l[14])>=0)); });
t('R8 segue o prazo da 2027.1 na Renovação (26/02 menos 7 dias = 19/02)', ()=>{ const p=post({acao:'regua.previa',token:tM,id:'R8'}); assert(p.ok,JSON.stringify(p)); assert.equal(p.data,'2027-02-19'); assert.equal(p.publico,1); assert(/26\/02/.test(p.exemplo.wpp)); });
t('prévia mostra público e quem está sem telefone', ()=>{ const p=post({acao:'regua.previa',token:tM,id:'3'}); assert.equal(p.publico,6); assert.equal(p.semEmail,1); assert.equal(p.semTelefone,1); });
t('Provas: disparo 10 vai só para quem falta agendar a AV e conta no sistema Provas', ()=>{ g.__reguaHoje='2027-02-01'; post({acao:'regua.fila',token:tA}); const it=post({acao:'regua.fila',token:tF}).fila.concat(post({acao:'regua.fila',token:tA}).fila).filter(x=>x.disparo==='10');
  assert.deepEqual(it.map(x=>x.matricula),['202602000001']); const quem=it[0].atendente==='felipe@estacio.br'?tF:tA; post({acao:'regua.marcar',token:quem,id:it[0].id,resultado:'enviado'});
  const ac=g._ss.getSheetByName('acomp_provas').d.slice(1); assert(ac.some(l=>l[1]==='202602000001'&&/Régua 10/.test(l[7]))); });
t('Power Automate: e-mails vão para a planilha da fila e a sincronização marca enviado', ()=>{ g.__reguaHoje='2027-02-08'; post({acao:'regua.config_salvar',token:tM,config:{modo_email:'powerautomate'}}); g.reguaEmails();
  const pa=g._ss.getSheetByName('fila').d; assert.equal(pa.length-1,5,JSON.stringify(fila().filter(l=>l[1]==='2027-02-08'))); assert(pa.slice(1).every(l=>l[5]==='pendente'));
  pa[1][5]='enviado'; g.reguaTarde(); const linha=fila().filter(l=>l[0]===pa[1][0])[0]; assert.equal(linha[14],'enviado'); });
t('painel da gestão: totais do dia, por atendente e próximos disparos', ()=>{ const p=post({acao:'regua.painel',token:tM,data:'2027-01-04'}); assert(p.ok); assert.equal(p.totais.wpp.enviado+p.totais.wpp.respondeu,3); assert(p.porAtendente.Felipe);
  assert.equal(post({acao:'regua.painel',token:tF}).permissao,false); });
t('editar disparo: coordenação muda o texto e a régua usa o novo', ()=>{ const d=post({acao:'regua.disparos',token:tM}).disparos.filter(x=>x.id==='R5')[0];
  assert(post({acao:'regua.disparo_salvar',token:tM,disparo:Object.assign({},d,{texto_wpp:'{nome}, teste novo.'})}).ok); g.__reguaHoje='2027-01-13'; const p=post({acao:'regua.previa',token:tM,id:'R5'}); assert.equal(p.exemplo.wpp,'Aluno, teste novo.'); });
t('fim de semana não gera fila', ()=>{ g.__reguaHoje='2027-01-16'; const n=fila().length; post({acao:'regua.fila',token:tF}); assert.equal(fila().length,n); });
t('relatório: resumo do dia', ()=>{ const s=g.reguaResumoDia_('2027-01-04'); assert.equal(s.wppEnviados,3); assert.equal(s.emails,4); });

// ── robô de envio ──
let chave;
t('robô sem chave não recebe nada', ()=>{ const x=post({acao:'regua.robo_proximo',chave:'errada'}); assert.equal(x.ok,false); });
t('só o admin gera a chave do robô', ()=>{ assert.equal(post({acao:'regua.robo_chave',token:tF}).permissao,false); const x=post({acao:'regua.robo_chave',token:tM}); assert(x.ok&&x.chave.length>30); chave=x.chave; });
t('modo manual: robô espera', ()=>{ const x=post({acao:'regua.robo_proximo',chave}); assert(x.ok); assert(/manual/.test(x.pausa)); });
t('robô ligado: a fila do dia vai para o robô e a equipe fica sem fila', ()=>{ post({acao:'regua.config_salvar',token:tM,config:{modo_wpp:'robo',robo_limite:12,ligada:true}});
  g.__reguaHoje='2027-01-11'; g.__reguaHora=10; const f=post({acao:'regua.fila',token:tF}); assert.equal(f.robo,true); assert.equal(f.fila.length,0);
  assert(fila().filter(l=>l[1]==='2027-01-11'&&l[4]==='wpp').every(l=>l[13]==='robo')); });
t('fora do horário o robô não envia', ()=>{ g.__reguaHora=20; const x=post({acao:'regua.robo_proximo',chave}); assert(/horário/.test(x.pausa)); g.__reguaHora=10; });
let it;
t('próxima mensagem: texto sem {atendente}, com nome e telefone, e intervalo cauteloso', ()=>{ const x=post({acao:'regua.robo_proximo',chave}); assert(x.ok&&x.item,JSON.stringify(x)); it=x.item;
  assert(/^5524/.test(it.telefone)); assert(it.texto.indexOf('{')<0); assert.deepEqual(x.intervalo,[60,120]); });
t('enviado: conta na Renovação como Robô de envio', ()=>{ assert(post({acao:'regua.robo_resultado',chave,id:it.id,resultado:'enviado'}).ok);
  const env=g._ss.getSheetByName('Envios').d.slice(1); assert(env.some(l=>/Régua 4/.test(l[8]||'')&&l[6]==='Robô de envio')); });
t('mesma mensagem não sai duas vezes', ()=>{ assert.equal(post({acao:'regua.robo_resultado',chave,id:it.id,resultado:'enviado'}).repetido,true); });
t('número inválido e mensagem sem confirmação viram erro, sem reenviar', ()=>{ const a=post({acao:'regua.robo_proximo',chave}).item; post({acao:'regua.robo_resultado',chave,id:a.id,resultado:'invalido'});
  const b=post({acao:'regua.robo_proximo',chave}).item; const l=fila().filter(x=>x[0]===b.id)[0]; l[16]=String(Date.now()-20*60000);
  const c=post({acao:'regua.robo_proximo',chave}); assert.equal(fila().filter(x=>x[0]===b.id)[0][14],'erro'); assert(c.item&&c.item.id!==b.id); post({acao:'regua.robo_resultado',chave,id:c.item.id,resultado:'enviado'}); });
t('painel mostra o status do robô', ()=>{ const p=post({acao:'regua.painel',token:tM}); assert.equal(p.robo.modo,'robo'); assert(p.robo.batida&&p.robo.enviados>=2); });
t('follow-up pelo robô: se o aluno já respondeu, não envia e marca a original como respondida', ()=>{
  g.__reguaHoje='2027-01-13'; g.PropertiesService.getScriptProperties().deleteProperty('regua_gerado');
  let x, achou=null; for(let i=0;i<10;i++){ x=post({acao:'regua.robo_proximo',chave}); if(!x.item) break; if(x.item.followup){ achou=x.item; break; } post({acao:'regua.robo_resultado',chave,id:x.item.id,resultado:'enviado'}); }
  assert(achou, 'sem follow-up: '+JSON.stringify(x)); assert(/retorno/.test(achou.texto));
  post({acao:'regua.robo_resultado',chave,id:achou.id,resultado:'respondeu'});
  const l=fila().filter(y=>y[0]===achou.id)[0]; assert.equal(l[14],'cancelado'); assert.equal(fila().filter(y=>y[0]===l[21])[0][14],'respondeu'); });
t('limite do dia para o robô', ()=>{ post({acao:'regua.config_salvar',token:tM,config:{robo_limite:10}}); g.__reguaHoje='2027-01-13'; const pend=fila().filter(l=>l[1]==='2027-01-13'&&l[4]==='wpp'&&l[14]==='pendente').length;
  let x; for(let i=0;i<30;i++){ x=post({acao:'regua.robo_proximo',chave}); if(!x.item) break; post({acao:'regua.robo_resultado',chave,id:x.item.id,resultado:'enviado'}); }
  assert(x.pausa, JSON.stringify(x)); });
t('voltando ao manual, o que sobrou vai para a equipe', ()=>{ post({acao:'regua.config_salvar',token:tM,config:{modo_wpp:'manual'}}); g.__reguaHoje='2027-01-20';
  g.PropertiesService.getScriptProperties().deleteProperty('regua_gerado'); const f=post({acao:'regua.fila',token:tF}); assert.equal(f.robo,false); });
console.log(ok+' testes da régua passaram');
