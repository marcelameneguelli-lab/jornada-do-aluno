# Gera gas/11_Renovacao.gs a partir do backend RenovaVR v6.6, sem mudar regras de negócio.
import re, os
AQUI=os.path.dirname(os.path.abspath(__file__)); RAIZ=os.path.dirname(AQUI)
src=open(os.path.join(RAIZ,'_referencia/renovavr/estacio_gas_backend_v6.6.gs'),encoding='utf8').read()
def troca(s,a,b,n=1):
    assert s.count(a)==n,(a[:80],s.count(a)); return s.replace(a,b)
s=src
# 1. planilha: a cópia/oficial configurada no projeto único
s=troca(s,"""function getSpreadsheet() {
  const id = SPREADSHEET_ID || PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (!id) throw new Error('SPREADSHEET_ID não configurado. Execute configurarPlanilha() primeiro.');
  return SpreadsheetApp.openById(id);
}""","""function getSpreadsheet() { return planilhaDo_('renovacao'); }""")
s=troca(s,"""  let ss;
  if (SPREADSHEET_ID) ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  else if (PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID')) ss = getSpreadsheet();
  else {
    ss = SpreadsheetApp.create('Estácio — Renovação de Matrícula');
    PropertiesService.getScriptProperties().setProperty('SPREADSHEET_ID', ss.getId());
  }""","""  const ss = getSpreadsheet();""")
# 2. configurações do script isoladas com prefixo
n=s.count('PropertiesService.getScriptProperties()')
s=s.replace('PropertiesService.getScriptProperties()','propsRenovacao_()')
# 3. sessão: vem do login único (o roteador já autenticou)
s=troca(s,"    sess = validarSessao(d.token);","    sess = d.__sess || null;")
# 4. gatilho do relatório com nome próprio
s=s.replace("t.getHandlerFunction() === 'relatoriosDiarios'","t.getHandlerFunction() === 'renovacao_relatoriosDiarios'").replace("ScriptApp.newTrigger('relatoriosDiarios')","ScriptApp.newTrigger('renovacao_relatoriosDiarios')")
assert "'relatoriosDiarios'" not in s
# lista de ações do roteador original
m=re.search(r'const mapa = \{(.*?)\n  \};',s,re.S); acoes=re.findall(r'^\s*([a-z_]+)\s*:',m.group(1),re.M)
ind='\n'.join(('    '+l if l.strip() else l) for l in s.split('\n'))
DO_NUCLEO=['login','logout','sessao','trocar_senha','usuarios_listar','usuario_salvar','usuario_resetar_senha','usuario_remover']
out=f'''/**
 * SISTEMA RENOVAÇÃO
 * Backend do RenovaVR v6.6 (estacio_gas_backend_v6.6.gs) sem mudanças de regra.
 * Mudanças em relação ao original:
 *  - planilha: PLANILHAS.renovacao (00_Config.gs);
 *  - login e usuários: os do núcleo (02_Acesso.gs). Os perfis são os mesmos
 *    (admin, coordenador, atendente, apoio), conferidos pelo próprio código original;
 *  - propriedades do script com prefixo "renovacao_" (SMTP, SMS, controles internos);
 *  - gatilho do relatório: renovacao_relatoriosDiarios.
 * Arquivo gerado por ferramentas/gerar_renovacao_gas.py. Não editar à mão.
 */

/** Propriedades do script só deste sistema (prefixo renovacao_). */
function propsRenovacao_() {{
  const p = PropertiesService.getScriptProperties(), pre = 'renovacao_';
  return {{
    getProperty: k => p.getProperty(pre + k),
    setProperty: (k, v) => {{ p.setProperty(pre + k, v); return this; }},
    deleteProperty: k => p.deleteProperty(pre + k),
    getProperties: () => {{ const o = {{}}, t = p.getProperties(); Object.keys(t).forEach(k => {{ if (k.indexOf(pre) === 0) o[k.slice(pre.length)] = t[k]; }}); return o; }},
    deleteAllProperties: () => Object.keys(p.getProperties()).forEach(k => {{ if (k.indexOf(pre) === 0) p.deleteProperty(k); }}),
  }};
}}

function Renovacao_() {{
  if (Renovacao_.ns) return Renovacao_.ns;
  Renovacao_.ns = (function () {{
{ind}

    return {{ processarAcao, relatoriosDiarios, ativarRelatorioDiario, testarRelatorioDiario, configurarPlanilha, repararAcionamentos }};
  }})();
  return Renovacao_.ns;
}}

const ACOES_RENOVACAO = {acoes!r};
const ACOES_RENOVACAO_NO_NUCLEO = {DO_NUCLEO!r};

function Modulo_renovacao() {{
  const acoes = {{}};
  ACOES_RENOVACAO.forEach(nome => {{
    acoes[nome] = (d, eu) => {{
      if (ACOES_RENOVACAO_NO_NUCLEO.indexOf(nome) >= 0) {{
        return {{ ok: false, erro: 'Login, senha e usuários agora ficam na Jornada do Aluno (menu Usuários e perfis).' }};
      }}
      // importação pela Central de Bases: quem tem "bases" importa como coordenador
      const perfil = (ACOES_BASES_RENOVACAO.indexOf(nome) >= 0 && podeBases_(eu) && eu.perfil !== 'admin') ? 'coordenador' : eu.perfil;
      d.__sess = {{ email: eu.email, nome: eu.nome, perfil: perfil, token: '', exp: 0 }};
      return Renovacao_().processarAcao(nome, d);
    }};
  }});
  return {{ acoes: acoes, gestao: [], admin: [] }}; // as regras de perfil são as do código original
}}

/* Rodar pelo editor do Apps Script */
function renovacao_configurarPlanilha() {{ Renovacao_().configurarPlanilha(); }}
function renovacao_relatoriosDiarios() {{ Renovacao_().relatoriosDiarios(); }}
function renovacao_ativarRelatorioDiario() {{ Renovacao_().ativarRelatorioDiario(); }}
function renovacao_testarRelatorioDiario() {{ Renovacao_().testarRelatorioDiario(); }}
function renovacao_repararAcionamentos() {{ Renovacao_().repararAcionamentos(); }}
'''
# Nomes da equipe = usuários da Jornada (decisão de 21/11/2026): o acionamento grava o nome do login e
# a lista de atendentes (distribuição, metas, ranking) vem dos usuários com a Renovação liberada.
_v = "salvar_acionamento:    () => salvarAcionamento(d.acionamento),"
assert out.count(_v) == 1, 'salvar_acionamento'
out = out.replace(_v, "salvar_acionamento:    () => salvarAcionamento(Object.assign({}, d.acionamento, sess && sess.nome ? { colab: sess.nome } : {})),")
_v = """    function carregarAtendentes() {
      return { ok: true, atendentes: lerUsuarios().map(usuarioPublico) };
    }"""
