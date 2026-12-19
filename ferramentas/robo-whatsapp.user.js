// ==UserScript==
// @name         Jornada · Robô da Régua (WhatsApp Web)
// @namespace    jornada-do-aluno
// @version      1.0.0
// @description  Envia, no ritmo definido na Jornada, as mensagens de WhatsApp da Régua de comunicação pelo WhatsApp Web deste computador.
// @match        https://web.whatsapp.com/*
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @connect      script.google.com
// @connect      script.googleusercontent.com
// @run-at       document-idle
// ==/UserScript==

/*
 * Como funciona (um computador dedicado, com o WhatsApp Web do número de disparos):
 *  1. Pede à Jornada a próxima mensagem (a Jornada decide horário, limite do dia e intervalo).
 *  2. Abre a conversa já com o texto, espera carregar, confere e clica em enviar.
 *     Número inexistente: marca "número inválido". Follow-up de quem já respondeu: não envia.
 *  3. Devolve o resultado (conta na Renovação, Provas, Estágio, painel da Régua e relatório das 20h).
 *  4. Espera o intervalo sorteado e repete.
 * O painel no canto da tela mostra o que está acontecendo e tem o botão Pausar.
 * Se o WhatsApp desconectar (aparecer o QR code), o robô pausa sozinho.
 */
