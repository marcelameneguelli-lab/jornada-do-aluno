// Boas-vindas da Renovação: chave bv_<ciclo> repetida na aba Configuracoes não pode esconder marcações
const { criar } = require('./mock_gas'); const assert=require('assert'); const fs=require('fs');
const D='/home/claude/jornada/gas/';
const g = criar(fs.readdirSync(D).filter(f=>f.endsWith('.gs')).sort().map(f=>D+f));
const post=o=>JSON.parse(g.doPost({postData:{contents:JSON.stringify(o)}}).t);
let ok=0; const t=(n,f)=>{ try{ f(); ok++; console.log('ok  '+n);}catch(e){ console.log('FALHOU '+n+': '+e.stack.split('\n').slice(0,2).join(' ')); process.exitCode=1; } };
g.configurar(); const sh=g._ss.getSheetByName('usuarios');
sh.appendRow(['Marcela','marques.marcela@estacio.br','admin','todos','sim']); sh.appendRow(['Felipe','felipe@estacio.br','atendente','renovacao','sim']); g.gerarSenhas();
const login=(email,l,nova)=>{ const p=sh.d[l-1][6]; const e=post({acao:'nucleo.entrar',email,senha:p}); return post({acao:'nucleo.trocar_senha',token:e.token,atual:p,nova}).token; };
const tM=login('marques.marcela@estacio.br',2,'Senha2026a'), tF=login('felipe@estacio.br',3,'Senha2026b');
g.renovacao_configurarPlanilha();
const cfgSh=g._ss.getSheetByName('Configuracoes');
// situação encontrada na planilha oficial: a mesma chave em várias linhas
cfgSh.appendRow(['bv_2026.4','["A","B"]']); cfgSh.appendRow(['bv_2026.4','["C"]']); cfgSh.appendRow(['bv_2026.4','["D"]']);
const lista=()=>JSON.parse(post({acao:'renovacao.config',token:tF})['bv_2026.4']||'[]').sort();
t('leitura soma todas as linhas repetidas', ()=>{ assert.deepEqual(lista(),['A','B','C','D']); });
t('marcar boas-vindas junta tudo numa linha só e não perde ninguém', ()=>{
  const r=post({acao:'renovacao.bv_marcar',token:tF,ciclo:'2026.4',ids:['E']}); assert(r.ok,JSON.stringify(r));
  assert.deepEqual(r.lista.sort(),['A','B','C','D','E']); assert.deepEqual(lista(),['A','B','C','D','E']);
  assert.equal(cfgSh.d.filter(l=>String(l[0]).trim()==='bv_2026.4').length,1); });
t('nova marcação de outro atendente continua aparecendo para todos', ()=>{
  post({acao:'renovacao.bv_marcar',token:tM,ciclo:'2026.4',ids:['F']}); assert.deepEqual(lista(),['A','B','C','D','E','F']); });
t('salvar_config de lista antiga não apaga marcações do servidor', ()=>{
  cfgSh.appendRow(['bv_2026.4','["G"]']);
  assert(post({acao:'renovacao.salvar_config',token:tF,chave:'bv_2026.4',valor:'["A"]'}).ok);
  assert.deepEqual(lista(),['A','B','C','D','E','F','G']); assert.equal(cfgSh.d.filter(l=>String(l[0]).trim()==='bv_2026.4').length,1); });
t('outras configurações seguem valendo o último valor salvo', ()=>{
  assert(post({acao:'renovacao.salvar_config',token:tM,chave:'periodo_atual',valor:'2026.4'}).ok);
  assert(post({acao:'renovacao.salvar_config',token:tM,chave:'periodo_atual',valor:'2027.1'}).ok);
  assert.equal(String(post({acao:'renovacao.config',token:tF}).periodo_atual),'2027.1'); });
console.log(ok+' testes das boas-vindas passaram');