assert out.count(_v) == 1, 'carregarAtendentes'
out = out.replace(_v, """    function carregarAtendentes() {
      // equipe e meta continuam vindo da aba Atendentes da Renovação (pelo e-mail ou pelo nome)
      const antigos = {};
      lerUsuarios().forEach(u => { if (u.email) antigos[u.email] = u; antigos['n:' + normNome(u.nome)] = u; });
      const lista = listaUsuarios_().filter(u => u.ativo && podeSistema_(u, 'renovacao')).map(u => {
        const a = antigos[u.email] || antigos['n:' + normNome(u.nome)] || {};
        return { nome: u.nome, perfil: PERFIS_VALIDOS.includes(u.perfil) ? u.perfil : (u.perfil === 'admin' ? 'admin' : 'atendente'),
                 equipe: a.equipe || '', ativo: u.ativo, contaMeta: a.contaMeta !== false, email: u.email,
                 temSenha: true, trocarSenha: false, ultimoLogin: '' };
      });
      return { ok: true, atendentes: lista };
    }""")
# bloqueios curtos: se um processo demorado segurar o bloqueio, segue em vez de dar "Tempo limite do bloqueio"
out = re.sub(r"(?:const|var) lock = LockService\.getScriptLock\(\);\s*\n(\s*)lock\.waitLock\((\d+)\);", r"var lock = bloqueio_(\2);", out)