(function () {
  'use strict';
  const BASE = location.origin + location.pathname.replace(/\/send.*$/, '').replace(/\/$/, '');
  const ler = (k, p) => { try { const v = GM_getValue(k); return v === undefined || v === null || v === '' ? p : v; } catch (e) { return p; } };
  const gravar = (k, v) => { try { GM_setValue(k, v); } catch (e) { /* ok */ } };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const sorteio = (a, b) => Math.round((a + Math.random() * Math.max(0, b - a)) * 1000);
  let estado = ler('regua_estado', { fase: 'esperando', ate: 0 });
  if (typeof estado === 'string') { try { estado = JSON.parse(estado); } catch (e) { estado = { fase: 'esperando', ate: 0 }; } }
  const salvarEstado = (e) => { estado = e; gravar('regua_estado', JSON.stringify(e)); };
  let contagem = ler('regua_contagem', '');

  /* ── painel ── */
  const caixa = document.createElement('div');
  caixa.id = 'regua-robo';
  caixa.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:99999;background:#003B71;color:#fff;font:13px Segoe UI,Arial,sans-serif;border-radius:10px;padding:10px 12px;box-shadow:0 6px 20px rgba(0,0,0,.3);max-width:320px;border-bottom:4px solid #8DC63F';
  caixa.innerHTML = '<b>🤖 Robô da Régua</b><div id="rr-msg" style="margin:6px 0;opacity:.9">Iniciando...</div><div id="rr-cont" style="font-size:12px;opacity:.8"></div>' +
    '<div style="margin-top:8px;display:flex;gap:6px"><button id="rr-pausa" style="flex:1;border:0;border-radius:6px;padding:5px;cursor:pointer;font-weight:600"></button><button id="rr-cfg" style="border:0;border-radius:6px;padding:5px 8px;cursor:pointer">⚙</button></div>';
  document.body.appendChild(caixa);
  const msg = (t) => { const el = document.getElementById('rr-msg'); if (el) el.textContent = t; };
  const cont = (t) => { contagem = t; gravar('regua_contagem', t); const el = document.getElementById('rr-cont'); if (el) el.textContent = t; };
  cont(contagem);
  const pausado = () => ler('regua_pausado', '') === 'sim';
  function botaoPausa() { document.getElementById('rr-pausa').textContent = pausado() ? '▶ Continuar' : '⏸ Pausar'; }
  document.getElementById('rr-pausa').onclick = () => { gravar('regua_pausado', pausado() ? '' : 'sim'); botaoPausa(); if (!pausado()) { salvarEstado({ fase: 'esperando', ate: 0 }); laco(); } else msg('Pausado. Nada será enviado até você clicar em Continuar.'); };
  document.getElementById('rr-cfg').onclick = () => {
    const url = prompt('Endereço do servidor da Jornada (termina em /exec):', ler('regua_url', ''));
    if (url !== null) gravar('regua_url', url.trim());
    const chave = prompt('Chave do robô (gerada em Régua > Configuração). Deixe em branco para manter a atual:', '');
    if (chave) gravar('regua_chave', chave.trim());
    location.reload();
  };
  botaoPausa();

  /* ── servidor ── */
  function chamar(acao, dados) {
    return new Promise((resolve) => {
      const url = ler('regua_url', ''), chave = ler('regua_chave', '');
      if (!url || !chave) return resolve({ ok: false, erro: 'Configure o endereço e a chave no botão ⚙.' });
      GM_xmlhttpRequest({
        method: 'POST', url: url, headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        data: JSON.stringify(Object.assign({ acao: acao, chave: chave }, dados || {})), timeout: 120000,
        onload: (r) => { try { resolve(JSON.parse(r.responseText)); } catch (e) { resolve({ ok: false, erro: 'Resposta inválida do servidor.' }); } },
        onerror: () => resolve({ ok: false, erro: 'Sem conexão com a Jornada.' }),
        ontimeout: () => resolve({ ok: false, erro: 'A Jornada demorou para responder.' }),
      });
    });
  }

  /* ── WhatsApp Web ── */
  const $ = (s) => document.querySelector(s);
  const qr = () => !!document.querySelector('canvas[aria-label*="Scan"], canvas[aria-label*="scan"], canvas[aria-label*="Escane"], div[data-ref] canvas');
  const caixaTexto = () => $('#main footer div[contenteditable="true"]') || $('footer div[contenteditable="true"]');
  function dialogoInvalido() {
    const ds = document.querySelectorAll('[role="dialog"], div[data-animate-modal-popup="true"]');
    for (const d of ds) if (/inv[aá]lid/i.test(d.textContent || '')) return d;
    return null;
  }
  function botaoEnviar() {
    const el = $('button[aria-label="Enviar"], button[aria-label="Send"], [data-icon="send"], [data-icon="wds-ic-send-filled"]');
    return el ? (el.closest('button') || el) : null;
  }
  function ultimaEhDoAluno() {
    const ms = document.querySelectorAll('#main .message-in, #main .message-out');
    const ult = ms[ms.length - 1];
    return !!(ult && ult.classList.contains('message-in'));
  }
  async function esperar(fn, ms) { const fim = Date.now() + ms; while (Date.now() < fim) { const r = fn(); if (r) return r; await sleep(500); } return null; }

  async function enviarAtual() {
    const it = estado.item;
    msg('Abrindo a conversa de ' + (it.nome || 'aluno') + '...');
    const pronto = await esperar(() => (qr() ? 'qr' : dialogoInvalido() ? 'invalido' : (caixaTexto() && (caixaTexto().textContent || '').trim() ? 'ok' : null)), 90000);
    if (pronto === 'qr') { gravar('regua_pausado', 'sim'); botaoPausa(); await chamar('regua.robo_resultado', { id: it.id, resultado: 'erro', obs: 'WhatsApp Web desconectado' }); salvarEstado({ fase: 'esperando', ate: 0 }); msg('O WhatsApp desconectou. Leia o QR code de novo e clique em Continuar.'); return; }
    let resultado = 'erro', obs = '';
    if (pronto === 'invalido') {
      const d = dialogoInvalido(); const b = d && d.querySelector('button'); if (b) b.click();
      resultado = 'invalido';
    } else if (pronto === 'ok') {
      await sleep(sorteio(2, 5)); // tempo de "conferir" antes de enviar
      if (it.followup && ultimaEhDoAluno()) {
        resultado = 'respondeu';
      } else {
        const b = botaoEnviar();
        if (!b) { obs = 'botão de enviar não encontrado'; }
        else {
          b.click();
          const foi = await esperar(() => { const c = caixaTexto(); return c && !(c.textContent || '').trim(); }, 20000);
          resultado = foi ? 'enviado' : 'erro'; if (!foi) obs = 'a mensagem não saiu da caixa de texto';
        }
      }
    } else { obs = 'a conversa não carregou em 90 segundos'; }
    const r = await chamar('regua.robo_resultado', { id: it.id, resultado: resultado, obs: obs });
    if (!r.ok) msg('Aviso: ' + (r.erro || 'não consegui registrar o resultado.'));
    const iv = estado.intervalo || [60, 120];
    salvarEstado({ fase: 'esperando', ate: Date.now() + sorteio(iv[0], iv[1]) });
    msg({ enviado: '✅ Enviada para ', invalido: '⚠️ Número inválido: ', respondeu: '💬 Já tinha respondido: ', erro: '❌ Não saiu: ' }[resultado] + (it.nome || '') + (obs ? ' (' + obs + ')' : ''));
    laco();
  }

  async function pedirProximo() {
    msg('Buscando a próxima mensagem na Jornada...');
    const r = await chamar('regua.robo_proximo', {});
    if (!r.ok) { salvarEstado({ fase: 'esperando', ate: Date.now() + 120000 }); msg('⚠️ ' + (r.erro || 'Erro na Jornada.') + ' Nova tentativa em 2 minutos.'); return laco(); }
    if (!r.item) { salvarEstado({ fase: 'esperando', ate: Date.now() + (r.esperar || 300) * 1000 }); msg('⏳ ' + (r.pausa || 'Sem mensagens agora.')); return laco(); }
    cont('Hoje: ' + (r.enviados || 0) + ' de ' + (r.limite || '?') + ' · restam ' + (r.restam || 0) + ' na fila');
    salvarEstado({ fase: 'enviando', item: r.item, intervalo: r.intervalo, desde: Date.now() });
    location.href = BASE + '/send?phone=' + encodeURIComponent(r.item.telefone) + '&text=' + encodeURIComponent(r.item.texto);
  }

  let timer = null;
  function laco() {
    clearTimeout(timer);
    if (pausado()) { msg('Pausado. Nada será enviado até você clicar em Continuar.'); return; }
    if (qr()) { msg('Aguardando o WhatsApp Web conectar...'); timer = setTimeout(laco, 5000); return; }
    if (estado.fase !== 'esperando') return;
    const falta = (estado.ate || 0) - Date.now();
    if (falta > 0) { const el = document.getElementById('rr-msg'); if (el && !/^⏳|^⚠️/.test(el.textContent)) msg(el.textContent.split(' · próxima')[0] + ' · próxima em ' + Math.ceil(falta / 1000) + 's'); timer = setTimeout(laco, Math.min(falta, 1000)); return; }
    pedirProximo();
  }

  /* ── início ── */
  (async function () {
    if (pausado()) { msg('Pausado. Nada será enviado até você clicar em Continuar.'); return; }
    if (estado.fase === 'enviando') {
      if (/\/send/.test(location.pathname + location.search) && /phone=/.test(location.search)) return enviarAtual();
      if (Date.now() - (estado.desde || 0) < 3 * 60000) return enviarAtual();
      await chamar('regua.robo_resultado', { id: estado.item.id, resultado: 'erro', obs: 'envio interrompido (a página recarregou)' });
      salvarEstado({ fase: 'esperando', ate: 0 });
    }
    laco();
  })();
})();
