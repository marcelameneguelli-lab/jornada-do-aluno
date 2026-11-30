/* Números de WhatsApp da SSA.
   Cada registro de contato feito por WhatsApp guarda por qual número da SSA o atendimento foi feito (numero_wpp),
   para medir o volume por número. Os números são cadastrados pela coordenação (Administração > Números de WhatsApp).
   Enquanto nenhum número ativo estiver cadastrado, o campo não aparece e nada muda no registro. */
(function () {
  const CHAVE = 'jornada_wpp_v1', VALIDADE = 2 * 60 * 1000;
  let cache = null, pendente = null;
  try { const c = JSON.parse(sessionStorage.getItem(CHAVE) || 'null'); if (c && c.d) cache = c.d; } catch (e) { /* sem sessão */ }
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ehWpp = (canal) => /whats|wpp|zap/i.test(String(canal || ''));

  function carregar(forcar) {
    if (!forcar && cache) {
      try { const c = JSON.parse(sessionStorage.getItem(CHAVE) || 'null'); if (c && Date.now() - c.t < VALIDADE) return Promise.resolve(cache); } catch (e) { return Promise.resolve(cache); }
    }
    if (pendente) return pendente;
    if (!window.Api || !Api.chamar) return Promise.resolve(cache || { numeros: [], padrao: '' });
    pendente = Api.chamar('nucleo.wpp_lista', {}).then((r) => {
      if (r && r.ok) {
        cache = { numeros: r.numeros || [], padrao: r.padrao || '' };
        try { sessionStorage.setItem(CHAVE, JSON.stringify({ t: Date.now(), d: cache })); } catch (e) { /* cheio */ }
      }
      return cache || { numeros: [], padrao: '' };
    }).catch(() => cache || { numeros: [], padrao: '' }).then((d) => { pendente = null; return d; });
    return pendente;
  }
  function limparCache() { cache = null; try { sessionStorage.removeItem(CHAVE); } catch (e) { /* ok */ } }
  const ativos = () => ((cache && cache.numeros) || []).filter((n) => n.ativo);
  function nome(id) {
    if (!id) return 'Não informado';
    const n = ((cache && cache.numeros) || []).filter((x) => x.id === id)[0];
    return n ? n.nome : 'Número removido';
  }
  const padraoValido = () => { const p = cache && cache.padrao; return p && ativos().some((n) => n.id === p) ? p : ''; };

  /**
   * Liga o campo "Número do WhatsApp" a um formulário.
   *  caixa: elemento onde o campo é desenhado (fica escondido quando não é WhatsApp)
   *  opcoes.canal(): canal escolhido agora no formulário
   *  opcoes.classeSelect / opcoes.classeLabel / opcoes.estiloLabel: para seguir o visual da tela
   * Devolve { atualizar(), valor(), validar() }. Chame atualizar() quando o canal mudar.
   */
  function campo(caixa, opcoes) {
    opcoes = opcoes || {};
    let escolhido = null; // null = ainda não mexeu (usa o padrão do atendente)
    const visivel = () => !!(caixa && ativos().length && ehWpp(opcoes.canal ? opcoes.canal() : 'WhatsApp'));
    function atualizar() {
      if (!caixa) return;
      if (!visivel()) { caixa.innerHTML = ''; caixa.style.display = 'none'; return; }
      caixa.style.display = '';
      const atual = escolhido == null ? padraoValido() : escolhido;
      caixa.innerHTML = `<label class="${esc(opcoes.classeLabel || '')}" style="${esc(opcoes.estiloLabel || '')}">${esc(opcoes.rotulo || 'Número do WhatsApp da SSA')} *
        <select data-wpp class="${esc(opcoes.classeSelect || '')}" style="${esc(opcoes.estiloSelect || '')}">
          <option value="">Escolha por qual número foi feito...</option>
          ${ativos().map((n) => `<option value="${esc(n.id)}" ${n.id === atual ? 'selected' : ''}>${esc(n.nome)}${n.telefone ? ' · ' + esc(n.telefone) : ''}</option>`).join('')}
        </select></label>`;
      const sel = caixa.querySelector('[data-wpp]');
      sel.onchange = () => { escolhido = sel.value; };
      sel.onclick = (e) => e.stopPropagation();
    }
    const valor = () => { if (!visivel()) return ''; const s = caixa.querySelector('[data-wpp]'); return s ? s.value : ''; };
    const validar = () => (visivel() && !valor() ? 'Escolha por qual número do WhatsApp da SSA o atendimento foi feito.' : '');
    atualizar();
    carregar().then(atualizar);
    return { atualizar, valor, validar };
  }

  window.Wpp = { carregar, limparCache, ativos, nome, ehWpp, campo, padrao: padraoValido, _cache: () => cache };
  // já busca a lista ao abrir a tela, para o campo aparecer sem espera
  if (window.Api && Api.Sessao && Api.Sessao.ler && Api.Sessao.ler()) carregar();
})();
