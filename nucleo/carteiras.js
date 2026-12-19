/* Jornada do Aluno · carteiras de atendimento por curso
 *
 * Cada curso fica com um atendente em todas as bases (Engajamento Ímpar, Par e Técnico
 * e Renovação), porque o mesmo aluno passa pelas duas bases.
 * Divisão aprovada por Marcela em 19/12/2026 (bases de 19/12/2026, 2.846 alunos ativos).
 * Para mudar um curso de dono, mova o nome do curso para a lista de outra pessoa.
 * O semestre par tem ajustes próprios na lista PAR, mais abaixo.
 * Curso que não está em nenhuma lista aparece como "Sem atendente" no filtro.
 */
(function () {
  const CARTEIRAS = [
    { email: 'angelica.lima@estacio.br', nome: 'Angélica', grupo: 'Saúde A', cursos: [
      "BIOMEDICINA",
      "CIENCIAS BIOLOGICAS - BACHARELADO",
      "ESTETICA E COSMETICA",
      "FISIOTERAPIA",
      "MEDICINA VETERINARIA",
      "ODONTOLOGIA",
      "PSICOLOGIA",
      "PSICOPEDAGOGIA",
      "SERVICO SOCIAL",
    ] },
    { email: 'larissa.miranda@estacio.br', nome: 'Larissa Miranda', grupo: 'Saúde B', cursos: [
      "CIENCIAS BIOLOGICAS - LICENCIATURA",
      "EDUCACAO FISICA - BACHARELADO",
      "EDUCACAO FISICA - LICENCIATURA",
      "ENFERMAGEM",
      "FARMACIA",
      "FONOAUDIOLOGIA",
      "GESTAO HOSPITALAR",
      "NUTRICAO",
      "RADIOLOGIA",
      "TERAPIA OCUPACIONAL",
    ] },
    { email: 'alice.caravlho@estacio.br', nome: 'Alice', grupo: 'Direito e Gestão', cursos: [
      "ADMINISTRACAO",
      "ADMINISTRACAO PUBLICA",
      "CIENCIAS CONTABEIS",
      "CIENCIAS ECONOMICAS",
      "COMERCIO EXTERIOR",
      "DIREITO",
      "EMPREENDEDORISMO",
      "GESTAO COMERCIAL",
      "GESTAO DE E-COMMERCE",
      "GESTAO DE RECURSOS HUMANOS",
      "GESTAO DE SEGURANCA PRIVADA",
      "GESTAO DE TURISMO",
      "GESTAO FINANCEIRA",
      "GESTAO PUBLICA",
      "HOTELARIA",
      "INVESTIGACAO FORENSE E PERICIA CRIMINAL",
      "JORNALISMO",
      "LOGISTICA",
      "MARKETING",
      "MARKETING DIGITAL",
      "PROCESSOS GERENCIAIS",
      "PUBLICIDADE E PROPAGANDA",
      "RELACOES INTERNACIONAIS",
      "SEGURANCA PUBLICA",
      "SERVICOS JURIDICOS E NOTARIAIS",
      "TURISMO - LICENCIATURA",
    ] },
    { email: 'yasmin.saviolo@estacio.br', nome: 'Yasmin', grupo: 'Engenharias, TI e Licenciaturas', cursos: [
      "ANALISE E DESENVOLVIMENTO DE SISTEMAS",
      "ARTES VISUAIS",
      "AUTOMACAO INDUSTRIAL",
      "BANCO DE DADOS",
      "BIBLIOTECONOMIA",
      "CIENCIA DA COMPUTACAO",
      "CIENCIA DE DADOS",
      "CIENCIAS POLITICAS",
      "CIENCIAS SOCIAIS",
      "CINEMA E AUDIOVISUAL",
      "COMPUTACAO - LICENCIATURA",
      "COZINHA CONTEMPORANEA",
      "DEFESA CIBERNETICA",
      "DESIGN DE INTERIORES",
      "DESIGN DE MODA",
      "DESIGN GRAFICO",
      "ENGENHARIA CIVIL",
      "ENGENHARIA DE COMPUTACAO",
      "ENGENHARIA DE PRODUCAO",
      "ENGENHARIA DE SOFTWARE",
      "ENGENHARIA ELETRICA",
      "ENGENHARIA MECANICA",
      "FILOSOFIA - LICENCIATURA",
      "FISICA - LICENCIATURA",
      "FOTOGRAFIA",
      "GASTRONOMIA",
      "GEOGRAFIA - BACHARELADO",
      "GEOGRAFIA - LICENCIATURA",
      "GESTAO DA PRODUCAO INDUSTRIAL",
      "GESTAO DA QUALIDADE",
      "GESTAO DA TECNOLOGIA DA INFORMACAO",
      "GOVERNANCA DE IA & AUDITORIA ALGORITMICA",
      "HISTORIA - BACHARELADO",
      "HISTORIA - LICENCIATURA",
      "HISTORIA - SEGUNDA LICENCIATURA",
      "JOGOS DIGITAIS",
      "LETRAS - ESPANHOL",
      "LETRAS - INGLES",
      "LETRAS - INGLES - FORMACAO PEDAGOGICA",
      "LETRAS - LIBRAS - LINGUA PORTUGUESA",
      "LETRAS - LINGUA PORTUGUESA - BACHARELADO",
      "LETRAS - LINGUA PORTUGUESA - LICENCIATURA",
      "LETRAS - LINGUA PORTUGUESA - SEGUNDA LICENCIATURA",
      "MATEMATICA - FORMACAO PEDAGOGICA",
      "MATEMATICA - LICENCIATURA",
      "PEDAGOGIA",
      "PRODUCAO AUDIOVISUAL",
      "QUIMICA - LICENCIATURA",
      "REDES DE COMPUTADORES",
      "SEGURANCA NO TRABALHO",
      "SISTEMAS DE INFORMACAO",
      "SOCIOLOGIA - LICENCIATURA",
      "TECNOLOGIAS EDUCACIONAIS",
      "TEOLOGIA - BACHARELADO",
    ] },
  ];

  // Semestre par (Engajamento Par e Renovação de ciclo par, como 2026.4): divisão própria, aprovada em 19/12/2026,
  // para o Par ficar proporcional entre os 4. Aqui ficam só os cursos que, no par, mudam de dono; o resto segue a lista acima.
  const PAR = {
    'angelica.lima@estacio.br': [
      "AUTOMACAO INDUSTRIAL",
      "DEFESA CIBERNETICA",
      "DESIGN GRAFICO",
      "FILOSOFIA - LICENCIATURA",
      "GESTAO COMERCIAL",
      "GESTAO DA QUALIDADE",
      "GESTAO FINANCEIRA",
      "HISTORIA - BACHARELADO",
      "HISTORIA - LICENCIATURA",
      "JOGOS DIGITAIS",
      "LETRAS - ESPANHOL",
      "LETRAS - LINGUA PORTUGUESA - BACHARELADO",
      "MARKETING",
      "PEDAGOGIA",
      "PUBLICIDADE E PROPAGANDA",
      "REDES DE COMPUTADORES",
    ],
    'larissa.miranda@estacio.br': [
      "CIENCIA DA COMPUTACAO",
      "DESIGN DE INTERIORES",
      "EMPREENDEDORISMO",
      "ENGENHARIA CIVIL",
      "ENGENHARIA ELETRICA",
      "GASTRONOMIA",
      "GESTAO DA TECNOLOGIA DA INFORMACAO",
      "GESTAO DE SEGURANCA PRIVADA",
      "GESTAO PUBLICA",
      "JORNALISMO",
      "LETRAS - INGLES",
      "LETRAS - LIBRAS - LINGUA PORTUGUESA",
      "LETRAS - LINGUA PORTUGUESA - SEGUNDA LICENCIATURA",
      "PROCESSOS GERENCIAIS",
      "PRODUCAO AUDIOVISUAL",
      "SOCIOLOGIA - LICENCIATURA",
      "TECNOLOGIAS EDUCACIONAIS",
      "TEOLOGIA - BACHARELADO",
    ],
    'alice.caravlho@estacio.br': [
      "GESTAO DA PRODUCAO INDUSTRIAL",
    ],
    'yasmin.saviolo@estacio.br': [
      "CIENCIAS ECONOMICAS",
      "FARMACIA",
      "SEGURANCA PUBLICA",
    ],
  };

  // nomes de curso vêm em caixa alta e sem acento na base; normaliza para comparar
  const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
  const DONO = {};
  CARTEIRAS.forEach((c) => c.cursos.forEach((curso) => { DONO[norm(curso)] = c; }));
  const DONO_PAR = Object.assign({}, DONO);
  Object.keys(PAR).forEach((email) => {
    const c = CARTEIRAS.filter((x) => x.email === email)[0];
    if (c) PAR[email].forEach((curso) => { DONO_PAR[norm(curso)] = c; });
  });
  // semestre: 'par' usa a divisão do par; qualquer outro valor ('impar', 'ct', vazio) usa a principal
  const mapa = (semestre) => (semestre === 'par' ? DONO_PAR : DONO);

  function emailLogado() {
    try {
      const s = window.Api && Api.Sessao ? Api.Sessao.ler() : JSON.parse(localStorage.getItem('jornada_sessao') || 'null');
      return s && s.me && s.me.email ? String(s.me.email).toLowerCase() : '';
    } catch (e) { return ''; }
  }

  window.Carteiras = {
    lista: CARTEIRAS,
    donoDoCurso: (curso, semestre) => mapa(semestre)[norm(curso)] || null,
    /* ciclo da Renovação (ex.: 2026.4) -> 'par' quando termina em número par, senão 'impar' */
    semestreDoCiclo: (ciclo) => { const m = String(ciclo || '').match(/(\d)\s*$/); return m && Number(m[1]) % 2 === 0 ? 'par' : 'impar'; },
    deEmail: (email) => CARTEIRAS.filter((c) => c.email === String(email || '').toLowerCase())[0] || null,
    minha: () => window.Carteiras.deEmail(emailLogado()),
    /* valor do filtro: '' todas, 'meus' do usuário logado, 'sem' sem atendente, ou o e-mail de alguém */
    passa(curso, valor, semestre) {
      if (!valor) return true;
      const d = mapa(semestre)[norm(curso)];
      if (valor === 'sem') return !d;
      const alvo = valor === 'meus' ? emailLogado() : valor;
      return !!d && d.email === alvo;
    },
    /* opções do filtro; padrão "meus" para quem tem carteira */
    opcoes(sel) {
      const eu = window.Carteiras.minha();
      const o = (v, t) => `<option value="${v}"${v === sel ? ' selected' : ''}>${t}</option>`;
      return o('', 'Todas as carteiras') + (eu ? o('meus', 'Meus cursos') : '') +
        CARTEIRAS.map((c) => o(c.email, c.nome + ' · ' + c.grupo)).join('') + o('sem', 'Cursos sem atendente');
    },
    padrao: () => (window.Carteiras.minha() ? 'meus' : ''),
  };
})();
