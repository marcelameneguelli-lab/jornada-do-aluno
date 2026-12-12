/* Jornada do Aluno · tela base: login, menu por perfil, navegação e usuários */
(function () {
  const $ = (s, el) => (el || document).querySelector(s);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const NOMES_PERFIL = { admin: 'Administrador', coordenador: 'Coordenador', atendente: 'Atendente', apoio: 'Apoio' };

  /* ── avisos ── */
  function aviso(msg, tipo) {
    const el = document.createElement('div');
    el.className = 'aviso ' + (tipo || '');
    el.textContent = msg;
    $('#avisos').appendChild(el);
    setTimeout(() => el.classList.add('sai'), 3800);
    setTimeout(() => el.remove(), 4300);
  }

  function eu() { const s = Api.Sessao.ler(); return s && s.me; }

  /** Põe o cursor no campo só se a pessoa ainda não começou a digitar em outro. */
  function focar(sel) {
    setTimeout(() => { const a = document.activeElement; if (!a || a === document.body) $(sel).focus(); }, 50);
  }

  /* ── login ── */
  function mostrarLogin(msg) {
    document.body.dataset.tela = 'login';
    $('#login-erro').textContent = msg || '';
    $('#form-login').hidden = false;
    $('#form-troca').hidden = true;
    focar('#login-email');
  }

  async function entrar(ev) {
    ev.preventDefault();
    const btn = $('#btn-entrar');
    btn.disabled = true; btn.textContent = 'Entrando...';
    $('#login-erro').textContent = '';
    try {
      const r = await Api.chamar('nucleo.entrar', { email: $('#login-email').value, senha: $('#login-senha').value });
      if (!r.ok) {
        let m = Api.mensagemAcesso(r.erro);
        if (r.erro === 'credenciais' && r.restam != null && r.restam <= 2) m += ' Restam ' + r.restam + ' tentativa(s).';
        $('#login-erro').textContent = m;
        return;
      }
      Api.Sessao.gravar({ token: r.token, exp: r.exp, me: r.me });
      $('#login-senha').value = '';
      if (r.trocar) pedirTrocaSenha(true); else iniciar();
    } catch (e) {
      $('#login-erro').textContent = e.message;
    } finally { btn.disabled = false; btn.textContent = 'Entrar'; }
  }

  function pedirTrocaSenha(primeiroAcesso) {
    document.body.dataset.tela = 'login';
    $('#form-login').hidden = true;
    $('#form-troca').hidden = false;
    $('#troca-titulo').textContent = primeiroAcesso ? 'Crie a sua senha' : 'Trocar senha';
    $('#troca-erro').textContent = '';
    focar('#troca-atual');
  }

  async function trocarSenha(ev) {
    ev.preventDefault();
    const nova = $('#troca-nova').value, conf = $('#troca-conf').value;
    if (nova !== conf) { $('#troca-erro').textContent = 'A confirmação não confere com a nova senha.'; return; }
    try {
      const r = await Api.chamar('nucleo.trocar_senha', { atual: $('#troca-atual').value, nova: nova });
      if (!r.ok) { $('#troca-erro').textContent = r.detalhe || Api.mensagemAcesso(r.erro); return; }
      const s = Api.Sessao.ler() || {};
      Api.Sessao.gravar(Object.assign(s, { token: r.token, exp: r.exp }));
      ['#troca-atual', '#troca-nova', '#troca-conf'].forEach(id => { $(id).value = ''; });
      aviso('Senha criada com sucesso.', 'ok');
      iniciar();
    } catch (e) { if (!e.auth) $('#troca-erro').textContent = e.message; }
  }

  function sair() {
    Api.Sessao.limpar();
    location.hash = '';
    mostrarLogin('Você saiu do sistema.');
  }

  /* ── menu e navegação ── */
  function sistemasLiberados() {
    const me = eu();
    if (!me) return [];
    return JORNADA.sistemas.filter(s => me.sistemas.indexOf(s.id) >= 0);
  }

  function montarMenu() {
    const me = eu();
    $('#usuario-nome').textContent = me.nome;
    $('#usuario-perfil').textContent = NOMES_PERFIL[me.perfil] || me.perfil;
    let h = '<a href="#/inicio" data-rota="inicio" title="Início"><span>🏠</span>Início</a><div class="menu-grupo">Sistemas</div>';
    sistemasLiberados().forEach(s => { h += `<a href="#/s/${s.id}" data-rota="s/${s.id}" title="${esc(s.nome)}"><span>${s.icone}</span>${esc(s.nome)}</a>`; });
    h += '<div class="menu-grupo">Ferramentas da equipe</div>';
    JORNADA.ferramentas.forEach(f => { h += `<a href="#/f/${f.id}" data-rota="f/${f.id}" title="${esc(f.nome)}"><span>${f.icone}</span>${esc(f.nome)}</a>`; });
    if (me.gestao || me.admin || me.bases) {
      h += '<div class="menu-grupo">Administração</div>';
      if (me.gestao || me.bases) h += '<a href="#/bases" data-rota="bases" title="Central de Bases"><span>🗂️</span>Central de Bases</a>';
      if (me.gestao) h += '<a href="#/whatsapp" data-rota="whatsapp" title="Números de WhatsApp da SSA"><span>📱</span>Números de WhatsApp</a>';
      if (me.admin) h += '<a href="#/config" data-rota="config" title="Configurações dos sistemas"><span>⚙️</span>Configurações</a>';
      if (me.admin) h += '<a href="#/relatorio" data-rota="relatorio" title="Relatório diário"><span>📨</span>Relatório diário</a>';
      if (me.admin) h += '<a href="#/usuarios" data-rota="usuarios" title="Usuários e perfis"><span>👥</span>Usuários e perfis</a>';
    }
    $('#menu').innerHTML = h;
  }

  function rota() {
    const r = (location.hash || '#/inicio').replace(/^#\/?/, '') || 'inicio';
    document.querySelectorAll('#menu a').forEach(a => a.classList.toggle('ativo', a.dataset.rota === r.split('?')[0].split('/')[0] || a.dataset.rota === r.split('?')[0]));
    document.body.classList.remove('menu-aberto');
    const area = $('#conteudo');
    document.body.classList.remove('com-sistema');
    const me = eu();
    if (r === 'inicio') return telaInicio(area);
    if (r === 'usuarios' && me.admin) return telaUsuarios(area);
    if (r === 'bases' && (me.gestao || me.bases)) return telaBases(area);
    if (r === 'config' && me.admin) return telaConfig(area);
    if (r === 'whatsapp' && me.gestao) return telaWhatsapp(area);
    const mc = r.match(/^(bases|config)\/([a-z]+)(?:\?(.*))?/);
    if (mc && (mc[1] === 'bases' ? (me.gestao || me.bases) : me.admin)) return abrirCentral(area, mc[1], mc[2], mc[3] || '');
    const mf = r.match(/^f\/([a-z]+)/);
    if (mf) {
      const ferr = JORNADA.ferramentas.filter(f => f.id === mf[1])[0];
      if (ferr) return abrirFerramenta(area, ferr);
    }
    const m = r.match(/^s\/([a-z]+)(?:\?(.*))?/);
    if (m) {
      const sis = sistemasLiberados().filter(s => s.id === m[1])[0];
      if (sis) return abrirSistema(area, sis, m[2] || '');
    }
    if (r === 'relatorio' && me.admin) return telaRelatorio(area);
    location.hash = '#/inicio';
  }

  function telaInicio(area) {
    const me = eu();
    const cards = sistemasLiberados().map(s => `
      <a class="card-sistema" href="#/s/${s.id}">
        <div class="cs-icone">${s.icone}</div>
        <div class="cs-nome">${esc(s.nome)}</div>
        <div class="cs-desc">${esc(s.descricao)}</div>
      </a>`).join('');
    area.innerHTML = `
      <div class="cabecalho-tela"><h1>Olá, ${esc(me.nome.split(' ')[0])}</h1><p>Escolha o sistema em que vai trabalhar.</p></div>
      <div id="aviso-novos" hidden></div>
      <div class="grade-sistemas">${cards || '<p class="vazio">Nenhum sistema liberado para o seu usuário. Fale com a coordenação.</p>'}</div>
      <h2 class="titulo-secao">Ferramentas da equipe</h2>
      <div class="grade-sistemas">${JORNADA.ferramentas.map(f => `
        <a class="card-sistema ferramenta" href="#/f/${f.id}">
          <div class="cs-icone">${f.icone}</div>
          <div class="cs-nome">${esc(f.nome)}</div>
          <div class="cs-desc">${esc(f.descricao)}</div>
        </a>`).join('')}</div>`;
    avisoNovos();
  }

  /** Alerta: alunos novos (que entraram na última base importada) aguardando boas-vindas. */
  async function avisoNovos() {
    const meus = sistemasLiberados().map(s => s.id).filter(id => id === 'renovacao' || id === 'engajamento');
    if (!meus.length) return;
    let r = null;
    try { r = await Api.chamar('nucleo.novos_resumo'); } catch (e) { return; }
    const caixa = $('#aviso-novos');
    if (!caixa || !r || !r.ok) return;
    const nomes = { renovacao: 'Renovação', engajamento: 'Engajamento' };
    const itens = meus.filter(id => r[id] > 0)
      .map(id => `<a href="#/s/${id}?tela=boasvindas" title="Abre o Follow-Up só com os alunos novos">${nomes[id]}: <b>${r[id].toLocaleString('pt-BR')}</b> →</a>`);
    if (!itens.length) return;
    caixa.className = 'aviso-novos';
    caixa.innerHTML = `<span class="an-ic">🆕</span><div><b>Alunos novos aguardando boas-vindas</b><br>
      <span class="an-desc">Entraram na última base importada. Clique no sistema para ver só esses alunos no Follow-Up (são da equipe toda).</span>
      <div class="an-links">${itens.join('')}</div></div>`;
    caixa.hidden = false;
  }

  /** Abre o sistema numa moldura própria (cada sistema mantém o visual e os scripts dele, sem conflito). */
  function abrirSistema(area, sis, extra) {
    if (!sis.pronto) return emMigracao(area, sis);
    document.body.classList.add('com-sistema');
    const pagina = sis.pagina || `modulos/${sis.id}/index.html`;
    const params = (extra ? extra.replace(/[^a-z0-9=&_-]/gi, '') + '&' : '') + 'v=' + JORNADA.versao;
    area.innerHTML = `<iframe class="moldura-sistema" title="${esc(sis.nome)}" src="${pagina}${pagina.indexOf('?') >= 0 ? '&' : '?'}${params}"></iframe>`;
  }

  /** Calendário, Tarefas e Tutoriais: as telas do EngajaVR em modo ferramenta, para toda a equipe. */
  function abrirFerramenta(area, f) {
    document.body.classList.add('com-sistema');
    const src = f.pagina ? `${f.pagina}?v=${JORNADA.versao}` : `modulos/engajamento/index.html?ferramenta=${f.id}&v=${JORNADA.versao}`;
    area.innerHTML = `<iframe class="moldura-sistema" title="${esc(f.nome)}" src="${src}"></iframe>`;
  }

  function emMigracao(area, sis) {
    area.innerHTML = `
      <div class="cabecalho-tela"><h1>${sis.icone} ${esc(sis.nome)}</h1></div>
      <div class="painel aviso-migracao">Este sistema está sendo migrado para a Jornada do Aluno (etapa ${sis.etapa} do plano).
      Até lá, continue usando o sistema atual.</div>`;
  }

  /* ── Central de Bases e Configurações (administração) ──
   * As bases são importadas só aqui; os sistemas apenas consomem os dados.
   * Cada importação reaproveita a tela original do sistema, aberta em "modo importar" (sem o restante do sistema).
   * As configurações de cada sistema ficam reunidas em Configurações, abertas em "modo config". */
  const CENTRAL = {
    renovacao: { sis: 'renovacao', nome: 'Renovação', icone: '🔄', importar: 'modulos/renovacao/index.html?modo=importar', config: 'modulos/renovacao/index.html?modo=config',
      descConfig: 'Ritmo e metas, período e prazo da renovação, painel do administrador.' },
    engajamento: { sis: 'engajamento', nome: 'Engajamento', icone: '🤝', importar: 'modulos/engajamento/index.html?modo=importar', config: 'modulos/engajamento/index.html?modo=config',
      descConfig: 'Equipe de atendentes, renomear no histórico, relatório por atendente e limpeza das bases.' },
    formandos: { sis: 'formandos', nome: 'Formandos', icone: '🎓', importar: 'modulos/formandos/index.html?modo=importar', config: 'modulos/formandos/index.html?modo=config',
      descConfig: 'Semestre de trabalho e limpeza dos dados do painel.' },
    nps: { sis: 'nps', nome: 'NPS (Medallia)', icone: '⭐', importar: 'modulos/acompanhamento/index.html?sistema=nps&modo=importar' },
    estagio: { sis: 'estagio', nome: 'Estágio (BI)', icone: '💼', importar: 'modulos/acompanhamento/index.html?sistema=estagio&modo=importar' },
  };
  const liberado = (sis) => sistemasLiberados().some(s => s.id === sis);

  function abrirCentral(area, tipo, alvo, extra) {
    const c = CENTRAL[alvo], pagina = c && c[tipo === 'bases' ? 'importar' : 'config'];
    if (!pagina) { location.hash = '#/' + tipo; return; }
    if (!liberado(c.sis)) { aviso('Seu usuário não tem o sistema ' + c.nome + ' liberado.', 'erro'); location.hash = '#/' + tipo; return; }
    document.body.classList.add('com-sistema');
    const params = (extra ? '&' + extra.replace(/[^a-z0-9=&_-]/gi, '') : '') + '&v=' + JORNADA.versao;
    const titulo = tipo === 'bases' ? 'Importar base · ' + c.nome : 'Configurações · ' + c.nome;
    const volta = tipo === 'bases' ? '← Central de Bases' : '← Configurações';
    area.innerHTML = `<div class="moldura-central">
      <div class="barra-central"><a href="#/${tipo}">${volta}</a><b>${c.icone} ${esc(titulo)}</b></div>
      <iframe class="moldura-sistema" title="${esc(titulo)}" src="${pagina}${params}"></iframe></div>`;
  }

  async function telaBases(area) {
    area.innerHTML = `
      <div class="cabecalho-tela"><h1>🗂️ Central de Bases</h1><p>Todas as bases são importadas aqui. Depois de importada, a base fica disponível para os sistemas que a usam, sem nova importação.</p></div>
      <div id="ultima-base" hidden></div>
      <div class="grade-sistemas" id="cards-bases"><div class="carregando">Consultando as bases...</div></div>`;
    let r;
    try { r = await Api.chamar('nucleo.bases_resumo'); } catch (e) { if (!e.auth) aviso(e.message, 'erro'); return; }
    if (!r || !r.ok) { aviso((r && r.erro) || 'Não foi possível consultar as bases.', 'erro'); return; }
    const fmtData = (ms) => ms ? new Date(ms).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'nunca importada';
    const n = (v) => Number(v || 0).toLocaleString('pt-BR');
    const card = (icone, titulo, linhas, usadaPor, botao) => `<div class="card-sistema base"><div class="cs-icone">${icone}</div><div class="cs-nome">${titulo}</div><div class="cs-desc">${linhas}${usadaPor ? `<br><small>Usada por: ${usadaPor}</small>` : ''}</div>${botao || ''}</div>`;
    const btn = (alvo, extra, txt) => liberado(CENTRAL[alvo].sis)
      ? `<a class="btn mini primario" href="#/bases/${alvo}${extra ? '?' + extra : ''}" style="margin-top:10px;display:inline-block">${txt}</a>`
      : `<small class="sem-acesso">Sistema não liberado para o seu usuário</small>`;
    const ciclos = r.renovacao ? Object.keys(r.renovacao.ciclos).sort() : [];
    const nomesEng = { impar: 'Ímpar', par: 'Par', ct: 'Técnico' };
    // quem importou: registrado a partir da 1.12.0 (importações antigas mostram só a data, quando há)
    const imp = r.importacoes || {};
    const quem = (k, tsAlt) => {
      const i = imp[k];
      if (i && i.ts) return `Última importação: ${fmtData(i.ts)} por <b>${esc(i.quem || 'não identificado')}</b>`;
      return tsAlt ? `Última importação: ${fmtData(tsAlt)} (quem importou não foi registrado)` : '';
    };
    const nomeBase = (k) => {
      const [sis, sub] = k.split(':');
      if (sis === 'renovacao') return 'Renovação, ciclo ' + sub;
      if (sis === 'engajamento') return 'Base líquida ' + (nomesEng[sub] || sub);
      return { formandos: 'Formandos', estagio: 'Estágio (relatório do BI)', nps: 'NPS (Medallia)' }[sis] || k;
    };
    const arquivados = r.renovacaoArquivados || [];
    let h = card('🔄', 'Renovação',
      (ciclos.length ? ciclos.map(c => {
        const i = imp['renovacao:' + c];
        return `Ciclo ${esc(c)}: <b>${n(r.renovacao.ciclos[c])}</b> alunos` + (i && i.ts ? `<br><small>importado em ${fmtData(i.ts)} por <b>${esc(i.quem || 'não identificado')}</b></small>` : '');
      }).join('<br>') : 'Nenhum ciclo importado')
      + (arquivados.length ? `<br><small class="arquivados">🗃️ Arquivados (fora da Renovação, histórico preservado): ${arquivados.map(a => esc(a.ciclo) + ' (' + n(a.total) + ')').join(', ')}</small>` : ''),
      'Renovação', btn('renovacao', '', 'Importar base da Renovação'));
    ['impar', 'par', 'ct'].forEach(b => {
      const e = (r.engajamento || {})[b] || {};
      h += card('🤝', 'Base líquida ' + nomesEng[b], `<b>${n(e.total)}</b> alunos<br>${quem('engajamento:' + b, e.ts) || 'Última importação: nunca importada'}`, 'Engajamento, Provas, Cobrança e Financiamentos (e nome e contatos do Estágio)', btn('engajamento', 'base=' + b, 'Importar base ' + nomesEng[b]));
    });
    h += card('🎓', 'Formandos', (r.formandos ? `<b>${n(r.formandos.total)}</b> alunos no painel` : 'Sem informação') + (quem('formandos') ? '<br>' + quem('formandos') : ''), 'Formandos (alunos, formados e ENADE)', btn('formandos', '', 'Importar no Formandos'));
    const estQuem = imp.estagio ? quem('estagio') : (r.estagio && r.estagio.ultima ? `Última importação: ${fmtData(r.estagio.ultima)}${r.estagio.quem ? ` por <b>${esc(r.estagio.quem)}</b>` : ''}` : '');
    h += card('💼', 'Estágio (relatório do BI)', r.estagio && r.estagio.total ? `<b>${n(r.estagio.total)}</b> alunos em ${n(r.estagio.disciplinas)} disciplinas de estágio<br>${estQuem}` : 'Nenhum relatório importado', 'Estágio', btn('estagio', '', 'Importar relatório do BI'));
    h += card('⭐', 'NPS (Medallia)', r.nps && r.nps.total ? `<b>${n(r.nps.total)}</b> respostas<br>Respostas até ${esc((r.nps.ate || '').split('-').reverse().join('/'))}<br>${quem('nps', r.nps.ultima)}` : 'Nenhuma resposta importada', 'NPS', btn('nps', '', 'Importar respostas do Medallia'));
    // destaque: a base importada mais recentemente
    const ult = Object.keys(imp).filter(k => imp[k] && imp[k].ts).sort((a, b) => imp[b].ts - imp[a].ts)[0];
    if (ult) {
      const i = imp[ult], u = $('#ultima-base');
      u.className = 'ultima-base';
      u.innerHTML = `<span class="ub-ic">🕘</span><div><b>Última base importada:</b> ${esc(nomeBase(ult))}${i.total ? ` · ${n(i.total)} registros` : ''}<br>
        <span class="ub-desc">em ${fmtData(i.ts)} por <b>${esc(i.quem || 'não identificado')}</b></span></div>`;
      u.hidden = false;
    }
    if (eu().admin) h += card('🗃️', 'Trazer tudo do EngajaVR atual', 'Acionamentos, follow-ups, calendário, tarefas, tutoriais, atendentes, estágio e evasão do EngajaVR em uso. Só lê o EngajaVR, nada é alterado lá. Pode repetir: não duplica.', 'Engajamento, Provas, Estágio, Financeiro, Financiamentos e ferramentas da equipe',
      '<input id="url-engajavr" placeholder="Endereço /exec do Apps Script do EngajaVR" style="margin-top:10px;font-size:12px"><button class="btn mini primario" id="btn-hist-engajavr" style="margin-top:6px">Trazer tudo</button><div id="res-hist-engajavr" class="dica"></div>');
    $('#cards-bases').innerHTML = h + (r.erros && r.erros.length ? `<p class="erro">Não foi possível ler: ${esc(r.erros.join(' | '))}</p>` : '');
    const bh = $('#btn-hist-engajavr');
    if (bh) bh.onclick = async () => {
      const url = $('#url-engajavr').value.trim();
      if (!/^https:\/\/script\.google\.com\/.+\/exec/.test(url)) { aviso('Cole o endereço /exec do Apps Script do EngajaVR.', 'erro'); return; }
      bh.disabled = true; bh.textContent = 'Trazendo... (pode levar alguns minutos)';
      try {
        const x = await Api.chamar('nucleo.migrar_engajavr', { url }, { timeout: 360000 });
        if (!x || !x.ok) throw new Error((x && x.erro) || 'Não foi possível trazer os dados.');
        const fmt = (v) => typeof v === 'number' ? `<b>${n(v)}</b>` : esc(String(v));
        const L = x.relatorio.listas, B = x.relatorio.bases;
        $('#res-hist-engajavr').innerHTML = Object.keys(L).map(k => `${esc(k)}: ${fmt(L[k])} novo(s)`).join('<br>') + '<br>' +
          Object.keys(B).map(b => `<b>${nomesEng[b]}</b>: ${fmt(B[b].acionamentos)} acionamento(s), ${fmt(B[b].followups)} follow-up(s), estágio ${fmt(B[b].estagio)}, evasão ${fmt(B[b].evasao)}. Base: ${esc(B[b].base)}`).join('<br>');
        aviso('Dados do EngajaVR trazidos para a Jornada.', 'ok');
      } catch (e) { if (!e.auth) aviso(e.message, 'erro'); }
      bh.disabled = false; bh.textContent = 'Trazer tudo';
    };
  }

  function telaConfig(area) {
    const cards = Object.keys(CENTRAL).filter(k => CENTRAL[k].config).map(k => {
      const c = CENTRAL[k];
      return `<div class="card-sistema base"><div class="cs-icone">${c.icone}</div><div class="cs-nome">${esc(c.nome)}</div><div class="cs-desc">${esc(c.descConfig)}</div>
        ${liberado(c.sis) ? `<a class="btn mini primario" href="#/config/${k}" style="margin-top:10px;display:inline-block">Abrir configurações</a>` : '<small class="sem-acesso">Sistema não liberado para o seu usuário</small>'}</div>`;
    }).join('');
    area.innerHTML = `
      <div class="cabecalho-tela"><h1>⚙️ Configurações dos sistemas</h1><p>As áreas de administrador que ficavam dentro de cada sistema agora ficam aqui. Usuários, perfis e senhas estão em <a href="#/usuarios">Usuários e perfis</a>, e o relatório da equipe em <a href="#/relatorio">Relatório diário</a>.</p></div>
      <div class="grade-sistemas">${cards}</div>
      <p class="dica-central">Provas, Estágio, Cobrança, Financiamentos e NPS não têm configurações próprias: usam a base líquida (ou o relatório do BI e a base do Medallia) e os usuários da Jornada.</p>`;
  }

  /* ── Relatório diário único (admin) ── */
  async function telaRelatorio(area) {
    area.innerHTML = `
      <div class="cabecalho-tela linha">
        <div><h1>📨 Relatório diário</h1><p id="rel-info">Um único e-mail com todos os sistemas: segunda a sexta às 20h e sábado às 13h.</p></div>
        <div><button class="btn" id="rel-ativar">Ativar envio automático</button> <button class="btn primario" id="rel-enviar">Enviar agora</button></div>
      </div>
      <div class="painel" id="rel-previa"><div class="carregando">Montando a prévia de hoje...</div></div>`;
    $('#rel-enviar').onclick = async () => {
      if (!confirmarAcao('Enviar agora o relatório de hoje por e-mail?')) return;
      try { const r = await Api.chamar('nucleo.relatorio_enviar'); if (r.ok) aviso('Relatório enviado para ' + r.para + '.', 'ok'); else aviso(r.erro || 'Não foi possível enviar.', 'erro'); } catch (e) { if (!e.auth) aviso(e.message, 'erro'); }
    };
    $('#rel-ativar').onclick = async () => {
      try { const r = await Api.chamar('nucleo.relatorio_ativar'); if (r.ok) { aviso('Envio automático ativado.', 'ok'); telaRelatorio(area); } else aviso(r.erro || 'Não foi possível ativar.', 'erro'); } catch (e) { if (!e.auth) aviso(e.message, 'erro'); }
    };
    try {
      const r = await Api.chamar('nucleo.relatorio_previa');
      if (!r.ok) { $('#rel-previa').innerHTML = `<p class="erro">${esc(r.erro || 'Não foi possível montar a prévia.')}</p>`; return; }
      $('#rel-info').innerHTML = `Destino: <b>${esc(r.para)}</b> · segunda a sexta às 20h e sábado às 13h · Envio automático: ${r.ativo ? '<span class="selo verde">ativo</span>' : '<span class="selo amarelo">desligado</span>'}`;
      if (r.ativo) $('#rel-ativar').textContent = 'Reativar envio automático';
      $('#rel-previa').innerHTML = `<p class="dica">Prévia do e-mail de hoje (${esc(r.assunto)}):</p><iframe id="rel-frame" sandbox style="width:100%;height:520px;border:1px solid var(--borda);border-radius:8px"></iframe>`;
      $('#rel-frame').srcdoc = r.html;
    } catch (e) { if (!e.auth) aviso(e.message, 'erro'); }
  }

  /* ── usuários e perfis (admin) ── */
  let usuarios = [];

  async function telaUsuarios(area) {
    area.innerHTML = `
      <div class="cabecalho-tela linha">
        <div><h1>👥 Usuários e perfis</h1><p>Cada colaborador tem um usuário. O perfil e os sistemas definem o que ele acessa.</p></div>
        <button class="btn primario" id="btn-novo-usuario">+ Novo usuário</button>
      </div>
      <div class="painel"><table class="tabela" id="tab-usuarios"><thead><tr>
        <th>Nome</th><th>E-mail</th><th>Perfil</th><th>Sistemas</th><th>Situação</th><th>Último acesso</th><th></th>
      </tr></thead><tbody><tr><td colspan="7" class="vazio">Carregando...</td></tr></tbody></table></div>`;
    $('#btn-novo-usuario').onclick = () => editarUsuario(null);
    try {
      const r = await Api.chamar('nucleo.usuarios_listar');
      if (!r.ok) { aviso(r.erro || 'Não foi possível carregar os usuários.', 'erro'); return; }
      usuarios = r.usuarios;
      desenharUsuarios();
    } catch (e) { if (!e.auth) aviso(e.message, 'erro'); }
  }

  function nomesSistemas(lista) {
    if (lista.indexOf('todos') >= 0) return 'Todos';
    return lista.map(id => (JORNADA.sistemas.filter(s => s.id === id)[0] || { nome: id }).nome).join(', ');
  }

  function desenharUsuarios() {
    const fmt = (ms) => ms ? new Date(ms).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'nunca';
    $('#tab-usuarios tbody').innerHTML = usuarios.map((u, i) => {
      const sit = !u.ativo ? '<span class="selo cinza">Desativado</span>'
        : u.trocar ? '<span class="selo amarelo">Aguardando 1º acesso</span>'
        : '<span class="selo verde">Ativo</span>';
      return `<tr>
        <td>${esc(u.nome)}</td><td>${esc(u.email)}</td><td>${esc(NOMES_PERFIL[u.perfil])}</td>
        <td>${esc(u.perfil === 'admin' ? 'Todos' : nomesSistemas(u.sistemas))}</td><td>${sit}</td><td>${fmt(u.ultimo)}</td>
        <td class="acoes"><button class="btn mini" data-ed="${i}">Editar</button><button class="btn mini" data-pv="${i}">Nova senha</button></td>
      </tr>`;
    }).join('') || '<tr><td colspan="7" class="vazio">Nenhum usuário.</td></tr>';
    document.querySelectorAll('[data-ed]').forEach(b => { b.onclick = () => editarUsuario(usuarios[+b.dataset.ed]); });
    document.querySelectorAll('[data-pv]').forEach(b => { b.onclick = () => novaProvisoria(usuarios[+b.dataset.pv]); });
  }

  function editarUsuario(u) {
    const novo = !u;
    u = u || { nome: '', email: '', perfil: 'atendente', sistemas: ['todos'], ativo: true };
    const todos = u.sistemas.indexOf('todos') >= 0;
    const checks = JORNADA.sistemas.map(s => `
      <label class="check"><input type="checkbox" name="sis" value="${s.id}" ${todos || u.sistemas.indexOf(s.id) >= 0 ? 'checked' : ''}> ${s.icone} ${esc(s.nome)}</label>`).join('');
    abrirModal(`
      <h2>${novo ? 'Novo usuário' : 'Editar usuário'}</h2>
      <form id="form-usuario">
        <label>Nome<input name="nome" required value="${esc(u.nome)}"></label>
        <label>E-mail institucional<input name="email" type="email" required value="${esc(u.email)}" ${novo ? '' : 'readonly'}></label>
        <label>Perfil<select name="perfil">
          ${Object.keys(NOMES_PERFIL).map(p => `<option value="${p}" ${u.perfil === p ? 'selected' : ''}>${NOMES_PERFIL[p]}</option>`).join('')}
        </select></label>
        <p class="dica">Administrador: tudo. Coordenador: sistemas marcados + importar bases e ver a produtividade da equipe. Atendente e Apoio: só os sistemas marcados.</p>
        <fieldset><legend>Sistemas liberados</legend><div class="grade-checks">${checks}</div></fieldset>
        <label class="check"><input type="checkbox" name="ativo" ${u.ativo ? 'checked' : ''}> Acesso ativo</label>
        <p class="erro" id="usuario-erro"></p>
        <div class="botoes"><button type="button" class="btn" data-fechar>Cancelar</button><button class="btn primario">Salvar</button></div>
      </form>`);
    $('#form-usuario').onsubmit = async (ev) => {
      ev.preventDefault();
      const f = ev.target;
      const marcados = Array.from(f.querySelectorAll('[name=sis]:checked')).map(c => c.value);
      const sistemas = marcados.length === JORNADA.sistemas.length ? ['todos'] : marcados;
      if (!sistemas.length && f.perfil.value !== 'admin') { $('#usuario-erro').textContent = 'Marque pelo menos um sistema.'; return; }
      const dados = { nome: f.nome.value.trim(), email: f.email.value.trim(), perfil: f.perfil.value, sistemas: sistemas, ativo: f.ativo.checked };
      try {
        const r = await Api.chamar('nucleo.usuario_salvar', { usuario: dados });
        if (!r.ok) { $('#usuario-erro').textContent = r.erro; return; }
        fecharModal();
        if (r.provisoria) mostrarProvisoria(dados.nome, r.provisoria);
        else aviso('Usuário atualizado.', 'ok');
        telaUsuarios($('#conteudo'));
      } catch (e) { if (!e.auth) $('#usuario-erro').textContent = e.message; }
    };
  }

  async function novaProvisoria(u) {
    if (!confirmarAcao('Gerar uma nova senha provisória para ' + u.nome + '? A senha atual deixa de valer.')) return;
    try {
      const r = await Api.chamar('nucleo.usuario_senha', { email: u.email });
      if (!r.ok) { aviso(r.erro, 'erro'); return; }
      mostrarProvisoria(u.nome, r.provisoria);
      telaUsuarios($('#conteudo'));
    } catch (e) { if (!e.auth) aviso(e.message, 'erro'); }
  }

  function confirmarAcao(msg) { return window.confirm(msg); }

  function mostrarProvisoria(nome, senha) {
    abrirModal(`
      <h2>Senha provisória</h2>
      <p>Entregue esta senha somente para <b>${esc(nome)}</b>. No primeiro acesso, o sistema pede para criar uma senha própria.</p>
      <div class="senha-prov">${esc(senha)}</div>
      <div class="botoes"><button class="btn" id="btn-copiar-prov">Copiar</button><button class="btn primario" data-fechar>Pronto</button></div>`);
    $('#btn-copiar-prov').onclick = () => { navigator.clipboard && navigator.clipboard.writeText(senha); aviso('Senha copiada.', 'ok'); };
  }

  /* ── Números de WhatsApp da SSA (gestão): cadastro, número padrão de cada atendente e indicadores ── */
  const W = { aba: 'numeros', numeros: [], padroes: {}, usuarios: [], per: 'mes', de: '', ate: '' };
  const isoDia = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  function periodoWpp() {
    const h = new Date(), d = (n) => new Date(h.getFullYear(), h.getMonth(), h.getDate() - n);
    if (W.per === 'hoje') return [isoDia(h), isoDia(h)];
    if (W.per === '7') return [isoDia(d(6)), isoDia(h)];
    if (W.per === '30') return [isoDia(d(29)), isoDia(h)];
    if (W.per === 'mesant') return [isoDia(new Date(h.getFullYear(), h.getMonth() - 1, 1)), isoDia(new Date(h.getFullYear(), h.getMonth(), 0))];
    if (W.per === 'outro') return [W.de || isoDia(h), W.ate || isoDia(h)];
    return [isoDia(new Date(h.getFullYear(), h.getMonth(), 1)), isoDia(h)];
  }
  function limparCacheWpp() { try { sessionStorage.removeItem('jornada_wpp_v1'); } catch (e) { /* ok */ } }
  async function telaWhatsapp(area) {
    area.innerHTML = `
      <div class="cabecalho-tela linha">
        <div><h1>📱 Números de WhatsApp da SSA</h1><p>Cada atendimento por WhatsApp registra por qual número da SSA foi feito. Cadastre os números, defina o padrão de cada atendente e acompanhe o volume por número.</p></div>
        <button class="btn primario" id="wpp-novo">+ Novo número</button>
      </div>
      <div class="abas-wpp" id="wpp-abas">
        <button data-aba="numeros">Números</button><button data-aba="padroes">Número padrão por atendente</button><button data-aba="indicadores">Indicadores</button>
      </div>
      <div id="wpp-area"><div class="painel"><p class="vazio">Carregando...</p></div></div>`;
    $('#wpp-novo').onclick = () => editarNumeroWpp(null);
    document.querySelectorAll('#wpp-abas button').forEach((b) => { b.onclick = () => { W.aba = b.dataset.aba; desenharWpp(); }; });
    await carregarWpp();
  }
  async function carregarWpp() {
    try {
      const [a, b] = await Promise.all([Api.chamar('nucleo.wpp_lista'), Api.chamar('nucleo.wpp_padroes')]);
      if (!a.ok) throw new Error(a.erro || 'Não foi possível carregar os números.');
      W.numeros = a.numeros || [];
      if (b && b.ok) { W.padroes = b.padroes || {}; W.usuarios = b.usuarios || []; }
      desenharWpp();
    } catch (e) { if (!e.auth) aviso(e.message, 'erro'); }
  }
  function desenharWpp() {
    const area = $('#wpp-area'); if (!area) return;
    document.querySelectorAll('#wpp-abas button').forEach((b) => b.classList.toggle('ativa', b.dataset.aba === W.aba));
    $('#wpp-novo').style.display = W.aba === 'numeros' ? '' : 'none';
    const ativos = W.numeros.filter((n) => n.ativo);
    if (W.aba === 'numeros') {
      area.innerHTML = `${!W.numeros.length ? '<p class="dica-central">Nenhum número cadastrado ainda. Enquanto não houver número ativo, o campo "Número do WhatsApp" não aparece nos registros e nada muda para a equipe.</p>' : ''}
        <div class="painel"><table class="tabela" id="tab-wpp"><thead><tr><th>Nome / finalidade</th><th>Telefone</th><th>Observação</th><th>Situação</th><th></th></tr></thead><tbody>
        ${W.numeros.map((n, i) => `<tr><td><b>${esc(n.nome)}</b></td><td>${esc(n.telefone || '—')}</td><td>${esc(n.obs || '')}</td>
          <td>${n.ativo ? '<span class="selo verde">Ativo</span>' : '<span class="selo cinza">Desativado</span>'}</td>
          <td class="acoes"><button class="btn mini" data-wed="${i}">Editar</button><button class="btn mini" data-wat="${i}">${n.ativo ? 'Desativar' : 'Reativar'}</button></td></tr>`).join('') || '<tr><td colspan="5" class="vazio">Nenhum número.</td></tr>'}
        </tbody></table></div>
        <p class="dica-central">Desativar não apaga: o número some das opções de registro, mas continua nos indicadores e no histórico. Renomear também não perde nada, porque os registros guardam o identificador do número.</p>`;
      area.querySelectorAll('[data-wed]').forEach((b) => { b.onclick = () => editarNumeroWpp(W.numeros[+b.dataset.wed]); });
      area.querySelectorAll('[data-wat]').forEach((b) => { b.onclick = async () => {
        const n = W.numeros[+b.dataset.wat];
        if (n.ativo && !confirmarAcao(`Desativar "${n.nome}"? Ele some das opções de registro, mas o histórico e os indicadores continuam com ele.`)) return;
        await salvarNumeroWpp(Object.assign({}, n, { ativo: !n.ativo }), n.ativo ? 'Número desativado.' : 'Número reativado.');
      }; });
    } else if (W.aba === 'padroes') {
      area.innerHTML = `<div class="painel"><table class="tabela" id="tab-wpp-padrao"><thead><tr><th>Atendente</th><th>E-mail</th><th>Número padrão</th></tr></thead><tbody>
        ${W.usuarios.map((u) => { const atual = W.padroes[String(u.email).toLowerCase()] || ''; return `<tr><td>${esc(u.nome)}</td><td>${esc(u.email)}</td>
          <td><select data-wpad="${esc(u.email)}" ${ativos.length ? '' : 'disabled'}><option value="">Sem padrão</option>${ativos.map((n) => `<option value="${esc(n.id)}" ${n.id === atual ? 'selected' : ''}>${esc(n.nome)}</option>`).join('')}</select></td></tr>`; }).join('') || '<tr><td colspan="3" class="vazio">Nenhum usuário ativo.</td></tr>'}
        </tbody></table></div>
        <p class="dica-central">${ativos.length ? 'O número padrão já vem escolhido no registro; o atendente só troca quando usou outro. Muda na hora em que você escolher.' : 'Cadastre ao menos um número ativo para definir os padrões.'}</p>`;
      area.querySelectorAll('[data-wpad]').forEach((sel) => { sel.onchange = async () => {
        try {
          const r = await Api.chamar('nucleo.wpp_padrao', { email: sel.dataset.wpad, numero_id: sel.value });
          if (!r.ok) throw new Error(r.erro || 'Não foi possível salvar.');
          W.padroes[sel.dataset.wpad.toLowerCase()] = sel.value; limparCacheWpp(); aviso('Número padrão salvo.', 'ok');
        } catch (e) { if (!e.auth) aviso(e.message, 'erro'); }
      }; });
    } else indicadoresWpp(area);
  }
  async function indicadoresWpp(area) {
    const [de, ate] = periodoWpp();
    area.innerHTML = `<div class="filtros-wpp">
        <select id="wpp-per">${[['hoje', 'Hoje'], ['7', 'Últimos 7 dias'], ['30', 'Últimos 30 dias'], ['mes', 'Este mês'], ['mesant', 'Mês passado'], ['outro', 'Outro período']].map(([v, t]) => `<option value="${v}" ${W.per === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <span id="wpp-datas" ${W.per === 'outro' ? '' : 'hidden'}><input type="date" id="wpp-de" value="${de}"> a <input type="date" id="wpp-ate" value="${ate}"></span>
        <span class="dica">${de.split('-').reverse().join('/')} a ${ate.split('-').reverse().join('/')}</span></div>
      <div id="wpp-ind"><div class="painel"><p class="vazio">Contando os atendimentos de todos os sistemas...</p></div></div>`;
    $('#wpp-per').onchange = (e) => { W.per = e.target.value; indicadoresWpp(area); };
    const md = () => { W.de = $('#wpp-de').value; W.ate = $('#wpp-ate').value; indicadoresWpp(area); };
    $('#wpp-de').onchange = md; $('#wpp-ate').onchange = md;
    try {
      const r = await Api.chamar('nucleo.wpp_indicadores', { de, ate }, { timeout: 120000 });
      if (!r.ok) throw new Error(r.erro || 'Não foi possível calcular.');
      if (W.aba !== 'indicadores' || !$('#wpp-ind')) return;
      const cols = r.porNumero.map((n) => n.id);
      const max = Math.max(1, ...r.porNumero.map((n) => n.total));
      $('#wpp-ind').innerHTML = `
        <div class="cards-wpp">
          <div><b>${r.total.toLocaleString('pt-BR')}</b><span>atendimentos por WhatsApp no período</span></div>
          <div><b>${r.porNumero.filter((n) => n.id).length}</b><span>números com atendimento</span></div>
          <div class="${r.pctSemNumero > 20 ? 'alerta' : ''}"><b>${String(r.pctSemNumero).replace('.', ',')}%</b><span>sem número informado (${r.semNumero.toLocaleString('pt-BR')})</span></div>
        </div>
        <div class="painel"><h2>Atendimentos por número</h2>
          ${r.porNumero.map((n) => `<div class="barra-wpp"><span>${esc(n.nome)}${n.id && !n.ativo ? ' <small class="selo cinza">desativado</small>' : ''}</span><i style="width:${n.total / max * 100}%;${n.id ? '' : 'background:#c8ced8'}"></i><em>${n.total.toLocaleString('pt-BR')} · ${r.total ? Math.round(n.total / r.total * 100) : 0}%</em></div>`).join('') || '<p class="vazio">Nenhum atendimento por WhatsApp no período.</p>'}
          ${r.porSistema.length ? `<p class="dica">Por sistema: ${r.porSistema.map((x) => esc(x.sistema) + ' ' + x.total.toLocaleString('pt-BR')).join(' · ')}</p>` : ''}</div>
        <div class="painel"><h2>Atendente × número</h2><div style="overflow:auto"><table class="tabela" id="tab-wpp-cruz"><thead><tr><th>Atendente</th>${r.porNumero.map((n) => `<th class="num">${esc(n.nome)}</th>`).join('')}<th class="num">Total</th><th class="num">% sem número</th></tr></thead><tbody>
          ${r.atendentes.map((a) => `<tr><td>${esc(a.atendente)}</td>${cols.map((k) => `<td class="num">${a.porNumero[k] ? a.porNumero[k].toLocaleString('pt-BR') : '<span class="dica">—</span>'}</td>`).join('')}<td class="num"><b>${a.total.toLocaleString('pt-BR')}</b></td><td class="num">${a.total ? Math.round((a.porNumero[''] || 0) / a.total * 100) : 0}%</td></tr>`).join('') || `<tr><td colspan="${cols.length + 3}" class="vazio">Sem atendimentos no período.</td></tr>`}
          </tbody></table></div></div>
        <p class="dica-central">Conta os contatos por WhatsApp registrados no Engajamento, Provas, Estágio, Cobrança, Financiamentos, NPS, Renovação e Formandos. Registro antigo, feito antes do cadastro dos números, aparece como "Não informado".</p>`;
    } catch (e) { if (!e.auth && $('#wpp-ind')) $('#wpp-ind').innerHTML = `<div class="painel"><p class="erro">${esc(e.message)}</p></div>`; }
  }
  function editarNumeroWpp(n) {
    const novo = !n; n = n || { nome: '', telefone: '', obs: '', ativo: true };
    abrirModal(`
      <h2>${novo ? 'Novo número de WhatsApp' : 'Editar número'}</h2>
      <form id="form-wpp">
        <label>Nome ou finalidade<input name="nome" required maxlength="80" value="${esc(n.nome)}" placeholder="Ex.: SSA Geral, Financeiro"></label>
        <label>Telefone (opcional)<input name="telefone" maxlength="30" value="${esc(n.telefone)}" placeholder="(24) 99999-0000"></label>
        <label>Observação (opcional)<textarea name="obs" maxlength="300" rows="3">${esc(n.obs)}</textarea></label>
        ${novo ? '' : `<label class="check"><input type="checkbox" name="ativo" ${n.ativo ? 'checked' : ''}> Ativo (aparece nas opções de registro)</label>`}
        <p class="erro" id="wpp-erro"></p>
        <div class="botoes"><button type="button" class="btn" data-fechar>Cancelar</button><button class="btn primario">Salvar</button></div>
      </form>`);
    $('#form-wpp').onsubmit = async (ev) => {
      ev.preventDefault();
      const f = ev.target;
      const ok = await salvarNumeroWpp({ id: n.id || '', nome: f.nome.value.trim(), telefone: f.telefone.value.trim(), obs: f.obs.value.trim(), ativo: f.ativo ? f.ativo.checked : true }, novo ? 'Número incluído.' : 'Número atualizado.', $('#wpp-erro'));
      if (ok) fecharModal();
    };
  }
  async function salvarNumeroWpp(numero, msg, erroEl) {
    try {
      const r = await Api.chamar('nucleo.wpp_salvar', { numero });
      if (!r.ok) { if (erroEl) erroEl.textContent = r.erro; else aviso(r.erro, 'erro'); return false; }
      limparCacheWpp(); aviso(msg, 'ok'); await carregarWpp(); return true;
    } catch (e) { if (!e.auth) { if (erroEl) erroEl.textContent = e.message; else aviso(e.message, 'erro'); } return false; }
  }

  /* ── modal genérico ── */
  function abrirModal(html) {
    $('#modal-corpo').innerHTML = html;
    $('#modal').hidden = false;
    $('#modal').querySelectorAll('[data-fechar]').forEach(b => { b.onclick = fecharModal; });
  }
  function fecharModal() { $('#modal').hidden = true; $('#modal-corpo').innerHTML = ''; }

  /* ── início ── */
  function iniciar() {
    if (!eu()) return mostrarLogin();
    document.body.dataset.tela = 'app';
    montarMenu();
    rota();
    Api.chamar('nucleo.sessao').then(() => montarMenu()).catch(() => {});
  }

  function preparar() {
    $('#nome-sistema').textContent = JORNADA.nome;
    $('#sub-sistema').textContent = JORNADA.subtitulo;
    $('#form-login').onsubmit = entrar;
    $('#form-troca').onsubmit = trocarSenha;
    $('#btn-sair').onclick = sair;
    $('#btn-trocar-senha').onclick = () => pedirTrocaSenha(false);
    $('#btn-voltar-app').onclick = () => { if (eu()) iniciar(); else mostrarLogin(); };
    $('#btn-menu').onclick = () => document.body.classList.toggle('menu-aberto');
    $('#modal').onclick = (ev) => { if (ev.target.id === 'modal') fecharModal(); };
    window.addEventListener('hashchange', () => { if (eu()) rota(); });
    if (location.protocol === 'file:') aviso('Abra o sistema pelo endereço publicado. Aberto como arquivo, a conexão com o servidor não funciona.', 'erro');
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
    iniciar();
  }

  /* ── Envio da base líquida para o servidor ──
   * Roda aqui no shell (e não dentro da tela do sistema), para não ser interrompido quando a pessoa
   * volta para a Central ou troca de sistema no meio do envio. Mostra o andamento e só dá "pronto"
   * quando o servidor confirma a última parte. */
  const NOMES_BASE_ENG = { impar: 'Ímpar', par: 'Par', ct: 'Técnico' };
  let envioEmAndamento = null;
  function barraEnvio(txt, tipo) {
    let b = document.getElementById('barra-envio');
    if (!b) { b = document.createElement('div'); b.id = 'barra-envio'; document.body.appendChild(b); }
    b.className = tipo || '';
    b.innerHTML = txt;
    b.hidden = !txt;
  }
  async function enviarBase(base, dados) {
    if (envioEmAndamento) await envioEmAndamento.catch(() => {});
    const nome = NOMES_BASE_ENG[base] || base;
    const CHUNK = 250, partes = Math.ceil(dados.length / CHUNK);
    const avisoSaida = (ev) => { ev.preventDefault(); ev.returnValue = ''; };
    window.addEventListener('beforeunload', avisoSaida);
    envioEmAndamento = (async () => {
      try {
        let ts = 0, novos = 0;
        for (let p = 0; p < partes; p++) {
          barraEnvio(`☁️ Enviando a base <b>${nome}</b> para o servidor: parte ${p + 1} de ${partes} (${dados.length.toLocaleString('pt-BR')} alunos). Não feche a Jornada.`);
          let r = null, erro = '';
          for (let tent = 0; tent < 5 && !(r && r.ok); tent++) {
            // servidor ocupado ou sem resposta: espera um pouco mais a cada tentativa antes de reenviar a mesma parte
            if (tent) { barraEnvio(`☁️ Servidor ocupado. Tentando de novo a parte ${p + 1} de ${partes} da base <b>${nome}</b> (tentativa ${tent + 1} de 5)... Não feche a Jornada.`); await new Promise((ok) => setTimeout(ok, [0, 5000, 15000, 30000, 60000][tent])); }
            try { r = await Api.chamar('engajamento.salvarBase', { base, dados: dados.slice(p * CHUNK, (p + 1) * CHUNK), parte: p, total: partes }, { timeout: 180000 }); }
            catch (e) { if (e.auth) throw e; erro = e.message; r = null; }
            if (r && !r.ok) erro = r.msg || r.erro || 'erro no servidor';
          }
          if (!r || !r.ok) throw new Error(`parte ${p + 1} de ${partes}: ${erro || 'sem resposta do servidor'}`);
          if (r.ts) ts = r.ts;
          if (r.novos) novos = r.novos;
        }
        barraEnvio(`✅ Base <b>${nome}</b> salva no servidor com ${dados.length.toLocaleString('pt-BR')} alunos. Todos os sistemas já usam esta base.`
          + (novos ? ` 🆕 ${novos.toLocaleString('pt-BR')} aluno(s) novo(s) em relação à última base importada: follow-up de boas-vindas criado para a equipe.` : ''), 'ok');
        setTimeout(() => barraEnvio(''), novos ? 15000 : 8000);
        if (location.hash === '#/bases') rota();
        return { ok: true, ts, total: dados.length };
      } catch (e) {
        barraEnvio(`⚠️ A base <b>${nome}</b> NÃO foi salva no servidor (${esc(e.message)}). Os sistemas continuam com a base anterior. Importe o arquivo de novo.`, 'erro');
        return { ok: false, erro: e.message };
      } finally {
        window.removeEventListener('beforeunload', avisoSaida);
        envioEmAndamento = null;
      }
    })();
    return envioEmAndamento;
  }

  window.App = { mostrarLogin, pedirTrocaSenha, aviso, abrirModal, fecharModal, esc, sair, enviarBase };
  document.addEventListener('DOMContentLoaded', preparar);
})();