# ── Jornada: número do WhatsApp da SSA (numero_wpp), coluna 16 da aba Acionamentos (sempre a última) ──
def _tr(a, b, n=1):
    global out
    assert out.count(a) == n, ('renovacao', a[:60], out.count(a)); out = out.replace(a, b)
_tr("""        const linha = aba.getLastRow() + 1;
        aba.getRange(linha, 1, 1, 15).setNumberFormat('@');
        aba.getRange(linha, 13).setNumberFormat('0');
        aba.getRange(linha, 1, 1, 15).setValues([[""", """        const linha = aba.getLastRow() + 1;
        wppGarantirColuna_(aba, 16);
        const numeroWpp = /whats|wpp|zap/i.test(String(ac.tipo || '')) ? wppIdValido_(ac.numero_wpp) : '';
        aba.getRange(linha, 1, 1, 16).setNumberFormat('@');
        aba.getRange(linha, 13).setNumberFormat('0');
        aba.getRange(linha, 1, 1, 16).setValues([[""")
_tr("""          ac.fuPara || ac.colab || '', ciclo,
        ]]);""", """          ac.fuPara || ac.colab || '', ciclo, numeroWpp,
        ]]);""")
# ── Jornada (30/11/2026): boas-vindas iguais para todos ──
# A aba Configuracoes tinha a chave bv_<ciclo> repetida em várias linhas. getConfig lia a ÚLTIMA linha e
# salvarConfigKey gravava na PRIMEIRA: as marcações de boas-vindas iam para uma linha que ninguém lia e os
# alunos voltavam para a fila. Agora: as linhas repetidas de bv_<ciclo> são somadas na leitura, a gravação
# junta tudo numa linha só (apaga as repetidas) e salvar_config grava com trava, para não nascer repetição.
_tr("""    function getConfig() {
      const aba = getSpreadsheet().getSheetByName('Configuracoes');
      if (!aba) return {};
      const cfg = {};
      aba.getDataRange().getValues().slice(1).forEach(row => { if (row[0]) cfg[row[0]] = row[1]; });
      return cfg;
    }

    function salvarConfigKey(chave, valor) {
      const aba = getSpreadsheet().getSheetByName('Configuracoes');
      const dados = aba.getDataRange().getValues();
      for (let i = 1; i < dados.length; i++) {
        if (dados[i][0] === chave) { aba.getRange(i + 1, 2).setValue(valor); return { ok: true }; }
      }
      aba.appendRow([chave, valor]);
      return { ok: true, acao: 'inserido' };
    }""", """    // lista de boas-vindas de um ciclo (bv_2026.4): várias linhas com a mesma chave são somadas
    const ehListaBv = (k) => /^bv_\\d{4}\\.\\d$/.test(String(k || '').trim());
    function juntarListasBv(a, b) {
      const set = {};
      [a, b].forEach(v => { try { (JSON.parse(v || '[]') || []).forEach(id => { set[String(id)] = 1; }); } catch (e) { /* linha corrompida */ } });
      return JSON.stringify(Object.keys(set));
    }

    function getConfig() {
      const aba = getSpreadsheet().getSheetByName('Configuracoes');
      if (!aba) return {};
      const cfg = {};
      aba.getDataRange().getValues().slice(1).forEach(row => {
        if (!row[0]) return;
        const k = String(row[0]).trim();
        if (ehListaBv(k) && cfg[k] != null) { cfg[k] = juntarListasBv(cfg[k], row[1]); return; }
        cfg[k] = row[1];
      });
      return cfg;
    }

    function salvarConfigKey(chave, valor) {
      const aba = getSpreadsheet().getSheetByName('Configuracoes');
      const dados = aba.getDataRange().getValues();
      const k = String(chave || '').trim();
      const linhas = [];
      for (let i = 1; i < dados.length; i++) if (String(dados[i][0]).trim() === k) linhas.push(i);
      if (!linhas.length) { aba.appendRow([k, valor]); return { ok: true, acao: 'inserido' }; }
      // lista de boas-vindas: nunca perde uma marcação que esteja em qualquer linha repetida
      if (ehListaBv(k)) linhas.forEach(i => { valor = juntarListasBv(valor, dados[i][1]); });
      aba.getRange(linhas[0] + 1, 1, 1, 2).setValues([[k, valor]]);
      for (let j = linhas.length - 1; j >= 1; j--) aba.deleteRow(linhas[j] + 1); // apaga as repetidas, de baixo para cima
      return { ok: true };
    }""")
_tr("""        salvar_config:         () => salvarConfigKey(d.chave, d.valor),""", """        salvar_config:         () => { const lk = LockService.getScriptLock(); if (!lk.tryLock(30000)) return { ok: false, erro: 'Servidor ocupado. Tente de novo.' }; try { return salvarConfigKey(d.chave, d.valor); } finally { lk.releaseLock(); } },""")

# ── Jornada 1.11.0: boas-vindas aos alunos novos (25_BoasVindasNovos.gs) ──
_tr("""        const lastRow = aba.getLastRow();
        if (lastRow > 1) aba.getRange(2, 1, lastRow - 1, Math.max(aba.getLastColumn(), h.length)).clearContent();""", """        const lastRow = aba.getLastRow();
        // alunos novos: compara com a última base importada antes de apagar a aba do ciclo
        const _bvnAntes = (function () { try { return bvnIdsAntesRenovacao_(ss, aba, ciclo, nomeAbaCiclo); } catch (eBv) { return []; } })();
        if (lastRow > 1) aba.getRange(2, 1, lastRow - 1, Math.max(aba.getLastColumn(), h.length)).clearContent();""")
_tr("""        return { ok: true, importados: alunos.length, ciclo, aba: nomeAbaCiclo(ciclo) };""", """        const novosBv = bvnDepoisImportarRenovacao_(_bvnAntes, alunos, ciclo);
        if (novosBv) log('BOAS-VINDAS', novosBv + ' aluno(s) novo(s) no ciclo ' + ciclo + ': follow-up de boas-vindas criado', 'Sistema');
        return { ok: true, importados: alunos.length, ciclo, aba: nomeAbaCiclo(ciclo), novos: novosBv };""")
_tr("""        log('ACIONAMENTO', `${ac.tipo} · aluno ${ac.alunoId} · ciclo ${ciclo || '?'}`, ac.colab);""", """        log('ACIONAMENTO', `${ac.tipo} · aluno ${ac.alunoId} · ciclo ${ciclo || '?'}`, ac.colab);
        try { bvnConcluirAlunoRenovacao_(ac.alunoId, ac.colab); } catch (eBv) { /* não impede o acionamento */ }""")
_tr("""        concluir_followup:     () => concluirFollowUp(d.followupId),""", """        concluir_followup:     () => concluirFollowUp(d.followupId),
        novos_listar:          () => bvnListarRenovacao_(),
        novos_concluir:        () => bvnConcluir_(d.id, sess && sess.nome),""")
_tr("""'bv_marcar', 'enviar_relatorio_diario']""", """'bv_marcar', 'enviar_relatorio_diario', 'novos_listar', 'novos_concluir']""")

# ── Jornada 1.12.0: ciclos arquivados ──
# A aba "Alunos_<ciclo>" vira "Arquivo_Alunos_<ciclo>": some da lista de ciclos e da base carregada,
# nada é apagado, e os acionamentos (aba Acionamentos, com o ciclo de cada um) continuam no histórico do aluno.
_tr("""    function totaisPorCiclo(ss) {""", """    function nomeArquivoCiclo(ciclo) { return 'Arquivo_Alunos_' + ciclo; }
    function ciclosArquivados_() {
      try { const a = JSON.parse(getConfig()['ciclos_arquivados'] || '[]'); return Array.isArray(a) ? a.map(normCiclo).filter(String) : []; } catch (e) { return []; }
    }
    function infoCiclos_() {
      const ss = getSpreadsheet();
      const ativos = totaisPorCiclo(ss);
      const arquivados = ciclosArquivados_().map(c => {
        const sh = ss.getSheetByName(nomeArquivoCiclo(c));
        return { ciclo: c, total: sh ? Math.max(0, sh.getLastRow() - 1) : 0 };
      });
      return { ok: true, ativos, arquivados };
    }
    function arquivarCiclo(ciclo, quem) {
      ciclo = normCiclo(ciclo || '');
      if (!/^\\d{4}\\.\\d$/.test(ciclo)) return { ok: false, erro: 'Ciclo inválido: "' + ciclo + '"' };
      const lock = LockService.getScriptLock();
      if (!lock.tryLock(30000)) return { ok: false, erro: 'Outra gravação em andamento. Tente de novo em instantes.' };
      try {
        const ss = getSpreadsheet();
        const aba = ss.getSheetByName(nomeAbaCiclo(ciclo));
        if (aba) {
          if (ss.getSheetByName(nomeArquivoCiclo(ciclo))) return { ok: false, erro: 'Já existe um arquivo do ciclo ' + ciclo + ' na planilha. Confira as abas antes de arquivar de novo.' };
          aba.setName(nomeArquivoCiclo(ciclo));
        }
        const lista = ciclosArquivados_();
        if (lista.indexOf(ciclo) < 0) lista.push(ciclo);
        lista.sort();
        salvarConfigKey('ciclos_arquivados', JSON.stringify(lista));
        log('CICLO ARQUIVADO', 'Ciclo ' + ciclo + ' arquivado (aba ' + nomeArquivoCiclo(ciclo) + ')', quem || '');
        return infoCiclos_();
      } finally { lock.releaseLock(); }
    }
    function reativarCiclo(ciclo, quem) {
      ciclo = normCiclo(ciclo || '');
      const lock = LockService.getScriptLock();
      if (!lock.tryLock(30000)) return { ok: false, erro: 'Outra gravação em andamento. Tente de novo em instantes.' };
      try {
        const ss = getSpreadsheet();
        const arq = ss.getSheetByName(nomeArquivoCiclo(ciclo));
        if (arq) {
          if (ss.getSheetByName(nomeAbaCiclo(ciclo))) return { ok: false, erro: 'O ciclo ' + ciclo + ' já tem uma base ativa. Confira as abas da planilha.' };
          arq.setName(nomeAbaCiclo(ciclo));
        }
        salvarConfigKey('ciclos_arquivados', JSON.stringify(ciclosArquivados_().filter(c => c !== ciclo)));
        log('CICLO REATIVADO', 'Ciclo ' + ciclo + ' reativado', quem || '');
        return infoCiclos_();
      } finally { lock.releaseLock(); }
    }

    function totaisPorCiclo(ss) {""")
_tr("""        concluir_followup:     () => concluirFollowUp(d.followupId),""", """        concluir_followup:     () => concluirFollowUp(d.followupId),
        ciclos_info:           () => infoCiclos_(),
        arquivar_ciclo:        () => arquivarCiclo(d.ciclo, sess && sess.nome),
        reativar_ciclo:        () => reativarCiclo(d.ciclo, sess && sess.nome),""")
_tr("""      if (!/^\\d{4}\\.\\d$/.test(ciclo)) return { ok: false, erro: 'Ciclo inválido ou ausente: "' + ciclo + '"' };

      // Duas bases enviadas juntas""", """      if (!/^\\d{4}\\.\\d$/.test(ciclo)) return { ok: false, erro: 'Ciclo inválido ou ausente: "' + ciclo + '"' };
      if (ciclosArquivados_().indexOf(ciclo) >= 0) return { ok: false, erro: 'O ciclo ' + ciclo + ' está arquivado. Reative em Configurações da Renovação antes de importar.' };

      // Duas bases enviadas juntas""")
_tr("""      'remover_config', 'remover_duplicatas', 'salvar_smtp', 'testar_email', 'enviar_relatorio_diario'];""", """      'remover_config', 'remover_duplicatas', 'salvar_smtp', 'testar_email', 'enviar_relatorio_diario', 'arquivar_ciclo', 'reativar_ciclo'];""")
_tr("""'novos_listar', 'novos_concluir']""", """'novos_listar', 'novos_concluir', 'ciclos_info', 'arquivar_ciclo', 'reativar_ciclo']""")
open(os.path.join(RAIZ,'gas/11_Renovacao.gs'),'w',encoding='utf8').write(out)
print('ok', n,'usos de propriedades isolados;', len(acoes),'ações')
