(function () {
  'use strict';

  // Sistema do Trilho do Vencedor (turmas, matrícula, presença) — app à
  // parte (Next.js/Vercel), unificado sob /trilho no mesmo domínio deste
  // site. Absoluto (em vez de relativo) porque o Oikos também pode ser
  // acessado direto pelo GitHub Pages, onde /trilho não existiria.
  var TRILHO_APP_URL = 'https://sistemaoikos.vercel.app/trilho';

  var MESES_PT = ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];
  var MES_ABREV = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  // Fallback só — a lista de verdade vem de celula_hierarquia (banco),
  // ver currentCelulaList().
  var celOrder = ['Otavio e Jô', 'Claudio e Renata', 'Pr.Paulo', 'Josivan e Celia', 'Janaina'];

  // Hierarquia de posições dentro da igreja, da chegada (Visitante) até liderança sênior.
  var posicaoOrder = ['Visitante', 'Frequentador Assíduo', 'Membro', 'Líder em Treinamento', 'Anfitrião', 'Anjo da Guarda', 'Líder', 'Discipulador', 'Obreiro', 'Pastor de Rede', 'Pastor'];
  var posicaoColor = {
    'Visitante': '#8A63C9', 'Frequentador Assíduo': '#149C88', 'Membro': '#1B2344',
    'Líder em Treinamento': '#7FA8E8', 'Anfitrião': '#5B8FE0', 'Anjo da Guarda': '#C77DBB',
    'Líder': '#3B5FDD', 'Discipulador': '#6B3FA0', 'Obreiro': '#0E7A68',
    'Pastor de Rede': '#A1780F', 'Pastor': '#B0281E',
  };
  // Posições "além de Visitante/FA" — usadas nos KPIs de Liderança e Membros da rede.
  var POSICOES_LIDERANCA = ['Líder em Treinamento', 'Anfitrião', 'Anjo da Guarda', 'Líder', 'Discipulador', 'Obreiro', 'Pastor de Rede', 'Pastor'];
  var POSICOES_REDE = ['Membro'].concat(POSICOES_LIDERANCA);
  var POSICOES_POTENCIAIS = ['Visitante', 'Frequentador Assíduo'];

  var CIVIL_ORDER = ['Casado (a)', 'Solteiro (a)', 'Viuvo (a)', 'Divorciado(a)', 'Amasiado (a)'];
  var CIVIL_LABELS = { 'Casado (a)': 'Casado(a)', 'Solteiro (a)': 'Solteiro(a)', 'Viuvo (a)': 'Viúvo(a)', 'Divorciado(a)': 'Divorciado(a)', 'Amasiado (a)': 'Amasiado(a)' };

  // Tipo de cadastro. Cada tipo é contado pelo próprio nome — nunca
  // "tudo que não é Adulto", senão Jovens caem junto com Kids.
  var TIPO_OPTIONS = [
    { v: 'Adultos', label: 'Adultos' },
    { v: 'Jovens', label: 'Jovens' },
    { v: 'Kids e Juvenis', label: 'Kids e Juvenis' },
  ];

  function contaTipo(pessoas, tipo) {
    return pessoas.filter(function (p) { return p.tipo === tipo; }).length;
  }

  // "3 adultos · 1 jovem · 2 kids/juvenis" — só os tipos que aparecem.
  function tipoResumo(pessoas) {
    var a = contaTipo(pessoas, 'Adultos'), j = contaTipo(pessoas, 'Jovens'), k = contaTipo(pessoas, 'Kids e Juvenis');
    var partes = [];
    if (a) partes.push(a + (a === 1 ? ' adulto' : ' adultos'));
    if (j) partes.push(j + (j === 1 ? ' jovem' : ' jovens'));
    if (k) partes.push(k + ' kids/juvenis');
    return partes.length ? partes.join(' · ') : 'ninguém na seleção';
  }

  // "124 membros · 17 FAs · 46 visitantes" — o avesso do tipoResumo.
  function situacaoResumo(pessoas) {
    var m = filtraGrupo(pessoas, 'principal').length;
    var f = filtraGrupo(pessoas, 'fa').length;
    var v = filtraGrupo(pessoas, 'visit').length;
    var partes = [];
    if (m) partes.push(m + (m === 1 ? ' membro' : ' membros'));
    if (f) partes.push(f + (f === 1 ? ' FA' : ' FAs'));
    if (v) partes.push(v + (v === 1 ? ' visitante' : ' visitantes'));
    return partes.length ? partes.join(' · ') : 'ninguém na seleção';
  }

  function tipoFilterOptions(atual) {
    return opt('', 'Todos os tipos', atual === '') + TIPO_OPTIONS.map(function (o) { return opt(o.v, o.label, atual === o.v); }).join('');
  }

  // Jornada da pessoa na igreja (members.status_pessoa) — separada da
  // função ministerial (members.funcao). Ver add_hierarquia_status.sql.
  var STATUS_OPTIONS = [
    { v: 'Visitante', label: 'Visitante' },
    { v: 'Frequentador Assíduo', label: 'Frequentador Assíduo (FA)' },
    { v: 'Membro', label: 'Membro' },
  ];
  // Uma pessoa ocupa uma função por vez; subir de Líder para
  // Discipulador troca a função, não acumula.
  var FUNCOES_MINISTERIAIS = ['Anfitrião', 'Líder em Treinamento', 'Anjo da Guarda', 'Líder', 'Discipulador', 'Obreiro', 'Pastor de Rede', 'Pastor'];
  var FUNCAO_OPTIONS = FUNCOES_MINISTERIAIS.map(function (f) { return { v: f, label: f }; });

  // `posicao` continua sendo o rótulo único usado por telas, gráficos e
  // RLS: a função quando existe, senão o status (igual ao gatilho do banco).
  function posicaoDe(status, funcao) {
    return funcao || status || 'Visitante';
  }

  function statusDeMembro(p) {
    if (!p) return 'Visitante';
    if (p.status_pessoa) return p.status_pessoa;
    return (p.posicao === 'Visitante' || p.posicao === 'Frequentador Assíduo') ? p.posicao : 'Membro';
  }

  function funcaoDeMembro(p) {
    if (!p) return '';
    if (p.funcao) return p.funcao;
    return ['Visitante', 'Frequentador Assíduo', 'Membro'].indexOf(p.posicao) < 0 ? p.posicao : '';
  }

  // Os indicadores são duas leituras do mesmo grupo de pessoas, e cada
  // leitura soma o total de pessoas ativas do recorte:
  //   por situação — membros (liderança inclusa) + frequentadores + visitantes
  //   por faixa     — adultos + jovens + kids e juvenis
  // Ninguém entra em dois grupos da mesma leitura nem fica de fora.
  // A situação são os três cartões; a faixa é a linha de botões embaixo
  // deles, e cada cartão abre a própria composição por faixa. Clicar em
  // qualquer um filtra a lista e os gráficos pela mesma conta.
  var GRUPOS_KPI = {
    principal: { label: 'Membros', cor: '#1B2344', testa: function (p) { return POSICOES_REDE.indexOf(p.posicao) >= 0; } },
    fa: { label: 'Frequentadores Assíduos', cor: '#0E7A68', testa: function (p) { return p.posicao === 'Frequentador Assíduo'; } },
    visit: { label: 'Visitantes', cor: '#6B3FA0', testa: function (p) { return p.posicao === 'Visitante'; } },
    adultos: { label: 'Adultos', cor: '#2E4FC7', testa: function (p) { return p.tipo === 'Adultos'; } },
    jovens: { label: 'Jovens', cor: '#C2410C', testa: function (p) { return p.tipo === 'Jovens'; } },
    kids: { label: 'Kids e Juvenis', cor: '#3B6FD4', testa: function (p) { return p.tipo === 'Kids e Juvenis'; } },
  };
  var SITUACAO_KPI = ['principal', 'fa', 'visit'];
  var FAIXA_KPI = ['adultos', 'jovens', 'kids'];

  function filtraGrupo(pessoas, grupo) {
    var g = GRUPOS_KPI[grupo];
    return g ? pessoas.filter(g.testa) : pessoas;
  }

  // Uma conta só para o Início e para o Cadastro: as duas telas mostram os
  // mesmos indicadores, e já divergiram por calcularem cada uma do seu jeito.
  function kpisDe(pessoas) {
    var grupo = function (chave, detalhe) {
      var dentro = filtraGrupo(pessoas, chave);
      return {
        chave: chave, label: GRUPOS_KPI[chave].label, cor: GRUPOS_KPI[chave].cor, valor: dentro.length,
        // A composição pela outra leitura. As partes vazias ficam, com
        // zero: é o que mantém os três cartões do mesmo tamanho, com as
        // linhas na mesma altura.
        partes: detalhe.map(function (d) {
          var n = filtraGrupo(dentro, d).length;
          return { label: GRUPOS_KPI[d].label, n: n, zero: !n };
        }),
      };
    };
    return {
      total: pessoas.length,
      situacao: SITUACAO_KPI.map(function (c) { return grupo(c, FAIXA_KPI); }),
      faixas: FAIXA_KPI.map(function (c) { return grupo(c, SITUACAO_KPI); }),
    };
  }

  function posicaoOptions() {
    return posicaoOrder.map(function (p) { return { v: p, label: p }; });
  }

  // Situação da pessoa na rede. Só 'ativo' entra nas contagens e nos
  // relatórios por célula — todo o resto zera o campo `active`:
  // inativo (continua cadastrado, mas não participa hoje),
  // transferências (não contam como "perdido") e perdido (saiu e não
  // quer mais participar de nenhuma igreja).
  var SITUACAO_OPTIONS = [
    { v: 'ativo', label: 'Ativo' },
    { v: 'inativo', label: 'Inativo' },
    { v: 'transferido_celula', label: 'Transferido — outra célula' },
    { v: 'transferido_rede', label: 'Transferido — outra rede' },
    { v: 'transferido_igreja', label: 'Transferido — outra igreja' },
    { v: 'perdido', label: 'Perdido' },
  ];
  var SITUACAO_LABELS = SITUACAO_OPTIONS.reduce(function (m, o) { m[o.v] = o.label; return m; }, {});

  function safeGet(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function safeSet(key, val) {
    try { localStorage.setItem(key, val); } catch (e) {}
  }

  // ---------------------------------------------------------------------
  // Supabase
  // ---------------------------------------------------------------------
  var sb = null;

  function supabaseConfigured() {
    var url = window.SUPABASE_URL, key = window.SUPABASE_ANON_KEY;
    return !!(url && key && url.indexOf('COLE_AQUI') === -1 && key.indexOf('COLE_AQUI') === -1);
  }

  var novoFormDefaults = { nome: '', tipo: 'Adultos', celula: 'Otavio e Jô', status: 'Visitante', funcao: '', supervisorId: '', batizado: 'Não', encontro: 'Não', civil: 'Solteiro (a)', nasc: '', tel: '', email: '', maturidade: 'Não', ctl: 'Não', seminario: 'Não', ceifeiros: 'Não', situacao: 'ativo', saidaDetalhe: '', conjugeId: '', conjugeNome: '', conjugeQuery: '' };
  // Campos que o cônjuge herda de quem foi salvo: onde a pessoa é
  // contada (célula), se é contada (situação) e o nível de acesso
  // (posição). O "Admin" mora em profiles.is_admin e é espelhado à
  // parte, pela function sincronizar_acesso_conjuge().
  var CAMPOS_HERDADOS_CONJUGE = ['celula', 'posicao', 'funcao', 'status_pessoa', 'situacao_saida', 'active'];
  var publicFormDefaults = { nome: '', tipo: 'Adultos', celula: '', nasc: '', tel: '' };
  // modo: 'novo' (cadastra a pessoa agora) ou 'existente' (já cadastrada, só recebe posição/login)
  // tipoLogin: 'senha' (Edge Function cria o usuário) ou 'google'
  // (grava um convite; a pessoa entra com Google e vincula sozinha).
  var adminLiderFormDefaults = { modo: 'novo', nome: '', posicao: 'Líder', celula: '', memberId: '', query: '', criarLogin: true, tipoLogin: 'senha', email: '', senha: '' };

  // Link de frequência da célula: index.html?frequencia=CODIGO — o líder
  // lança a presença sem login (ver supabase/add_frequencia_link.sql).
  function urlTokenFrequencia() {
    try {
      var m = window.location.search.match(/[?&]frequencia=([^&]+)/);
      return m ? decodeURIComponent(m[1]) : '';
    } catch (e) { return ''; }
  }

  function urlWantsCadastroPublico() {
    try { return /[?&]cadastro(=|&|$)/.test(window.location.search); } catch (e) { return false; }
  }

  var state = {
    q: '',
    filters: { tipo: '', celula: '', posicao: '', batizado: '', encontro: '', grupo: '', rede: null },
    sort: { key: 'idade', dir: 1 },
    sortVisitantes: { key: 'idade', dir: 1 },
    sortKids: { key: 'idade', dir: -1 },
    selected: null,
    excluindoMembroId: null,
    tab: 'home',
    sidebarOpen: false,
    // Menu colapsado (vira trilho de ícones) — lembrado entre sessões.
    sidebarCollapsed: (function () {
      try { return localStorage.getItem('oikos-menu-colapsado') === '1'; } catch (e) { return false; }
    })(),
    // Quais temas do menu (ex: "Apoio ao Líder") estão fechados — lembrado entre sessões.
    // painel "Mais": conta, ajustes e o resto do menu
    sheetOpen: false,

    sidebarGruposFechados: (function () {
      try { return JSON.parse(localStorage.getItem('oikos-menu-grupos-fechados') || '{}'); } catch (e) { return {}; }
    })(),
    // Subtítulo do sidebar (tabela configuracoes) — valor inicial até carregar do banco.
    subtitulo: 'Videira Igreja em Células',
    editandoSubtitulo: false,
    subtituloSalvando: false,
    // Início: Pastor/Admin podem recortar a rede por Obreiro e Discipulador
    homeFilters: { obreiro: '', discipulador: '' },
    trilhoFilters: { celula: '', curso: '' },

    // autenticação (Supabase Auth)
    session: false,         // false = deslogado; objeto = logado
    loginForm: { email: '', senha: '' },
    loginError: null,
    loginLoading: false,
    // Liderança visível sem login, só para o "Já sou líder" escolher o
    // próprio nome (liderancas_publicas()).
    liderancas: [],
    liderancasStatus: 'idle',

    // primeiro acesso com senha criada pelo admin: a pessoa cria a dela
    trocaSenhaSaving: false,
    trocaSenhaErro: null,

    // vínculo login → cadastro (profiles)
    profile: null,          // null = ainda verificando; false = sem vínculo; objeto = vinculado
    profileStatus: 'idle',
    meuPerfil: null,        // meu_perfil(): { is_full, celula, posicao, member_id }
    meuNome: '',
    meuConjugeId: null,     // meu_conjuge_id(): o casal divide a mesma rede
    directory: [],          // members_directory, usado só na tela de vínculo
    directoryStatus: 'idle',
    selfLinkQuery: '',
    selfLinkSaving: false,
    selfLinkError: null,

    // auto-cadastro de quem entrou por login social e não tinha convite
    socialForm: Object.assign({}, publicFormDefaults),
    socialSaving: false,
    socialError: null,

    // hierarquia célula → discipulador/obreiro (só Pastor/Admin edita)
    celulaHierarquia: [],
    hierarquiaStatus: 'idle',
    hierarquiaSaving: false,

    // Dados da Célula: nome/dia/horário, editável por Líder (a própria)
    // e Discipulador (toda a rede) — não só Pastor/Admin.
    celulaDadosEdit: null,   // { original, nome, dia, horario }
    celulaDadosSaving: false,
    celulaDadosError: null,
    celulaDadosSalvo: null,

    // aba Administração: criar célula / criar liderança + login
    adminCelulaForm: { nome: '', discipuladorId: '', obreiroId: '' },
    adminCelulaSaving: false,
    adminCelulaError: null,
    adminCelulaSalvo: false,
    // editar célula existente: { original, nome, discipuladorId, obreiroId }
    adminCelulaEdit: null,
    adminCelulaEditSaving: false,
    adminCelulaEditError: null,
    adminCelulaEditSalvo: null,
    adminCelulaExcluindo: false,
    adminLinkSaving: false,
    adminLinkCopiado: false,

    // Administração → Acessos
    adminAba: 'acessos',          // acessos | semcelula | estrutura
    acessos: [],                  // acessos_da_rede(): quem tem login, convite, último acesso
    acessosStatus: 'idle',
    acessosFiltro: 'faltando',    // faltando | todos | convidados | comacesso
    acessosBusca: '',
    acessosMarcados: {},          // member_id -> true
    acessosSaving: false,
    acessosErro: null,
    acessosFeito: null,           // { pessoas: [{nome,email}], senha } depois de liberar
    acessosCopiado: false,

    // Administração → Sem célula: a fila de quem está cadastrado mas
    // ainda não tem célula, esperando o administrador alocar.
    semCelulaBusca: '',
    semCelulaEscolha: {},         // member_id -> célula escolhida no select
    semCelulaSalvandoId: null,
    semCelulaErro: null,
    semCelulaFeito: null,         // texto do aviso verde depois de alocar
    semCelulaReativar: true,      // alocar um inativo também o traz de volta

    // Administração → Reset de senha
    adminResetForm: { query: '', memberId: '', nome: '', email: '' },
    adminResetSaving: false,
    adminResetErro: null,
    adminResetFeito: null,     // { nome, email, senha } com o reset pronto
    adminResetCopiado: false,

    adminLiderForm: Object.assign({}, adminLiderFormDefaults),
    adminLiderSaving: false,
    adminLiderError: null,
    adminLiderSalvo: false,
    // Dados do último e-mail autorizado, pra montar o aviso que o admin
    // manda pra pessoa (o app não envia e-mail nenhum sozinho).
    adminLiderConvite: null,
    adminConviteCopiado: false,

    // frequência por link (sem login)
    fpToken: urlTokenFrequencia(),
    fpStatus: 'idle',             // idle | loading | ok | error
    fpErro: null,
    fpCelula: '',
    fpData: '',
    fpPessoas: [],                // [{ id, nome, status, presente }]
    fpMarcados: {},
    fpJaLancado: false,
    fpSaving: false,
    fpSalvo: null,                // { presentes, total } depois de salvar
    fpVisitante: null,            // { nome, tel } com o formulário aberto
    fpVisitanteSaving: false,

    // "Já sou líder" (sem login): pedido de acesso de liderança
    lidAberto: false,
    lidForm: { etapa: 'inicio', nome: '', funcao: 'Líder', celula: '', tel: '', email: '' },
    lidSaving: false,
    lidErro: null,
    lidResultado: null,           // { titulo, texto } depois de enviar
    solicitacoes: [],             // pedidos pendentes (só acesso total vê)
    adminSolicitacaoId: null,     // pedido que está sendo liberado agora

    // cadastro público (sem login)
    isPublicCadastro: urlWantsCadastroPublico(),
    publicForm: Object.assign({}, publicFormDefaults),
    publicSaving: false,
    publicError: null,
    publicSalvo: false,
    publicSalvoSemCelula: false,   // muda o texto do "obrigado" de quem não escolheu célula
    celulasPublicas: [],
    celulasPublicasStatus: 'idle',

    // membros (Supabase)
    members: [],
    membersStatus: 'idle',  // idle | loading | ok | error
    lastMembersSync: null,

    // novo cadastro / edição de membro
    novoForm: Object.assign({}, novoFormDefaults),
    novoSalvo: false,
    novoSaving: false,
    novoError: null,
    novoEditId: null,
    novoEditOriginal: null,



    // frequência das células (lançamento semanal do líder)
    freqTab: 'lancar',            // lancar | historico | painel
    // Célula e culto são lançamentos separados, cada um com a sua data.
    freqModo: 'celula',           // celula | culto
    freqCelula: '',
    freqData: '',                 // data do encontro da célula
    freqCultoData: '',            // data do culto
    freqEncontro: null,           // linha de celula_encontros da célula+data
    freqCulto: null,              // linha de cultos da data escolhida
    freqEncontroStatus: 'idle',
    freqPresencas: {},            // member_id -> presente na célula
    freqPresencasCulto: {},       // member_id -> presente no culto
    freqJaLancadas: {},           // quem já tinha linha salva (pra não sobrescrever created_by)
    freqJaLancadasCulto: {},
    freqEncontros: [],            // view frequencia_encontros (resumo por encontro)
    freqCultos: [],               // view frequencia_cultos (resumo por culto/célula)
    freqPlanilha: [],             // histórico importado da planilha (totais por célula/data)
    freqEncontrosStatus: 'idle',
    freqSaving: false,
    freqSalvo: false,
    freqErro: null,
    freqBusca: '',
    freqVisitante: null,          // { nome, tel, convidadoPor } com o form aberto
    freqVisitanteSaving: false,
    freqVisitanteErro: null,
    freqVisitanteDuplicado: null,
    freqPainel: { periodo: '8', celula: '', discipulador: '', obreiro: '' },
    freqHistoricoPessoaId: '',
    freqHistoricoPessoa: null,

    // Oikos IA (só para acesso total)
    iaPergunta: '',
    iaConversa: [],
    iaCarregando: false,
    iaErro: null,

    // células que quem está logado enxerga, segundo o banco (minhas_celulas())
    minhasCelulas: null,

    // Relatórios
    relFiltros: { periodo: '6', discipulador: '', celula: '' },
    relMovs: [],                  // movimentações dos últimos 24 meses (sem notas)
    relMovsStatus: 'idle',
    relPresenca: null,            // { celula, status, encontros: [{ data, presencas_celula }] }

    // movimentações (Supabase)
    movimentacoes: [],
    movStatus: 'idle',
    movFilters: { celula: '', campo: '' },
    movLista: 'fora',             // qual lista está aberta: fora da contagem | inativos
    novaNota: '',

    // Administração: buscar e editar o cadastro de qualquer pessoa
    adminBuscaCadastroQuery: '',

    // Apoio ao Líder: Mural de Avisos (QG)
    muralPosts: [],
    muralStatus: 'idle',
    muralLeitura: null,           // ISO da última leitura do usuário logado (null = nunca leu)
    muralTexto: '',
    muralSaving: false,

    // Apoio ao Líder: Palavras do Culto (esboços em PDF, só Admin publica)
    esbocos: [],
    esbocosStatus: 'idle',
    esbocoBusca: '',
    esbocoFormAberto: false,
    esbocoForm: { titulo: '', data: '' },
    esbocoSaving: false,
    esbocoErro: null,

    // Apoio ao Líder: Encontro com Deus (palavras por edição, só Admin publica)
    encontroEdicoes: [],
    encontroStatus: 'idle',
    encontroFormAberto: false,
    encontroForm: { edicaoId: '', novaEdicaoTitulo: '', novaEdicaoPeriodo: '', titulo: '' },
    encontroSaving: false,
    encontroErro: null,
  };

  function setState(patch) {
    var partial = typeof patch === 'function' ? patch(state) : patch;
    state = Object.assign({}, state, partial);
    render();
  }

  function data() {
    return state.members || [];
  }

  // ---------------------------------------------------------------------
  // Helpers ported from the original component
  // ---------------------------------------------------------------------
  function numOrZero(v) {
    var t = (v == null ? '' : String(v)).trim();
    if (!t || /^n[aã]o$/i.test(t)) return 0;
    var digits = t.replace(/\D/g, '');
    if (!digits) return 0;
    var n = parseInt(digits, 10);
    return isNaN(n) ? 0 : n;
  }

  function celulaLabel(c) {
    // Célula vazia é um estado de verdade (a fila de Administração →
    // Sem célula), não um dado faltando — então tem nome na tela.
    if (!c) return 'Sem célula definida';
    var m = { 'Otavio e Jô': 'Otávio e Jô', 'Claudio e Renata': 'Claudio e Renata', 'Pr.Paulo': 'Pr. Paulo', 'Josivan e Celia': 'Josivan e Célia', 'Janaina': 'Janaína', 'Discipulador': 'Discipulado' };
    return m[c] || c;
  }

  // Célula na tela, onde a coluna mostra a posição de quem não tem
  // célula: liderança sênior segue assim (Discipulador, Obreiro…), mas
  // quem deveria ter uma e está sem aparece como "Sem célula definida"
  // — senão o status da pessoa era lido como se fosse nome de célula.
  function celulaOuPosicao(p) {
    if (p.celula) return celulaLabel(p.celula);
    return celulaObrigatoria(p.posicao) ? 'Sem célula definida' : p.posicao;
  }

  // Lista de células vem do banco (celula_hierarquia, cadastrada pela
  // aba Administração) — celOrder só serve de fallback antes do
  // primeiro carregamento ou se a migração add_admin_area.sql ainda
  // não rodou nesse projeto.
  function currentCelulaList() {
    return (state.celulaHierarquia && state.celulaHierarquia.length)
      ? state.celulaHierarquia.map(function (h) { return h.celula; })
      : celOrder;
  }

  // Discipulador, Obreiro, Pastor e Pastor de Rede são liderança sênior
  // e não pertencem a uma célula específica — todo o resto precisa.
  var POSICOES_SEM_CELULA = ['Discipulador', 'Obreiro', 'Pastor', 'Pastor de Rede'];
  function celulaObrigatoria(posicao) {
    return POSICOES_SEM_CELULA.indexOf(posicao) < 0;
  }
  // Posições que a aba Administração pode cadastrar como "nova liderança".
  var POSICOES_ADMIN_LIDERANCA = ['Líder', 'Líder em Treinamento', 'Discipulador', 'Obreiro', 'Pastor de Rede', 'Pastor'];
  // Líder em Treinamento segue exatamente como Líder: tem célula própria
  // e o mesmo acesso de quem lidera a célula (a RLS olha pela célula da
  // pessoa, não pelo nome da função — ver pode_ver_celula() no Supabase).
  var FUNCOES_LIDER_DE_CELULA = ['Líder', 'Líder em Treinamento'];
  // Quem pode responder por um discipulador na tabela de hierarquia —
  // normalmente um Obreiro, mas também pode ser direto um Pastor de
  // Rede ou Pastor.
  var POSICOES_OBREIRO_OU_ACIMA = ['Obreiro', 'Pastor de Rede', 'Pastor'];
  // Dias aceitos em celula_hierarquia.dia_semana (add_dados_celula.sql).
  var DIAS_SEMANA = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];

  // members_nome_nasc_unique (supabase/add_unique_nome_nasc.sql) barra
  // cadastro duplicado (mesmo nome + mesma data de nascimento) direto
  // no banco — aqui só troca o erro cru do Postgres por uma mensagem
  // que a pessoa entende.
  function friendlyMemberInsertError(err) {
    if (!err) return null;
    if (err.code === '23505' || /members_nome_nasc_unique|duplicate key/i.test(err.message || '')) {
      return 'Já existe uma pessoa cadastrada com esse nome e essa data de nascimento.';
    }
    // Banco que ainda tem o check antigo, de quando célula era
    // obrigatória para todo mundo menos liderança sênior.
    if (/members_celula_required_check/.test(err.message || '')) {
      return 'Este banco ainda exige célula em todo cadastro. Rode supabase/permitir_membro_sem_celula.sql no SQL Editor do Supabase para liberar "Sem célula definida".';
    }
    return err.message;
  }

  function celulaLabelOrRaw(campo, v) {
    if (v == null) return '—';
    if (campo === 'celula') return celulaLabel(v);
    if (campo === 'situacao_saida') return SITUACAO_LABELS[v] || v;
    return v;
  }

  function setF(key, val) { setState(function (s) { var f = Object.assign({}, s.filters); f[key] = val; return { filters: f }; }); }
  // Clicar de novo no mesmo quadro tira o filtro.
  function toggleGrupoKpi(grupo) {
    setState(function (s) {
      var f = Object.assign({}, s.filters);
      f.grupo = f.grupo === grupo ? '' : grupo;
      return { filters: f, selected: null };
    });
  }

  function setTF(key, val) { setState(function (s) { var f = Object.assign({}, s.trilhoFilters); f[key] = val; return { trilhoFilters: f }; }); }
  function setNF(key, val) { setState(function (s) { var f = Object.assign({}, s.novoForm); f[key] = val; return { novoForm: f, novoSalvo: false }; }); }

  function ageFromIso(iso) {
    if (!iso) return null;
    var b = new Date(iso + 'T00:00:00');
    var now = new Date();
    var a = now.getFullYear() - b.getFullYear();
    var md = now.getMonth() - b.getMonth();
    if (md < 0 || (md === 0 && now.getDate() < b.getDate())) a--;
    return (a >= 0 && a < 120) ? a : null;
  }

  // ---------------------------------------------------------------------
  // Autenticação (Supabase Auth)
  // ---------------------------------------------------------------------
  function applySession(newSession) {
    // Evita re-render (e perda de foco/digitação em andamento) quando a
    // verificação de sessão não muda nada do que já está na tela: o estado
    // inicial já é "deslogado", então o caso comum (ninguém logado ainda)
    // não deve disparar setState nenhum.
    if (newSession === state.session) return;
    if (!newSession && !state.session) return;
    setState({ session: newSession });
    if (newSession) { loadProfile(); }
  }

  function checkSession() {
    if (!sb) return;
    sb.auth.getSession().then(function (res) {
      applySession((res.data && res.data.session) || false);
    });
    sb.auth.onAuthStateChange(function (_event, session) {
      applySession(session || false);
    });
  }

  // Login único: se já está logado no Trilho (mesma origem desde a
  // unificação de domínio, ver TRILHO_APP_URL), pega a sessão de lá e
  // loga aqui sozinho, sem pedir senha de novo. Só funciona same-origin
  // de verdade (a rota não manda cabeçalho CORS), então falha — e cai
  // na tela de login normal — se o Oikos for acessado fora do domínio
  // unificado (ex: direto pelo GitHub Pages). Silencioso de propósito:
  // é só uma tentativa a mais, nunca deve travar o carregamento normal.
  function tryBridgeSessionFromTrilho() {
    if (!sb) return;
    sb.auth.getSession().then(function (res) {
      if (res.data && res.data.session) return; // já logado, nada a fazer
      fetch(TRILHO_APP_URL + '/api/auth/session', { credentials: 'include' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (tok) {
          if (tok && tok.access_token && tok.refresh_token) {
            return sb.auth.setSession({ access_token: tok.access_token, refresh_token: tok.refresh_token });
          }
        })
        .catch(function () {});
    });
  }

  function doLogin() {
    var emailEl = document.getElementById('login-email');
    var senhaEl = document.getElementById('login-senha');
    var email = (emailEl && emailEl.value || '').trim();
    var senha = senhaEl && senhaEl.value || '';
    if (!email || !senha) return;
    setState({ loginLoading: true, loginError: null, loginForm: { email: email, senha: '' } });
    sb.auth.signInWithPassword({ email: email, password: senha }).then(function (res) {
      if (res.error) { setState({ loginLoading: false, loginError: res.error.message }); return; }
      setState({ loginLoading: false, loginForm: { email: '', senha: '' }, session: res.data.session });
      loadProfile();
    });
  }

  function loginComGoogle() {
    if (!sb) return;
    sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin + window.location.pathname } });
  }

  function doLogout() {
    pararVigiaSolicitacoes();
    sb.auth.signOut().then(function () {
      setState({ session: false, solicitacoes: [], members: [], movimentacoes: [], profile: null, meuPerfil: null, meuNome: '', meuConjugeId: null, directory: [], directoryStatus: 'idle', celulaHierarquia: [], tab: 'home', homeFilters: { obreiro: '', discipulador: '' }, trocaSenhaErro: null, trocaSenhaSaving: false, minhasCelulas: null, relFiltros: { periodo: '6', discipulador: '', celula: '' }, relMovs: [], relMovsStatus: 'idle', relPresenca: null, muralPosts: [], muralStatus: 'idle', muralLeitura: null, esbocos: [], esbocosStatus: 'idle', encontroEdicoes: [], encontroStatus: 'idle' });
      relPresencaPedida = '';
      relUltimo = null;
    });
  }


  // ---------------------------------------------------------------------
  // Vínculo login → cadastro (profiles) e hierarquia célula → discipulador/obreiro
  // ---------------------------------------------------------------------
  function afterLinked() {
    loadMembers(); loadMovimentacoes(); loadCelulaHierarquia(); loadFrequencia(); loadSolicitacoesLideranca();
    loadMinhasCelulas();
    loadMural(); loadEsbocos(); loadEncontro();
    vigiarSolicitacoes();
  }

  // Células que quem está logado enxerga, calculadas pelo próprio banco
  // (minhas_celulas(), add_relatorios_acesso.sql). Sem a migração, fica
  // null e o app segue com a regra montada aqui no navegador.
  function loadMinhasCelulas() {
    if (!sb) return;
    sb.rpc('minhas_celulas').then(function (res) {
      if (res.error || !Array.isArray(res.data)) return;
      setState({
        minhasCelulas: res.data.map(function (r) { return typeof r === 'string' ? r : (r.minhas_celulas || r.celula); }).filter(Boolean),
      });
    });
  }

  // Primeiro acesso de quem entrou com e-mail e senha: enquanto
  // profiles.senha_trocada for false, a pessoa ainda está com a senha
  // que o administrador criou e precisa trocar antes de ver o sistema.
  // Quem entra com Google não tem senha aqui, então nunca passa por isso;
  // se a migração ainda não rodou, a coluna vem indefinida e nada muda.
  function precisaTrocarSenha() {
    return !!(state.profile && state.profile.senha_trocada === false && !isSocialSession());
  }

  function setTrocaSenhaErro(msg) { setState({ trocaSenhaSaving: false, trocaSenhaErro: msg }); }

  function salvarNovaSenha() {
    if (!sb || !state.session) return;
    var campo = document.getElementById('nova-senha');
    var campo2 = document.getElementById('nova-senha2');
    var senha = (campo && campo.value) || '';
    var repetida = (campo2 && campo2.value) || '';
    if (senha.length < 6) { setTrocaSenhaErro('A senha precisa ter pelo menos 6 caracteres.'); return; }
    if (senha !== repetida) { setTrocaSenhaErro('As duas senhas estão diferentes.'); return; }
    setState({ trocaSenhaSaving: true, trocaSenhaErro: null });
    sb.auth.updateUser({ password: senha }).then(function (res) {
      if (res.error) { setTrocaSenhaErro(res.error.message || 'Não foi possível trocar a senha.'); return; }
      sb.from('profiles').update({ senha_trocada: true }).eq('user_id', state.session.user.id).then(function (up) {
        if (up.error) { setTrocaSenhaErro(up.error.message); return; }
        setState(function (st) {
          return {
            trocaSenhaSaving: false, trocaSenhaErro: null,
            profile: Object.assign({}, st.profile, { senha_trocada: true }),
          };
        });
      });
    });
  }

  function loadProfile() {
    if (!sb || !state.session) return;
    setState({ profileStatus: 'loading' });
    sb.from('profiles').select('*').eq('user_id', state.session.user.id).maybeSingle().then(function (res) {
      if (res.error) { console.warn('Erro ao carregar perfil:', res.error.message); setState({ profileStatus: 'error' }); return; }
      if (res.data) {
        setState({ profile: res.data, profileStatus: 'ok' });
        afterLinked();
        loadMeuPerfil(res.data.member_id);
        return;
      }
      // Sem vínculo ainda: pode ser alguém que um admin convidou por
      // e-mail (Administração → Convidar por Google). aceitar_convite()
      // confere o e-mail já verificado pelo provedor e vincula sozinho.
      sb.rpc('aceitar_convite').then(function (conv) {
        if (!conv.error && conv.data) { loadProfile(); return; }
        setState({ profile: false, profileStatus: 'ok' });
        // Quem entrou por e-mail/senha escolhe o próprio nome na lista
        // (fluxo de sempre). Quem entrou por login social sem convite
        // não pode fazer isso — só criar o próprio cadastro novo.
        if (!isSocialSession()) loadDirectory();
      });
    });
  }

  // Posição/célula de quem está logado, direto de meu_perfil(). Não dá
  // pra tirar isso de `members`: a RLS esconde a própria linha de quem
  // não tem célula (Discipulador, Obreiro), e sem ela o Início não sabe
  // qual rede mostrar. O nome vem de members_directory, que é aberta.
  function loadMeuPerfil(memberId) {
    if (!sb) return;
    sb.rpc('meu_perfil').then(function (res) {
      var row = res.data && (Array.isArray(res.data) ? res.data[0] : res.data);
      if (res.error || !row) return;
      setState({ meuPerfil: row });
    });
    // Cônjuge enxerga a mesma rede (supabase/add_rede_conjuge.sql). Se a
    // migração ainda não rodou, a RPC falha e o Início segue sem cônjuge.
    sb.rpc('meu_conjuge_id').then(function (res) {
      if (!res.error && res.data) setState({ meuConjugeId: res.data });
    });
    if (!memberId) return;
    sb.from('members_directory').select('id, nome').eq('id', memberId).maybeSingle().then(function (res) {
      if (!res.error && res.data) setState({ meuNome: res.data.nome });
    });
  }

  // Provedor da sessão atual: 'email' (login com senha) ou social
  // ('google', etc). Decide qual tela de vínculo aparece.
  function isSocialSession() {
    var u = state.session && state.session.user;
    var provider = u && u.app_metadata && u.app_metadata.provider;
    return !!provider && provider !== 'email';
  }

  function loadDirectory() {
    if (!sb) return;
    setState({ directoryStatus: 'loading' });
    sb.from('members_directory').select('*').order('nome').then(function (res) {
      if (res.error) { console.warn('Erro ao carregar diretório:', res.error.message); setState({ directoryStatus: 'error' }); return; }
      setState({ directory: (res.data || []).map(comNomeMaiusculo), directoryStatus: 'ok' });
    });
  }

  function setSelfLinkQuery(v) { setState({ selfLinkQuery: v }); }

  function selfLink(memberId) {
    if (!sb || !state.session || !memberId) return;
    setState({ selfLinkSaving: true, selfLinkError: null });
    sb.from('profiles').insert({ user_id: state.session.user.id, member_id: memberId }).select().single().then(function (res) {
      if (res.error) { setState({ selfLinkSaving: false, selfLinkError: res.error.message }); return; }
      setState({ selfLinkSaving: false, profile: res.data });
      afterLinked();
    });
  }

  // Auto-cadastro de quem entrou por login social sem convite: só pode
  // criar um cadastro NOVO pra si mesma (sempre Visitante) e vincular a
  // ele — nunca escolher alguém que já existe na lista.
  function setSocialField(key, val) {
    setState(function (s) { var f = Object.assign({}, s.socialForm); f[key] = val; return { socialForm: f, socialError: null }; });
  }

  function submitAutoCadastroSocial() {
    if (!sb || !state.session) return;
    var f = state.socialForm;
    var nascEl = document.getElementById('social-nasc');
    var nasc = nascEl ? nascEl.value : '';
    // Célula pode ficar em branco (fila de Administração → Sem célula).
    if (!f.nome.trim() || !nasc || !f.tel.trim()) {
      setState({ socialError: 'Preencha nome, data de nascimento e telefone antes de enviar.' });
      return;
    }
    setState({ socialSaving: true, socialError: null });
    var row = {
      nome: f.nome.trim(), tipo: f.tipo, celula: f.celula || null, nasc: nasc, tel: f.tel.trim(),
      posicao: 'Visitante', batizado: 'Não', encontro: 'Não', civil: 'Solteiro (a)',
      maturidade: 'Não', ctl: 'Não', seminario: 'Não', ceifeiros: 'Não',
      situacao_saida: 'ativo', active: true,
    };
    sb.from('members').insert(row).select().single().then(function (res) {
      if (res.error) { setState({ socialSaving: false, socialError: friendlyMemberInsertError(res.error) }); return; }
      sb.from('profiles').insert({ user_id: state.session.user.id, member_id: res.data.id }).select().single().then(function (p) {
        if (p.error) { setState({ socialSaving: false, socialError: p.error.message }); return; }
        setState({ socialSaving: false, socialForm: Object.assign({}, publicFormDefaults), profile: p.data });
        afterLinked();
      });
    });
  }

  function loadCelulaHierarquia() {
    if (!sb) return;
    setState({ hierarquiaStatus: 'loading' });
    // Sem order(), o Postgres pode devolver as linhas em ordem diferente
    // a cada busca — a tabela reordenava sozinha depois de cada troca de
    // discipulador/obreiro, dando a impressão de que a linha errada foi
    // alterada.
    sb.from('celula_hierarquia').select('*').order('celula').then(function (res) {
      if (res.error) { console.warn('Erro ao carregar hierarquia:', res.error.message); setState({ hierarquiaStatus: 'error' }); return; }
      setState({ celulaHierarquia: res.data, hierarquiaStatus: 'ok' });
    });
  }

  // Editar célula existente (nome, discipulador, obreiro). Passa pela
  // function editar_celula() (supabase/add_editar_celula.sql) porque
  // renomear precisa mover as pessoas da célula junto, numa transação só.
  function abrirEdicaoCelula(h) {
    setState({
      adminCelulaEdit: { original: h.celula, nome: h.celula, discipuladorId: h.discipulador_id || '', obreiroId: h.obreiro_id || '' },
      adminCelulaEditError: null, adminCelulaEditSalvo: null,
    });
    var el = document.getElementById('admincelula-edit-nome');
    if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.focus(); }
  }

  function setAdminCelulaEdit(key, val) {
    setState(function (s) {
      var e = Object.assign({}, s.adminCelulaEdit);
      e[key] = val;
      return { adminCelulaEdit: e, adminCelulaEditError: null };
    });
  }

  function cancelarEdicaoCelula() {
    setState({ adminCelulaEdit: null, adminCelulaEditError: null });
  }

  // Excluir célula (supabase/add_excluir_celula.sql). Quem estava na
  // célula passa para "Sem célula definida" — a fila de Administração →
  // Sem célula, de onde o administrador realoca cada um. Os encontros de
  // frequência daquela célula, esses somem de vez.
  //
  // Dois tempos, como na exclusão de cadastro: a primeira chamada não
  // apaga nada, só devolve o que vai acontecer, e a gente pergunta.
  function excluirCelulaAtual() {
    var e = state.adminCelulaEdit;
    if (!sb || !e) return;
    if (!window.confirm('Excluir definitivamente a célula "' + e.original + '"? Essa ação não pode ser desfeita.')) return;
    setState({ adminCelulaExcluindo: true, adminCelulaEditError: null });
    excluirCelulaRpc(e.original, false);
  }

  function excluirCelulaRpc(celula, forcar) {
    sb.rpc('excluir_celula', { p_celula: celula, p_forcar: !!forcar }).then(function (res) {
      if (res.error) {
        var msg = res.error.message || 'Não foi possível excluir.';
        if (res.error.code === 'PGRST202' || /could not find the function/i.test(msg)) {
          msg = 'Falta rodar supabase/add_excluir_celula.sql no SQL Editor do Supabase.';
        }
        setState({ adminCelulaExcluindo: false, adminCelulaEditError: msg });
        return;
      }
      var d = res.data || {};
      if (d.ok === false) {
        var itens = (d.itens || []).map(function (t) { return '\u2022 ' + t; }).join('\n');
        var querTudo = window.confirm(
          'A célula ' + celulaLabel(celula) + ' não está vazia. Excluir significa:\n\n' + itens +
          '\n\nIsso não pode ser desfeito. Quer mesmo excluir?'
        );
        if (!querTudo) { setState({ adminCelulaExcluindo: false }); return; }
        excluirCelulaRpc(celula, true);
        return;
      }
      var quantas = Number(d.pessoas || 0);
      setState({
        adminCelulaExcluindo: false, adminCelulaEdit: null,
        adminCelulaEditSalvo: 'Célula "' + celulaLabel(celula) + '" excluída.' +
          (quantas ? ' ' + quantas + ' pessoa(s) estão em "Sem célula definida", esperando nova célula.' : ''),
      });
      loadCelulaHierarquia(); loadMembers(); loadMovimentacoes(); loadFrequencia();
    });
  }

  // ---------------------------------------------------------------------
  // Dados da Célula (supabase/add_dados_celula.sql): nome/dia/horário,
  // aberto a Líder (a própria célula) e Discipulador (toda a rede) — não
  // só Pastor/Admin. Quem pode ver o quê é decidido no próprio Supabase
  // (pode_editar_celula()); aqui é só a tela.
  // ---------------------------------------------------------------------
  function abrirEdicaoDadosCelula(h) {
    setState({
      celulaDadosEdit: { original: h.celula, nome: h.celula, dia: h.dia_semana || '', horario: (h.horario || '').slice(0, 5) },
      celulaDadosError: null, celulaDadosSalvo: null,
    });
    var el = document.getElementById('celuladados-edit-nome');
    if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.focus(); }
  }

  function setCelulaDadosEdit(key, val) {
    setState(function (s) {
      var e = Object.assign({}, s.celulaDadosEdit);
      e[key] = val;
      return { celulaDadosEdit: e, celulaDadosError: null };
    });
  }

  function cancelarEdicaoDadosCelula() {
    setState({ celulaDadosEdit: null, celulaDadosError: null });
  }

  function salvarDadosCelula() {
    var e = state.celulaDadosEdit;
    if (!sb || !e) return;
    var nome = (e.nome || '').trim();
    if (!nome) { setState({ celulaDadosError: 'Digite o nome da célula.' }); return; }
    var horarioEl = document.getElementById('celuladados-edit-horario');
    var horario = (horarioEl && horarioEl.value) || '';
    setState({ celulaDadosSaving: true, celulaDadosError: null });
    sb.rpc('editar_dados_celula', {
      p_celula: e.original, p_novo_nome: nome,
      p_dia_semana: e.dia || null, p_horario: horario || null,
    }).then(function (res) {
      if (res.error) {
        var msg = res.error.message || 'Não foi possível salvar.';
        if (res.error.code === 'PGRST202' || /could not find the function/i.test(msg)) {
          msg = 'Falta rodar supabase/add_dados_celula.sql no SQL Editor do Supabase.';
        }
        setState({ celulaDadosSaving: false, celulaDadosError: msg });
        return;
      }
      var renomeou = nome !== e.original;
      setState(function (s) {
        var patch = { celulaDadosSaving: false, celulaDadosEdit: null, celulaDadosSalvo: 'Célula "' + nome + '" atualizada.' };
        if (renomeou && s.filters.celula === e.original) patch.filters = Object.assign({}, s.filters, { celula: nome });
        if (renomeou && s.novoForm.celula === e.original) patch.novoForm = Object.assign({}, s.novoForm, { celula: nome });
        return patch;
      });
      loadCelulaHierarquia();
      if (renomeou) { loadMembers(); loadMovimentacoes(); }
    });
  }

  // ---- Link de frequência da célula (sem login) ----
  function linkFrequenciaUrl(token) {
    return window.location.origin + window.location.pathname + '?frequencia=' + encodeURIComponent(token);
  }

  function gerarLinkFrequencia(celula) {
    if (!sb) return;
    setState({ adminLinkSaving: true, adminCelulaEditError: null });
    sb.rpc('gerar_token_frequencia', { p_celula: celula }).then(function (res) {
      if (res.error) {
        var msg = res.error.message || 'Não foi possível gerar o link.';
        if (res.error.code === 'PGRST202' || /could not find the function/i.test(msg)) {
          msg = 'Falta rodar supabase/add_frequencia_link.sql no SQL Editor do Supabase.';
        }
        setState({ adminLinkSaving: false, adminCelulaEditError: msg });
        return;
      }
      setState({ adminLinkSaving: false, adminLinkCopiado: false });
      loadCelulaHierarquia();
    });
  }

  function copiarLinkFrequencia(token) {
    var url = linkFrequenciaUrl(token);
    try {
      navigator.clipboard.writeText(url).then(function () { setState({ adminLinkCopiado: true }); });
    } catch (e) {
      window.prompt('Copie o link da frequência:', url);
    }
  }

  function compartilharLinkFrequencia(celula, token) {
    var texto = 'Lançamento de frequência da célula ' + celulaLabel(celula) + ':\n' + linkFrequenciaUrl(token) +
      '\n\nAbra o link no celular, marque quem esteve no encontro e toque em Salvar. Não precisa de login — guarde o link.';
    window.open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank');
  }

  function salvarEdicaoCelula() {
    var e = state.adminCelulaEdit;
    if (!sb || !e) return;
    var nome = (e.nome || '').trim();
    if (!nome) { setState({ adminCelulaEditError: 'Digite o nome da célula.' }); return; }
    setState({ adminCelulaEditSaving: true, adminCelulaEditError: null });
    sb.rpc('editar_celula', {
      p_celula: e.original, p_novo_nome: nome,
      p_discipulador_id: e.discipuladorId || null, p_obreiro_id: e.obreiroId || null,
    }).then(function (res) {
      if (res.error) {
        var msg = res.error.message || 'Não foi possível salvar.';
        if (res.error.code === 'PGRST202' || /could not find the function/i.test(msg)) {
          msg = 'Falta rodar supabase/add_editar_celula.sql no SQL Editor do Supabase.';
        }
        setState({ adminCelulaEditSaving: false, adminCelulaEditError: msg });
        return;
      }
      var renomeou = nome !== e.original;
      setState(function (s) {
        var patch = { adminCelulaEditSaving: false, adminCelulaEdit: null, adminCelulaEditSalvo: 'Célula "' + nome + '" atualizada.' };
        // Filtros e formulário que apontavam pro nome antigo seguem a célula.
        if (renomeou && s.filters.celula === e.original) patch.filters = Object.assign({}, s.filters, { celula: nome });
        if (renomeou && s.novoForm.celula === e.original) patch.novoForm = Object.assign({}, s.novoForm, { celula: nome });
        return patch;
      });
      loadCelulaHierarquia();
      if (renomeou) { loadMembers(); loadMovimentacoes(); }
    });
  }

  // ---------------------------------------------------------------------
  // Administração: nova célula, nova liderança (+ login inicial)
  // ---------------------------------------------------------------------
  function setAdminCelulaField(key, val) {
    setState(function (s) { var f = Object.assign({}, s.adminCelulaForm); f[key] = val; return { adminCelulaForm: f, adminCelulaError: null, adminCelulaSalvo: false }; });
  }

  function criarCelula() {
    if (!sb) return;
    var f = state.adminCelulaForm;
    var nome = (f.nome || '').trim();
    if (!nome) { setState({ adminCelulaError: 'Digite o nome da célula.' }); return; }
    setState({ adminCelulaSaving: true, adminCelulaError: null });
    sb.from('celula_hierarquia').insert({
      celula: nome,
      discipulador_id: f.discipuladorId || null,
      obreiro_id: f.obreiroId || null,
    }).then(function (res) {
      if (res.error) { setState({ adminCelulaSaving: false, adminCelulaError: res.error.message }); return; }
      setState({ adminCelulaSaving: false, adminCelulaSalvo: true, adminCelulaForm: { nome: '', discipuladorId: '', obreiroId: '' } });
      loadCelulaHierarquia();
    });
  }

  function setAdminLiderField(key, val) {
    setState(function (s) {
      var f = Object.assign({}, s.adminLiderForm);
      f[key] = val;
      // Digitar de novo na busca invalida a pessoa selecionada antes.
      if (key === 'query') f.memberId = '';
      return { adminLiderForm: f, adminLiderError: null, adminLiderSalvo: false };
    });
  }

  function setAdminLiderModo(modo) {
    setState({ adminLiderForm: Object.assign({}, adminLiderFormDefaults, { modo: modo }), adminLiderError: null, adminLiderSalvo: false });
  }

  function pickAdminLiderExistente(member) {
    setState(function (s) {
      var f = Object.assign({}, s.adminLiderForm);
      f.memberId = member.id; f.nome = member.nome;
      // Só mantém a posição atual se já for uma das opções de liderança
      // que essa tela oferece — senão o select mostraria "Líder" (1ª
      // opção) enquanto o estado teria um valor que nem aparece nele.
      f.posicao = POSICOES_ADMIN_LIDERANCA.indexOf(member.posicao) >= 0 ? member.posicao : 'Líder';
      f.celula = member.celula || ''; f.query = member.nome;
      return { adminLiderForm: f, adminLiderError: null, adminLiderSalvo: false };
    });
    // O e-mail do login não guarda estado (o cursor pula se for
    // controlado): depois do render, traz o e-mail que está no cadastro
    // da pessoa. Quem não tem e-mail na ficha deixa o campo vazio, em vez
    // de ficar com o e-mail de quem foi escolhido antes.
    var campoEmail = document.getElementById('adminlider-email');
    if (campoEmail) campoEmail.value = member.email || '';
  }

  // Mensagem de erro de sb.functions.invoke(): quando a function responde
  // (mesmo com erro), dá pra ler o corpo JSON via error.context.json().
  // Quando a chamada nem chega numa function de verdade (não publicada,
  // nome errado, etc.), o supabase-js só devolve "Failed to send a
  // request to the Edge Function" — aí a gente troca por uma explicação
  // que dá pra agir.
  function edgeFunctionErro(raw) {
    if (raw && raw.context && typeof raw.context.json === 'function') {
      return raw.context.json().then(function (body) { return (body && body.error) || raw.message || 'Não foi possível falar com o servidor.'; })
        .catch(function () { return raw.message || 'Não foi possível falar com o servidor.'; });
    }
    var msg = (raw && raw.message) || '';
    if (/failed to send a request/i.test(msg)) {
      return Promise.resolve('Não consegui falar com a Edge Function "admin-create-user". Ela provavelmente ainda não foi publicada no seu projeto Supabase, ou está numa versão antiga — veja "Criar login com senha inicial" no README e publique de novo.');
    }
    return Promise.resolve(msg || 'Não foi possível falar com o servidor.');
  }

  // Junta o cadastro (nome, posição, célula) com o que o banco sabe de
  // acesso. Uma linha por pessoa que é liderança ou já tem e-mail.
  function linhasAcessos(pessoas) {
    var porId = {};
    (state.acessos || []).forEach(function (a) { porId[a.member_id] = a; });
    var busca = (state.acessosBusca || '').trim().toLowerCase();
    var filtro = state.acessosFiltro;
    return (pessoas || []).filter(function (p) {
      if (p.active === false) return false;
      var a = porId[p.id];
      var eLideranca = FUNCOES_MINISTERIAIS.indexOf(funcaoDeMembro(p)) >= 0;
      return eLideranca || !!(a && (a.tem_login || a.convite_email)) || !!p.email;
    }).map(function (p) {
      var a = porId[p.id] || {};
      var email = (a.email || p.email || '').trim();
      var estado = a.tem_login ? 'comacesso' : (a.convite_email ? 'convidado' : (email ? 'semacesso' : 'sememail'));
      return {
        id: p.id, nome: p.nome, nomeOriginal: p.nomeOriginal || p.nome, posicao: funcaoDeMembro(p) || p.posicao,
        celula: p.celula ? celulaLabel(p.celula) : '—',
        email: email, estado: estado, temLogin: !!a.tem_login,
        ultimoAcesso: a.ultimo_acesso ? new Date(a.ultimo_acesso).toLocaleDateString('pt-BR') : '',
        trocouSenha: !!a.senha_trocada,
        podeLiberar: !!email && !a.tem_login,
        marcado: !!state.acessosMarcados[p.id],
      };
    }).filter(function (l) {
      if (busca && l.nome.toLowerCase().indexOf(busca) < 0 && l.email.toLowerCase().indexOf(busca) < 0) return false;
      if (filtro === 'faltando') return l.estado === 'semacesso' || l.estado === 'sememail';
      if (filtro === 'convidados') return l.estado === 'convidado';
      if (filtro === 'comacesso') return l.estado === 'comacesso';
      return true;
    }).sort(function (a, b) {
      var ordem = { semacesso: 0, sememail: 1, convidado: 2, comacesso: 3 };
      return (ordem[a.estado] - ordem[b.estado]) || a.nome.localeCompare(b.nome, 'pt');
    });
  }

  // ---- Acessos (Administração) ----
  // Quem tem login, quem foi convidado e quem ainda não tem nada. A lista
  // de pessoas é o cadastro que já existe; aqui só se liga o e-mail ao
  // acesso (acessos_da_rede() + member_invites + a Edge Function).
  function loadAcessos() {
    if (!sb) return;
    setState({ acessosStatus: 'loading' });
    sb.rpc('acessos_da_rede').then(function (res) {
      if (res.error) {
        console.warn('Painel de acessos indisponível:', res.error.message);
        setState({ acessosStatus: 'error' });
        return;
      }
      setState({ acessos: res.data || [], acessosStatus: 'ok' });
    });
  }

  function setAcessosFiltro(f) { setState({ acessosFiltro: f, acessosErro: null }); }
  function setAcessosBusca(v) { setState({ acessosBusca: v }); }

  function toggleAcessoMarcado(id) {
    setState(function (st) {
      var m = Object.assign({}, st.acessosMarcados);
      if (m[id]) delete m[id]; else m[id] = true;
      return { acessosMarcados: m, acessosErro: null };
    });
  }

  function limparMarcadosAcessos() { setState({ acessosMarcados: {}, acessosFeito: null, acessosErro: null }); }

  function marcarTodosAcessos(linhas) {
    setState(function () {
      var m = {};
      linhas.forEach(function (l) { if (l.podeLiberar) m[l.id] = true; });
      return { acessosMarcados: m, acessosErro: null };
    });
  }

  // Liberar por Google = gravar o convite. Quando a pessoa entrar com o
  // Google daquele e-mail, aceitar_convite() vincula sozinho.
  function liberarAcessoGoogle(pessoas) {
    if (!sb || !pessoas.length) return;
    setState({ acessosSaving: true, acessosErro: null, acessosFeito: null });
    var linhas = pessoas.map(function (p) { return { email: p.email, member_id: p.id }; });
    sb.from('member_invites').upsert(linhas, { onConflict: 'email' }).then(function (res) {
      if (res.error) { setState({ acessosSaving: false, acessosErro: res.error.message }); return; }
      setState({
        acessosSaving: false, acessosMarcados: {}, acessosCopiado: false,
        acessosFeito: { tipo: 'google', pessoas: pessoas },
      });
      loadAcessos();
    });
  }

  // Senha inicial: precisa da Edge Function (a chave secreta não pode vir
  // para o navegador). Uma pessoa por vez, com a senha que o admin define.
  function liberarAcessoSenha(pessoa, senha) {
    if (!sb) return;
    if ((senha || '').length < 6) { setState({ acessosErro: 'A senha inicial precisa ter pelo menos 6 caracteres.' }); return; }
    setState({ acessosSaving: true, acessosErro: null, acessosFeito: null });
    var acao = pessoa.temLogin ? 'reset' : 'criar';
    sb.functions.invoke('admin-create-user', { body: { acao: acao, email: pessoa.email, password: senha, member_id: pessoa.id } }).then(function (res) {
      if (res.error) {
        edgeFunctionErro(res.error).then(function (msg) { setState({ acessosSaving: false, acessosErro: msg }); });
        return;
      }
      if (res.data && res.data.error) { setState({ acessosSaving: false, acessosErro: res.data.error }); return; }
      setState({
        acessosSaving: false, acessosMarcados: {}, acessosCopiado: false,
        acessosFeito: { tipo: acao === 'reset' ? 'reset' : 'senha', pessoas: [pessoa], senha: senha },
      });
      loadAcessos();
    });
  }

  function textoAcessoPronto(feito) {
    if (!feito) return '';
    var p = feito.pessoas[0] || {};
    var link = window.location.origin + window.location.pathname;
    if (feito.tipo === 'google') {
      if (feito.pessoas.length > 1) {
        return [
          'Oi! Liberei o acesso de vocês ao Sistema OIKOS.',
          '',
          '1. Abra ' + link,
          '2. Toque em *Continuar com Google*',
          '3. Entre com o e-mail que você já usa:',
          '',
        ].concat(feito.pessoas.map(function (x) { return '• ' + (x.nomeOriginal || x.nome) + ': ' + x.email; })).join('\n');
      }
      return textoConviteAcesso(p.nomeOriginal || p.nome, p.email);
    }
    return [
      'Oi' + (p.nome ? ' ' + String(p.nomeOriginal || p.nome).split(/\s+/)[0] : '') + '! ' + (feito.tipo === 'reset' ? 'Sua senha do Sistema OIKOS foi redefinida.' : 'Criei o seu acesso ao Sistema OIKOS.'),
      '',
      'Para entrar:',
      '1. Abra ' + link,
      '2. E-mail: ' + p.email,
      '3. Senha temporária: ' + feito.senha,
      '',
      'Assim que entrar, o sistema pede para você criar a sua própria senha.',
    ].join('\n');
  }

  function compartilharAcesso() {
    var texto = textoAcessoPronto(state.acessosFeito);
    if (texto) window.open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank');
  }

  function copiarAcesso() {
    var texto = textoAcessoPronto(state.acessosFeito);
    if (!texto) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(texto).then(function () { setState({ acessosCopiado: true }); },
        function () { window.prompt('Copie a mensagem:', texto); });
      return;
    }
    window.prompt('Copie a mensagem:', texto);
  }

  // ---- Reset de senha (Administração) ----
  function setAdminResetQuery(valor) {
    setState(function (s) {
      return { adminResetForm: Object.assign({}, s.adminResetForm, { query: valor, memberId: '', nome: '' }), adminResetErro: null };
    });
  }

  function pickAdminReset(member) {
    setState(function (s) {
      return {
        adminResetForm: Object.assign({}, s.adminResetForm, { memberId: member.id, nome: member.nomeOriginal || member.nome, query: member.nome, email: member.email || '' }),
        adminResetErro: null, adminResetFeito: null,
      };
    });
    // O campo de e-mail não guarda estado (igual ao login) — preenche direto.
    var campo = document.getElementById('adminreset-email');
    if (campo) campo.value = member.email || '';
  }

  function limparAdminReset() {
    setState({ adminResetForm: { query: '', memberId: '', nome: '', email: '' }, adminResetErro: null, adminResetFeito: null, adminResetCopiado: false });
  }

  // Senha temporária fácil de ditar no telefone.
  function gerarSenhaTemporaria() {
    var letras = 'abcdefghijkmnpqrstuvwxyz';
    var palavra = '';
    for (var i = 0; i < 4; i++) palavra += letras.charAt(Math.floor(Math.random() * letras.length));
    var numero = String(Math.floor(Math.random() * 9000) + 1000);
    var senha = 'oikos' + palavra + numero;
    var campo = document.getElementById('adminreset-senha');
    if (campo) { campo.value = senha; campo.focus(); }
    return senha;
  }

  function textoResetSenha(nome, email, senha) {
    var link = window.location.origin + window.location.pathname;
    return [
      'Oi' + (nome ? ' ' + String(nome).split(/\s+/)[0] : '') + '! Sua senha do Sistema OIKOS foi redefinida.',
      '',
      'Para entrar:',
      '1. Abra ' + link,
      '2. E-mail: ' + email,
      '3. Senha temporária: ' + senha,
      '',
      'Assim que entrar, o sistema vai pedir para você criar a sua própria senha.',
    ].join('\n');
  }

  function compartilharResetWhatsapp() {
    var r = state.adminResetFeito;
    if (!r) return;
    window.open('https://wa.me/?text=' + encodeURIComponent(textoResetSenha(r.nome, r.email, r.senha)), '_blank');
  }

  function copiarReset() {
    var r = state.adminResetFeito;
    if (!r) return;
    var texto = textoResetSenha(r.nome, r.email, r.senha);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(texto).then(function () { setState({ adminResetCopiado: true }); },
        function () { window.prompt('Copie a mensagem:', texto); });
      return;
    }
    window.prompt('Copie a mensagem:', texto);
  }

  function resetarSenha() {
    if (!sb) return;
    var f = state.adminResetForm;
    var campoEmail = document.getElementById('adminreset-email');
    var campoSenha = document.getElementById('adminreset-senha');
    var email = emailValido((campoEmail && campoEmail.value) || f.email || '');
    var senha = (campoSenha && campoSenha.value) || '';
    if (!email) { setState({ adminResetErro: 'Digite o e-mail de login da pessoa.' }); return; }
    if (senha.length < 6) { setState({ adminResetErro: 'A senha temporária precisa ter pelo menos 6 caracteres.' }); return; }
    setState({ adminResetSaving: true, adminResetErro: null, adminResetFeito: null });
    sb.functions.invoke('admin-create-user', { body: { acao: 'reset', email: email, password: senha } }).then(function (res) {
      if (res.error) {
        edgeFunctionErro(res.error).then(function (msg) { setState({ adminResetSaving: false, adminResetErro: msg }); });
        return;
      }
      if (res.data && res.data.error) { setState({ adminResetSaving: false, adminResetErro: res.data.error }); return; }
      setState({
        adminResetSaving: false, adminResetCopiado: false,
        adminResetFeito: { nome: f.nome || '', email: email, senha: senha },
        adminResetForm: { query: '', memberId: '', nome: '', email: '' },
      });
      // Depois do setState a tela é redesenhada: limpa os campos novos,
      // não os antigos (que já saíram do documento).
      var novoEmail = document.getElementById('adminreset-email');
      var novaSenha = document.getElementById('adminreset-senha');
      if (novoEmail) novoEmail.value = '';
      if (novaSenha) novaSenha.value = '';
    });
  }

  function submitAdminLider() {
    if (!sb) return;
    var f = state.adminLiderForm;
    var precisaCelula = celulaObrigatoria(f.posicao);
    // E-mail/senha ficam sem binding de estado (mesmo padrão do login) —
    // campos type=email/password perdem o cursor se forem controlados.
    var emailEl = document.getElementById('adminlider-email');
    var senhaEl = document.getElementById('adminlider-senha');
    var email = ((emailEl && emailEl.value) || '').trim();
    var senha = (senhaEl && senhaEl.value) || '';

    if (f.modo === 'novo' && !f.nome.trim()) { setState({ adminLiderError: 'Digite o nome da pessoa.' }); return; }
    if (f.modo === 'existente' && !f.memberId) { setState({ adminLiderError: 'Selecione a pessoa já cadastrada.' }); return; }
    if (precisaCelula && !f.celula) { setState({ adminLiderError: 'Selecione a célula.' }); return; }
    if (FUNCOES_LIDER_DE_CELULA.indexOf(f.posicao) >= 0 && f.celula) {
      var h = (state.celulaHierarquia || []).filter(function (x) { return x.celula === f.celula; })[0];
      if (!h || !h.discipulador_id) {
        setState({ adminLiderError: 'Essa célula ainda não tem discipulador responsável. Defina um em "Nova Célula" (ou na tabela abaixo) antes de cadastrar o líder.' });
        return;
      }
    }
    var tipoLogin = f.tipoLogin || 'senha';
    if (f.criarLogin) {
      if (!email) { setState({ adminLiderError: 'Digite o e-mail de login.' }); return; }
      if (tipoLogin === 'senha' && (!senha || senha.length < 6)) { setState({ adminLiderError: 'A senha inicial precisa ter pelo menos 6 caracteres.' }); return; }
    }

    setState({ adminLiderSaving: true, adminLiderError: null });

    var afterMember = function (memberId) {
      // Trava o formulário em "pessoa já cadastrada" apontando pra quem
      // acabou de ser criado — se a criação do login falhar (ex: Edge
      // Function fora do ar) e o usuário tentar de novo, evita cadastrar
      // a mesma pessoa duas vezes; só tenta o login de novo.
      setState(function (s) {
        return { adminLiderForm: Object.assign({}, s.adminLiderForm, { modo: 'existente', memberId: memberId, nome: f.nome, query: f.nome }) };
      });
      if (!f.criarLogin) {
        setState({ adminLiderSaving: false, adminLiderSalvo: true, adminLiderForm: Object.assign({}, adminLiderFormDefaults), adminLiderConvite: null });
        loadMembers(); loadCelulaHierarquia(); concluirSolicitacaoPendente();
        return;
      }
      // Convite por Google: só grava o e-mail autorizado. Quando a
      // pessoa entrar com o Google desse e-mail, aceitar_convite()
      // vincula sozinho — sem Edge Function, sem senha.
      if (tipoLogin === 'google') {
        var nomeConvidado = f.nome;
        sb.from('member_invites').upsert({ email: email.toLowerCase(), member_id: memberId }, { onConflict: 'email' }).then(function (res) {
          if (res.error) { setState({ adminLiderSaving: false, adminLiderError: res.error.message }); return; }
          setState({
            adminLiderSaving: false, adminLiderSalvo: true,
            adminLiderForm: Object.assign({}, adminLiderFormDefaults),
            // Guardado só pra montar o aviso que o admin manda — o app
            // não envia e-mail nenhum pra pessoa.
            adminLiderConvite: { nome: nomeConvidado, email: email.toLowerCase() },
            adminConviteCopiado: false,
          });
          loadMembers(); loadCelulaHierarquia(); concluirSolicitacaoPendente();
        });
        return;
      }
      sb.functions.invoke('admin-create-user', { body: { email: email, password: senha, member_id: memberId } }).then(function (res) {
        if (res.error) {
          edgeFunctionErro(res.error).then(function (msg) { setState({ adminLiderSaving: false, adminLiderError: msg }); });
          return;
        }
        if (res.data && res.data.error) { setState({ adminLiderSaving: false, adminLiderError: res.data.error }); return; }
        setState({ adminLiderSaving: false, adminLiderSalvo: true, adminLiderForm: Object.assign({}, adminLiderFormDefaults), adminLiderConvite: null });
        loadMembers(); loadCelulaHierarquia(); concluirSolicitacaoPendente();
      });
    };

    if (f.modo === 'existente') {
      var patch = {
        posicao: f.posicao, funcao: f.posicao, status_pessoa: 'Membro',
        celula: precisaCelula ? (f.celula || null) : null,
      };
      // Quem ainda não tem e-mail no cadastro recebe o do login; quem já
      // tem algo digitado na ficha fica como está.
      var jaCadastrado = memberById(f.memberId);
      if (emailValido(email) && !(jaCadastrado && jaCadastrado.email)) patch.email = emailValido(email);
      sb.from('members').update(patch).eq('id', f.memberId).then(function (res) {
        if (res.error) { setState({ adminLiderSaving: false, adminLiderError: friendlyMemberInsertError(res.error) }); return; }
        afterMember(f.memberId);
      });
    } else {
      var row = {
        nome: f.nome.trim(), tipo: 'Adultos', posicao: f.posicao,
        funcao: f.posicao, status_pessoa: 'Membro',
        celula: precisaCelula ? (f.celula || null) : null,
        batizado: 'Não', encontro: 'Não', civil: 'Solteiro (a)',
        nasc: null, tel: '',
        // O e-mail do login também fica no cadastro, como contato.
        email: emailValido(email) || null,
        maturidade: 'Não', ctl: 'Não', seminario: 'Não', ceifeiros: 'Não',
        situacao_saida: 'ativo', active: true,
      };
      sb.from('members').insert(row).select().single().then(function (res) {
        if (res.error) { setState({ adminLiderSaving: false, adminLiderError: friendlyMemberInsertError(res.error) }); return; }
        afterMember(res.data.id);
      });
    }
  }

  // ---------------------------------------------------------------------
  // Cadastro público (sem login)
  // ---------------------------------------------------------------------
  function setPublicField(key, val) { setState(function (s) { var f = Object.assign({}, s.publicForm); f[key] = val; return { publicForm: f, publicError: null }; }); }

  // Quem não está logado não lê celula_hierarquia pela sessão normal —
  // a policy "hierarquia_select_anon" (add_admin_area.sql) libera isso
  // especificamente pra essa tela.
  function loadCelulasPublicas() {
    if (!sb) return;
    setState({ celulasPublicasStatus: 'loading' });
    sb.from('celula_hierarquia').select('celula').order('celula').then(function (res) {
      if (res.error) { console.warn('Erro ao carregar células:', res.error.message); setState({ celulasPublicasStatus: 'error' }); return; }
      setState({ celulasPublicas: res.data.map(function (r) { return r.celula; }), celulasPublicasStatus: 'ok' });
    });
  }

  // ---------------------------------------------------------------------
  // Configurações (supabase/add_configuracoes.sql) — por enquanto só o
  // subtítulo do menu lateral, editável por quem tem acesso total.
  // ---------------------------------------------------------------------
  function loadConfiguracoes() {
    if (!sb) return;
    sb.from('configuracoes').select('subtitulo').eq('id', 1).maybeSingle().then(function (res) {
      if (res.error || !res.data) return; // mantém o valor padrão se a tabela ainda não existir
      setState({ subtitulo: res.data.subtitulo });
    });
  }

  function toggleSidebarCollapsed() {
    setState(function (s) {
      var colapsado = !s.sidebarCollapsed;
      try { localStorage.setItem('oikos-menu-colapsado', colapsado ? '1' : '0'); } catch (e) {}
      return { sidebarCollapsed: colapsado };
    });
  }

  function toggleGrupoMenu(label) {
    setState(function (s) {
      var g = Object.assign({}, s.sidebarGruposFechados);
      g[label] = !g[label];
      try { localStorage.setItem('oikos-menu-grupos-fechados', JSON.stringify(g)); } catch (e) {}
      return { sidebarGruposFechados: g };
    });
  }

  function iniciarEdicaoSubtitulo() { setState({ editandoSubtitulo: true }); }
  function cancelarEdicaoSubtitulo() { setState({ editandoSubtitulo: false }); }

  function salvarSubtitulo(novoTexto) {
    var texto = String(novoTexto || '').trim();
    if (!texto || !sb) { setState({ editandoSubtitulo: false }); return; }
    setState({ subtituloSalvando: true });
    sb.from('configuracoes').update({ subtitulo: texto }).eq('id', 1).then(function (res) {
      if (res.error) {
        console.warn('Erro ao salvar subtítulo:', res.error.message);
        setState({ subtituloSalvando: false, editandoSubtitulo: false });
        return;
      }
      setState({ subtitulo: texto, subtituloSalvando: false, editandoSubtitulo: false });
    });
  }

  // ---------------------------------------------------------------------
  // "Já sou líder" (tela pública, sem login) — a pessoa se identifica e
  // deixa uma SOLICITAÇÃO de acesso; quem libera é o administrador
  // (supabase/add_solicitacoes_lideranca.sql). Nada aqui grava função de
  // liderança em members: sem login, só dá para criar o pedido.
  // ---------------------------------------------------------------------
  var FUNCOES_SOLICITACAO = [
    { v: 'Líder', label: 'Líder de célula' },
    { v: 'Líder em Treinamento', label: 'Líder em Treinamento' },
    { v: 'Discipulador', label: 'Discipulador' },
    { v: 'Obreiro', label: 'Obreiro / Pastor de Rede' },
    { v: 'Pastor', label: 'Pastor' },
  ];
  // Quem aparece na lista de cada função (Obreiro e Pastor de Rede são a mesma função).
  var POSICOES_DA_FUNCAO = {
    'Discipulador': ['Discipulador'],
    'Obreiro': ['Obreiro', 'Pastor de Rede'],
    'Pastor': ['Pastor'],
  };
  var lidFormDefaults = { etapa: 'inicio', nome: '', funcao: 'Líder', celula: '', tel: '', email: '' };

  // Cadastro novo de liderança precisa de e-mail: é com ele que o admin
  // cria o login. Devolve o e-mail limpo, ou null se inválido.
  function emailValido(txt) {
    var e = String(txt || '').trim().toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) ? e : null;
  }

  function abrirSolicitacaoLideranca() {
    setState({ lidAberto: true, lidForm: Object.assign({}, lidFormDefaults), lidErro: null, lidResultado: null, lidSaving: false });
    loadCelulasPublicas();
    loadLiderancasPublicas();
  }

  function fecharSolicitacaoLideranca() { setState({ lidAberto: false, lidErro: null }); }

  function setLidField(key, val) {
    setState(function (s) {
      var f = Object.assign({}, s.lidForm);
      f[key] = val;
      return { lidForm: f, lidErro: null };
    });
  }

  function setLidEtapa(etapa) {
    setState(function (s) { return { lidForm: Object.assign({}, s.lidForm, { etapa: etapa }), lidErro: null }; });
  }

  function erroSolicitacao(err) {
    var msg = (err && err.message) || 'Não foi possível enviar agora.';
    if ((err && err.code === '42P01') || /relation .*solicitacoes_lideranca|could not find the table|schema cache/i.test(msg)) {
      return 'Falta rodar supabase/add_solicitacoes_lideranca.sql no Supabase.';
    }
    return msg;
  }

  function enviarSolicitacao(row, resultado) {
    if (!sb) return;
    setState({ lidSaving: true, lidErro: null });
    // Sem .select(): quem não tem login pode criar o pedido, mas não lê a tabela.
    sb.from('solicitacoes_lideranca').insert(row).then(function (res) {
      if (res.error) { setState({ lidSaving: false, lidErro: erroSolicitacao(res.error) }); return; }
      setState(function (s) {
        return { lidSaving: false, lidResultado: resultado, lidForm: Object.assign({}, s.lidForm, { etapa: 'enviado' }) };
      });
    });
  }

  function continuarSolicitacao() {
    var f = state.lidForm;
    var nome = (f.nome || '').trim();
    if (nome.length < 3) { setState({ lidErro: 'Digite seu nome completo.' }); return; }
    // E-mail é pedido de toda a liderança, já na primeira tela — inclusive
    // de quem depois se acha na lista (é com ele que o login é criado).
    var email = emailValido(f.email);
    if (!email) { setState({ lidErro: 'Digite um e-mail válido — é com ele que o seu acesso será criado.' }); return; }

    if (FUNCOES_LIDER_DE_CELULA.indexOf(f.funcao) < 0) { setLidEtapa('lista'); return; }

    if (!f.celula) { setState({ lidErro: 'Escolha a célula que você lidera.' }); return; }
    // Confere o nome no cadastro pela function lider_ja_cadastrado(), que
    // devolve só essa pessoa — sem listar líder nenhum para quem está fora.
    setState({ lidSaving: true, lidErro: null });
    sb.rpc('lider_ja_cadastrado', { p_nome: nome }).then(function (res) {
      if (res.error) console.warn('Não deu para conferir o nome:', res.error.message);
      var achado = (Array.isArray(res.data) ? res.data[0] : res.data) || null;
      setState({ lidSaving: false });
      var rotulo = (FUNCOES_SOLICITACAO.filter(function (o) { return o.v === f.funcao; })[0] || {}).label || f.funcao;
      enviarSolicitacao({
        nome: achado ? achado.nome : nome, funcao: f.funcao, celula: f.celula, telefone: (f.tel || '').trim() || null, email: email,
        member_id: achado ? achado.id : null, ja_cadastrado: !!achado,
      }, achado
        ? { titulo: 'Você já está cadastrado(a)', texto: 'Encontramos o seu nome no Oikos' + (achado.celula ? ' (célula ' + celulaLabel(achado.celula) + ')' : '') + '. Procure o administrador do sistema para liberar o seu acesso — o seu pedido já foi enviado para ele.' }
        : { titulo: 'Pedido enviado', texto: 'Recebemos seus dados como ' + rotulo.toLowerCase() + ' da célula ' + celulaLabel(f.celula) + '. Procure o administrador do sistema para liberar o seu acesso.' });
    });
  }

  function escolherNomeNaLista(pessoa) {
    var f = state.lidForm;
    var rotulo = (FUNCOES_SOLICITACAO.filter(function (o) { return o.v === f.funcao; })[0] || {}).label || f.funcao;
    enviarSolicitacao({
      nome: pessoa.nomeOriginal || pessoa.nome, funcao: f.funcao, celula: null, telefone: (f.tel || '').trim() || null,
      email: emailValido(f.email),
      member_id: pessoa.id, ja_cadastrado: true,
    }, { titulo: 'Encontramos o seu cadastro', texto: pessoa.nome + ', você já está no Oikos como ' + rotulo + '. Seu pedido foi enviado: procure o administrador do sistema para liberar o seu acesso à rede.' });
  }

  function enviarCadastroNovoLideranca() {
    var f = state.lidForm;
    var nome = (f.nome || '').trim();
    if (nome.length < 3) { setState({ lidErro: 'Digite seu nome completo.' }); return; }
    var email = emailValido(f.email);
    if (!email) { setState({ lidErro: 'Digite um e-mail válido — é com ele que o seu acesso será criado.' }); return; }
    var rotulo = (FUNCOES_SOLICITACAO.filter(function (o) { return o.v === f.funcao; })[0] || {}).label || f.funcao;
    enviarSolicitacao({
      nome: nome, funcao: f.funcao, celula: null, telefone: (f.tel || '').trim() || null, email: email,
      member_id: null, ja_cadastrado: false,
    }, { titulo: 'Cadastro enviado', texto: 'Recebemos o seu cadastro como ' + rotulo + '. Procure o administrador do sistema para liberar o seu acesso à rede.' });
  }

  // ---- Lado do administrador: solicitações pendentes ----
  // Pedidos novos chegam enquanto o admin está com o sistema aberto: busca
  // de novo a cada minuto, para o alerta do menu acender sozinho.
  var intervaloSolicitacoes = null;
  function vigiarSolicitacoes() {
    if (intervaloSolicitacoes) return;
    intervaloSolicitacoes = setInterval(function () {
      if (state.session && state.profile) loadSolicitacoesLideranca();
    }, 60000);
  }

  function pararVigiaSolicitacoes() {
    if (intervaloSolicitacoes) { clearInterval(intervaloSolicitacoes); intervaloSolicitacoes = null; }
  }

  function loadSolicitacoesLideranca() {
    if (!sb) return;
    sb.from('solicitacoes_lideranca').select('*').eq('status', 'pendente').order('criado_em', { ascending: false }).then(function (res) {
      // Sem acesso total a RLS nega — é esperado, só não mostra nada.
      setState({ solicitacoes: res.error ? [] : (res.data || []) });
    });
  }

  // Preenche o formulário de Nova Liderança com o pedido; o admin só
  // confere, completa o login e salva.
  function liberarSolicitacao(s) {
    var membro = s.member_id ? memberById(s.member_id) : null;
    setState({
      adminSolicitacaoId: s.id,
      adminLiderForm: Object.assign({}, adminLiderFormDefaults, {
        modo: membro ? 'existente' : 'novo',
        memberId: membro ? membro.id : '',
        nome: membro ? (membro.nomeOriginal || membro.nome) : s.nome,
        query: membro ? membro.nome : '',
        posicao: s.funcao,
        celula: FUNCOES_LIDER_DE_CELULA.indexOf(s.funcao) >= 0 ? (s.celula || (membro && membro.celula) || '') : '',
      }),
      adminLiderError: null, adminLiderSalvo: false,
    });
    // O campo de e-mail do login não guarda estado (é lido da tela ao
    // salvar): preenche direto nele com o e-mail do pedido — ou, se o
    // pedido veio sem e-mail, com o que está no cadastro da pessoa.
    var campoEmail = document.getElementById('adminlider-email');
    var emailDoPedido = s.email || (membro && membro.email) || '';
    if (campoEmail && emailDoPedido) campoEmail.value = emailDoPedido;
    var alvo = document.getElementById('admin-nova-lideranca');
    if (alvo) alvo.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function resolverSolicitacao(id, status, depois) {
    sb.from('solicitacoes_lideranca').update({ status: status, resolvido_em: new Date().toISOString(), resolvido_por: meuUserId() }).eq('id', id).then(function (res) {
      if (res.error) console.warn('Solicitação:', res.error.message);
      loadSolicitacoesLideranca();
      if (depois) depois();
    });
  }

  function recusarSolicitacao(s) {
    if (!window.confirm('Recusar o pedido de ' + s.nome + '?')) return;
    resolverSolicitacao(s.id, 'recusada');
    if (state.adminSolicitacaoId === s.id) setState({ adminSolicitacaoId: null });
  }

  // Chamado quando a Nova Liderança é salva: se veio de um pedido, ele
  // passa a aprovado.
  function concluirSolicitacaoPendente() {
    var id = state.adminSolicitacaoId;
    if (!id) return;
    setState({ adminSolicitacaoId: null });
    resolverSolicitacao(id, 'aprovada');
  }

  function irParaCadastroPublico() { setState({ isPublicCadastro: true }); loadCelulasPublicas(); }
  function voltarParaLogin() { setState({ isPublicCadastro: false, publicSalvo: false, publicError: null }); }

  // Lista para o "Já sou líder" tocar no próprio nome: só Discipulador,
  // Obreiro, Pastor de Rede e Pastor, via liderancas_publicas()
  // (remover_acesso_publico.sql). Sem login, nenhuma outra pessoa do
  // cadastro é visível — nem pela tela, nem pela API.
  function loadLiderancasPublicas() {
    if (!sb) return;
    setState({ liderancasStatus: 'loading' });
    sb.rpc('liderancas_publicas').then(function (res) {
      if (res.error) { console.warn('Erro ao carregar a liderança:', res.error.message); setState({ liderancasStatus: 'error' }); return; }
      setState({ liderancas: (res.data || []).map(comNomeMaiusculo), liderancasStatus: 'ok' });
    });
  }

  function submitPublico() {
    if (!sb) return;
    var f = state.publicForm;
    var nascEl = document.getElementById('pub-nasc');
    var nasc = nascEl ? nascEl.value : '';
    // Célula é o único campo que pode ficar em branco: quem ainda não
    // tem uma entra na fila de Administração → Sem célula.
    if (!f.nome.trim() || !nasc || !f.tel.trim()) {
      setState({ publicError: 'Preencha nome, data de nascimento e telefone antes de enviar.' });
      return;
    }
    setState({ publicSaving: true, publicError: null });
    var row = {
      nome: f.nome.trim(), tipo: f.tipo, celula: f.celula || null, nasc: nasc, tel: f.tel.trim(),
      posicao: 'Visitante', batizado: 'Não', encontro: 'Não', civil: 'Solteiro (a)',
      maturidade: 'Não', ctl: 'Não', seminario: 'Não', ceifeiros: 'Não',
      situacao_saida: 'ativo', active: true,
    };
    sb.from('members').insert(row).then(function (res) {
      if (res.error) { setState({ publicSaving: false, publicError: friendlyMemberInsertError(res.error) }); return; }
      setState({ publicSaving: false, publicSalvo: true, publicSalvoSemCelula: !f.celula, publicForm: Object.assign({}, publicFormDefaults) });
    });
  }

  // ---------------------------------------------------------------------
  // Membros (Supabase)
  // ---------------------------------------------------------------------
  // Nome de pessoa aparece sempre em MAIÚSCULAS na tela. O que a pessoa
  // digitou fica guardado em `nomeOriginal` — é ele que volta para o
  // formulário de edição, para o banco não virar tudo maiúsculo.
  function nomeMaiusculo(nome) {
    return String(nome == null ? '' : nome).toLocaleUpperCase('pt-BR');
  }

  function comNomeMaiusculo(row) {
    if (!row || row.nome == null) return row;
    return Object.assign({}, row, { nome: nomeMaiusculo(row.nome), nomeOriginal: row.nome });
  }

  // Linhas que trazem a pessoa junto (movimentações, por exemplo).
  function comMembroMaiusculo(row) {
    if (!row || !row.members) return row;
    return Object.assign({}, row, { members: comNomeMaiusculo(row.members) });
  }

  function mapMemberRow(row) {
    return Object.assign({}, comNomeMaiusculo(row), { idade: ageFromIso(row.nasc) });
  }

  function loadMembers() {
    if (!sb) return;
    setState({ membersStatus: 'loading' });
    sb.from('members').select('*').order('nome').then(function (res) {
      if (res.error) { console.warn('Erro ao carregar membros:', res.error.message); setState({ membersStatus: 'error' }); return; }
      setState({ members: res.data.map(mapMemberRow), membersStatus: 'ok', lastMembersSync: new Date().toISOString() });
    });
  }

  function novoFormToRow(f) {
    var posicao = posicaoDe(f.status, f.funcao);
    return {
      nome: f.nome.trim(), tipo: f.tipo, celula: celulaObrigatoria(posicao) ? (f.celula || null) : null,
      posicao: posicao, status_pessoa: f.status, funcao: f.funcao || null,
      supervisor_id: f.supervisorId || null,
      batizado: f.batizado, encontro: f.encontro, civil: f.civil,
      nasc: f.nasc || null, tel: f.tel.trim(), email: (f.email || '').trim().toLowerCase() || null,
      maturidade: f.maturidade, ctl: f.ctl, seminario: f.seminario, ceifeiros: f.ceifeiros,
      situacao_saida: f.situacao, saida_detalhe: (f.saidaDetalhe || '').trim() || null,
      active: f.situacao === 'ativo',
      // Só casado tem cônjuge — mudar o estado civil desfaz o vínculo.
      conjuge_id: f.civil === 'Casado (a)' ? (f.conjugeId || null) : null,
    };
  }

  var MOVIMENTACAO_CAMPOS = ['celula', 'posicao', 'status_pessoa', 'funcao', 'batizado', 'encontro', 'situacao_saida'];

  var MOVIMENTACAO_LABELS = {
    celula: 'Célula', posicao: 'Posição', status_pessoa: 'Status', funcao: 'Função',
    batizado: 'Batismo', encontro: 'Encontro com Deus', situacao_saida: 'Situação', nota: 'Nota',
  };

  function startEditMembro(p) {
    var conjuge = p.conjuge_id ? memberById(p.conjuge_id) : null;
    setState({
      tab: 'novo', selected: null,
      novoForm: {
        nome: p.nomeOriginal || p.nome, tipo: p.tipo, celula: p.celula,
        status: statusDeMembro(p), funcao: funcaoDeMembro(p), supervisorId: p.supervisor_id || '',
        batizado: p.batizado, encontro: p.encontro, civil: p.civil,
        nasc: p.nasc || '', tel: p.tel || '', email: p.email || '',
        maturidade: p.maturidade, ctl: p.ctl, seminario: p.seminario, ceifeiros: p.ceifeiros,
        situacao: p.situacao_saida || 'ativo', saidaDetalhe: p.saida_detalhe || '',
        conjugeId: p.conjuge_id || '', conjugeNome: conjuge ? conjuge.nome : '', conjugeQuery: '',
      },
      novoEditId: p.id,
      novoEditOriginal: p,
      novoSalvo: false, novoError: null,
    });
  }

  function memberById(id) {
    return (state.members || []).filter(function (m) { return m.id === id; })[0] || null;
  }

  // Exclusão definitiva de cadastro — só Admin do sistema (botão fica
  // escondido pra quem não é; a função no banco também confere).
  // Usado pra tirar cadastros duplicados ou feitos por engano.
  //
  // Passa por excluir_membro() (supabase/add_excluir_membro.sql) em vez
  // de apagar direto: outras tabelas apontam pra members — inclusive as
  // do Trilho do Vencedor, que vive no mesmo banco — e um delete direto
  // voltava com a mensagem crua do Postgres sobre foreign key. A função
  // devolve ok:false com a lista do que está preso ao cadastro; aí a
  // gente pergunta e só então chama de novo forçando.
  function excluirMembro(p) {
    if (!sb) return;
    if (!window.confirm('Excluir definitivamente o cadastro de ' + p.nome + '? Essa ação não pode ser desfeita.')) return;
    setState({ excluindoMembroId: p.id });
    excluirMembroRpc(p, false);
  }

  function excluirMembroRpc(p, forcar) {
    sb.rpc('excluir_membro', { p_member_id: p.id, p_forcar: !!forcar }).then(function (res) {
      if (res.error) {
        var msg = res.error.message || 'Não foi possível excluir.';
        if (res.error.code === 'PGRST202' || /could not find the function/i.test(msg)) {
          msg = 'Falta rodar supabase/add_excluir_membro.sql no SQL Editor do Supabase.';
        }
        window.alert('Não foi possível excluir: ' + msg);
        setState({ excluindoMembroId: null });
        return;
      }
      var d = res.data || {};
      if (d.ok === false) {
        var itens = (d.itens || []).map(function (t) { return '\u2022 ' + t; }).join('\n');
        var querTudo = window.confirm(
          p.nome + ' não está só no cadastro. Excluir apaga junto:\n\n' + itens +
          '\n\nIsso não pode ser desfeito. Quer mesmo excluir tudo?'
        );
        if (!querTudo) { setState({ excluindoMembroId: null }); return; }
        excluirMembroRpc(p, true);
        return;
      }
      setState({ excluindoMembroId: null, selected: null });
      loadMembers();
    });
  }

  // ---------------------------------------------------------------------
  // Administração → Sem célula
  //
  // Uma pessoa pode ficar cadastrada sem célula: o visitante que se
  // cadastrou sozinho e ainda não sabe qual é a dele, o cadastro feito
  // às pressas, ou o inativo que o administrador tirou da célula antiga
  // pra realocar quando voltar. Todos caem nesta fila.
  //
  // Liderança sênior (Discipulador, Obreiro, Pastor, Pastor de Rede) não
  // entra: essa gente não tem célula de propósito.
  //
  // Sem célula, só quem tem acesso total enxerga a pessoa — a RLS olha
  // pela célula (pode_ver_celula), e célula nula não bate com a de
  // ninguém. Por isso a fila mora na Administração.
  // ---------------------------------------------------------------------
  function pessoasSemCelula(todas) {
    return (todas || []).filter(function (p) {
      return !p.celula && celulaObrigatoria(p.posicao);
    });
  }

  function linhasSemCelula(pessoas) {
    var busca = (state.semCelulaBusca || '').trim().toLowerCase();
    var celulas = currentCelulaList().map(function (c) { return { v: c, label: celulaLabel(c) }; });
    return pessoasSemCelula(pessoas)
      .filter(function (p) { return !busca || (p.nome || '').toLowerCase().indexOf(busca) >= 0; })
      .sort(function (a, b) { return (a.nome || '').localeCompare(b.nome || '', 'pt'); })
      .map(function (p) {
        var fora = p.situacao_saida && p.situacao_saida !== 'ativo';
        return {
          id: p.id, nome: p.nome,
          numeroLabel: p.numero != null ? 'Nº ' + p.numero : 'sem matrícula',
          posicao: funcaoDeMembro(p) || p.posicao,
          tipo: p.tipo || '—',
          fora: fora,
          situacaoLabel: SITUACAO_LABELS[p.situacao_saida] || 'Ativo',
          celulaOptions: celulas,
          escolha: (state.semCelulaEscolha || {})[p.id] || '',
          salvando: state.semCelulaSalvandoId === p.id,
          onEscolha: function (e) { setSemCelulaEscolha(p.id, e.target.value); },
          onAlocar: function () { alocarEmCelula(p); },
          onFicha: function () { setState({ tab: 'cadastro', selected: p, q: '' }); },
        };
      });
  }

  function setSemCelulaBusca(v) { setState({ semCelulaBusca: v }); }

  function setSemCelulaEscolha(id, celula) {
    setState(function (s) {
      var e = Object.assign({}, s.semCelulaEscolha);
      e[id] = celula;
      return { semCelulaEscolha: e, semCelulaErro: null };
    });
  }

  function setSemCelulaReativar(v) { setState({ semCelulaReativar: !!v }); }

  // Tira alguém da célula atual e manda pra fila. Pensado pro inativo
  // que vai voltar e ainda não se sabe pra onde — por isso a situação
  // não muda aqui, só a célula. O cônjuge vai junto, como em qualquer
  // mudança de célula (CAMPOS_HERDADOS_CONJUGE).
  function tirarDaCelula(p) {
    if (!sb) return;
    var conjuge = p.conjuge_id ? memberById(p.conjuge_id) : null;
    var pergunta = 'Tirar ' + p.nome + ' da célula ' + celulaLabel(p.celula) + '?' +
      (conjuge ? ' ' + conjuge.nome + ', como cônjuge, sai junto.' : '') +
      ' Quem sai vai para "Sem célula" na Administração, para você alocar depois.';
    if (!window.confirm(pergunta)) return;
    var anterior = p.celula;
    sb.from('members').update({ celula: null }).eq('id', p.id).then(function (res) {
      if (res.error) { window.alert('Não foi possível tirar da célula: ' + friendlyMemberInsertError(res.error)); return; }
      sb.from('movimentacoes').insert([{ member_id: p.id, campo: 'celula', valor_anterior: anterior, valor_novo: null }]).then(function () {
        var row = {
          conjuge_id: p.conjuge_id || null, celula: null,
          posicao: p.posicao, funcao: p.funcao || null, status_pessoa: p.status_pessoa,
          situacao_saida: p.situacao_saida, active: p.active,
        };
        sincronizarConjuge(p.id, row, p.conjuge_id || null, function () {
          loadMembers(); loadMovimentacoes();
        });
      });
    });
  }

  function alocarEmCelula(p) {
    if (!sb) return;
    var celula = (state.semCelulaEscolha || {})[p.id] || '';
    if (!celula) { setState({ semCelulaErro: 'Escolha a célula de ' + p.nome + ' antes de alocar.' }); return; }
    // Quem está fora da contagem volta a contar ao ser alocado, se o
    // administrador deixou a opção marcada — é o caso comum de quem
    // estava inativo e voltou.
    var reativar = !!state.semCelulaReativar && !!p.situacao_saida && p.situacao_saida !== 'ativo';
    var patch = { celula: celula };
    if (reativar) { patch.situacao_saida = 'ativo'; patch.active = true; }
    setState({ semCelulaSalvandoId: p.id, semCelulaErro: null, semCelulaFeito: null });
    sb.from('members').update(patch).eq('id', p.id).then(function (res) {
      if (res.error) {
        setState({ semCelulaSalvandoId: null, semCelulaErro: friendlyMemberInsertError(res.error) });
        return;
      }
      var movs = [{ member_id: p.id, campo: 'celula', valor_anterior: null, valor_novo: celula }];
      if (reativar) movs.push({ member_id: p.id, campo: 'situacao_saida', valor_anterior: p.situacao_saida, valor_novo: 'ativo' });
      sb.from('movimentacoes').insert(movs).then(function () {
        // O cônjuge herda célula e situação, igual a qualquer edição de ficha.
        var row = {
          conjuge_id: p.conjuge_id || null, celula: celula,
          posicao: p.posicao, funcao: p.funcao || null, status_pessoa: p.status_pessoa,
          situacao_saida: reativar ? 'ativo' : p.situacao_saida,
          active: reativar ? true : p.active,
        };
        var conjuge = p.conjuge_id ? memberById(p.conjuge_id) : null;
        sincronizarConjuge(p.id, row, p.conjuge_id || null, function () {
          setState(function (s) {
            var e = Object.assign({}, s.semCelulaEscolha);
            delete e[p.id];
            return {
              semCelulaSalvandoId: null, semCelulaEscolha: e,
              semCelulaFeito: p.nome + ' agora está na célula ' + celulaLabel(celula) +
                (reativar ? ' e voltou a contar como Ativo' : '') +
                (conjuge ? ', junto com ' + conjuge.nome + ' (cônjuge)' : '') + '.',
            };
          });
          loadMembers(); loadMovimentacoes();
        });
      });
    });
  }

  // Administração: busca por nome entre todas as pessoas cadastradas
  // (não só a própria célula/rede) — abre a ficha já em modo de edição.
  function setAdminBuscaCadastroQuery(v) { setState({ adminBuscaCadastroQuery: v }); }
  function editarCadastroDaAdministracao(p) {
    startEditMembro(p);
    setState({ adminBuscaCadastroQuery: '' });
  }

  function pickConjuge(m) {
    setState(function (s) {
      var f = Object.assign({}, s.novoForm, { conjugeId: m.id, conjugeNome: m.nome, conjugeQuery: '' });
      return { novoForm: f, novoSalvo: false };
    });
  }

  function limparConjuge() {
    setState(function (s) {
      var f = Object.assign({}, s.novoForm, { conjugeId: '', conjugeNome: '', conjugeQuery: '' });
      return { novoForm: f, novoSalvo: false };
    });
  }

  // Mantém o vínculo nos dois sentidos e replica célula, posição e
  // situação pro cônjuge, mais o "Admin" (que vive em profiles e só a
  // function sincronizar_acesso_conjuge pode copiar). Quem foi
  // desvinculado fica solto (conjuge_id = null).
  function sincronizarConjuge(memberId, row, conjugeAnteriorId, done) {
    var novoId = row.conjuge_id || null;
    var tarefas = [];

    if (conjugeAnteriorId && conjugeAnteriorId !== novoId) {
      tarefas.push(function (next) {
        sb.from('members').update({ conjuge_id: null }).eq('id', conjugeAnteriorId).then(function () { next(); });
      });
    }

    if (novoId) {
      tarefas.push(function (next) {
        var anterior = memberById(novoId);
        var patch = { conjuge_id: memberId };
        CAMPOS_HERDADOS_CONJUGE.forEach(function (campo) { patch[campo] = row[campo]; });
        sb.from('members').update(patch).eq('id', novoId).then(function () {
          // Registra em Movimentações o que mudou no cônjuge por herança.
          var movs = !anterior ? [] : MOVIMENTACAO_CAMPOS
            .filter(function (campo) { return patch[campo] !== undefined && anterior[campo] !== patch[campo]; })
            .map(function (campo) {
              return { member_id: novoId, campo: campo, valor_anterior: anterior[campo], valor_novo: patch[campo] };
            });
          if (movs.length) sb.from('movimentacoes').insert(movs).then(function () { next(); });
          else next();
        });
      });

      // Espelha o "Admin" (profiles.is_admin). A function ignora quem
      // não tem acesso total, então pra um líder comum isso é um no-op.
      tarefas.push(function (next) {
        sb.rpc('sincronizar_acesso_conjuge', { p_member_id: memberId }).then(function () { next(); });
      });
    }

    var i = 0;
    var proxima = function () {
      if (i >= tarefas.length) { done(); return; }
      tarefas[i++](proxima);
    };
    proxima();
  }

  function cancelEditMembro() {
    setState({ novoEditId: null, novoEditOriginal: null, novoForm: Object.assign({}, novoFormDefaults), novoSalvo: false, novoError: null });
  }

  function submitNovoMembro() {
    var f = state.novoForm;
    if (!f.nome.trim() || !sb) return;
    // Regra da hierarquia: Anfitrião é sempre um Membro com célula
    // (o banco também barra, aqui é só pra avisar antes de enviar).
    if (f.funcao === 'Anfitrião' && f.status !== 'Membro') {
      setState({ novoError: 'Anfitrião precisa estar como Membro. Ajuste o status antes de salvar.' });
      return;
    }
    // Anfitrião recebe a célula na casa dele — "Sem célula definida" não
    // faz sentido aí. O banco deixa passar (o check de célula saiu em
    // permitir_membro_sem_celula.sql), então a trava é aqui.
    if (f.funcao === 'Anfitrião' && !f.celula) {
      setState({ novoError: 'Anfitrião precisa ter uma célula — é na casa dele que ela acontece. Escolha a célula antes de salvar.' });
      return;
    }
    // E-mail é opcional, mas se foi digitado precisa ser um e-mail.
    if ((f.email || '').trim() && !emailValido(f.email)) {
      setState({ novoError: 'O e-mail digitado não parece válido. Corrija ou deixe o campo em branco.' });
      return;
    }
    var nascEl = document.getElementById('novo-nasc');
    var nascDigitada = nascEl ? nascEl.value : f.nasc;
    // Data de nascimento só é obrigatória ao CRIAR (editar não trava, pra
    // não bloquear atualização de cadastros antigos sem nascimento
    // preenchido) — sem ela members_nome_nasc_unique não pega duplicado.
    if (!state.novoEditId && !nascDigitada) {
      setState({ novoError: 'Digite a data de nascimento — ela evita cadastrar a mesma pessoa duas vezes.' });
      return;
    }
    setState({ novoSaving: true, novoError: null });
    var row = novoFormToRow(Object.assign({}, f, { nasc: nascDigitada }));

    if (state.novoEditId) {
      var original = state.novoEditOriginal;
      sb.from('members').update(row).eq('id', state.novoEditId).select().single().then(function (res) {
        if (res.error) { setState({ novoSaving: false, novoError: friendlyMemberInsertError(res.error) }); return; }
        var movs = MOVIMENTACAO_CAMPOS.filter(function (campo) { return original[campo] !== row[campo]; })
          .map(function (campo) { return { member_id: state.novoEditId, campo: campo, valor_anterior: original[campo], valor_novo: row[campo] }; });
        var afterSave = function () {
          sincronizarConjuge(state.novoEditId, row, original.conjuge_id || null, function () {
            setState({
              novoSaving: false, novoSalvo: true, tab: 'cadastro',
              novoEditId: null, novoEditOriginal: null, novoForm: Object.assign({}, novoFormDefaults),
              selected: mapMemberRow(res.data),
            });
            loadMembers(); loadMovimentacoes();
          });
        };
        if (movs.length) sb.from('movimentacoes').insert(movs).then(function () { afterSave(); });
        else afterSave();
      });
    } else {
      sb.from('members').insert(row).select().single().then(function (res) {
        if (res.error) { setState({ novoSaving: false, novoError: friendlyMemberInsertError(res.error) }); return; }
        sincronizarConjuge(res.data.id, row, null, function () {
          setState({ novoSaving: false, novoSalvo: true, novoForm: Object.assign({}, novoFormDefaults) });
          loadMembers(); loadMovimentacoes();
        });
      });
    }
  }

  // ---------------------------------------------------------------------
  // Frequência das células (supabase/add_frequencia.sql)
  //
  // Um encontro por célula/data (celula_encontros) + a presença de cada
  // pessoa nele (presencas_celula). A presença no CULTO da semana não
  // ganha tabela nova: vai pra cultos/presencas_culto, as mesmas que a
  // tela "Presença no Culto" já usa.
  // ---------------------------------------------------------------------
  function hojeIso() {
    var d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  function isoMenosDias(dias) {
    var d = new Date();
    d.setDate(d.getDate() - dias);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  function meuMemberId() {
    return (state.meuPerfil && state.meuPerfil.member_id) || (state.profile && state.profile.member_id) || null;
  }

  function meuUserId() {
    return (state.session && state.session.user && state.session.user.id) || null;
  }

  // Erro típico de quem ainda não rodou a migração do módulo.
  function erroFrequencia(err, fallback) {
    var msg = (err && err.message) || fallback || 'Não foi possível concluir.';
    if ((err && err.code === 'PGRST202') || /could not find the (function|table)|relation .* does not exist|schema cache/i.test(msg)) {
      return 'Falta rodar supabase/add_frequencia.sql no SQL Editor do Supabase.';
    }
    return msg;
  }

  // Célula que já vem escolhida: a do líder logado, senão a primeira que
  // ele enxerga (Pastor/admin caem na primeira da lista).
  function celulaPadraoFrequencia() {
    var minha = state.meuPerfil && state.meuPerfil.celula;
    var lista = currentCelulaList();
    if (minha && lista.indexOf(minha) >= 0) return minha;
    var comPessoas = (state.members || []).filter(function (p) { return p.celula; });
    if (!minha && comPessoas.length) {
      var doEscopo = lista.filter(function (c) { return comPessoas.some(function (p) { return p.celula === c; }); });
      if (doEscopo.length) return doEscopo[0];
    }
    return minha || lista[0] || '';
  }

  function loadFrequencia() {
    if (!sb) return;
    setState({ freqEncontrosStatus: 'loading' });
    // Dois anos: o Relatórios compara até 12 meses com os 12 anteriores.
    var desde = isoMenosDias(730);
    sb.from('frequencia_encontros').select('*').gte('data', desde).order('data', { ascending: false }).then(function (res) {
      if (res.error) {
        console.warn('Erro ao carregar frequência:', res.error.message);
        setState({ freqEncontrosStatus: 'error', freqErro: erroFrequencia(res.error) });
        return;
      }
      setState({ freqEncontros: res.data || [], freqEncontrosStatus: 'ok' });
    });
    sb.from('frequencia_cultos').select('*').gte('data', desde).order('data', { ascending: false }).then(function (res) {
      if (res.error) { console.warn('Erro ao carregar cultos:', res.error.message); return; }
      setState({ freqCultos: res.data || [] });
    });
    // Histórico da planilha antiga (totais por célula/data). Não recebe
    // lançamentos novos, então carrega inteiro — são poucas linhas.
    sb.from('frequencia_planilha').select('*').order('data', { ascending: false }).then(function (res) {
      if (res.error) { console.warn('Histórico da planilha indisponível:', res.error.message); return; }
      setState({ freqPlanilha: res.data || [] });
    });
  }

  // ---- Lançamento da CÉLULA (celula_encontros + presencas_celula) ----
  function abrirEncontroFrequencia(celula, data) {
    if (!sb || !celula || !data) { setState({ freqEncontro: null, freqPresencas: {}, freqJaLancadas: {} }); return; }
    setState({ freqEncontroStatus: 'loading', freqSalvo: false, freqErro: null });
    sb.from('celula_encontros').select('*').eq('celula', celula).eq('data', data).maybeSingle().then(function (res) {
      if (res.error) { setState({ freqEncontroStatus: 'error', freqErro: erroFrequencia(res.error) }); return; }
      var enc = res.data;
      if (!enc) {
        setState({ freqEncontro: null, freqPresencas: {}, freqJaLancadas: {}, freqEncontroStatus: 'ok' });
        return;
      }
      sb.from('presencas_celula').select('member_id, presente').eq('encontro_id', enc.id).then(function (pres) {
        var mapa = {}, existentes = {};
        (pres.data || []).forEach(function (r) { mapa[r.member_id] = r.presente; existentes[r.member_id] = true; });
        setState({ freqEncontro: enc, freqPresencas: mapa, freqJaLancadas: existentes, freqEncontroStatus: 'ok' });
      });
    });
  }

  // ---- Lançamento do CULTO (cultos + presencas_culto), com data própria ----
  function abrirCultoFrequencia(data) {
    if (!sb || !data) { setState({ freqCulto: null, freqPresencasCulto: {}, freqJaLancadasCulto: {} }); return; }
    setState({ freqEncontroStatus: 'loading', freqSalvo: false, freqErro: null });
    sb.from('cultos').select('*').eq('data', data).eq('tipo', 'Culto').maybeSingle().then(function (res) {
      if (res.error) { setState({ freqEncontroStatus: 'error', freqErro: erroFrequencia(res.error) }); return; }
      var culto = res.data;
      if (!culto) {
        setState({ freqCulto: null, freqPresencasCulto: {}, freqJaLancadasCulto: {}, freqEncontroStatus: 'ok' });
        return;
      }
      sb.from('presencas_culto').select('member_id, presente').eq('culto_id', culto.id).then(function (pres) {
        var mapa = {}, existentes = {};
        (pres.data || []).forEach(function (r) { mapa[r.member_id] = r.presente; existentes[r.member_id] = true; });
        setState({ freqCulto: culto, freqPresencasCulto: mapa, freqJaLancadasCulto: existentes, freqEncontroStatus: 'ok' });
      });
    });
  }

  // Abre o lançamento certo para o modo atual (célula ou culto).
  function abrirLancamentoAtual() {
    if (state.freqModo === 'culto') abrirCultoFrequencia(state.freqCultoData);
    else abrirEncontroFrequencia(state.freqCelula, state.freqData);
  }

  // Domingo mais recente — data provável do último culto.
  function domingoAnterior() {
    var d = new Date();
    d.setDate(d.getDate() - d.getDay());
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  function setFreqModo(modo) {
    var patch = { freqModo: modo, freqSalvo: false, freqErro: null };
    if (modo === 'culto' && !state.freqCultoData) patch.freqCultoData = domingoAnterior();
    setState(patch);
    abrirLancamentoAtual();
  }

  function setFreqCelula(celula) {
    setState({ freqCelula: celula, freqSalvo: false });
    abrirLancamentoAtual();
  }

  function setFreqData(data) {
    var patch = { freqSalvo: false };
    patch[state.freqModo === 'culto' ? 'freqCultoData' : 'freqData'] = data;
    setState(patch);
    abrirLancamentoAtual();
  }

  function toggleFreqPresenca(memberId) {
    setState(function (s) {
      var chave = s.freqModo === 'culto' ? 'freqPresencasCulto' : 'freqPresencas';
      var m = Object.assign({}, s[chave]);
      m[memberId] = !m[memberId];
      var patch = { freqSalvo: false };
      patch[chave] = m;
      return patch;
    });
  }

  function marcarTodosFreq(valor, ids) {
    setState(function (s) {
      var chave = s.freqModo === 'culto' ? 'freqPresencasCulto' : 'freqPresencas';
      var m = Object.assign({}, s[chave]);
      ids.forEach(function (id) { m[id] = valor; });
      var patch = { freqSalvo: false };
      patch[chave] = m;
      return patch;
    });
  }

  // Cria o encontro da célula na primeira vez que se lança naquela data.
  function garantirEncontro(done) {
    if (state.freqEncontro) { done(state.freqEncontro); return; }
    sb.from('celula_encontros').insert({
      celula: state.freqCelula, data: state.freqData, lider_id: meuMemberId(), created_by: meuUserId(),
    }).select().single().then(function (ins) {
      if (ins.error) { setState({ freqSaving: false, freqErro: erroFrequencia(ins.error) }); return; }
      setState({ freqEncontro: ins.data });
      done(ins.data);
    });
  }

  // Idem para o culto: acha o da data escolhida, ou cria.
  function garantirCulto(done) {
    if (state.freqCulto) { done(state.freqCulto); return; }
    var data = state.freqCultoData;
    sb.from('cultos').select('*').eq('data', data).eq('tipo', 'Culto').maybeSingle().then(function (res) {
      if (res.data) { setState({ freqCulto: res.data }); done(res.data); return; }
      sb.from('cultos').insert({ data: data, tipo: 'Culto', created_by: meuUserId() }).select().single().then(function (ins) {
        if (ins.error) { setState({ freqSaving: false, freqErro: erroFrequencia(ins.error) }); return; }
        setState({ freqCulto: ins.data });
        done(ins.data);
      });
    });
  }

  function salvarFrequencia(ids) {
    if (!sb) return;
    if (state.freqModo === 'culto') { salvarFrequenciaCulto(ids); return; }
    if (!state.freqCelula || !state.freqData) { setState({ freqErro: 'Escolha a célula e a data do encontro.' }); return; }
    setState({ freqSaving: true, freqErro: null, freqSalvo: false });
    garantirEncontro(function (enc) {
      var uid = meuUserId();
      var linhas = ids.map(function (id) {
        var linha = {
          encontro_id: enc.id, member_id: id,
          presente: !!state.freqPresencas[id],
          updated_by: uid, updated_at: new Date().toISOString(),
        };
        // created_by só na primeira vez — não sobrescreve quem lançou antes.
        if (!state.freqJaLancadas[id]) linha.created_by = uid;
        return linha;
      });
      sb.from('presencas_celula').upsert(linhas, { onConflict: 'encontro_id,member_id' }).then(function (res) {
        if (res.error) { setState({ freqSaving: false, freqErro: erroFrequencia(res.error) }); return; }
        finalizarSalvarFrequencia(ids, 'freqJaLancadas');
      });
    });
  }

  function salvarFrequenciaCulto(ids) {
    if (!state.freqCultoData) { setState({ freqErro: 'Escolha a data do culto.' }); return; }
    setState({ freqSaving: true, freqErro: null, freqSalvo: false });
    garantirCulto(function (culto) {
      var uid = meuUserId();
      var linhas = ids.map(function (id) {
        var linha = { culto_id: culto.id, member_id: id, presente: !!state.freqPresencasCulto[id] };
        if (!state.freqJaLancadasCulto[id]) linha.created_by = uid;
        return linha;
      });
      sb.from('presencas_culto').upsert(linhas, { onConflict: 'culto_id,member_id' }).then(function (res) {
        if (res.error) { setState({ freqSaving: false, freqErro: erroFrequencia(res.error) }); return; }
        finalizarSalvarFrequencia(ids, 'freqJaLancadasCulto');
      });
    });
  }

  function finalizarSalvarFrequencia(ids, chave) {
    var jaLancadas = Object.assign({}, state[chave]);
    ids.forEach(function (id) { jaLancadas[id] = true; });
    var patch = { freqSaving: false, freqSalvo: true };
    patch[chave] = jaLancadas;
    setState(patch);
    loadFrequencia();
  }

  // Apaga o lançamento aberto: o encontro inteiro da célula, ou a
  // presença desta célula naquele culto. Some da tela e dos indicadores.
  function excluirLancamentoFrequencia() {
    if (!sb) return;
    var noCulto = state.freqModo === 'culto';
    var alvo = noCulto ? state.freqCulto : state.freqEncontro;
    if (!alvo) return;
    var quando = dataLabelIso(noCulto ? state.freqCultoData : state.freqData);
    var texto = noCulto
      ? 'Apagar a presença da célula ' + celulaLabel(state.freqCelula) + ' no culto de ' + quando + '?'
      : 'Apagar o lançamento da célula ' + celulaLabel(state.freqCelula) + ' em ' + quando + '?';
    if (!window.confirm(texto + ' Isso não tem volta.')) return;
    setState({ freqSaving: true, freqErro: null });

    if (!noCulto) {
      sb.from('celula_encontros').delete().eq('id', alvo.id).then(function (res) {
        if (res.error) { setState({ freqSaving: false, freqErro: erroFrequencia(res.error) }); return; }
        setState({ freqSaving: false, freqEncontro: null, freqPresencas: {}, freqJaLancadas: {}, freqSalvo: false });
        loadFrequencia();
      });
      return;
    }
    // No culto apaga só as pessoas desta célula — o culto é da igreja toda.
    var ids = (state.members || []).filter(function (p) { return p.celula === state.freqCelula; }).map(function (p) { return p.id; });
    sb.from('presencas_culto').delete().eq('culto_id', alvo.id).in('member_id', ids).then(function (res) {
      if (res.error) { setState({ freqSaving: false, freqErro: erroFrequencia(res.error) }); return; }
      setState({ freqSaving: false, freqPresencasCulto: {}, freqJaLancadasCulto: {}, freqSalvo: false });
      abrirCultoFrequencia(state.freqCultoData);
      loadFrequencia();
    });
  }

  // ---- Visitante lançado na hora, direto da tela de frequência ----
  function abrirVisitanteFrequencia() {
    setState({ freqVisitante: { nome: '', tel: '', convidadoPor: '' }, freqVisitanteErro: null, freqVisitanteDuplicado: null });
  }

  function fecharVisitanteFrequencia() {
    setState({ freqVisitante: null, freqVisitanteErro: null, freqVisitanteDuplicado: null });
  }

  function setVisitanteFrequencia(key, val) {
    setState(function (s) {
      var f = Object.assign({}, s.freqVisitante);
      f[key] = val;
      return { freqVisitante: f, freqVisitanteErro: null, freqVisitanteDuplicado: null };
    });
  }

  function normalizarNome(nome) {
    return String(nome || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  }

  function salvarVisitanteFrequencia() {
    if (!sb) return;
    var f = state.freqVisitante || {};
    var nome = (f.nome || '').trim();
    if (!nome) { setState({ freqVisitanteErro: 'Digite o nome do visitante.' }); return; }

    // Evita cadastro duplicado: se já existe alguém com esse nome no que
    // o usuário enxerga, oferece usar o cadastro que já está lá.
    var alvo = normalizarNome(nome);
    var jaExiste = (state.members || []).filter(function (p) { return normalizarNome(p.nome) === alvo; })[0];
    if (jaExiste && !f.confirmarNovo) {
      setState({ freqVisitanteDuplicado: jaExiste });
      return;
    }

    setState({ freqVisitanteSaving: true, freqVisitanteErro: null });
    sb.from('members').insert({
      nome: nome, tipo: 'Adultos', celula: state.freqCelula, posicao: 'Visitante',
      tel: (f.tel || '').trim() || null,
      convidado_por_id: f.convidadoPor || null,
      primeira_visita: state.freqData,
      batizado: 'Não', encontro: 'Não', civil: 'Solteiro (a)',
      maturidade: 'Não', ctl: 'Não', seminario: 'Não', ceifeiros: 'Não',
      situacao_saida: 'ativo', active: true, created_by: meuUserId(),
    }).select().single().then(function (res) {
      if (res.error) {
        setState({ freqVisitanteSaving: false, freqVisitanteErro: erroFrequencia(res.error, friendlyMemberInsertError(res.error)) });
        return;
      }
      var novo = mapMemberRow(res.data);
      setState(function (s) {
        var pres = Object.assign({}, s.freqPresencas);
        pres[novo.id] = true;   // quem acabou de ser lançado veio à célula
        return {
          members: s.members.concat([novo]),
          freqPresencas: pres,
          freqVisitante: null, freqVisitanteSaving: false, freqVisitanteDuplicado: null,
          freqSalvo: false,
        };
      });
    });
  }

  function usarCadastroExistenteFrequencia(member) {
    setState(function (s) {
      var pres = Object.assign({}, s.freqPresencas);
      pres[member.id] = true;
      return { freqPresencas: pres, freqVisitante: null, freqVisitanteDuplicado: null, freqSalvo: false };
    });
  }

  // ---- Histórico de uma pessoa (todas as células que ela frequentou) ----
  function loadHistoricoPessoa(memberId) {
    if (!sb || !memberId) { setState({ freqHistoricoPessoa: null, freqHistoricoPessoaId: '' }); return; }
    setState({ freqHistoricoPessoaId: memberId, freqHistoricoPessoa: 'loading' });
    sb.from('presencas_celula').select('presente, celula_encontros(celula, data)').eq('member_id', memberId).then(function (res) {
      if (res.error) { setState({ freqHistoricoPessoa: [], freqErro: erroFrequencia(res.error) }); return; }
      var linhas = (res.data || []).map(function (r) {
        return { presente: r.presente, celula: r.celula_encontros && r.celula_encontros.celula, data: r.celula_encontros && r.celula_encontros.data };
      }).filter(function (r) { return r.data; }).sort(function (a, b) { return b.data.localeCompare(a.data); });
      setState({ freqHistoricoPessoa: linhas });
    });
  }

  function setFreqPainel(key, val) {
    setState(function (s) {
      var f = Object.assign({}, s.freqPainel);
      f[key] = val;
      if (key === 'obreiro') f.discipulador = '';
      return { freqPainel: f };
    });
  }

  function setFreqTab(tab) {
    setState({ freqTab: tab, freqSalvo: false });
  }

  // ---------------------------------------------------------------------
  // Frequência por link (sem login) — index.html?frequencia=CODIGO
  //
  // Nada aqui lê ou escreve tabela direto: tudo passa pelas functions
  // frequencia_publica_*, que conferem o código e só deixam mexer na
  // célula daquele link.
  // ---------------------------------------------------------------------
  function abrirFrequenciaPublica(dataIso) {
    if (!sb) return;
    var token = state.fpToken;
    var data = dataIso || state.fpData || hojeIso();
    setState({ fpStatus: 'loading', fpErro: null, fpData: data, fpSalvo: null });
    sb.rpc('frequencia_publica_abrir', { p_token: token, p_data: data }).then(function (res) {
      if (res.error || !res.data) {
        setState({ fpStatus: 'error', fpErro: erroLinkFrequencia(res.error) });
        return;
      }
      var pessoas = (res.data.pessoas || []).map(comNomeMaiusculo);
      var marcados = {};
      pessoas.forEach(function (p) { if (p.presente) marcados[p.id] = true; });
      setState({
        fpStatus: 'ok', fpCelula: res.data.celula, fpPessoas: pessoas,
        fpMarcados: marcados, fpJaLancado: !!res.data.ja_lancado,
      });
    });
  }

  function erroLinkFrequencia(err) {
    var msg = (err && err.message) || 'Não foi possível abrir a frequência.';
    if (/link inv/i.test(msg)) return 'Este link não vale mais. Peça um link novo ao seu pastor ou discipulador.';
    if ((err && err.code === 'PGRST202') || /could not find the function/i.test(msg)) {
      return 'Falta rodar supabase/add_frequencia_link.sql no Supabase.';
    }
    if (/data fora do per/i.test(msg)) return 'Escolha uma data de até 90 dias atrás, e não no futuro.';
    return msg;
  }

  function toggleFrequenciaPublica(id) {
    setState(function (s) {
      var m = Object.assign({}, s.fpMarcados);
      m[id] = !m[id];
      return { fpMarcados: m, fpSalvo: null };
    });
  }

  function marcarTodosPublico(valor) {
    setState(function (s) {
      var m = {};
      if (valor) s.fpPessoas.forEach(function (p) { m[p.id] = true; });
      return { fpMarcados: m, fpSalvo: null };
    });
  }

  function salvarFrequenciaPublica() {
    if (!sb) return;
    var presentes = state.fpPessoas.filter(function (p) { return state.fpMarcados[p.id]; }).map(function (p) { return p.id; });
    setState({ fpSaving: true, fpErro: null });
    sb.rpc('frequencia_publica_salvar', { p_token: state.fpToken, p_data: state.fpData, p_presentes: presentes }).then(function (res) {
      if (res.error) { setState({ fpSaving: false, fpErro: erroLinkFrequencia(res.error) }); return; }
      setState({
        fpSaving: false, fpJaLancado: true,
        fpSalvo: { presentes: (res.data && res.data.presentes) || presentes.length, total: (res.data && res.data.total) || state.fpPessoas.length },
      });
    });
  }

  function abrirVisitantePublico() { setState({ fpVisitante: { nome: '', tel: '' }, fpErro: null }); }
  function fecharVisitantePublico() { setState({ fpVisitante: null }); }
  function setVisitantePublico(key, val) {
    setState(function (s) {
      var f = Object.assign({}, s.fpVisitante);
      f[key] = val;
      return { fpVisitante: f };
    });
  }

  function salvarVisitantePublico() {
    if (!sb) return;
    var f = state.fpVisitante || {};
    if (!(f.nome || '').trim()) { setState({ fpErro: 'Digite o nome do visitante.' }); return; }
    setState({ fpVisitanteSaving: true, fpErro: null });
    sb.rpc('frequencia_publica_visitante', {
      p_token: state.fpToken, p_nome: f.nome, p_tel: f.tel || '', p_data: state.fpData,
    }).then(function (res) {
      if (res.error) { setState({ fpVisitanteSaving: false, fpErro: erroLinkFrequencia(res.error) }); return; }
      setState(function (s) {
        var pessoas = s.fpPessoas.concat([{ id: res.data, nome: nomeMaiusculo((f.nome || '').trim()), status: 'Visitante', presente: true }])
          .sort(function (a, b) { return a.nome.localeCompare(b.nome, 'pt'); });
        var marcados = Object.assign({}, s.fpMarcados);
        marcados[res.data] = true;
        return { fpPessoas: pessoas, fpMarcados: marcados, fpVisitante: null, fpVisitanteSaving: false, fpSalvo: null };
      });
    });
  }

  // ---------------------------------------------------------------------
  // Oikos IA — perguntas em linguagem natural sobre os dados do Oikos.
  //
  // O app só manda a pergunta. Quem calcula os números é a Edge Function
  // oikos-ia, usando o token de quem perguntou (a RLS continua valendo),
  // e só os números agregados vão para o modelo — nunca o banco.
  // ---------------------------------------------------------------------
  var IA_SUGESTOES = [
    'Frequência das células esta semana',
    'Visitantes do mês',
    'Células com queda de frequência',
    'Crescimento de membros',
    'Pessoas sem frequência recente',
    'Células que ainda não lançaram presença',
    'Cadastros por tipo em cada rede',
  ];

  function setIaPergunta(v) { setState({ iaPergunta: v }); }

  function perguntarIA(texto) {
    if (!sb) return;
    var pergunta = String(texto == null ? state.iaPergunta : texto).trim();
    if (!pergunta || state.iaCarregando) return;
    setState({ iaCarregando: true, iaPergunta: '', iaErro: null });
    sb.functions.invoke('oikos-ia', { body: { pergunta: pergunta } }).then(function (res) {
      var erro = null, resposta = null;
      if (res.error) {
        erro = 'Não consegui falar com o Oikos IA. Publique a Edge Function "oikos-ia" no seu projeto Supabase (veja o README).';
        if (res.error.context && typeof res.error.context.json === 'function') {
          res.error.context.json().then(function (body) {
            registrarRespostaIA(pergunta, null, (body && body.error) || erro);
          }).catch(function () { registrarRespostaIA(pergunta, null, erro); });
          return;
        }
      } else if (res.data && res.data.error) {
        erro = res.data.error;
      } else {
        resposta = (res.data && res.data.resposta) || 'Não existem informações suficientes no Oikos para responder essa pergunta.';
      }
      registrarRespostaIA(pergunta, resposta, erro);
    });
  }

  function registrarRespostaIA(pergunta, resposta, erro) {
    setState(function (s) {
      return {
        iaCarregando: false,
        iaConversa: s.iaConversa.concat([{ pergunta: pergunta, resposta: resposta, erro: erro }]),
      };
    });
  }

  function limparConversaIA() { setState({ iaConversa: [], iaErro: null }); }

  // ---------------------------------------------------------------------
  // Movimentações (Supabase)
  // ---------------------------------------------------------------------
  function loadMovimentacoes() {
    if (!sb) return;
    setState({ movStatus: 'loading' });
    sb.from('movimentacoes').select('*, members(nome, celula)').order('data', { ascending: false }).limit(300).then(function (res) {
      if (res.error) { console.warn('Erro ao carregar movimentações:', res.error.message); setState({ movStatus: 'error' }); return; }
      setState({ movimentacoes: (res.data || []).map(comMembroMaiusculo), movStatus: 'ok' });
    });
  }

  function setMF(key, val) { setState(function (s) { var f = Object.assign({}, s.movFilters); f[key] = val; return { movFilters: f }; }); }

  // ---------------------------------------------------------------------
  // Apoio ao Líder: Mural de Avisos (QG), Palavras do Culto e Encontro com
  // Deus. Quem pode publicar é garantido pela RLS (add_apoio_lider.sql);
  // estas funções só refletem isso na UI.
  // ---------------------------------------------------------------------
  function meuMembroAtual() {
    return (state.profile && (state.members || []).filter(function (p) { return p.id === state.profile.member_id; })[0]) || null;
  }
  function souAdminSistemaAtual() { return !!(state.profile && state.profile.is_admin); }
  function souPastorOuAdminAtual() {
    var m = meuMembroAtual();
    return souAdminSistemaAtual() || !!(m && m.posicao === 'Pastor');
  }
  function slugFilename(nome) {
    return (nome || 'arquivo').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9.\-]+/g, '_');
  }
  function tempoRelativo(iso) {
    var diffMs = Date.now() - new Date(iso).getTime();
    var min = Math.floor(diffMs / 60000);
    if (min < 1) return 'agora';
    if (min < 60) return 'há ' + min + ' min';
    var h = Math.floor(min / 60);
    if (h < 24) return 'há ' + h + (h === 1 ? ' hora' : ' horas');
    var d = Math.floor(h / 24);
    if (d < 30) return 'há ' + d + (d === 1 ? ' dia' : ' dias');
    return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  // ---- Mural de Avisos (QG) ----
  function loadMural() {
    if (!sb) return;
    setState({ muralStatus: 'loading' });
    sb.from('mural_posts').select('*').order('criado_em', { ascending: false }).limit(200).then(function (res) {
      if (res.error) { console.warn('Erro ao carregar o mural:', res.error.message); setState({ muralStatus: 'error' }); return; }
      setState({ muralPosts: res.data || [], muralStatus: 'ok' });
    });
    if (state.session) {
      sb.from('mural_leituras').select('lido_em').eq('user_id', state.session.user.id).maybeSingle().then(function (res) {
        if (!res.error) setState({ muralLeitura: res.data ? res.data.lido_em : null });
      });
    }
  }
  // Ao abrir o Mural a pessoa já leu os recados: apaga o indicador na
  // hora (otimista) e grava lido_em pra valer no banco.
  function marcarMuralLido() {
    if (!sb || !state.session) return;
    var agora = new Date().toISOString();
    setState({ muralLeitura: agora });
    sb.from('mural_leituras').upsert({ user_id: state.session.user.id, lido_em: agora }, { onConflict: 'user_id' }).then(function (res) {
      if (res.error) console.warn('Erro ao marcar o mural como lido:', res.error.message);
    });
  }
  function setMuralTexto(v) { setState({ muralTexto: v }); }
  function publicarMural() {
    if (!sb || !state.session) return;
    var texto = (state.muralTexto || '').trim().slice(0, 280);
    if (!texto) return;
    var meu = meuMembroAtual();
    var souAdmin = souAdminSistemaAtual();
    var ehPastor = !!(meu && meu.posicao === 'Pastor');
    var nome = ehPastor ? meu.nome : (souAdmin ? 'Administração' : (meu ? meu.nome : 'Administração'));
    var cargo = ehPastor ? 'Pastor' : 'Admin';
    setState({ muralSaving: true });
    sb.from('mural_posts').insert({
      autor_user_id: state.session.user.id, autor_nome: nome, autor_cargo: cargo, texto: texto,
    }).select().single().then(function (res) {
      if (res.error) { setState({ muralSaving: false }); console.warn('Erro ao publicar recado:', res.error.message); return; }
      setState(function (s) { return { muralSaving: false, muralTexto: '', muralPosts: [res.data].concat(s.muralPosts || []) }; });
    });
  }
  function excluirMuralPost(id) {
    if (!sb) return;
    sb.from('mural_posts').delete().eq('id', id).then(function (res) {
      if (res.error) { console.warn('Erro ao excluir recado:', res.error.message); return; }
      setState(function (s) { return { muralPosts: (s.muralPosts || []).filter(function (p) { return p.id !== id; }) }; });
    });
  }
  function curtirMuralPost(id) {
    if (!sb) return;
    setState(function (s) { return { muralPosts: (s.muralPosts || []).map(function (p) { return p.id === id ? Object.assign({}, p, { curtidas: (p.curtidas || 0) + 1 }) : p; }) }; });
    sb.rpc('curtir_mural_post', { post_id: id }).then(function (res) {
      if (res.error) console.warn('Erro ao curtir recado:', res.error.message);
    });
  }

  // ---- Palavras do Culto (repositório de esboços em PDF) ----
  function loadEsbocos() {
    if (!sb) return;
    setState({ esbocosStatus: 'loading' });
    sb.from('esbocos').select('*').order('data_culto', { ascending: false }).limit(300).then(function (res) {
      if (res.error) { console.warn('Erro ao carregar esboços:', res.error.message); setState({ esbocosStatus: 'error' }); return; }
      setState({ esbocos: res.data || [], esbocosStatus: 'ok' });
    });
  }
  function setEsbocoBusca(v) { setState({ esbocoBusca: v }); }
  function setEsbocoForm(key, v) { setState(function (s) { var f = Object.assign({}, s.esbocoForm); f[key] = v; return { esbocoForm: f }; }); }
  function abrirFormEsboco() { setState({ esbocoFormAberto: true, esbocoErro: null }); }
  function fecharFormEsboco() { setState({ esbocoFormAberto: false, esbocoErro: null, esbocoForm: { titulo: '', data: '' } }); }
  function publicarEsboco() {
    if (!sb || !state.session) return;
    var arquivoEl = document.getElementById('esb-arquivo');
    var titulo = (state.esbocoForm.titulo || '').trim();
    var dataCulto = state.esbocoForm.data || '';
    var arquivo = arquivoEl && arquivoEl.files && arquivoEl.files[0];
    if (!titulo || !dataCulto || !arquivo) { setState({ esbocoErro: 'Preencha título, data do culto e escolha o arquivo PDF.' }); return; }
    setState({ esbocoSaving: true, esbocoErro: null });
    var path = 'esbocos/' + Date.now() + '-' + slugFilename(arquivo.name);
    sb.storage.from('apoio-lider').upload(path, arquivo, { contentType: arquivo.type || 'application/pdf' }).then(function (up) {
      if (up.error) { setState({ esbocoSaving: false, esbocoErro: up.error.message }); return; }
      sb.from('esbocos').insert({
        titulo: titulo, data_culto: dataCulto, arquivo_path: path, arquivo_nome: arquivo.name,
        autor_user_id: state.session.user.id, autor_nome: 'Administração',
      }).select().single().then(function (res) {
        if (res.error) { setState({ esbocoSaving: false, esbocoErro: res.error.message }); return; }
        setState(function (s) {
          return { esbocoSaving: false, esbocoFormAberto: false, esbocoForm: { titulo: '', data: '' }, esbocoErro: null, esbocos: [res.data].concat(s.esbocos || []) };
        });
        var arquivoElReset = document.getElementById('esb-arquivo');
        if (arquivoElReset) arquivoElReset.value = '';
      });
    });
  }
  function excluirEsboco(id, path) {
    if (!sb) return;
    sb.storage.from('apoio-lider').remove([path]).then(function () {
      sb.from('esbocos').delete().eq('id', id).then(function (res) {
        if (res.error) { console.warn('Erro ao excluir esboço:', res.error.message); return; }
        setState(function (s) { return { esbocos: (s.esbocos || []).filter(function (e) { return e.id !== id; }) }; });
      });
    });
  }
  function abrirArquivoApoioLider(path) {
    if (!sb) return;
    sb.storage.from('apoio-lider').createSignedUrl(path, 3600).then(function (res) {
      if (res.error || !res.data) { console.warn('Erro ao abrir arquivo:', res.error && res.error.message); return; }
      window.open(res.data.signedUrl, '_blank');
    });
  }

  // ---- Encontro com Deus (palavras agrupadas por edição) ----
  function loadEncontro() {
    if (!sb) return;
    setState({ encontroStatus: 'loading' });
    sb.from('encontro_edicoes').select('*, encontro_palavras(*)').order('criado_em', { ascending: false }).then(function (res) {
      if (res.error) { console.warn('Erro ao carregar o Encontro com Deus:', res.error.message); setState({ encontroStatus: 'error' }); return; }
      var edicoes = (res.data || []).map(function (ed) {
        var palavras = (ed.encontro_palavras || []).slice().sort(function (a, b) {
          return new Date(b.data_palavra || b.criado_em) - new Date(a.data_palavra || a.criado_em);
        });
        return Object.assign({}, ed, { encontro_palavras: palavras });
      });
      setState({ encontroEdicoes: edicoes, encontroStatus: 'ok' });
    });
  }
  function setEncontroForm(key, v) { setState(function (s) { var f = Object.assign({}, s.encontroForm); f[key] = v; return { encontroForm: f }; }); }
  function abrirFormEncontro() { setState({ encontroFormAberto: true, encontroErro: null }); }
  function fecharFormEncontro() {
    setState({ encontroFormAberto: false, encontroErro: null, encontroForm: { edicaoId: '', novaEdicaoTitulo: '', novaEdicaoPeriodo: '', titulo: '' } });
  }
  function publicarPalavraEncontro() {
    if (!sb || !state.session) return;
    var arquivoEl = document.getElementById('enc-arquivo');
    var f = state.encontroForm;
    var edicaoId = f.edicaoId || '';
    var titulo = (f.titulo || '').trim();
    var arquivo = arquivoEl && arquivoEl.files && arquivoEl.files[0];
    if (!titulo || !arquivo || !edicaoId) { setState({ encontroErro: 'Escolha a edição, o título e o arquivo.' }); return; }
    setState({ encontroSaving: true, encontroErro: null });

    function comEdicaoId(id) {
      var path = 'encontro/' + id + '/' + Date.now() + '-' + slugFilename(arquivo.name);
      sb.storage.from('apoio-lider').upload(path, arquivo, { contentType: arquivo.type || 'application/pdf' }).then(function (up) {
        if (up.error) { setState({ encontroSaving: false, encontroErro: up.error.message }); return; }
        sb.from('encontro_palavras').insert({
          edicao_id: id, titulo: titulo, arquivo_path: path, arquivo_nome: arquivo.name,
          autor_user_id: state.session.user.id,
        }).then(function (res) {
          if (res.error) { setState({ encontroSaving: false, encontroErro: res.error.message }); return; }
          setState({ encontroSaving: false, encontroFormAberto: false, encontroForm: { edicaoId: '', novaEdicaoTitulo: '', novaEdicaoPeriodo: '', titulo: '' } });
          var arquivoElReset = document.getElementById('enc-arquivo');
          if (arquivoElReset) arquivoElReset.value = '';
          loadEncontro();
        });
      });
    }

    if (edicaoId === '__nova__') {
      var novoTitulo = (f.novaEdicaoTitulo || '').trim();
      var novoPeriodo = (f.novaEdicaoPeriodo || '').trim();
      if (!novoTitulo || !novoPeriodo) { setState({ encontroSaving: false, encontroErro: 'Preencha o nome e o período da nova edição.' }); return; }
      sb.from('encontro_edicoes').insert({ titulo: novoTitulo, periodo: novoPeriodo }).select().single().then(function (res) {
        if (res.error) { setState({ encontroSaving: false, encontroErro: res.error.message }); return; }
        comEdicaoId(res.data.id);
      });
    } else {
      comEdicaoId(edicaoId);
    }
  }
  function excluirPalavraEncontro(id, path) {
    if (!sb) return;
    sb.storage.from('apoio-lider').remove([path]).then(function () {
      sb.from('encontro_palavras').delete().eq('id', id).then(function (res) {
        if (res.error) { console.warn('Erro ao excluir palavra:', res.error.message); return; }
        loadEncontro();
      });
    });
  }

  function setNota(val) { setState({ novaNota: val }); }

  function registrarNota(memberId) {
    var texto = (state.novaNota || '').trim();
    if (!texto || !sb) return;
    sb.from('movimentacoes').insert({ member_id: memberId, campo: 'nota', observacao: texto }).then(function (res) {
      if (res.error) { console.warn('Erro ao registrar nota:', res.error.message); return; }
      setState({ novaNota: '' });
      loadMovimentacoes();
    });
  }

  // ---------------------------------------------------------------------
  // Share / export
  // ---------------------------------------------------------------------
  function openPrintable(html) {
    var w = window.open('', '_blank');
    if (w) { w.document.open(); w.document.write(html); w.document.close(); }
  }

  function escHtml(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function printableShell(title, subtitle, bodyHtml) {
    var tag = String.fromCharCode(60) + 'script' + String.fromCharCode(62);
    var closeTag = String.fromCharCode(60) + '/script' + String.fromCharCode(62);
    return '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + escHtml(title) + '</title>'
      + '<style>body{font-family:Arial,sans-serif;color:#14243a;margin:32px}'
      + 'h1{font-family:Georgia,serif;font-size:20px;margin:0 0 2px}'
      + '.sub{font-size:12px;color:#6b7c93;margin-bottom:18px}'
      + '.kpis{display:flex;gap:16px;margin-bottom:20px}'
      + '.kpi{border:1px solid #ddd;border-radius:8px;padding:10px 14px;flex:1}'
      + '.kpi b{display:block;font-size:20px}'
      + 'table{width:100%;border-collapse:collapse;font-size:12px}'
      + 'th{text-align:left;text-transform:uppercase;letter-spacing:.05em;font-size:10px;color:#6b7c93;border-bottom:1px solid #ddd;padding:8px 10px}'
      + 'td{padding:7px 10px;border-bottom:1px solid #eee}'
      + 'tr:nth-child(even){background:#fafbfd}</style></head><body>'
      + '<h1>' + escHtml(title) + '</h1>'
      + '<div class="sub">' + escHtml(subtitle) + '</div>'
      + bodyHtml
      + tag + 'window.onload = function(){ window.print(); };' + closeTag
      + '</body></html>';
  }

  function shareListWhatsapp(title, rows, nomeKey, nascKey) {
    var lines = ['*' + title + '*', ''];
    rows.forEach(function (r) { lines.push('• ' + r[nomeKey] + ' — ' + (r[nascKey] || '—')); });
    window.open('https://wa.me/?text=' + encodeURIComponent(lines.join('\n')), '_blank');
  }

  // Autorizar um e-mail não envia nada pra pessoa — quem avisa é o
  // admin. Esta é a mensagem pronta pra isso.
  function textoConviteAcesso(nome, email) {
    var link = window.location.origin + window.location.pathname;
    return [
      'Oi' + (nome ? ' ' + nome.split(/\s+/)[0] : '') + '! Liberei seu acesso ao Sistema OIKOS.',
      '',
      'Para entrar:',
      '1. Abra ' + link,
      '2. Clique em *Entrar* e depois em *Continuar com Google*',
      '3. Use exatamente esta conta Google: ' + email,
      '',
      'Só esse e-mail funciona — se entrar com outro, o acesso não é reconhecido.',
    ].join('\n');
  }

  function compartilharConviteWhatsapp(nome, email) {
    window.open('https://wa.me/?text=' + encodeURIComponent(textoConviteAcesso(nome, email)), '_blank');
  }

  function copiarConvite(nome, email) {
    var texto = textoConviteAcesso(nome, email);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(texto).then(function () {
        setState({ adminConviteCopiado: true });
      }, function () { window.prompt('Copie a mensagem:', texto); });
      return;
    }
    window.prompt('Copie a mensagem:', texto);
  }

  function shareMembrosWhatsapp() {
    var all = data().filter(function (p) { return p.active !== false; });
    var grupos = { 'Membro': 'Membros', 'Visitante': 'Visitantes', 'Frequentador Assíduo': 'Frequentadores' };
    var byCelula = {};
    all.forEach(function (p) {
      if (!grupos[p.posicao]) return;
      var c = byCelula[p.celula] || (byCelula[p.celula] = { Membros: [], Visitantes: [], Frequentadores: [] });
      c[grupos[p.posicao]].push(p.nome);
    });
    var lines = ['*Membros, Visitantes e Frequentadores por Célula*', ''];
    currentCelulaList().filter(function (c) { return byCelula[c]; }).forEach(function (cel) {
      var g = byCelula[cel];
      lines.push('*' + celulaLabel(cel) + '*');
      lines.push('Membros (' + g.Membros.length + '): ' + (g.Membros.join(', ') || '—'));
      lines.push('Frequentadores (' + g.Frequentadores.length + '): ' + (g.Frequentadores.join(', ') || '—'));
      lines.push('Visitantes (' + g.Visitantes.length + '): ' + (g.Visitantes.join(', ') || '—'));
      lines.push('');
    });
    window.open('https://wa.me/?text=' + encodeURIComponent(lines.join('\n')), '_blank');
  }

  function trilhoFilterLabel(vals) {
    var tf = vals.trilhoFilters || {};
    var courseLabels = { maturidade: 'Maturidade', ctl: 'CTL', seminario: 'Seminário Pastoral', ceifeiros: 'Ceifeiros' };
    var bits = [];
    if (tf.celula) bits.push('Célula: ' + celulaLabel(tf.celula));
    if (tf.curso) bits.push('Curso: ' + (courseLabels[tf.curso] || tf.curso));
    return bits.length ? bits.join(' · ') : 'Todos os líderes/células e cursos';
  }

  function shareTrilhoWhatsapp() {
    var vals = computeVals();
    var label = trilhoFilterLabel(vals);
    var rows = vals.trilhoRows || [];
    var lines = ['*Trilho do Vencedor*', label, rows.length + ' pessoas (adultos e jovens)', ''];
    rows.slice(0, 40).forEach(function (r) { lines.push('• ' + r.nome + ' (' + r.celulaLabel + ') — ' + r.cursosLabel); });
    if (rows.length > 40) lines.push('… e mais ' + (rows.length - 40) + ' pessoas');
    window.open('https://wa.me/?text=' + encodeURIComponent(lines.join('\n')), '_blank');
  }

  function downloadTrilhoPdf() {
    var vals = computeVals();
    var rows = vals.trilhoRows || [];
    var label = trilhoFilterLabel(vals);
    var rowsHtml = rows.map(function (r) {
      return '<tr><td>' + escHtml(r.nome) + '</td><td>' + escHtml(r.celulaLabel) + '</td><td>' + escHtml(r.cursosLabel) + '</td></tr>';
    }).join('');
    var body = '<table><thead><tr><th>Nome</th><th>Célula</th><th>Cursos concluídos</th></tr></thead><tbody>' + rowsHtml + '</tbody></table>';
    var subtitle = label + ' · ' + rows.length + ' pessoas (adultos e jovens) · gerado em ' + new Date().toLocaleString('pt-BR');
    openPrintable(printableShell('Trilho do Vencedor', subtitle, body));
  }

  // ---------------------------------------------------------------------
  // Computed values (ported from renderVals())
  // ---------------------------------------------------------------------
  function computeVals() {
    var allPessoas = data();
    var all = allPessoas.filter(function (p) { return p.active !== false; });
    var f = state.filters;
    var q = state.q.trim().toLowerCase();

    var filtered = all.filter(function (p) {
      // Recorte de rede herdado do Início (ver abrirCadastroDoGrupo). O
      // discipulador/obreiro escolhido lá em cima não tem célula própria,
      // por isso entra também por pessoaIds (ver homeVals).
      if (f.rede) {
        var naCelula = f.rede.celulas.indexOf(p.celula) >= 0;
        var naLista = f.rede.pessoaIds && f.rede.pessoaIds.indexOf(p.id) >= 0;
        if (!naCelula && !naLista) return false;
      }
      if (f.tipo && p.tipo !== f.tipo) return false;
      if (f.celula && p.celula !== f.celula) return false;
      if (f.posicao && p.posicao !== f.posicao) return false;
      if (f.batizado && p.batizado !== f.batizado) return false;
      if (f.encontro && p.encontro !== f.encontro) return false;
      if (q && !p.nome.toLowerCase().includes(q)) return false;
      return true;
    });

    var total = filtered.length;
    var pct = function (n) { return total ? Math.round(n / total * 100) : 0; };
    var batN = filtered.filter(function (p) { return p.batizado === 'Sim'; }).length;
    var encN = filtered.filter(function (p) { return p.encontro === 'Sim'; }).length;
    var lideranca = filtered.filter(function (p) { return POSICOES_LIDERANCA.indexOf(p.posicao) >= 0; }).length;
    var potenciais = filtered.filter(function (p) { return POSICOES_POTENCIAIS.indexOf(p.posicao) >= 0; }).length;
    var pessoasRede = filtered.filter(function (p) { return POSICOES_REDE.indexOf(p.posicao) >= 0; });
    var membrosRede = pessoasRede.length;
    var batPct = pct(batN), encPct = pct(encN);

    var k = {
      batPct: batPct, batLabel: batN + ' de ' + total + ' pessoas',
      encPct: encPct, encLabel: encN + ' de ' + total + ' pessoas',
      lideranca: lideranca, potenciais: potenciais, membrosRede: membrosRede,
      quadros: kpisDe(filtered),
      faltamBat: filtered.filter(function (p) { return p.batizado === 'Não'; }).length,
      faltamEnc: filtered.filter(function (p) { return p.encontro === 'Não'; }).length,
      batAtivo: f.batizado === 'Não', encAtivo: f.encontro === 'Não',
      onBatismo: function () { setF('batizado', f.batizado === 'Não' ? '' : 'Não'); },
      onEncontro: function () { setF('encontro', f.encontro === 'Não' ? '' : 'Não'); },
    };

    // Quadro clicado: os quadros continuam mostrando o total de cada grupo
    // (eles são o menu do filtro) e a lista, os gráficos e a tabela abaixo
    // passam a mostrar só o grupo escolhido.
    filtered = filtraGrupo(filtered, f.grupo);
    total = filtered.length;


    // Estado civil bars
    var civilOrder = CIVIL_ORDER;
    var civilLabels = CIVIL_LABELS;
    var civilCounts = {};
    filtered.forEach(function (p) { civilCounts[p.civil] = (civilCounts[p.civil] || 0) + 1; });
    var civilMax = Math.max(1, Object.values(civilCounts).reduce(function (a, b) { return Math.max(a, b); }, 0));
    var civilBars = civilOrder.filter(function (c) { return civilCounts[c]; }).map(function (c) {
      return { label: civilLabels[c] || c, n: civilCounts[c], w: Math.round(civilCounts[c] / civilMax * 100) + '%' };
    });

    // Posição bars
    var posColor = posicaoColor;
    var posCounts = {};
    filtered.forEach(function (p) { posCounts[p.posicao] = (posCounts[p.posicao] || 0) + 1; });
    // Inclui qualquer valor de posição fora da lista atual (ex: registro
    // antigo ainda não migrado) em vez de escondê-lo silenciosamente —
    // assim a soma das barras nunca fica menor que o total real.
    var posExtras = Object.keys(posCounts).filter(function (p) { return posicaoOrder.indexOf(p) < 0; }).sort();
    var posOrder = posicaoOrder.concat(posExtras);
    var posMax = Math.max(1, Object.values(posCounts).reduce(function (a, b) { return Math.max(a, b); }, 0));
    var posBars = posOrder.filter(function (p) { return posCounts[p]; }).map(function (p) {
      var active = f.posicao === p;
      return {
        label: p, n: posCounts[p], w: Math.round(posCounts[p] / posMax * 100) + '%',
        color: posColor[p] || '#94a3b8',
        bg: active ? '#eaf1fa' : 'transparent',
        weight: active ? 700 : 500,
        onClick: function () { setF('posicao', active ? '' : p); },
      };
    });

    // Célula bars
    var celStats = {};
    filtered.forEach(function (p) {
      var c = celStats[p.celula] || (celStats[p.celula] = { n: 0, bat: 0 });
      c.n++; if (p.batizado === 'Sim') c.bat++;
    });
    var celMax = Math.max(1, Object.values(celStats).map(function (c) { return c.n; }).reduce(function (a, b) { return Math.max(a, b); }, 0));
    var celulaBars = currentCelulaList().filter(function (c) { return celStats[c]; }).map(function (c) {
      var st = celStats[c];
      var active = f.celula === c;
      return {
        label: celulaLabel(c), n: st.n,
        batPct: Math.round(st.bat / st.n * 100),
        totalW: Math.round(st.n / celMax * 100) + '%',
        batW: Math.round(st.bat / st.n * 100) + '%',
        bg: active ? '#eaf1fa' : 'transparent',
        weight: active ? 700 : 500,
        onClick: function () { setF('celula', active ? '' : c); },
      };
    });

    // Membros · FAs · Visitantes por célula (stacked)
    var perfilOrder = ['Membro', 'Frequentador Assíduo', 'Visitante'];
    var perfilLabels = { 'Membro': 'Membros', 'Frequentador Assíduo': 'Freq. Assíduos', 'Visitante': 'Visitantes' };
    var perfilColor = { 'Membro': '#1B2344', 'Frequentador Assíduo': '#149C88', 'Visitante': '#8A63C9' };
    var perfCelStats = {};
    filtered.forEach(function (p) {
      if (perfilOrder.indexOf(p.posicao) < 0) return;
      var c = perfCelStats[p.celula] || (perfCelStats[p.celula] = { total: 0, byPerfil: {} });
      c.total++; c.byPerfil[p.posicao] = (c.byPerfil[p.posicao] || 0) + 1;
    });
    var perfCelMax = Math.max(1, Object.values(perfCelStats).map(function (c) { return c.total; }).reduce(function (a, b) { return Math.max(a, b); }, 0));
    var perfilBars = currentCelulaList().filter(function (cel) { return perfCelStats[cel]; }).map(function (cel) {
      var st = perfCelStats[cel];
      var segs = perfilOrder.filter(function (p) { return st.byPerfil[p]; }).map(function (p) {
        return {
          w: Math.round(st.byPerfil[p] / st.total * 100) + '%',
          color: perfilColor[p],
          title: st.byPerfil[p] + ' ' + perfilLabels[p],
          onClick: function () {
            setState(function (s2) {
              var newFilters = Object.assign({}, s2.filters, { celula: cel, posicao: s2.filters.posicao === p ? '' : p });
              return { filters: newFilters };
            });
          },
        };
      });
      var summary = perfilOrder.filter(function (p) { return st.byPerfil[p]; }).map(function (p) { return st.byPerfil[p] + ' ' + perfilLabels[p]; }).join(' · ');
      return { label: celulaLabel(cel), summary: summary, totalW: Math.round(st.total / perfCelMax * 100) + '%', segs: segs };
    });

    // People table
    var badge = function (v, kind) {
      if (v === 'Sim') return kind === 'bat' ? ['#dcf3ef', '#0E7A68'] : ['#e4eefa', '#2E4FC7'];
      if (v === 'Não') return ['#f1e8f7', '#6B3FA0'];
      return ['#eef2f7', '#8a99ab'];
    };
    var sort = state.sort;
    var adultosTabela = filtered.filter(function (p) { return !(p.idade != null && p.idade >= 3 && p.idade <= 12) && p.posicao !== 'Visitante'; });
    var sorted = adultosTabela.slice().sort(function (a, b) {
      if (sort.key === 'idade') return ((a.idade == null ? 999 : a.idade) - (b.idade == null ? 999 : b.idade)) * sort.dir;
      return a.nome.localeCompare(b.nome, 'pt') * sort.dir;
    });
    var nascLabel = function (iso) {
      if (!iso) return '—';
      var d = new Date(iso + 'T00:00:00');
      return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
    };
    var people = sorted.map(function (p) {
      var bb = badge(p.batizado, 'bat'), eb = badge(p.encontro, 'enc');
      return {
        nome: p.nome, numeroLabel: p.numero != null ? String(p.numero) : '—', celulaLabel: celulaOuPosicao(p), posicao: p.posicao,
        batizado: p.batizado, encontro: p.encontro,
        idadeLabel: p.idade != null ? String(p.idade) : '—',
        nascLabel: nascLabel(p.nasc),
        batBg: bb[0], batFg: bb[1], encBg: eb[0], encFg: eb[1],
        onSelect: function () { setState({ selected: p }); },
      };
    });

    // Visitantes
    var sortVis = state.sortVisitantes;
    var visitantes = filtered
      .filter(function (p) { return p.posicao === 'Visitante'; })
      .sort(function (a, b) {
        if (sortVis.key === 'nome') return a.nome.localeCompare(b.nome, 'pt') * sortVis.dir;
        return ((a.idade == null ? 999 : a.idade) - (b.idade == null ? 999 : b.idade)) * sortVis.dir;
      })
      .map(function (p) {
        var bb = badge(p.batizado, 'bat'), eb = badge(p.encontro, 'enc');
        return {
          nome: p.nome, numeroLabel: p.numero != null ? String(p.numero) : '—', celulaLabel: celulaLabel(p.celula), posicao: p.posicao,
          batizado: p.batizado, encontro: p.encontro,
          idadeLabel: p.idade != null ? String(p.idade) : '—',
          nascLabel: nascLabel(p.nasc),
          batBg: bb[0], batFg: bb[1], encBg: eb[0], encFg: eb[1],
          onSelect: function () { setState({ selected: p }); },
        };
      });

    // Crianças 3-12 anos
    var sortKids = state.sortKids;
    var kids3a12 = filtered
      .filter(function (p) { return p.idade != null && p.idade >= 3 && p.idade <= 12; })
      .sort(function (a, b) {
        if (sortKids.key === 'nome') return a.nome.localeCompare(b.nome, 'pt') * sortKids.dir;
        return (a.idade - b.idade) * sortKids.dir;
      })
      .map(function (p) {
        var eb = badge(p.encontro, 'enc'), bb = badge(p.batizado, 'bat');
        return {
          nome: p.nome, numeroLabel: p.numero != null ? String(p.numero) : '—', idade: p.idade,
          celulaLabel: celulaLabel(p.celula), encontro: p.encontro, encBg: eb[0], encFg: eb[1],
          batizado: p.batizado, batBg: bb[0], batFg: bb[1], nascLabel: nascLabel(p.nasc),
          onSelect: function () { setState({ selected: p }); },
        };
      });

    // Detail
    var s = state.selected;
    var sel = null;
    if (s) {
      var initials = s.nome.split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase();
      var nascLabelSel = '—';
      if (s.nasc) { var d2 = new Date(s.nasc); nascLabelSel = d2.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' }); }
      var historico = (state.movimentacoes || []).filter(function (m) { return m.member_id === s.id; }).map(function (m) {
        var campoLabel = MOVIMENTACAO_LABELS[m.campo] || m.campo;
        var desc = m.campo === 'nota' ? m.observacao : (celulaLabelOrRaw(m.campo, m.valor_anterior) + ' → ' + celulaLabelOrRaw(m.campo, m.valor_novo));
        return { data: new Date(m.data).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }), campoLabel: campoLabel, desc: desc };
      });
      sel = {
        id: s.id, nome: s.nome, posicao: s.posicao, tipo: s.tipo, initials: initials, temCelula: !!s.celula, fields: [
          { label: 'Nº de matrícula', value: s.numero != null ? String(s.numero) : '—' },
          { label: 'Célula', value: celulaOuPosicao(s) },
          { label: 'Status', value: statusDeMembro(s) },
          { label: 'Função ministerial', value: funcaoDeMembro(s) || '—' },
          { label: 'Supervisor', value: (s.supervisor_id && memberById(s.supervisor_id) ? memberById(s.supervisor_id).nome : '—') },
          { label: 'Idade', value: s.idade != null ? s.idade + ' anos' : '—' },
          { label: 'Nascimento', value: nascLabelSel },
          { label: 'Estado civil', value: s.civil },
          { label: 'Cônjuge', value: (s.conjuge_id && memberById(s.conjuge_id) ? memberById(s.conjuge_id).nome : '—') },
          { label: 'Batizado', value: s.batizado },
          { label: 'Encontro com Deus', value: s.encontro },
          { label: 'Telefone', value: s.tel || '—' },
          { label: 'E-mail', value: s.email || '—' },
        ],
        onEdit: function () { startEditMembro(s); },
        onExcluir: function () { excluirMembro(s); },
        excluindo: state.excluindoMembroId === s.id,
        historico: historico,
        novaNota: state.novaNota,
        onNota: function (e) { setNota(e.target.value); },
        registrarNota: function () { registrarNota(s.id); },
      };
    }

    var syncLabelMap = {
      idle: { text: 'Carregando…', color: '#6b7c93', dot: '#c3cfde' },
      loading: { text: 'Carregando…', color: '#6b7c93', dot: '#5B8FE0' },
      ok: { text: state.lastMembersSync ? 'Atualizado ' + new Date(state.lastMembersSync).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : 'Atualizado', color: '#0E7A68', dot: '#149C88' },
      error: { text: 'Erro ao carregar membros', color: '#6B3FA0', dot: '#6B3FA0' },
    };
    var sync = syncLabelMap[state.membersStatus] || syncLabelMap.idle;

    var isHome = state.tab === 'home';
    var isCadastro = state.tab === 'cadastro';
    var isFreq = state.tab === 'freq';
    var isIa = state.tab === 'ia';
    var isTrilho = state.tab === 'trilho';
    var isNovo = state.tab === 'novo';
    var isMov = state.tab === 'mov';
    var isRel = state.tab === 'rel';
    var isHierarquia = state.tab === 'hierarquia';
    var isMural = state.tab === 'mural';
    var isEsbocos = state.tab === 'esbocos';
    var isEncontro = state.tab === 'encontro';
    var isMinhaCelula = state.tab === 'minhacelula';

    // ---- Acesso total (Pastor/admin) — só reflete a UI; quem garante de
    // verdade é a RLS no Supabase. Pastor de Rede vê só as redes que
    // acompanha, como o Obreiro (add_relatorios_acesso.sql). ----
    var meuMembro = (state.profile && allPessoas.filter(function (p) { return p.id === state.profile.member_id; })[0]) || null;
    var souFull = !!(state.profile && (state.profile.is_admin || (state.meuPerfil && state.meuPerfil.is_full) || (meuMembro && meuMembro.posicao === 'Pastor')));
    // Discipulador/Obreiro/Pastor de Rede sem célula: só acesso total
    // pode editar ou excluir esses cadastros (RLS também bloqueia o
    // resto — isto só evita abrir um fluxo de edição que vai falhar).
    if (sel) sel.podeEditar = souFull || sel.temCelula;

    // ---- Apoio ao Líder: permissões específicas (diferentes de souFull —
    // Mural aceita Pastor OU Admin; upload de documentos é só Admin). ----
    var souAdminSistema = !!(state.profile && state.profile.is_admin);
    var souPastorOuAdmin = souAdminSistema || !!(meuMembro && meuMembro.posicao === 'Pastor');
    var muralNaoLidas = (state.muralPosts || []).filter(function (p) {
      return !state.muralLeitura || new Date(p.criado_em) > new Date(state.muralLeitura);
    }).length;

    // ---- Hierarquia célula → discipulador/obreiro (só Pastor/Admin edita) ----
    // Quem responde por um discipulador pode ser um Obreiro, mas também
    // pode pular direto pra Pastor de Rede ou Pastor, dependendo do
    // tamanho da rede.
    var discipuladores = allPessoas.filter(function (p) { return p.posicao === 'Discipulador' && p.active !== false; }).map(function (p) { return { v: p.id, label: p.nome }; });
    var obreiros = allPessoas.filter(function (p) { return POSICOES_OBREIRO_OU_ACIMA.indexOf(p.posicao) >= 0 && p.active !== false; }).map(function (p) { return { v: p.id, label: p.nome + ' (' + p.posicao + ')' }; });
    var nomeMembro = function (id) { var m = id && memberById(id); return m ? m.nome : ''; };
    var hierarquiaRows = currentCelulaList().map(function (c) {
      var row = (state.celulaHierarquia || []).filter(function (h) { return h.celula === c; })[0] || {};
      return {
        celula: c, celulaLabelText: celulaLabel(c),
        pessoas: all.filter(function (p) { return p.celula === c; }).length,
        // O total inclui inativos, transferidos e perdidos, que não
        // aparecem em lista nenhuma. É esse número que manda na hora de
        // excluir a célula — sem ele, célula "vazia" com 11 cadastros
        // parecia um erro do sistema.
        totalCadastros: allPessoas.filter(function (p) { return p.celula === c; }).length,
        discipuladorNome: nomeMembro(row.discipulador_id), obreiroNome: nomeMembro(row.obreiro_id),
        token: row.token_frequencia || '',
        editando: !!(state.adminCelulaEdit && state.adminCelulaEdit.original === c),
        onEditar: function () { abrirEdicaoCelula({ celula: c, discipulador_id: row.discipulador_id, obreiro_id: row.obreiro_id }); },
      };
    });

    // ---- Dados da Célula: nome/dia/horário — Líder edita a própria,
    // Discipulador edita toda a rede, acesso total edita qualquer uma.
    // Mesmo recorte do pode_editar_celula() no Supabase. ----
    var souDiscipulador = !!(meuMembro && meuMembro.posicao === 'Discipulador');
    var souLiderDeCelula = !!(meuMembro && FUNCOES_LIDER_DE_CELULA.indexOf(meuMembro.posicao) >= 0);
    var podeEditarDadosCelula = souFull || souDiscipulador || souLiderDeCelula;
    var celulasQueEdito = souFull
      ? currentCelulaList()
      : souDiscipulador
        ? (state.celulaHierarquia || []).filter(function (h) { return h.discipulador_id === meuMembro.id; }).map(function (h) { return h.celula; })
        : (souLiderDeCelula && meuMembro.celula) ? [meuMembro.celula] : [];
    var celulaDadosRows = celulasQueEdito.map(function (c) {
      var row = (state.celulaHierarquia || []).filter(function (h) { return h.celula === c; })[0] || {};
      return {
        celula: c, celulaLabelText: celulaLabel(c),
        dia: row.dia_semana || '', horario: (row.horario || '').slice(0, 5),
        editando: !!(state.celulaDadosEdit && state.celulaDadosEdit.original === c),
        onEditar: function () { abrirEdicaoDadosCelula(Object.assign({ celula: c }, row)); },
      };
    });

    // ---- Administração: nova liderança (busca de pessoa já cadastrada + aviso de discipulador faltando) ----
    var alf = state.adminLiderForm;
    var adminLiderBusca = (alf.modo === 'existente' && alf.query.trim())
      ? allPessoas.filter(function (p) { return p.nome.toLowerCase().indexOf(alf.query.trim().toLowerCase()) >= 0; }).slice(0, 20)
      : [];
    var adminLiderCelulaInfo = (state.celulaHierarquia || []).filter(function (h) { return h.celula === alf.celula; })[0] || null;
    var adminLiderSemDiscipulador = FUNCOES_LIDER_DE_CELULA.indexOf(alf.posicao) >= 0 && !!alf.celula && (!adminLiderCelulaInfo || !adminLiderCelulaInfo.discipulador_id);

    // ---- Administração: buscar e editar o cadastro de qualquer pessoa ----
    var abcQuery = (state.adminBuscaCadastroQuery || '').trim().toLowerCase();
    var adminBuscaCadastroResultados = abcQuery
      ? allPessoas.filter(function (p) { return p.nome.toLowerCase().indexOf(abcQuery) >= 0; }).slice(0, 20).map(function (p) {
        return {
          id: p.id, nome: p.nome, posicao: p.posicao, celula: p.celula,
          onEditar: function () { editarCadastroDaAdministracao(p); },
        };
      })
      : [];

    // ---- Busca de cônjuge no formulário de cadastro (só adultos, e nunca a própria pessoa) ----
    var nf = state.novoForm;
    var conjugeQ = (nf.conjugeQuery || '').trim().toLowerCase();
    var conjugeBusca = (nf.civil === 'Casado (a)' && !nf.conjugeId && conjugeQ)
      ? allPessoas.filter(function (p) {
        return p.id !== state.novoEditId && p.tipo !== 'Kids e Juvenis' && p.nome.toLowerCase().indexOf(conjugeQ) >= 0;
      }).slice(0, 20)
      : [];

    // ---- Movimentações ----
    var mf = state.movFilters;
    var movRows = (state.movimentacoes || []).filter(function (m) {
      if (mf.celula && (!m.members || m.members.celula !== mf.celula)) return false;
      if (mf.campo && m.campo !== mf.campo) return false;
      return true;
    }).map(function (m) {
      var campoLabel = MOVIMENTACAO_LABELS[m.campo] || m.campo;
      var desc = m.campo === 'nota' ? (m.observacao || '') : (celulaLabelOrRaw(m.campo, m.valor_anterior) + ' → ' + celulaLabelOrRaw(m.campo, m.valor_novo));
      return {
        dataLabel: new Date(m.data).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }),
        nome: (m.members && m.members.nome) || '—',
        celulaLabel: (m.members && m.members.celula) ? celulaLabel(m.members.celula) : '—',
        campo: m.campo, campoLabel: campoLabel, desc: desc,
      };
    });
    var movCelulaOptions = currentCelulaList().map(function (c) { return { v: c, label: celulaLabel(c) }; });

    // ---- Perdidos por célula (não conta transferidos) ----
    var pessoasSairam = allPessoas.filter(function (p) { return p.active === false; });
    var perdidosPorCelula = {};
    pessoasSairam.forEach(function (p) {
      if (p.situacao_saida !== 'perdido') return;
      perdidosPorCelula[p.celula] = (perdidosPorCelula[p.celula] || 0) + 1;
    });
    var perdidosRows = currentCelulaList().filter(function (c) { return perdidosPorCelula[c]; }).map(function (c) {
      return { celula: celulaLabel(c), qtd: perdidosPorCelula[c] };
    });
    var totalPerdidos = pessoasSairam.filter(function (p) { return p.situacao_saida === 'perdido'; }).length;
    var porNome = function (a, b) { return a.nome.localeCompare(b.nome, 'pt'); };
    var linhaFora = function (p) {
      return {
        nome: p.nome, numeroLabel: p.numero != null ? String(p.numero) : '—',
        celulaLabel: celulaLabel(p.celula), posicao: p.posicao,
        situacaoLabel: SITUACAO_LABELS[p.situacao_saida] || p.situacao_saida || '—',
        detalhe: p.saida_detalhe || '—',
        onSelect: function () { setState({ selected: p }); },
      };
    };
    // Inativos ganham lista própria (dá pra abrir a ficha e editar);
    // "Fora da contagem" fica com transferidos e perdidos.
    // Quem tem acesso total pode mandar um inativo com célula para a
    // fila de Administração → Sem célula, pra realocar quando voltar.
    var inativosRows = pessoasSairam.filter(function (p) { return p.situacao_saida === 'inativo'; }).sort(porNome)
      .map(function (p) {
        var l = linhaFora(p);
        if (souFull && p.celula) {
          l.acaoLabel = 'Tirar da célula';
          l.onAcao = function () { tirarDaCelula(p); };
        }
        return l;
      });
    var sairamRows = pessoasSairam.filter(function (p) { return p.situacao_saida !== 'inativo'; }).sort(porNome).map(linhaFora);

    // ---- Trilho (Maturidade / CTL / Seminário Pastoral) ----
    var tf = state.trilhoFilters;
    var trilhoCourses = [
      { key: 'ceifeiros', label: 'Ceifeiros', color: '#5B8FE0' },
      { key: 'maturidade', label: 'Maturidade', color: '#149C88' },
      { key: 'ctl', label: 'CTL', color: '#3B5FDD' },
      { key: 'seminario', label: 'Seminário Pastoral', color: '#6B3FA0' },
    ];
    var trilhoPop = all.filter(function (p) {
      if (p.tipo !== 'Adultos' && p.tipo !== 'Jovens') return false;
      if (tf.celula && p.celula !== tf.celula) return false;
      if (tf.curso && p[tf.curso] !== 'Sim') return false;
      return true;
    });
    var trilhoCelulaOptions = currentCelulaList().filter(function (c) { return all.some(function (p) { return p.celula === c; }); }).map(function (c) { return { v: c, label: celulaLabel(c) }; });
    var trilhoKpis = trilhoCourses.map(function (c) {
      var done = trilhoPop.filter(function (p) { return p[c.key] === 'Sim'; }).length;
      var pctv = trilhoPop.length ? Math.round(done / trilhoPop.length * 100) : 0;
      return { label: c.label, color: c.color, done: done, total: trilhoPop.length, pct: pctv };
    });
    var trilhoCelStats = {};
    trilhoPop.forEach(function (p) {
      var c = trilhoCelStats[p.celula] || (trilhoCelStats[p.celula] = { n: 0, maturidade: 0, ctl: 0, seminario: 0, ceifeiros: 0 });
      c.n++;
      if (p.maturidade === 'Sim') c.maturidade++;
      if (p.ctl === 'Sim') c.ctl++;
      if (p.seminario === 'Sim') c.seminario++;
      if (p.ceifeiros === 'Sim') c.ceifeiros++;
    });
    var trilhoCelMax = Math.max(1, currentCelulaList().filter(function (c) { return trilhoCelStats[c]; }).map(function (cel) {
      var st = trilhoCelStats[cel];
      return st.maturidade + st.ctl + st.seminario + st.ceifeiros;
    }).reduce(function (a, b) { return Math.max(a, b); }, 0));
    var trilhoStackedBars = currentCelulaList().filter(function (cel) { return trilhoCelStats[cel]; }).map(function (cel) {
      var st = trilhoCelStats[cel];
      var volTotal = st.maturidade + st.ctl + st.seminario + st.ceifeiros;
      var segs = trilhoCourses.filter(function (c) { return st[c.key] > 0; }).map(function (c) {
        return { w: Math.round(st[c.key] / trilhoCelMax * 100) + '%', color: c.color, title: st[c.key] + ' ' + c.label };
      });
      var summary = trilhoCourses.filter(function (c) { return st[c.key] > 0; }).map(function (c) { return st[c.key] + ' ' + c.label; }).join(' · ');
      var active = tf.celula === cel;
      return {
        label: celulaLabel(cel), n: st.n, volTotal: volTotal, summary: summary,
        totalW: Math.round(volTotal / trilhoCelMax * 100) + '%',
        segs: segs, bg: active ? '#eaf1fa' : 'transparent', weight: active ? 700 : 600,
        onClick: function () { setTF('celula', active ? '' : cel); },
      };
    });

    // ---- Apoio ao Líder: Mural de Avisos (QG) ----
    var CARGO_CORES = {
      Pastor: { bg: 'rgba(176,40,30,.12)', color: '#B0281E', avatar: 'linear-gradient(135deg,#B0281E,#7a1b14)' },
      Admin: { bg: 'rgba(27,35,68,.08)', color: '#1B2344', avatar: 'linear-gradient(135deg,#1B2344,#2a4290)' },
    };
    var composeCargo = meuMembro && meuMembro.posicao === 'Pastor' ? 'Pastor' : 'Admin';
    var composeCores = CARGO_CORES[composeCargo];
    var composeNomeBase = (meuMembro && meuMembro.nome) || (souAdminSistema ? 'Administração' : 'Você');
    var muralComposeIniciais = composeNomeBase.trim().split(/\s+/).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase();
    var muralRows = (state.muralPosts || []).map(function (p) {
      var cores = CARGO_CORES[p.autor_cargo] || CARGO_CORES.Admin;
      var iniciais = (p.autor_nome || '?').trim().split(/\s+/).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase();
      return {
        id: p.id, nome: p.autor_nome, cargo: p.autor_cargo,
        badgeBg: cores.bg, badgeColor: cores.color, avatarBg: cores.avatar, iniciais: iniciais,
        tempoLabel: tempoRelativo(p.criado_em), texto: p.texto, curtidas: p.curtidas || 0,
        onCurtir: function () { curtirMuralPost(p.id); },
        onExcluir: function () { excluirMuralPost(p.id); },
      };
    });

    // ---- Apoio ao Líder: Palavras do Culto ----
    var esbBusca = (state.esbocoBusca || '').trim().toLowerCase();
    var esbocoRows = (state.esbocos || [])
      .filter(function (e) { return !esbBusca || e.titulo.toLowerCase().indexOf(esbBusca) >= 0; })
      .map(function (e) {
        return {
          id: e.id, titulo: e.titulo,
          dataLabel: new Date(e.data_culto + 'T00:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }),
          autor: e.autor_nome,
          onAbrir: function () { abrirArquivoApoioLider(e.arquivo_path); },
          onExcluir: function () { excluirEsboco(e.id, e.arquivo_path); },
        };
      });

    // ---- Apoio ao Líder: Encontro com Deus ----
    var encontroRows = (state.encontroEdicoes || []).map(function (ed) {
      return {
        id: ed.id, titulo: ed.titulo, periodo: ed.periodo, cor: ed.cor,
        total: (ed.encontro_palavras || []).length,
        palavras: (ed.encontro_palavras || []).map(function (p) {
          return {
            id: p.id,
            titulo: p.titulo,
            dataLabel: p.data_palavra ? new Date(p.data_palavra + 'T00:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : new Date(p.criado_em).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }),
            onAbrir: function () { abrirArquivoApoioLider(p.arquivo_path); },
            onExcluir: function () { excluirPalavraEncontro(p.id, p.arquivo_path); },
          };
        }),
      };
    });
    var encontroEdicaoOptions = (state.encontroEdicoes || []).map(function (ed) { return { v: ed.id, label: ed.titulo + ' (' + ed.periodo + ')' }; });

    return {
      session: state.session,
      logout: function () { doLogout(); },
      userEmail: (state.session && state.session.user && state.session.user.email) || '',
      totalAll: all.length,
      sync: sync,
      onRefresh: function () { loadMembers(); },
      isCadastro: isCadastro,
      tabCadastroColor: isCadastro ? '#1B2344' : '#8a99ab',
      tabCadastroBorder: isCadastro ? '#1B2344' : 'transparent',
      isHome: isHome,
      goHome: function () { setState({ tab: 'home', sidebarOpen: false }); },
      isIa: isIa,
      goIa: function () { setState({ tab: 'ia', sidebarOpen: false }); },
      iaPergunta: state.iaPergunta,
      iaConversa: state.iaConversa,
      iaCarregando: state.iaCarregando,
      iaSugestoes: IA_SUGESTOES,
      onIaPergunta: function (e) { setIaPergunta(e.target.value); },
      enviarIa: function (e) { if (e && e.preventDefault) e.preventDefault(); perguntarIA(); },
      perguntarSugestao: function (texto) { return function () { perguntarIA(texto); }; },
      limparIa: function () { limparConversaIA(); },
      isFreq: isFreq,
      goFreq: function () {
        var celula = state.freqCelula || celulaPadraoFrequencia();
        setState({
          tab: 'freq', sidebarOpen: false, freqCelula: celula,
          freqData: state.freqData || hojeIso(),
          freqCultoData: state.freqCultoData || domingoAnterior(),
          freqSalvo: false, freqErro: null,
        });
        if (state.freqEncontrosStatus === 'idle') loadFrequencia();
        abrirLancamentoAtual();
      },
      goCadastro: function () { setState({ tab: 'cadastro', sidebarOpen: false }); },
      goTrilho: function () { setState({ tab: 'trilho', sidebarOpen: false }); },
      // Abre o sistema do Trilho do Vencedor de verdade (turmas, matrícula,
      // presença) — app à parte (Next.js/Vercel), unificado sob /trilho
      // no mesmo domínio. Mesmo login (mesmo Supabase Auth dos dois).
      abrirTrilhoApp: function () {
        // Login único: manda a sessão já aberta aqui via fragmento da URL
        // (nunca chega ao servidor, só o JS do Trilho lê) — ver
        // tryBridgeSessionFromTrilho() pro caminho contrário. Sem sessão
        // (não devia acontecer, botão só aparece logado), cai no /login
        // de lá mesmo.
        var url = TRILHO_APP_URL + '/bridge';
        var tok = state.session;
        if (tok && tok.access_token && tok.refresh_token) {
          url += '#access_token=' + encodeURIComponent(tok.access_token) +
            '&refresh_token=' + encodeURIComponent(tok.refresh_token);
        }
        window.location.href = url;
      },
      goNovo: function () {
        setState(function (s) {
          var patch = { tab: 'novo', novoSalvo: false, novoError: null, sidebarOpen: false };
          // A célula padrão do formulário pode ter sido renomeada/removida.
          var lista = currentCelulaList();
          if (!s.novoEditId && lista.length && lista.indexOf(s.novoForm.celula) < 0) {
            patch.novoForm = Object.assign({}, s.novoForm, { celula: lista[0] });
          }
          return patch;
        });
      },
      goMov: function () { setState({ tab: 'mov', sidebarOpen: false }); },
      isRel: isRel,
      goRel: function () { abrirRelatorios(souFull); },
      goHierarquia: function () {
        setState({ tab: 'hierarquia', sidebarOpen: false, sheetOpen: false });
        if (state.acessosStatus === 'idle') loadAcessos();
      },
      isMinhaCelula: isMinhaCelula,
      goMinhaCelula: function () { setState({ tab: 'minhacelula', sidebarOpen: false }); },
      podeEditarDadosCelula: podeEditarDadosCelula, souDiscipulador: souDiscipulador,
      tabMinhaCelulaColor: isMinhaCelula ? '#1B2344' : '#8a99ab',
      tabMinhaCelulaBorder: isMinhaCelula ? '#1B2344' : 'transparent',
      celulaDadosRows: celulaDadosRows,
      celulaDadosEdit: state.celulaDadosEdit, celulaDadosSaving: state.celulaDadosSaving,
      celulaDadosError: state.celulaDadosError, celulaDadosSalvo: state.celulaDadosSalvo,
      onCelulaDadosEdit: function (key) { return function (e) { setCelulaDadosEdit(key, e.target.value); }; },
      salvarDadosCelula: function (e) { if (e && e.preventDefault) e.preventDefault(); salvarDadosCelula(); },
      cancelarEdicaoDadosCelula: function () { cancelarEdicaoDadosCelula(); },
      diasSemana: DIAS_SEMANA,

      // ---- Apoio ao Líder ----
      isMural: isMural, isEsbocos: isEsbocos, isEncontro: isEncontro,
      souAdminSistema: souAdminSistema, souPastorOuAdmin: souPastorOuAdmin, muralNaoLidas: muralNaoLidas,
      goMural: function () { setState({ tab: 'mural', sidebarOpen: false }); marcarMuralLido(); },
      goEsbocos: function () { setState({ tab: 'esbocos', sidebarOpen: false }); },
      goEncontro: function () { setState({ tab: 'encontro', sidebarOpen: false }); },
      muralRows: muralRows, muralStatus: state.muralStatus,
      muralComposeAvatarBg: composeCores.avatar, muralComposeIniciais: muralComposeIniciais,
      muralTexto: state.muralTexto, muralSaving: state.muralSaving,
      onMuralTexto: function (e) { setMuralTexto(e.target.value); },
      publicarMural: function () { publicarMural(); },
      esbocoRows: esbocoRows, esbocosStatus: state.esbocosStatus,
      esbocoBusca: state.esbocoBusca, onEsbocoBusca: function (e) { setEsbocoBusca(e.target.value); },
      esbocoFormAberto: state.esbocoFormAberto, esbocoSaving: state.esbocoSaving, esbocoErro: state.esbocoErro,
      esbocoForm: state.esbocoForm, onEsbocoForm: function (key) { return function (e) { setEsbocoForm(key, e.target.value); }; },
      abrirFormEsboco: abrirFormEsboco, fecharFormEsboco: fecharFormEsboco, publicarEsboco: function () { publicarEsboco(); },
      encontroRows: encontroRows, encontroEdicaoOptions: encontroEdicaoOptions, encontroStatus: state.encontroStatus,
      encontroFormAberto: state.encontroFormAberto, encontroSaving: state.encontroSaving, encontroErro: state.encontroErro,
      encontroForm: state.encontroForm, onEncontroForm: function (key) { return function (e) { setEncontroForm(key, e.target.value); }; },
      abrirFormEncontro: abrirFormEncontro, fecharFormEncontro: fecharFormEncontro,
      publicarPalavraEncontro: function () { publicarPalavraEncontro(); },
      sheetOpen: state.sheetOpen,
      abrirSheet: function () { setState({ sheetOpen: true }); },
      fecharSheet: function () { setState({ sheetOpen: false, editandoSubtitulo: false }); },
      meuNome: (meuMembro && (meuMembro.nomeOriginal || meuMembro.nome)) || state.meuNome || '',
      // O que a barra de contexto mostra como recorte atual.
      escopoAtual: escopoDaTela(souFull),
      // Buscar no topo leva direto para o Cadastro de Membros filtrado.
      buscarGeral: function (e) {
        var texto = e.target.value;
        setState(function (st) {
          return { q: texto, tab: texto.trim() && st.tab !== 'cadastro' ? 'cadastro' : st.tab, selected: null };
        });
      },
      sidebarOpen: state.sidebarOpen,
      openSidebar: function () { setState({ sidebarOpen: true }); },
      closeSidebar: function () { setState({ sidebarOpen: false }); },
      sidebarCollapsed: state.sidebarCollapsed,
      toggleSidebarCollapsed: toggleSidebarCollapsed,
      sidebarGruposFechados: state.sidebarGruposFechados,
      toggleGrupoMenu: toggleGrupoMenu,
      subtitulo: state.subtitulo,
      editandoSubtitulo: state.editandoSubtitulo,
      subtituloSalvando: state.subtituloSalvando,
      iniciarEdicaoSubtitulo: iniciarEdicaoSubtitulo,
      cancelarEdicaoSubtitulo: cancelarEdicaoSubtitulo,
      salvarSubtitulo: salvarSubtitulo,
      isTrilho: isTrilho, isNovo: isNovo, isMov: isMov, isHierarquia: isHierarquia,
      souFull: souFull,
      tabTrilhoColor: isTrilho ? '#1B2344' : '#8a99ab',
      tabTrilhoBorder: isTrilho ? '#1B2344' : 'transparent',
      tabNovoColor: isNovo ? '#1B2344' : '#8a99ab',
      tabNovoBorder: isNovo ? '#1B2344' : 'transparent',
      tabMovColor: isMov ? '#1B2344' : '#8a99ab',
      tabMovBorder: isMov ? '#1B2344' : 'transparent',
      tabHierarquiaColor: isHierarquia ? '#1B2344' : '#8a99ab',
      tabHierarquiaBorder: isHierarquia ? '#1B2344' : 'transparent',
      hierarquiaRows: hierarquiaRows, discipuladores: discipuladores, obreiros: obreiros,
      hierarquiaStatus: state.hierarquiaStatus, hierarquiaSaving: state.hierarquiaSaving,
      adminCelulaForm: state.adminCelulaForm, adminCelulaSaving: state.adminCelulaSaving,
      adminCelulaError: state.adminCelulaError, adminCelulaSalvo: state.adminCelulaSalvo,
      onAdminCelula: function (key) { return function (e) { setAdminCelulaField(key, e.target.value); }; },
      criarCelula: function (e) { if (e && e.preventDefault) e.preventDefault(); criarCelula(); },
      adminCelulaEdit: state.adminCelulaEdit, adminCelulaEditSaving: state.adminCelulaEditSaving,
      adminCelulaEditError: state.adminCelulaEditError, adminCelulaEditSalvo: state.adminCelulaEditSalvo,
      adminCelulaEditPessoas: state.adminCelulaEdit ? all.filter(function (p) { return p.celula === state.adminCelulaEdit.original; }).length : 0,
      adminCelulaExcluindo: state.adminCelulaExcluindo,
      excluirCelulaAtual: function () { excluirCelulaAtual(); },
      adminLinkSaving: state.adminLinkSaving, adminLinkCopiado: state.adminLinkCopiado,
      adminLinkToken: state.adminCelulaEdit
        ? ((state.celulaHierarquia || []).filter(function (h) { return h.celula === state.adminCelulaEdit.original; })[0] || {}).token_frequencia || ''
        : '',
      linkFrequenciaUrl: linkFrequenciaUrl,
      gerarLinkFrequencia: function () { if (state.adminCelulaEdit) gerarLinkFrequencia(state.adminCelulaEdit.original); },
      copiarLinkFrequencia: function (token) { return function () { copiarLinkFrequencia(token); }; },
      compartilharLinkFrequencia: function (token) { return function () { compartilharLinkFrequencia(state.adminCelulaEdit.original, token); }; },
      onAdminCelulaEdit: function (key) { return function (e) { setAdminCelulaEdit(key, e.target.value); }; },
      salvarEdicaoCelula: function (e) { if (e && e.preventDefault) e.preventDefault(); salvarEdicaoCelula(); },
      cancelarEdicaoCelula: function () { cancelarEdicaoCelula(); },
      adminAba: state.adminAba,
      setAdminAba: function (aba) { return function () { setState({ adminAba: aba }); if (aba === 'acessos' && state.acessosStatus === 'idle') loadAcessos(); }; },
      // O sino da barra de cima leva direto pra aba que tem o aviso.
      irParaAvisos: function (aba) {
        return function () {
          setState({ tab: 'hierarquia', adminAba: aba, sidebarOpen: false, sheetOpen: false });
          if (aba === 'acessos' && state.acessosStatus === 'idle') loadAcessos();
        };
      },
      semCelulaRows: linhasSemCelula(allPessoas),
      semCelulaTotal: pessoasSemCelula(allPessoas).length,
      semCelulaBusca: state.semCelulaBusca,
      semCelulaErro: state.semCelulaErro,
      semCelulaFeito: state.semCelulaFeito,
      semCelulaReativar: state.semCelulaReativar,
      semCelulaTemInativo: pessoasSemCelula(allPessoas).some(function (p) { return p.situacao_saida && p.situacao_saida !== 'ativo'; }),
      onSemCelulaBusca: function (e) { setSemCelulaBusca(e.target.value); },
      setSemCelulaReativar: function (e) { setSemCelulaReativar(e.target.checked); },
      fecharSemCelulaFeito: function () { setState({ semCelulaFeito: null }); },
      acessosStatus: state.acessosStatus, acessosFiltro: state.acessosFiltro, acessosBusca: state.acessosBusca,
      acessosSaving: state.acessosSaving, acessosErro: state.acessosErro, acessosFeito: state.acessosFeito,
      acessosCopiado: state.acessosCopiado, acessosMarcados: state.acessosMarcados,
      acessosTexto: textoAcessoPronto(state.acessosFeito),
      acessosLinhas: linhasAcessos(allPessoas),
      onAcessosBusca: function (e) { setAcessosBusca(e.target.value); },
      setAcessosFiltro: function (f) { return function () { setAcessosFiltro(f); }; },
      toggleAcesso: function (id) { return function () { toggleAcessoMarcado(id); }; },
      marcarTodosAcessos: function (linhas) { return function () { marcarTodosAcessos(linhas); }; },
      limparMarcadosAcessos: function () { limparMarcadosAcessos(); },
      liberarGoogle: function (pessoas) { return function () { liberarAcessoGoogle(pessoas); }; },
      liberarSenha: function (pessoa) { return function () { liberarAcessoSenha(pessoa, (document.getElementById('acesso-senha') || {}).value || ''); }; },
      pedirEmail: function (id) { return function () { var m = memberById(id); if (m) startEditMembro(m); }; },
      compartilharAcesso: function () { compartilharAcesso(); },
      copiarAcesso: function () { copiarAcesso(); },
      fecharAcessoFeito: function () { setState({ acessosFeito: null, acessosCopiado: false }); },
      adminResetForm: state.adminResetForm,
      adminResetSaving: state.adminResetSaving, adminResetErro: state.adminResetErro,
      adminResetFeito: state.adminResetFeito, adminResetCopiado: state.adminResetCopiado,
      adminResetTexto: state.adminResetFeito ? textoResetSenha(state.adminResetFeito.nome, state.adminResetFeito.email, state.adminResetFeito.senha) : '',
      adminResetBusca: (state.adminResetForm.query || '').trim() && !state.adminResetForm.memberId
        ? allPessoas.filter(function (p) { return p.nome.toLowerCase().indexOf(state.adminResetForm.query.trim().toLowerCase()) >= 0; }).slice(0, 20)
        : [],
      onAdminResetQuery: function (e) { setAdminResetQuery(e.target.value); },
      pickAdminReset: function (m) { return function () { pickAdminReset(m); }; },
      limparAdminReset: function () { limparAdminReset(); },
      gerarSenhaTemporaria: function () { gerarSenhaTemporaria(); },
      resetarSenha: function (e) { if (e && e.preventDefault) e.preventDefault(); resetarSenha(); },
      compartilharReset: function () { compartilharResetWhatsapp(); },
      copiarReset: function () { copiarReset(); },
      fecharReset: function () { setState({ adminResetFeito: null, adminResetCopiado: false }); },
      adminLiderForm: alf, adminLiderSaving: state.adminLiderSaving,
      adminLiderError: state.adminLiderError, adminLiderSalvo: state.adminLiderSalvo,
      adminLiderBusca: adminLiderBusca, adminLiderSemDiscipulador: adminLiderSemDiscipulador,
      adminBuscaCadastroQuery: state.adminBuscaCadastroQuery,
      onAdminBuscaCadastro: function (e) { setAdminBuscaCadastroQuery(e.target.value); },
      adminBuscaCadastroResultados: adminBuscaCadastroResultados,
      posicoesAdminLideranca: POSICOES_ADMIN_LIDERANCA.map(function (p) { return { v: p, label: p }; }),
      onAdminLider: function (key) { return function (e) { setAdminLiderField(key, e.target.value); }; },
      setAdminLiderModo: function (modo) { return function () { setAdminLiderModo(modo); }; },
      pickAdminLiderExistente: function (m) { return function () { pickAdminLiderExistente(m); }; },
      submitAdminLider: function (e) { if (e && e.preventDefault) e.preventDefault(); submitAdminLider(); },
      solicitacoes: state.solicitacoes,
      adminSolicitacaoId: state.adminSolicitacaoId,
      liberarSolicitacao: function (s) { return function () { liberarSolicitacao(s); }; },
      recusarSolicitacao: function (s) { return function () { recusarSolicitacao(s); }; },
      adminLiderConvite: state.adminLiderConvite,
      adminConviteCopiado: state.adminConviteCopiado,
      conviteTexto: state.adminLiderConvite ? textoConviteAcesso(state.adminLiderConvite.nome, state.adminLiderConvite.email) : '',
      compartilharConvite: function () { if (state.adminLiderConvite) compartilharConviteWhatsapp(state.adminLiderConvite.nome, state.adminLiderConvite.email); },
      copiarConvite: function () { if (state.adminLiderConvite) copiarConvite(state.adminLiderConvite.nome, state.adminLiderConvite.email); },
      fecharConvite: function () { setState({ adminLiderConvite: null, adminConviteCopiado: false }); },
      novoForm: state.novoForm, novoSalvo: state.novoSalvo, novoSaving: state.novoSaving, novoError: state.novoError,
      isEditingMembro: !!state.novoEditId,
      cancelEditMembro: function () { cancelEditMembro(); },
      onNF: function (key) { return function (e) { setNF(key, e.target.value); }; },
      submitNovoMembro: function () { submitNovoMembro(); },
      conjugeBusca: conjugeBusca,
      pickConjuge: function (m) { return function () { pickConjuge(m); }; },
      limparConjuge: function () { limparConjuge(); },
      celulaOptionsForm: currentCelulaList().map(function (c) { return { v: c, label: celulaLabel(c) }; }),
      // Quem pode ser supervisor: quem tem função ministerial (menos a
      // própria pessoa, que não supervisiona a si mesma).
      supervisorOptions: allPessoas.filter(function (p) {
        return p.active !== false && p.id !== state.novoEditId && FUNCOES_MINISTERIAIS.indexOf(funcaoDeMembro(p)) >= 3;
      }).sort(function (a, b) { return a.nome.localeCompare(b.nome, 'pt'); })
        .map(function (p) { return { v: p.id, label: p.nome + ' (' + funcaoDeMembro(p) + ')' }; }),
      movRows: movRows, movStatus: state.movStatus, movFilters: mf, movCelulaOptions: movCelulaOptions,
      movLista: state.movLista,
      setMovLista: function (lista) { return function () { setState({ movLista: lista }); }; },
      limparMovFiltros: function () { setState({ movFilters: { celula: '', campo: '' } }); },
      perdidosRows: perdidosRows, totalPerdidos: totalPerdidos, sairamRows: sairamRows, inativosRows: inativosRows,
      onMFCelula: function (e) { setMF('celula', e.target.value); },
      onMFCampo: function (e) { setMF('campo', e.target.value); },
      trilhoKpis: trilhoKpis, trilhoStackedBars: trilhoStackedBars, trilhoCourses: trilhoCourses,
      trilhoFilters: tf,
      trilhoCelulaOptions: trilhoCelulaOptions,
      onTCelula: function (e) { setTF('celula', e.target.value); },
      onTCurso: function (e) { setTF('curso', e.target.value); },
      clearTFilters: function () { setState({ trilhoFilters: { celula: '', curso: '' } }); },
      downloadTrilhoPdf: function () { downloadTrilhoPdf(); },
      shareTrilhoWhatsapp: function () { shareTrilhoWhatsapp(); },
      trilhoRows: trilhoPop.map(function (p) {
        var done = trilhoCourses.filter(function (c) { return p[c.key] === 'Sim'; }).map(function (c) { return c.label; });
        return { nome: p.nome, celulaLabel: celulaLabel(p.celula), cursosLabel: done.length ? done.join(', ') : '—' };
      }).sort(function (a, b) { return a.nome.localeCompare(b.nome, 'pt'); }),
      q: state.q,
      filters: f,
      grupoAtivo: f.grupo,
      grupoLabel: (GRUPOS_KPI[f.grupo] || {}).label || '',
      rede: f.rede,
      // Com um recorte de rede ativo, o filtro de célula só oferece as
      // células dessa rede — nenhum filtro da tela escapa do recorte.
      celulaFiltroOptions: (f.rede ? currentCelulaList().filter(function (c) { return f.rede.celulas.indexOf(c) >= 0; }) : currentCelulaList())
        .map(function (c) { return { v: c, label: celulaLabel(c) }; }),
      limparRede: function () { setState(function (s2) { return { filters: Object.assign({}, s2.filters, { rede: null }) }; }); },
      totalFiltrado: total,
      onGrupo: function (g) { return function () { toggleGrupoKpi(g); }; },
      k: k, civilBars: civilBars, posBars: posBars, celulaBars: celulaBars, perfilBars: perfilBars, people: people, visitantes: visitantes, kids3a12: kids3a12,
      selected: !!s, sel: sel,
      sortNomeArrow: sort.key === 'nome' ? (sort.dir === 1 ? '↑' : '↓') : '',
      sortIdadeArrow: sort.key === 'idade' ? (sort.dir === 1 ? '↑' : '↓') : '',
      sortVisitantesNomeArrow: sortVis.key === 'nome' ? (sortVis.dir === 1 ? '↑' : '↓') : '',
      sortVisitantesNome: function () { setState(function (st) { return { sortVisitantes: { key: 'nome', dir: st.sortVisitantes.key === 'nome' ? -st.sortVisitantes.dir : 1 } }; }); },
      sortKidsNomeArrow: sortKids.key === 'nome' ? (sortKids.dir === 1 ? '↑' : '↓') : '',
      sortKidsNome: function () { setState(function (st) { return { sortKids: { key: 'nome', dir: st.sortKids.key === 'nome' ? -st.sortKids.dir : 1 } }; }); },
      onSearch: function (e) { setState({ q: e.target.value }); },
      onTipo: function (e) { setF('tipo', e.target.value); },
      onCelula: function (e) { setF('celula', e.target.value); },
      onPosicao: function (e) { setF('posicao', e.target.value); },
      onBatizado: function (e) { setF('batizado', e.target.value); },
      onEncontro: function (e) { setF('encontro', e.target.value); },
      clearFilters: function () { setState({ q: '', filters: filtrosZerados() }); },
      shareMembrosWhatsapp: function () { shareMembrosWhatsapp(); },
      shareAdultosWhatsapp: function () { shareListWhatsapp('Adultos — Nome e Nascimento', people, 'nome', 'nascLabel'); },
      shareVisitantesWhatsapp: function () { shareListWhatsapp('Visitantes — Nome e Nascimento', visitantes, 'nome', 'nascLabel'); },
      shareKidsWhatsapp: function () { shareListWhatsapp('Crianças — Nome e Nascimento', kids3a12, 'nome', 'nascLabel'); },
      sortNome: function () { setState(function (st) { return { sort: { key: 'nome', dir: st.sort.key === 'nome' ? -st.sort.dir : 1 } }; }); },
      sortIdade: function () { setState(function (st) { return { sort: { key: 'idade', dir: st.sort.key === 'idade' ? -st.sort.dir : 1 } }; }); },
      closeDetail: function () { setState({ selected: null }); },
      stop: function (e) { e.stopPropagation(); },
    };
  }

  // ---------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------
  var callbacks = {};
  var cbSeq = 0;
  function cb(fn, ev) {
    var id = 'c' + (cbSeq++);
    callbacks[id] = fn;
    return 'data-cb="' + id + '" data-ev="' + (ev || 'click') + '"';
  }

  function opt(value, label, selected) {
    return '<option value="' + escHtml(value) + '"' + (selected ? ' selected' : '') + '>' + escHtml(label) + '</option>';
  }

  var whatsappIcon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="#149C88" stroke="none"><path d="M12 2a10 10 0 0 0-8.6 15L2 22l5.2-1.4A10 10 0 1 0 12 2Zm0 1.8a8.2 8.2 0 0 1 6.9 12.6 8.2 8.2 0 0 1-13-9.8A8.1 8.1 0 0 1 12 3.8Zm-3.4 4a1 1 0 0 0-.8.4c-.3.4-1 1.2-1 2.7 0 1.6 1 3.1 1.2 3.3.1.2 2 3.2 5 4.4 2.4 1 2.9.8 3.4.8.6-.1 1.9-.8 2.1-1.5.3-.7.3-1.4.2-1.5-.1-.2-.3-.3-.6-.4l-2-1c-.3-.1-.5-.2-.7.1-.2.3-.8 1-1 1.2-.2.2-.3.2-.6.1-.3-.2-1.2-.5-2.4-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.6l.5-.6c.2-.2.2-.3.3-.5.1-.2 0-.4 0-.5-.1-.2-.7-1.8-1-2.4-.2-.6-.4-.5-.6-.5h-.4Z"/></svg>';

  var googleIcon = '<svg width="16" height="16" viewBox="0 0 48 48"><path fill="#4285F4" d="M45 24c0-1.6-.1-2.7-.4-3.9H24v7.1h12c-.2 1.8-1.5 4.6-4.4 6.4l6.7 5.2C42.2 35.2 45 30.1 45 24Z"/><path fill="#34A853" d="M24 46c5.9 0 10.9-2 14.5-5.3l-6.9-5.3c-1.8 1.3-4.3 2.2-7.6 2.2-5.8 0-10.7-3.8-12.5-9.1l-7.1 5.5C8.1 41.1 15.4 46 24 46Z"/><path fill="#FBBC05" d="M11.5 28.5c-.5-1.4-.8-2.9-.8-4.5s.3-3.1.7-4.5l-7.1-5.5C2.8 17 2 20.4 2 24s.8 7 2.3 10l7.2-5.5Z"/><path fill="#EA4335" d="M24 10.6c4.1 0 6.9 1.8 8.5 3.3l6.2-6C34.9 4.4 29.9 2 24 2 15.4 2 8.1 6.9 4.3 14l7.1 5.5c1.9-5.3 6.8-8.9 12.6-8.9Z"/></svg>';

  var NAV_ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5"></path><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"></path>',
    cadastro: '<circle cx="12" cy="8" r="4"></circle><path d="M4 20c0-4.2 3.6-7 8-7s8 2.8 8 7"></path>',
    freq: '<path d="M9 11.5 11 13.5 15.5 9"></path><rect x="3" y="4.5" width="18" height="16" rx="2.5"></rect><path d="M8 2.5v4"></path><path d="M16 2.5v4"></path>',
    trilho: '<path d="M5 3v18"></path><path d="M5 4h11l-2 4 2 4H5"></path>',
    rel: '<path d="M3 21h18"></path><path d="M6 17v-5"></path><path d="M11 17V7"></path><path d="M16 17v-8"></path><path d="M20 4l-4.5 4.5-3-2L7 11"></path>',
    mov: '<path d="M4 7h4l3 10h6"></path><path d="M4 17h4l3-10h6"></path><path d="m17 4 3 3-3 3"></path><path d="m17 14 3 3-3 3"></path>',
    novo: '<circle cx="12" cy="12" r="9"></circle><path d="M12 8v8"></path><path d="M8 12h8"></path>',
    ia: '<path d="M12 3.5 13.6 8 18 9.6 13.6 11.2 12 15.6 10.4 11.2 6 9.6 10.4 8 12 3.5Z"></path><path d="M18 15.5 18.8 18l2.2.8-2.2.8-.8 2.4-.8-2.4-2.2-.8 2.2-.8.8-2.5Z"></path><path d="M5.5 14 6 16l2 .7-2 .7-.5 2-.5-2-2-.7 2-.7.5-2Z"></path>',
    hierarquia: '<circle cx="12" cy="4.5" r="2"></circle><circle cx="5" cy="18" r="2"></circle><circle cx="19" cy="18" r="2"></circle><path d="M12 6.5v4"></path><path d="M12 10.5 6 16"></path><path d="M12 10.5 18 16"></path>',
    externo: '<path d="M15 3h6v6"></path><path d="M10 14 21 3"></path><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>',
    mural: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>',
    culto: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"></path><path d="M14 3v6h6"></path>',
    encontro: '<path d="M12 7c-1.7-1.6-4.3-2-7-1.5v12.5c2.7-.5 5.3-.1 7 1.5 1.7-1.6 4.3-2 7-1.5V5.5c-2.7-.5-5.3-.1-7 1.5Z"></path><path d="M12 7v12"></path>',
    celula: '<circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3.5 2"></path>',
  };

  function navIcon(key) {
    return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex:0 0 auto">' + NAV_ICONS[key] + '</svg>';
  }

  var lockIcon = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex:0 0 auto;opacity:.7"><rect x="5" y="11" width="14" height="9" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg>';
  var sendIcon = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"></path><path d="m13 6 6 6-6 6"></path></svg>';
  var chatIcon = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>';
  var collapseIcon = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"></path></svg>';
  var navChevronIcon = '<svg class="nav-chevron" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"></path></svg>';
  var pencilIcon = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"></path></svg>';

  // badge: número de pendências (ex: pedidos de acesso) — aparece como
  // alerta ao lado do item do menu.
  function sideNavItem(iconKey, label, active, onClick, locked, badge, badgeTitle) {
    var alerta = badge
      ? '<span class="nav-alerta" title="' + escHtml(badgeTitle || String(badge)) + '">' + (badge > 99 ? '99+' : badge) + '</span>'
      : '';
    return '<button ' + cb(onClick) + ' title="' + escHtml(locked ? 'Faça login para acessar' : label) + '"' +
      ' class="nav-item' + (active ? ' active' : '') + (locked ? ' locked' : '') + '">' +
      navIcon(iconKey) + '<span class="lbl">' + escHtml(label) + '</span>' + alerta + (locked ? lockIcon : '') + '</button>';
  }

  // Destinos do sistema, em grupos. A faixa de ícones (computador), a
  // barra de abas (celular) e o painel "Mais" leem todos daqui — um
  // destino novo entra uma vez só.
  function destinosMenu(vals) {
    // O contador da Administração soma o que só o administrador resolve:
    // pedidos de acesso e gente esperando célula (que nenhum líder vê).
    var solicitacoesN = vals.souFull ? (vals.solicitacoes || []).length : 0;
    var semCelulaN = vals.souFull ? (vals.semCelulaTotal || 0) : 0;
    var adminN = solicitacoesN + semCelulaN;
    var adminTitulo = [
      solicitacoesN ? solicitacoesN + ' pedido(s) de acesso' : '',
      semCelulaN ? semCelulaN + ' pessoa(s) sem célula' : '',
    ].filter(Boolean).join(' · ');
    return [
      { grupo: 'Visão', itens: [
        { icon: 'home', label: 'Início', curto: 'Início', active: vals.isHome, onClick: vals.goHome, show: true },
        { icon: 'rel', label: 'Relatórios', curto: 'Relatórios', active: vals.isRel, onClick: vals.goRel, show: true },
        { icon: 'ia', label: 'Oikos IA', curto: 'Oikos IA', active: vals.isIa, onClick: vals.goIa, show: vals.souFull },
      ] },
      { grupo: 'Pessoas', itens: [
        { icon: 'cadastro', label: 'Cadastro de Membros', curto: 'Cadastro', active: vals.isCadastro, onClick: vals.goCadastro, show: true },
        { icon: 'mov', label: 'Movimentações', curto: 'Movimen.', active: vals.isMov, onClick: vals.goMov, show: true },
      ] },
      { grupo: 'Encontros', itens: [
        { icon: 'freq', label: 'Frequência', curto: 'Frequência', active: vals.isFreq, onClick: vals.goFreq, show: true },
        { icon: 'celula', label: 'Dados da Célula', curto: 'Célula', active: vals.isMinhaCelula, onClick: vals.goMinhaCelula, show: vals.podeEditarDadosCelula },
        { icon: 'trilho', label: 'Trilho do Vencedor', curto: 'Trilho', active: vals.isTrilho, onClick: vals.goTrilho, show: true },
        { icon: 'externo', label: 'Trilho — Turmas e Presença', curto: 'Turmas', active: false, onClick: vals.abrirTrilhoApp, show: true },
      ] },
      { grupo: 'Apoio', itens: [
        { icon: 'culto', label: 'Palavras do Culto', curto: 'Palavras', active: vals.isEsbocos, onClick: vals.goEsbocos, show: true },
        { icon: 'encontro', label: 'Encontro com Deus', curto: 'Encontro', active: vals.isEncontro, onClick: vals.goEncontro, show: true },
        { icon: 'mural', label: 'Mural QG', curto: 'Mural', active: vals.isMural, onClick: vals.goMural, show: true,
          badge: vals.muralNaoLidas, badgeTitle: vals.muralNaoLidas === 1 ? '1 aviso não lido' : vals.muralNaoLidas + ' avisos não lidos' },
      ] },
      { grupo: 'Sistema', itens: [
        { icon: 'hierarquia', label: 'Administração', curto: 'Admin', active: vals.isHierarquia, onClick: vals.goHierarquia, show: vals.souFull,
          badge: adminN, badgeTitle: adminTitulo },
      ] },
    ];
  }

  function iniciaisDe(texto) {
    var partes = String(texto || '').trim().split(/[\s@.]+/).filter(Boolean);
    if (!partes.length) return 'EU';
    return (partes[0][0] + (partes[1] ? partes[1][0] : '')).toUpperCase();
  }

  // Faixa de ícones (computador): ícone com o nome embaixo, em grupos.
  function railHtml(vals) {
    var grupos = destinosMenu(vals).map(function (g) {
      var itens = g.itens.filter(function (it) { return it.show; });
      if (!itens.length) return '';
      return '<div class="rail-grupo">' + escHtml(g.grupo) + '</div>' +
        itens.map(function (it) {
          return '<button type="button" ' + cb(it.onClick) + ' class="rail-item' + (it.active ? ' active' : '') + '"' +
            ' title="' + escHtml(it.label) + '" aria-current="' + (it.active ? 'page' : 'false') + '">' +
            navIcon(it.icon) + '<span>' + escHtml(it.curto) + '</span>' +
            (it.badge ? '<em class="nav-alerta" style="position:absolute;top:4px;right:10px;font-style:normal" title="' + escHtml(it.badgeTitle || '') + '">' + (it.badge > 99 ? '99+' : it.badge) + '</em>' : '') +
            '</button>';
        }).join('');
    }).join('');
    return '<nav class="rail vidro-escuro" aria-label="Menu do sistema">' +
      '<div class="rail-logo" title="Sistema OIKOS">O</div>' + grupos +
      '<div class="rail-fim">' +
      '<button type="button" class="rail-eu" ' + cb(vals.abrirSheet) + ' title="' + escHtml(vals.userEmail) + ' — conta e ajustes">' + escHtml(iniciaisDe(vals.meuNome || vals.userEmail)) + '</button>' +
      '</div></nav>';
  }

  // Barra de contexto: busca, recorte atual, ação principal e avisos.
  function topbarHtml(vals) {
    var pendentes = vals.souFull ? (vals.solicitacoes || []).length : 0;
    // Quem está sem célula não aparece para nenhum líder — só para quem
    // tem acesso total. Se o sino não avisasse, ninguém ficaria sabendo
    // que tem gente esperando alocação na Administração.
    var semCelula = vals.souFull ? (vals.semCelulaTotal || 0) : 0;
    var avisos = [];
    if (pendentes) avisos.push(pendentes + ' pedido(s) de acesso');
    if (semCelula) avisos.push(semCelula + ' pessoa(s) sem célula');
    var tituloSino = avisos.length ? avisos.join(' · ') : 'Nenhum aviso da administração';
    return '<header class="topbar vidro">' +
      '<label class="topbar-busca" for="busca-geral">' +
      '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#8a99ab" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="m21 21-4-4"></path></svg>' +
      '<input id="busca-geral" type="text" placeholder="Buscar pessoa pelo nome…" value="' + escHtml(vals.q) + '" ' + cb(vals.buscarGeral, 'input') + '>' +
      '</label>' +
      '<div class="topbar-escopo"><b>Recorte</b><span>' + escHtml(vals.escopoAtual) + '</span></div>' +
      '<button type="button" class="topbar-acao" ' + cb(vals.goNovo) + ' title="Cadastrar uma pessoa nova">' +
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14"></path><path d="M5 12h14"></path></svg>' +
      '<span class="lbl">Novo cadastro</span></button>' +
      (vals.souFull
        ? '<button type="button" class="topbar-ico" ' + cb(vals.irParaAvisos(semCelula && !pendentes ? 'semcelula' : 'acessos')) + ' title="' + escHtml(tituloSino) + '" aria-label="Avisos da administração">' +
          '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9Z"></path><path d="M10.5 21a2 2 0 0 0 3 0"></path></svg>' +
          (avisos.length ? '<span class="nav-alerta-ponto"></span>' : '') + '</button>'
        : '') +
      '<button type="button" class="topbar-ico" ' + cb(vals.abrirSheet) + ' title="Conta, sincronização e ajustes" aria-label="Mais">' +
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="5" cy="12" r="1.7"></circle><circle cx="12" cy="12" r="1.7"></circle><circle cx="19" cy="12" r="1.7"></circle></svg>' +
      '</button>' +
      '</header>';
  }

  // Celular: quatro destinos fixos, o botão de lançar presença no meio e
  // "Mais" para o resto.
  function tabbarHtml(vals) {
    var pendentes = (vals.souFull ? (vals.solicitacoes || []).length : 0) + (vals.muralNaoLidas || 0);
    var aba = function (icon, label, active, onClick, badge) {
      return '<button type="button" class="tab' + (active ? ' active' : '') + '" ' + cb(onClick) + '>' +
        navIcon(icon) + '<span>' + escHtml(label) + '</span>' +
        (badge ? '<em class="sheet-badge" style="font-style:normal">' + (badge > 9 ? '9+' : badge) + '</em>' : '') + '</button>';
    };
    return '<nav class="tabbar vidro" aria-label="Menu">' +
      aba('home', 'Início', vals.isHome, vals.goHome) +
      aba('cadastro', 'Pessoas', vals.isCadastro, vals.goCadastro) +
      '<button type="button" class="tab-fab" ' + cb(vals.goFreq) + ' title="Lançar presença" aria-label="Lançar presença">' +
      '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4.5" width="18" height="16" rx="3"></rect><path d="m8.5 13 2.5 2.5 4.5-5"></path></svg></button>' +
      aba('rel', 'Relatórios', vals.isRel, vals.goRel) +
      aba('mural', 'Mais', false, vals.abrirSheet, pendentes) +
      '</nav>';
  }

  // Painel "Mais": o resto dos destinos, a conta e os ajustes.
  function sheetHtml(vals) {
    if (!vals.sheetOpen) return '';
    var principais = ['Início', 'Cadastro de Membros', 'Frequência', 'Relatórios'];
    var itens = [];
    destinosMenu(vals).forEach(function (g) {
      g.itens.forEach(function (it) { if (it.show) itens.push(it); });
    });
    var lista = itens.map(function (it) {
      var soNoCelular = principais.indexOf(it.label) >= 0 ? ' data-so-celular="1"' : '';
      return '<button type="button" class="sheet-item' + (it.active ? ' active' : '') + '"' + soNoCelular + ' ' + cb(function () { vals.fecharSheet(); it.onClick(); }) + '>' +
        navIcon(it.icon) + '<span>' + escHtml(it.label) + '</span>' +
        (it.badge ? '<span class="sheet-badge">' + it.badge + '</span>' : '') + '</button>';
    }).join('');

    var nome = vals.editandoSubtitulo
      ? '<form ' + cb(function (e) { if (e && e.preventDefault) e.preventDefault(); vals.salvarSubtitulo(document.getElementById('sheet-subtitulo').value); }, 'submit') + '>' +
        '<input id="sheet-subtitulo" value="' + escHtml(vals.subtitulo) + '" maxlength="60" style="width:100%;box-sizing:border-box;padding:9px 11px;border-radius:12px;border:1px solid rgba(20,36,58,.16);font-family:inherit;font-size:13px;font-weight:700">' +
        '</form>'
      : '<div style="display:flex;align-items:center;gap:6px"><span style="font-size:13px;font-weight:700;color:#44546a">' + escHtml(vals.subtitulo) + '</span>' +
        (vals.souFull ? '<button type="button" ' + cb(vals.iniciarEdicaoSubtitulo) + ' title="Editar o nome da igreja" style="border:none;background:none;cursor:pointer;color:#8a99ab;display:flex;padding:3px">' + pencilIcon + '</button>' : '') + '</div>';

    return '<div class="sheet-fundo" ' + cb(vals.fecharSheet) + '></div>' +
      '<aside class="sheet vidro" role="dialog" aria-label="Conta e menu">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px">' +
      '<h3>Menu e conta</h3>' +
      '<button type="button" ' + cb(vals.fecharSheet) + ' aria-label="Fechar" style="border:none;background:rgba(20,36,58,.07);width:32px;height:32px;border-radius:11px;cursor:pointer;font-size:15px;color:#44546a;line-height:1">✕</button>' +
      '</div>' +
      '<div class="sheet-bloco">' +
      '<div style="display:flex;align-items:center;gap:11px">' +
      '<div class="rail-eu" style="cursor:default">' + escHtml(iniciaisDe(vals.meuNome || vals.userEmail)) + '</div>' +
      '<div style="min-width:0"><div style="font-size:13.5px;font-weight:800;overflow-wrap:anywhere">' + escHtml(vals.meuNome || 'Você') + '</div>' +
      '<div style="font-size:11.5px;color:#7b8aa0;overflow-wrap:anywhere">' + escHtml(vals.userEmail) + '</div></div>' +
      '</div>' +
      '<button type="button" ' + cb(vals.logout) + ' style="align-self:flex-start;border:none;background:none;padding:0;color:#B0281E;font-family:inherit;font-size:12.5px;font-weight:800;cursor:pointer">Sair do sistema</button>' +
      '</div>' +
      '<div class="sheet-lista">' + lista + '</div>' +
      '<div class="sheet-bloco">' +
      '<button type="button" ' + cb(vals.onRefresh) + ' style="display:flex;align-items:center;gap:8px;border:none;background:none;padding:0;font-family:inherit;font-size:12.5px;font-weight:700;color:#44546a;cursor:pointer">' +
      '<span style="width:8px;height:8px;border-radius:50%;background:' + vals.sync.dot + '"></span>' + escHtml(vals.sync.text) + '</button>' +
      '<div style="font-size:12.5px;color:#7b8aa0;font-weight:600"><b style="color:#14243a;font-size:15px">' + vals.totalAll + '</b> pessoas cadastradas</div>' +
      nome +
      '</div>' +
      '</aside>';
  }

  // Mesmo cartão dos indicadores do Início (home-card / home-kpi).
  function kpiCard(label, value, sub, opts) {
    opts = opts || {};
    var cor = !opts.gradient && opts.valueColor ? ' style="color:' + opts.valueColor + '"' : '';
    return '<div class="home-card home-kpi ui-kpi' + (opts.gradient ? ' home-kpi-destaque' : '') + '">' +
      '<div class="ui-kpi-label">' + escHtml(label) + '</div>' +
      '<div class="home-kpi-value"' + cor + '>' + value + (opts.pct ? '<span class="ui-kpi-pct">%</span>' : '') + '</div>' +
      (sub ? '<div class="home-kpi-sub">' + escHtml(sub) + '</div>' : '') +
      '</div>';
  }

  function cadastroHtml(vals) {
    var html = '<div>';

    // Filter bar
    html += '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:18px 0 20px">' +
      '<div style="position:relative;flex:1;min-width:230px">' +
      '<svg style="position:absolute;left:12px;top:50%;transform:translateY(-50%)" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"></circle><path d="m21 21-4-4"></path></svg>' +
      '<input type="text" id="search-input" placeholder="Buscar por nome…" value="' + escHtml(vals.q) + '" ' + cb(vals.onSearch, 'input') + ' style="width:100%;padding:10px 12px 10px 36px;border:1px solid #d4deea;border-radius:9px;background:#fff;font-size:14px;color:#14243a;outline:none">' +
      '</div>' +
      '<select ' + cb(vals.onTipo, 'change') + ' style="padding:10px 12px;border:1px solid #d4deea;border-radius:9px;background:#fff;font-size:13px;color:#14243a;font-weight:500;cursor:pointer">' +
      tipoFilterOptions(vals.filters.tipo) +
      '</select>' +
      '<select ' + cb(vals.onCelula, 'change') + ' style="padding:10px 12px;border:1px solid #d4deea;border-radius:9px;background:#fff;font-size:13px;color:#14243a;font-weight:500;cursor:pointer">' +
      opt('', vals.rede ? 'Todas as células da rede' : 'Todas as células', vals.filters.celula === '') +
      vals.celulaFiltroOptions.map(function (o) { return opt(o.v, o.label, vals.filters.celula === o.v); }).join('') +
      '</select>' +
      '<select ' + cb(vals.onPosicao, 'change') + ' style="padding:10px 12px;border:1px solid #d4deea;border-radius:9px;background:#fff;font-size:13px;color:#14243a;font-weight:500;cursor:pointer">' +
      opt('', 'Todas as posições', vals.filters.posicao === '') +
      posicaoOptions().map(function (o) { return opt(o.v, o.label, vals.filters.posicao === o.v); }).join('') +
      '</select>' +
      '<select ' + cb(vals.onBatizado, 'change') + ' style="padding:10px 12px;border:1px solid #d4deea;border-radius:9px;background:#fff;font-size:13px;color:#14243a;font-weight:500;cursor:pointer">' +
      opt('', 'Batismo: todos', vals.filters.batizado === '') + opt('Sim', 'Batizado: Sim', vals.filters.batizado === 'Sim') + opt('Não', 'Batizado: Não', vals.filters.batizado === 'Não') +
      '</select>' +
      '<select ' + cb(vals.onEncontro, 'change') + ' style="padding:10px 12px;border:1px solid #d4deea;border-radius:9px;background:#fff;font-size:13px;color:#14243a;font-weight:500;cursor:pointer">' +
      opt('', 'Encontro: todos', vals.filters.encontro === '') + opt('Sim', 'Encontro: Sim', vals.filters.encontro === 'Sim') + opt('Não', 'Encontro: Não', vals.filters.encontro === 'Não') +
      '</select>' +
      '<button ' + cb(vals.clearFilters) + ' style="padding:10px 14px;border:1px solid #d4deea;border-radius:9px;background:#fff;font-size:13px;color:#6b7c93;font-weight:600;cursor:pointer">Limpar</button>' +
      '<button ' + cb(vals.shareMembrosWhatsapp) + ' style="display:flex;align-items:center;gap:6px;padding:10px 14px;border:1px solid #d4deea;border-radius:9px;background:#fff;font-size:13px;color:#1B2344;font-weight:600;cursor:pointer">' + whatsappIcon + ' Enviar via WhatsApp</button>' +
      '</div>';

    // KPI row
    if (vals.rede) {
      var nCel = vals.rede.celulas.length;
      html += '<div class="kpi-filtro-aviso" style="margin:0 0 16px">' +
        (nCel ? 'Dentro da <b>' + escHtml(vals.rede.label) + '</b> — ' + nCel + (nCel === 1 ? ' célula' : ' células')
          : 'Mostrando <b>' + escHtml(vals.rede.label) + '</b>') +
        '<button type="button" ' + cb(vals.limparRede) + '>Ver a igreja toda</button></div>';
    }
    var kpiOpts = function (g) { return { onClick: vals.onGrupo(g), ativo: vals.grupoAtivo === g }; };
    html += kpisHtml(vals.k.quadros, kpiOpts) +
      (vals.grupoAtivo
        ? '<div class="kpi-filtro-aviso">Mostrando só <b>' + escHtml(vals.grupoLabel) + '</b> — ' + vals.totalFiltrado + (vals.totalFiltrado === 1 ? ' pessoa' : ' pessoas') +
          '<button type="button" ' + cb(vals.onGrupo(vals.grupoAtivo)) + '>Ver todos</button></div>'
        : '');

    // Charts grid
    html += '<div class="grid-2a" style="margin-bottom:16px">' +
      '<div style="background:#fff;border:1px solid #e2e9f2;border-radius:14px;padding:20px 22px;box-shadow:0 1px 2px rgba(20,36,58,.04)">' +
      '<div style="font-family:\'Spectral\',serif;font-weight:600;font-size:16px;margin-bottom:4px">Jornada espiritual</div>' +
      '<div style="font-size:12.5px;color:#6b7c93;margin-bottom:20px">Batismo e Encontro com Deus na seleção atual</div>' +
      '<div class="home-rings">' +
      homeRing(vals.k.batPct, '#149C88', 'Batizados', '<b style="color:#6B3FA0">' + vals.k.faltamBat + '</b> ainda não batizados', { onClick: vals.k.onBatismo, ativo: vals.k.batAtivo }) +
      homeRing(vals.k.encPct, '#3B5FDD', 'Encontro', '<b style="color:#6B3FA0">' + vals.k.faltamEnc + '</b> ainda não fizeram', { onClick: vals.k.onEncontro, ativo: vals.k.encAtivo }) +
      '</div></div>' +

      '<div style="background:#fff;border:1px solid #e2e9f2;border-radius:14px;padding:20px 22px;box-shadow:0 1px 2px rgba(20,36,58,.04)">' +
      '<div style="font-family:\'Spectral\',serif;font-weight:600;font-size:16px;margin-bottom:4px">Estado civil</div>' +
      '<div style="font-size:12.5px;color:#6b7c93;margin-bottom:16px">Distribuição da seleção</div>' +
      '<div style="display:flex;flex-direction:column;gap:11px">' +
      vals.civilBars.map(function (b) {
        return '<div style="display:grid;grid-template-columns:96px 1fr 34px;align-items:center;gap:10px">' +
          '<div style="font-size:12.5px;color:#334">' + escHtml(b.label) + '</div>' +
          '<div style="height:16px;background:#eef2f7;border-radius:5px;overflow:hidden"><div style="height:100%;width:' + b.w + ';background:linear-gradient(90deg,#3B5FDD,#5B8FE0);border-radius:5px"></div></div>' +
          '<div style="font-size:12.5px;font-weight:600;color:#1B2344;text-align:right">' + b.n + '</div></div>';
      }).join('') +
      '</div></div></div>';

    // Posição + Células
    html += '<div class="grid-2b" style="margin-bottom:16px">' +
      '<div style="background:#fff;border:1px solid #e2e9f2;border-radius:14px;padding:20px 22px;box-shadow:0 1px 2px rgba(20,36,58,.04)">' +
      '<div style="font-family:\'Spectral\',serif;font-weight:600;font-size:16px;margin-bottom:4px">Composição por posição</div>' +
      '<div style="font-size:12.5px;color:#6b7c93;margin-bottom:16px">Clique para filtrar</div>' +
      '<div style="display:flex;flex-direction:column;gap:10px">' +
      vals.posBars.map(function (b) {
        return '<div ' + cb(b.onClick) + ' style="display:grid;grid-template-columns:132px 1fr 30px;align-items:center;gap:10px;cursor:pointer;padding:3px 4px;border-radius:7px;background:' + b.bg + '">' +
          '<div style="font-size:12.5px;color:#334;font-weight:' + b.weight + '">' + escHtml(b.label) + '</div>' +
          '<div style="height:16px;background:#eef2f7;border-radius:5px;overflow:hidden"><div style="height:100%;width:' + b.w + ';background:' + b.color + ';border-radius:5px"></div></div>' +
          '<div style="font-size:12.5px;font-weight:600;color:#1B2344;text-align:right">' + b.n + '</div></div>';
      }).join('') +
      '</div></div>' +

      '<div style="background:#fff;border:1px solid #e2e9f2;border-radius:14px;padding:20px 22px;box-shadow:0 1px 2px rgba(20,36,58,.04)">' +
      '<div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:4px">' +
      '<div style="font-family:\'Spectral\',serif;font-weight:600;font-size:16px">Comparativo de células</div>' +
      '<div style="font-size:11px;color:#6b7c93;display:flex;gap:12px"><span><b style="color:#149C88">■</b> batizados</span><span><b style="color:#c9d4e2">■</b> a batizar</span></div>' +
      '</div>' +
      '<div style="font-size:12.5px;color:#6b7c93;margin-bottom:16px">Tamanho e % de batizados · clique para filtrar</div>' +
      '<div style="display:flex;flex-direction:column;gap:13px">' +
      vals.celulaBars.map(function (c) {
        return '<div ' + cb(c.onClick) + ' style="cursor:pointer;padding:4px 5px;border-radius:8px;background:' + c.bg + '">' +
          '<div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:5px">' +
          '<div style="font-size:13px;color:#14243a;font-weight:' + c.weight + '">' + escHtml(c.label) + '</div>' +
          '<div style="font-size:12px;color:#6b7c93"><b style="color:#1B2344">' + c.n + '</b> pessoas · ' + c.batPct + '% batiz.</div>' +
          '</div>' +
          '<div style="height:20px;background:#eef2f7;border-radius:6px;overflow:hidden;display:flex;width:' + c.totalW + '">' +
          '<div style="height:100%;width:' + c.batW + ';background:linear-gradient(90deg,#0E7A68,#149C88)"></div>' +
          '<div style="height:100%;flex:1;background:#c9d4e2"></div>' +
          '</div></div>';
      }).join('') +
      '</div></div></div>';

    // Membros · FAs · Visitantes por célula
    html += '<div style="background:#fff;border:1px solid #e2e9f2;border-radius:14px;padding:20px 22px;box-shadow:0 1px 2px rgba(20,36,58,.04);margin-bottom:16px">' +
      '<div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:4px">' +
      '<div style="font-family:\'Spectral\',serif;font-weight:600;font-size:16px">Membros · Frequentadores · Visitantes por célula</div>' +
      '<div style="font-size:11px;color:#6b7c93;display:flex;gap:14px"><span><b style="color:#1B2344">■</b> Membros</span><span><b style="color:#149C88">■</b> Freq. Assíduos</span><span><b style="color:#8A63C9">■</b> Visitantes</span></div>' +
      '</div>' +
      '<div style="font-size:12.5px;color:#6b7c93;margin-bottom:16px">Composição de cada célula por perfil · clique num segmento para filtrar</div>' +
      '<div style="display:flex;flex-direction:column;gap:13px">' +
      vals.perfilBars.map(function (c) {
        return '<div style="padding:2px 5px">' +
          '<div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:5px">' +
          '<div style="font-size:13px;color:#14243a;font-weight:600">' + escHtml(c.label) + '</div>' +
          '<div style="font-size:12px;color:#6b7c93">' + escHtml(c.summary) + '</div></div>' +
          '<div style="height:20px;background:#eef2f7;border-radius:6px;overflow:hidden;display:flex;width:' + c.totalW + '">' +
          c.segs.map(function (s) {
            return '<div ' + cb(s.onClick) + ' title="' + escHtml(s.title) + '" style="height:100%;width:' + s.w + ';background:' + s.color + ';cursor:pointer"></div>';
          }).join('') +
          '</div></div>';
      }).join('') +
      '</div></div>';

    // People table
    html += '<div style="background:#fff;border:1px solid #e2e9f2;border-radius:14px;box-shadow:0 1px 2px rgba(20,36,58,.04);overflow:hidden">' +
      '<div style="display:flex;align-items:baseline;justify-content:space-between;padding:18px 22px 14px">' +
      '<div style="font-family:\'Spectral\',serif;font-weight:600;font-size:16px">Adultos <span style="color:#6b7c93;font-weight:500;font-family:\'Libre Franklin\'">· ' + vals.people.length + ' na seleção</span></div>' +
      '<button ' + cb(vals.shareAdultosWhatsapp) + ' style="display:flex;align-items:center;gap:6px;padding:8px 14px;border:1px solid #d4deea;border-radius:9px;background:#fff;font-size:12.5px;color:#1B2344;font-weight:600;cursor:pointer">' + whatsappIcon + ' WhatsApp</button>' +
      '<div style="font-size:12px;color:#6b7c93">Clique numa linha para ver a ficha</div></div>' +
      '<div class="table-scroll" style="max-height:440px;overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:13px"><thead>' +
      '<tr style="position:sticky;top:0;background:#f5f8fc;z-index:1">' +
      '<th style="text-align:right;padding:10px 12px;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;border-bottom:1px solid #e2e9f2">Nº</th>' +
      '<th ' + cb(vals.sortNome) + ' style="text-align:left;padding:10px 22px;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;cursor:pointer;border-bottom:1px solid #e2e9f2">Nome ' + vals.sortNomeArrow + '</th>' +
      '<th style="text-align:left;padding:10px 12px;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;border-bottom:1px solid #e2e9f2">Célula</th>' +
      '<th style="text-align:left;padding:10px 12px;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;border-bottom:1px solid #e2e9f2">Posição</th>' +
      '<th style="text-align:center;padding:10px 12px;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;border-bottom:1px solid #e2e9f2">Batismo</th>' +
      '<th style="text-align:center;padding:10px 12px;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;border-bottom:1px solid #e2e9f2">Encontro</th>' +
      '<th style="text-align:center;padding:10px 12px;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;border-bottom:1px solid #e2e9f2">Nascimento</th>' +
      '<th ' + cb(vals.sortIdade) + ' style="text-align:right;padding:10px 22px;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;cursor:pointer;border-bottom:1px solid #e2e9f2">Idade ' + vals.sortIdadeArrow + '</th>' +
      '</tr></thead><tbody>' +
      vals.people.map(function (p) { return personRow(p); }).join('') +
      '</tbody></table></div></div>';

    // Visitantes table
    html += '<div style="background:#fff;border:1px solid #e2e9f2;border-radius:14px;box-shadow:0 1px 2px rgba(20,36,58,.04);overflow:hidden;margin-top:16px">' +
      '<div style="display:flex;align-items:baseline;justify-content:space-between;padding:18px 22px 14px">' +
      '<div style="font-family:\'Spectral\',serif;font-weight:600;font-size:16px">Visitantes <span style="color:#6b7c93;font-weight:500;font-family:\'Libre Franklin\'">· ' + vals.visitantes.length + ' na seleção</span></div>' +
      '<button ' + cb(vals.shareVisitantesWhatsapp) + ' style="display:flex;align-items:center;gap:6px;padding:8px 14px;border:1px solid #d4deea;border-radius:9px;background:#fff;font-size:12.5px;color:#1B2344;font-weight:600;cursor:pointer">' + whatsappIcon + ' WhatsApp</button>' +
      '<div style="font-size:12px;color:#6b7c93">Clique numa linha para ver a ficha</div></div>' +
      '<div class="table-scroll" style="max-height:340px;overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:13px"><thead>' +
      '<tr style="position:sticky;top:0;background:#f5f8fc;z-index:1">' +
      '<th style="text-align:right;padding:10px 12px;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;border-bottom:1px solid #e2e9f2">Nº</th>' +
      '<th ' + cb(vals.sortVisitantesNome) + ' style="text-align:left;padding:10px 22px;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;cursor:pointer;border-bottom:1px solid #e2e9f2">Nome ' + vals.sortVisitantesNomeArrow + '</th>' +
      '<th style="text-align:left;padding:10px 12px;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;border-bottom:1px solid #e2e9f2">Célula</th>' +
      '<th style="text-align:left;padding:10px 12px;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;border-bottom:1px solid #e2e9f2">Posição</th>' +
      '<th style="text-align:center;padding:10px 12px;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;border-bottom:1px solid #e2e9f2">Batismo</th>' +
      '<th style="text-align:center;padding:10px 12px;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;border-bottom:1px solid #e2e9f2">Encontro</th>' +
      '<th style="text-align:center;padding:10px 12px;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;border-bottom:1px solid #e2e9f2">Nascimento</th>' +
      '<th style="text-align:right;padding:10px 22px;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;border-bottom:1px solid #e2e9f2">Idade</th>' +
      '</tr></thead><tbody>' +
      vals.visitantes.map(function (p) { return personRow(p); }).join('') +
      '</tbody></table></div></div>';

    // Crianças 3-12
    html += '<div style="background:#fff;border:1px solid #e2e9f2;border-radius:14px;box-shadow:0 1px 2px rgba(20,36,58,.04);overflow:hidden;margin-top:16px">' +
      '<div style="padding:18px 22px 14px"><div style="display:flex;align-items:baseline">' +
      '<div style="font-family:\'Spectral\',serif;font-weight:600;font-size:16px">Crianças e pré-adolescentes <span style="color:#6b7c93;font-weight:500;font-family:\'Libre Franklin\'">· 3 a 12 anos · ' + vals.kids3a12.length + ' pessoas</span></div>' +
      '<button ' + cb(vals.shareKidsWhatsapp) + ' style="display:flex;align-items:center;gap:6px;padding:8px 14px;border:1px solid #d4deea;border-radius:9px;background:#fff;font-size:12.5px;color:#1B2344;font-weight:600;cursor:pointer;margin-left:auto">' + whatsappIcon + ' WhatsApp</button>' +
      '<div style="font-size:12px;color:#6b7c93;margin-left:16px">Clique numa linha para ver a ficha</div>' +
      '</div></div>' +
      '<div class="table-scroll" style="max-height:340px;overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:13px"><thead>' +
      '<tr style="position:sticky;top:0;background:#f5f8fc;z-index:1">' +
      '<th style="text-align:right;padding:10px 12px;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;border-bottom:1px solid #e2e9f2">Nº</th>' +
      '<th ' + cb(vals.sortKidsNome) + ' style="text-align:left;padding:10px 22px;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;cursor:pointer;border-bottom:1px solid #e2e9f2">Nome ' + vals.sortKidsNomeArrow + '</th>' +
      '<th style="text-align:left;padding:10px 12px;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;border-bottom:1px solid #e2e9f2">Célula</th>' +
      '<th style="text-align:center;padding:10px 12px;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;border-bottom:1px solid #e2e9f2">Batismo</th>' +
      '<th style="text-align:center;padding:10px 12px;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;border-bottom:1px solid #e2e9f2">Encontro</th>' +
      '<th style="text-align:center;padding:10px 12px;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;border-bottom:1px solid #e2e9f2">Nascimento</th>' +
      '<th style="text-align:right;padding:10px 22px;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;border-bottom:1px solid #e2e9f2">Idade</th>' +
      '</tr></thead><tbody>' +
      vals.kids3a12.map(function (k) {
        return '<tr ' + cb(k.onSelect) + ' data-hover style="cursor:pointer;border-bottom:1px solid #f0f4f9">' +
          '<td style="padding:11px 12px;text-align:right;color:#8a99ab;font-variant-numeric:tabular-nums">' + escHtml(k.numeroLabel) + '</td>' +
          '<td style="padding:11px 22px;font-weight:600;color:#14243a">' + escHtml(k.nome) + '</td>' +
          '<td style="padding:11px 12px;color:#4a5b70">' + escHtml(k.celulaLabel) + '</td>' +
          '<td style="padding:11px 12px;text-align:center"><span style="display:inline-block;padding:2px 10px;border-radius:20px;font-size:11.5px;font-weight:600;background:' + k.batBg + ';color:' + k.batFg + '">' + escHtml(k.batizado) + '</span></td>' +
          '<td style="padding:11px 12px;text-align:center"><span style="display:inline-block;padding:2px 10px;border-radius:20px;font-size:11.5px;font-weight:600;background:' + k.encBg + ';color:' + k.encFg + '">' + escHtml(k.encontro) + '</span></td>' +
          '<td style="padding:11px 12px;text-align:center;color:#4a5b70;font-variant-numeric:tabular-nums">' + escHtml(k.nascLabel) + '</td>' +
          '<td style="padding:11px 22px;text-align:right;color:#4a5b70;font-variant-numeric:tabular-nums">' + k.idade + '</td></tr>';
      }).join('') +
      '</tbody></table></div></div>';

    if (vals.selected) html += detailDrawerHtml(vals);

    html += '</div>';
    return html;
  }

  // ---------------------------------------------------------------------
  // Início — resumo da rede de quem está logado. Pastor/Admin veem tudo e
  // podem recortar por Obreiro e Discipulador; os demais veem só as
  // células sob a responsabilidade deles. Quem garante o limite de
  // verdade é a RLS (pode_ver_celula); aqui só decide o recorte e os
  // títulos da tela.
  // ---------------------------------------------------------------------
  function setHomeFiltro(key, val) {
    setState(function (s) {
      var f = Object.assign({}, s.homeFilters);
      f[key] = val;
      // Outro obreiro pode não ter o discipulador que estava escolhido.
      if (key === 'obreiro') f.discipulador = '';
      return { homeFilters: f };
    });
  }

  // `rede` ({ label, celulas }) é o recorte do Início: quando o Pastor
  // está filtrando por um discipulador, o Cadastro abre dentro da mesma
  // rede. Só com "Todos" no Início é que o Cadastro abre com todo mundo.
  function filtrosZerados(extra) {
    return Object.assign({ tipo: '', celula: '', posicao: '', batizado: '', encontro: '', grupo: '', rede: null }, extra || {});
  }

  function redeValida(rede) {
    return rede && ((rede.celulas && rede.celulas.length) || (rede.pessoaIds && rede.pessoaIds.length)) ? rede : null;
  }

  function abrirCadastroDaCelula(celula, rede) {
    setState({
      tab: 'cadastro', q: '', selected: null, sidebarOpen: false,
      filters: filtrosZerados({ celula: celula || '', rede: celula ? null : redeValida(rede) }),
    });
  }

  function abrirCadastroDoGrupo(grupo, rede) {
    setState({
      tab: 'cadastro', q: '', selected: null, sidebarOpen: false,
      filters: filtrosZerados({ grupo: grupo, rede: redeValida(rede) }),
    });
  }

  // Abre o Cadastro de Membros com um filtro qualquer já aplicado (ex:
  // { encontro: 'Não' }, vindo do anel "Jornada espiritual" do Início).
  function abrirCadastroComFiltro(extra, rede) {
    setState({
      tab: 'cadastro', q: '', selected: null, sidebarOpen: false,
      filters: filtrosZerados(Object.assign({ rede: redeValida(rede) }, extra)),
    });
  }

  function homeVals(vals) {
    var todos = data();
    var ativos = todos.filter(function (p) { return p.active !== false; });
    var hier = state.celulaHierarquia || [];
    var hf = state.homeFilters;
    // A própria linha em `members` pode não vir (RLS), então meu_perfil()
    // é a fonte da posição/célula; `members` só completa se estiver lá.
    var mp = state.meuPerfil;
    var meuRow = (state.profile && memberById(state.profile.member_id)) || null;
    var meu = mp
      // A saudação usa o nome como a pessoa escreveu ("Boa tarde, André"),
      // não em maiúsculas como nas listas.
      ? { id: mp.member_id, posicao: mp.posicao, celula: mp.celula, nome: (meuRow && (meuRow.nomeOriginal || meuRow.nome)) || state.meuNome }
      : meuRow;
    var primeiroNome = function (nome) { return String(nome || '').trim().split(/\s+/)[0] || ''; };
    var nomeDe = function (id) { var m = memberById(id); return m ? m.nome : ''; };
    var pct = function (n, d) { return d ? Math.round(n / d * 100) : 0; };
    // Casal divide a mesma rede (add_rede_conjuge.sql): filtrar pela Simone
    // mostra as células em que o André é o discipulador, e vice-versa.
    var mesmoCasal = function (idNaCelula, idFiltro) {
      if (!idNaCelula || !idFiltro) return false;
      if (idNaCelula === idFiltro) return true;
      var m = memberById(idFiltro);
      return !!(m && m.conjuge_id === idNaCelula);
    };
    var nomeCasal = function (id) {
      var m = memberById(id);
      if (!m) return '';
      var c = m.conjuge_id && memberById(m.conjuge_id);
      return c ? primeiroNome(m.nome) + ' & ' + primeiroNome(c.nome) : m.nome;
    };

    // Recorte: null = toda a rede; lista = só essas células.
    var celulas = null;
    // Discipulador/obreiro escolhido no filtro não têm célula própria —
    // sem isso, o Cadastro de Membros abriria sem mostrar quem foi
    // selecionado lá em cima.
    var pessoaIdsRecorte = null;
    var escopoTitulo = 'Toda a rede', escopoSub = 'Visão geral de todas as células';
    if (vals.souFull) {
      if (hf.obreiro || hf.discipulador) {
        celulas = hier.filter(function (h) {
          if (hf.obreiro && !mesmoCasal(h.obreiro_id, hf.obreiro)) return false;
          if (hf.discipulador && !mesmoCasal(h.discipulador_id, hf.discipulador)) return false;
          return true;
        }).map(function (h) { return h.celula; });
        escopoTitulo = 'Rede de ' + nomeCasal(hf.discipulador || hf.obreiro);
        escopoSub = hf.discipulador && hf.obreiro ? 'Discipulador sob ' + nomeDe(hf.obreiro) : (hf.discipulador ? 'Células discipuladas' : 'Células sob esse obreiro');
        pessoaIdsRecorte = [hf.discipulador, hf.obreiro].filter(Boolean).reduce(function (ids, id) {
          var m = memberById(id);
          ids.push(id);
          if (m && m.conjuge_id) ids.push(m.conjuge_id);
          return ids;
        }, []);
      }
    } else if (meu) {
      // Mesma regra do pode_ver_celula(): a célula é da minha rede se eu
      // OU meu cônjuge formos o discipulador ou obreiro dela; fora isso,
      // vale a própria célula.
      var casal = [meu.id, state.meuConjugeId].filter(Boolean);
      var doCasal = function (id) { return !!id && casal.indexOf(id) >= 0; };
      var daRede = hier.filter(function (h) { return doCasal(h.discipulador_id) || doCasal(h.obreiro_id); });
      if (daRede.length) {
        celulas = daRede.map(function (h) { return h.celula; });
        if (meu.celula && celulas.indexOf(meu.celula) < 0) celulas.push(meu.celula);
        pessoaIdsRecorte = casal.slice();
        var viaConjuge = daRede.some(function (h) { return !(h.discipulador_id === meu.id || h.obreiro_id === meu.id); });
        var discipula = daRede.some(function (h) { return doCasal(h.discipulador_id); });
        escopoTitulo = 'Sua rede';
        escopoSub = viaConjuge ? 'Rede de discipulado do casal' : (discipula ? 'Células que você discipula' : 'Células sob sua supervisão');
      } else if (state.minhasCelulas && state.minhasCelulas.length > 1) {
        // Rede que só chega pelo "Supervisor" do discipulador.
        celulas = state.minhasCelulas.slice();
        pessoaIdsRecorte = casal.slice();
        escopoTitulo = 'Sua rede'; escopoSub = 'Células sob sua supervisão';
      } else if (['Discipulador', 'Obreiro', 'Pastor de Rede'].indexOf(meu.posicao) >= 0) {
        celulas = [];
        pessoaIdsRecorte = casal.slice();
        escopoTitulo = 'Sua rede'; escopoSub = 'Nenhuma célula vinculada';
      } else if (meu.celula) {
        celulas = [meu.celula];
        escopoTitulo = 'Sua célula'; escopoSub = celulaLabel(meu.celula);
      }
    }

    var ordemCelulas = currentCelulaList();
    var listaCelulas = celulas
      ? ordemCelulas.filter(function (c) { return celulas.indexOf(c) >= 0; }).concat(celulas.filter(function (c) { return ordemCelulas.indexOf(c) < 0; }))
      : ordemCelulas;
    // O discipulador/obreiro do recorte costuma não ter célula própria, mas
    // faz parte da rede que ele carrega — entra pelo id, como no Cadastro
    // (ver computeVals), senão os dois quadros mostram totais diferentes.
    var idsRecorte = pessoaIdsRecorte || [];
    var pessoas = celulas
      ? ativos.filter(function (p) { return celulas.indexOf(p.celula) >= 0 || idsRecorte.indexOf(p.id) >= 0; })
      : ativos;
    var total = pessoas.length;
    var conta = function (fn) { return pessoas.filter(fn).length; };

    var pessoasRede = pessoas.filter(function (p) { return POSICOES_REDE.indexOf(p.posicao) >= 0; });
    var membrosRede = pessoasRede.length;
    var batN = conta(function (p) { return p.batizado === 'Sim'; });
    var encN = conta(function (p) { return p.encontro === 'Sim'; });
    var lideres = conta(function (p) { return p.posicao === 'Líder'; });

    var posCounts = {};
    pessoas.forEach(function (p) { posCounts[p.posicao] = (posCounts[p.posicao] || 0) + 1; });
    var posicoes = posicaoOrder.concat(Object.keys(posCounts).filter(function (p) { return posicaoOrder.indexOf(p) < 0; }))
      .filter(function (p) { return posCounts[p]; })
      .map(function (p) { return { label: p, n: posCounts[p], pct: pct(posCounts[p], total), color: posicaoColor[p] || '#94a3b8' }; });

    var civilCounts = {};
    pessoas.forEach(function (p) { civilCounts[p.civil] = (civilCounts[p.civil] || 0) + 1; });
    var civilMax = Math.max(1, CIVIL_ORDER.reduce(function (m, c) { return Math.max(m, civilCounts[c] || 0); }, 0));
    var civil = CIVIL_ORDER.filter(function (c) { return civilCounts[c]; }).map(function (c) {
      return { label: CIVIL_LABELS[c], n: civilCounts[c], w: Math.round(civilCounts[c] / civilMax * 100) + '%' };
    });

    var hierDe = function (c) { return hier.filter(function (h) { return h.celula === c; })[0] || {}; };
    var cells = listaCelulas.map(function (c) {
      var ps = ativos.filter(function (p) { return p.celula === c; });
      var n = ps.length;
      var qtd = function (pos) { return ps.filter(function (p) { return p.posicao === pos; }).length; };
      var m = qtd('Membro'), f = qtd('Frequentador Assíduo'), v = qtd('Visitante');
      var lid = n - m - f - v;
      var nomesLideres = ps.filter(function (p) { return p.posicao === 'Líder'; }).map(function (p) { return primeiroNome(p.nome); });
      return {
        label: celulaLabel(c), n: n,
        lideres: nomesLideres.length ? nomesLideres.join(' & ') : '',
        discipulador: (function (n) { return n.indexOf(' & ') >= 0 ? n : primeiroNome(n); })(nomeCasal(hierDe(c).discipulador_id)),
        batPct: pct(ps.filter(function (p) { return p.batizado === 'Sim'; }).length, n),
        segs: [
          { n: m, color: '#1B2344', label: 'membros' },
          { n: lid, color: '#5B8FE0', label: 'liderança' },
          { n: f, color: '#149C88', label: 'FA' },
          { n: v, color: '#8A63C9', label: 'visit.' },
        ].filter(function (s) { return s.n; }).map(function (s) { return Object.assign(s, { w: pct(s.n, n) + '%' }); }),
        onClick: function () { abrirCadastroDaCelula(c); },
      };
    });

    // Pastor/Admin: quanto cada discipulador carrega (clique filtra por ele).
    var porDiscipulador = [];
    if (vals.souFull && !hf.discipulador) {
      var grupos = {};
      hier.forEach(function (h) {
        if (hf.obreiro && !mesmoCasal(h.obreiro_id, hf.obreiro)) return;
        var k = h.discipulador_id || '';
        (grupos[k] || (grupos[k] = [])).push(h.celula);
      });
      porDiscipulador = Object.keys(grupos).map(function (id) {
        var cs = grupos[id];
        var ps = ativos.filter(function (p) { return cs.indexOf(p.celula) >= 0; });
        var nome = id ? nomeDe(id) : '';
        return {
          id: id, nome: (id && nomeCasal(id)) || 'Sem discipulador definido', semDiscipulador: !id,
          initials: nome ? nome.split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase() : '?',
          celulas: cs.length, pessoas: ps.length,
          batPct: pct(ps.filter(function (p) { return p.batizado === 'Sim'; }).length, ps.length),
          onClick: id ? function () { setHomeFiltro('discipulador', id); } : null,
        };
      }).sort(function (a, b) { return (a.semDiscipulador - b.semDiscipulador) || (b.pessoas - a.pessoas); });
    }

    var hoje = new Date();
    var mesAtual = hoje.getMonth() + 1;
    var aniversariantes = pessoas.filter(function (p) { return p.nasc && Number(p.nasc.slice(5, 7)) === mesAtual; })
      .map(function (p) {
        var dia = Number(p.nasc.slice(8, 10));
        return {
          dia: dia, mes: MES_ABREV[mesAtual - 1], nome: p.nome, celulaLabel: celulaOuPosicao(p),
          idade: hoje.getFullYear() - Number(p.nasc.slice(0, 4)),
          hoje: dia === hoje.getDate(), passou: dia < hoje.getDate(),
        };
      })
      .sort(function (a, b) { return a.dia - b.dia; });

    // Um filtro respeita o outro: escolhido o obreiro, a lista de
    // discipuladores mostra só os da rede dele; escolhido o discipulador,
    // a lista de obreiros mostra só quem responde pelas células dele.
    var discipuladorOptions = hf.obreiro
      ? vals.discipuladores.filter(function (d) { return hier.some(function (h) { return mesmoCasal(h.obreiro_id, hf.obreiro) && mesmoCasal(h.discipulador_id, d.v); }); })
      : vals.discipuladores;
    var obreiroOptions = hf.discipulador
      ? vals.obreiros.filter(function (o) { return hier.some(function (h) { return mesmoCasal(h.discipulador_id, hf.discipulador) && mesmoCasal(h.obreiro_id, o.v); }); })
      : vals.obreiros;
    // Recorte atual, para as telas abertas a partir daqui continuarem nele.
    var recorte = celulas ? { label: escopoTitulo, celulas: celulas.slice(), pessoaIds: pessoaIdsRecorte } : null;

    var dataLabel = hoje.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    return {
      saudacao: (hoje.getHours() < 12 ? 'Bom dia' : (hoje.getHours() < 18 ? 'Boa tarde' : 'Boa noite')) + (meu ? ', ' + primeiroNome(meu.nome) : ''),
      dataLabel: dataLabel.charAt(0).toUpperCase() + dataLabel.slice(1),
      papel: state.profile && state.profile.is_admin ? 'Administrador' : (meu ? meu.posicao : ''),
      escopoTitulo: escopoTitulo, escopoSub: escopoSub,
      souFull: vals.souFull, filtros: hf, filtrando: !!(hf.obreiro || hf.discipulador),
      obreiroOptions: obreiroOptions, discipuladorOptions: discipuladorOptions,
      onObreiro: function (e) { setHomeFiltro('obreiro', e.target.value); },
      onDiscipulador: function (e) { setHomeFiltro('discipulador', e.target.value); },
      limparFiltros: function () { setState({ homeFilters: { obreiro: '', discipulador: '' } }); },
      abrirGrupo: function (g) { return function () { abrirCadastroDoGrupo(g, recorte); }; },
      abrirPorBatismo: function () { abrirCadastroComFiltro({ batizado: 'Não' }, recorte); },
      abrirPorEncontro: function () { abrirCadastroComFiltro({ encontro: 'Não' }, recorte); },
      carregando: !todos.length && state.membersStatus !== 'ok' && state.membersStatus !== 'error',
      semRede: !!celulas && !celulas.length,
      total: total, nCelulas: listaCelulas.length, lideres: lideres,
      kpis: kpisDe(pessoas),
      batPct: pct(batN, total), faltamBat: total - batN,
      encPct: pct(encN, total), faltamEnc: total - encN,
      posicoes: posicoes, civil: civil, cells: cells,
      porDiscipulador: porDiscipulador, aniversariantes: aniversariantes, mesLabel: MESES_PT[mesAtual - 1].toLowerCase(),
      verCadastro: function () { abrirCadastroDaCelula('', recorte); },
    };
  }

  var HOME_ICONS = {
    rede: '<path d="M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20"></path><circle cx="10" cy="8" r="3.5"></circle><path d="M20 20v-1.5a3.5 3.5 0 0 0-2.5-3.35"></path><path d="M15.5 4.6a3.5 3.5 0 0 1 0 6.8"></path>',
    fa: '<path d="M12 20s-7-4.35-7-10a4 4 0 0 1 7-2.65A4 4 0 0 1 19 10c0 5.65-7 10-7 10Z"></path>',
    visit: '<circle cx="10" cy="8" r="3.5"></circle><path d="M3.5 20v-1.5A3.5 3.5 0 0 1 7 15h6"></path><path d="M18 14v6"></path><path d="M15 17h6"></path>',
    adultos: '<circle cx="12" cy="7.5" r="3.8"></circle><path d="M5 20.5v-1a7 7 0 0 1 14 0v1"></path>',
    trocas: '<path d="M4 8h12"></path><path d="m13 5 3 3-3 3"></path><path d="M20 16H8"></path><path d="m11 13-3 3 3 3"></path>',
    transferidos: '<path d="M3 12h12"></path><path d="m11 7 5 5-5 5"></path><path d="M20 5v14"></path>',
    perdidos: '<circle cx="12" cy="12" r="8.5"></circle><path d="m9.2 14.8 5.6-5.6"></path><path d="m9.2 9.2 5.6 5.6"></path>',
    inativos: '<circle cx="12" cy="12" r="8.5"></circle><path d="M12 7.5V12l3 2"></path>',
    jovens: '<path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2Z"></path>',
    kids: '<circle cx="12" cy="12" r="8.5"></circle><path d="M8.5 14a4 4 0 0 0 7 0"></path><path d="M9 9.5h.01"></path><path d="M15 9.5h.01"></path>',
    batismo: '<path d="M12 3s6 6.4 6 11a6 6 0 0 1-12 0c0-4.6 6-11 6-11Z"></path><path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5"></path>',
  };

  function homeIcon(key, color, bg) {
    return '<div class="home-kpi-icon" style="background:' + bg + ';color:' + color + '"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + HOME_ICONS[key] + '</svg></div>';
  }

  // Cor do ícone de cada quadro (fundo do cartão é branco em todos).
  var KPI_CORES = {
    rede: ['#1B2344', '#e9ecf5'],
    adultos: ['#2E4FC7', '#e6ecfb'],
    fa: ['#0E7A68', '#e0f4ef'],
    visit: ['#6B3FA0', '#efe8f8'],
    jovens: ['#C2410C', '#fdebdd'],
    kids: ['#3B6FD4', '#e8f0fc'],
    trocas: ['#2E4FC7', '#e6ecfb'],
    transferidos: ['#0E7A68', '#e0f4ef'],
    perdidos: ['#B0281E', '#fbe7e5'],
    inativos: ['#A1780F', '#fdf1da'],
    batismo: ['#3B6FD4', '#e8f0fc'],
  };

  // Quadro branco com ícone, usado pelos painéis que não são a fileira de
  // indicadores (Movimentações). `opts.onClick` o transforma em botão.
  function homeKpi(icon, value, label, sub, opts) {
    opts = opts || {};
    var cor = KPI_CORES[icon] || ['#2E4FC7', '#e6ecfb'];
    var miolo = homeIcon(icon, cor[0], cor[1]) +
      '<div class="home-kpi-texto"><div class="home-kpi-value">' + value + '</div>' +
      '<div class="home-kpi-label">' + escHtml(label) + '</div>' +
      '<div class="home-kpi-sub">' + escHtml(sub) + '</div></div>';
    if (!opts.onClick) return '<div class="home-card home-kpi">' + miolo + '</div>';
    return '<button type="button" ' + cb(opts.onClick) +
      ' class="home-card home-kpi home-kpi-click' + (opts.ativo ? ' home-kpi-ativo' : '') + '"' +
      ' aria-pressed="' + (opts.ativo ? 'true' : 'false') + '">' + miolo + '</button>';
  }

  // Os indicadores (ver kpisDe): três cartões por situação, que somam o
  // total, e embaixo a mesma gente repartida por faixa. Cada cartão abre
  // a própria composição por faixa, e cada botão de faixa a sua por
  // situação — é sempre a outra leitura. Clicar filtra.
  // `kpiOpts(chave)` dá o onClick e se aquele grupo é o filtro ativo.
  function kpisHtml(kpis, kpiOpts) {
    var titulo = function (g, ativo) {
      return ativo ? 'Mostrando só ' + g.label + ' — clique para ver todos' : 'Clique para filtrar por ' + g.label;
    };

    var cartoes = kpis.situacao.map(function (g) {
      var o = kpiOpts(g.chave);
      var detalhe = g.partes.map(function (p) {
        return '<div' + (p.zero ? ' class="kpi-zero"' : '') + '><span>' + escHtml(p.label) + '</span><b>' + p.n + '</b></div>';
      }).join('');
      return '<button type="button" ' + cb(o.onClick) +
        ' class="kpi-card' + (o.ativo ? ' kpi-card-ativo' : '') + '" style="--kpi-cor:' + g.cor + '"' +
        ' aria-pressed="' + (o.ativo ? 'true' : 'false') + '" title="' + relAttr(titulo(g, o.ativo)) + '">' +
        '<div class="kpi-card-n">' + g.valor + '</div>' +
        '<div class="kpi-card-l">' + escHtml(g.label) + '</div>' +
        '<div class="kpi-card-d">' + detalhe + '</div></button>';
    }).join('');

    var faixas = kpis.faixas.filter(function (g) { return g.valor; }).map(function (g) {
      var o = kpiOpts(g.chave);
      return '<button type="button" ' + cb(o.onClick) +
        ' class="kpi-pill' + (o.ativo ? ' kpi-pill-ativo' : '') + '" style="--kpi-cor:' + g.cor + '"' +
        ' aria-pressed="' + (o.ativo ? 'true' : 'false') + '" title="' + relAttr(titulo(g, o.ativo)) + '">' +
        '<b>' + g.valor + '</b>' + escHtml(g.label.toLowerCase()) + '</button>';
    }).join('');

    return '<div class="kpi-tres">' + cartoes + '</div>' +
      '<div class="kpi-faixas">' + faixas +
      (faixas ? '<span class="kpi-faixas-nota">= as mesmas ' + kpis.total + (kpis.total === 1 ? ' pessoa' : ' pessoas') + '</span>' : '') +
      '</div>';
  }

  // `opts.onClick` transforma o anel num botão que filtra quem falta
  // (ex: só quem ainda não fez o Encontro); `opts.ativo` marca o anel
  // que está filtrando agora.
  function homeRing(pctv, color, label, sub, opts) {
    opts = opts || {};
    var r = 42, circ = 2 * Math.PI * r;
    var miolo = '<div style="position:relative;width:112px;height:112px">' +
      '<svg width="112" height="112" viewBox="0 0 108 108" style="transform:rotate(-90deg)">' +
      '<circle cx="54" cy="54" r="' + r + '" fill="none" stroke="#edf1f7" stroke-width="11"></circle>' +
      (pctv > 0 ? '<circle cx="54" cy="54" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="11" stroke-linecap="round" stroke-dasharray="' + circ.toFixed(1) + '" stroke-dashoffset="' + (circ * (1 - pctv / 100)).toFixed(1) + '"></circle>' : '') +
      '</svg>' +
      '<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center">' +
      '<div class="home-ring-value">' + pctv + '%</div>' +
      '<div class="home-ring-label">' + escHtml(label) + '</div></div></div>' +
      '<div class="home-card-sub" style="text-align:center">' + sub + '</div>';
    if (!opts.onClick) return '<div class="home-ring">' + miolo + '</div>';
    return '<button type="button" ' + cb(opts.onClick) +
      ' class="home-ring home-ring-click' + (opts.ativo ? ' home-ring-ativo' : '') + '"' +
      ' aria-pressed="' + (opts.ativo ? 'true' : 'false') + '"' +
      ' title="' + relAttr(opts.ativo ? 'Mostrando só quem falta — clique para ver todos' : 'Clique pra ver quem ainda falta') + '">' +
      miolo + '</button>';
  }

  function homeHtml(v) {
    var html = '<div class="home">';

    // Destaque: saudação, recorte atual e (Pastor/Admin) filtros
    html += '<section class="home-hero">' +
      '<div class="home-hero-top">' +
      '<div>' +
      '<div class="home-brand">Sistema OIKOS</div>' +
      '<div class="home-hello">' + escHtml(v.saudacao) + '</div>' +
      '<div class="home-sub">' + escHtml(v.dataLabel) + '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">' +
      (v.papel ? '<span class="home-chip">' + escHtml(v.papel) + '</span>' : '') +
      '<span class="home-chip home-chip-soft">' + escHtml(v.escopoTitulo) + ' · ' + escHtml(v.escopoSub) + '</span>' +
      '</div></div>' +
      (v.souFull
        ? '<div class="home-filters">' +
          '<div class="home-filter"><label for="home-obreiro">Obreiro / Pastor</label>' +
          '<select id="home-obreiro" ' + cb(v.onObreiro, 'change') + '>' + opt('', 'Todos', !v.filtros.obreiro) +
          v.obreiroOptions.map(function (o) { return opt(o.v, o.label, v.filtros.obreiro === o.v); }).join('') + '</select></div>' +
          '<div class="home-filter"><label for="home-discipulador">Discipulador</label>' +
          '<select id="home-discipulador" ' + cb(v.onDiscipulador, 'change') + '>' + opt('', 'Todos', !v.filtros.discipulador) +
          v.discipuladorOptions.map(function (o) { return opt(o.v, o.label, v.filtros.discipulador === o.v); }).join('') + '</select></div>' +
          (v.filtrando ? '<button class="home-clear" ' + cb(v.limparFiltros) + '>Limpar filtros</button>' : '') +
          '</div>'
        : '') +
      '</div>' +
      '<div class="home-hero-stats">' +
      '<div class="home-hero-stat"><b>' + v.total + '</b><span>pessoas ativas</span></div>' +
      '<div class="home-hero-stat"><b>' + v.nCelulas + '</b><span>' + (v.nCelulas === 1 ? 'célula' : 'células') + '</span></div>' +
      '<div class="home-hero-stat"><b>' + v.lideres + '</b><span>' + (v.lideres === 1 ? 'líder' : 'líderes') + '</span></div>' +
      '<div class="home-hero-stat"><b>' + v.batPct + '%</b><span>batizados</span></div>' +
      '</div>' +
      '</section>';

    if (v.carregando) {
      return html + '<div class="home-card" style="margin-top:16px;color:#7b8aa0;font-size:13px">Carregando dados da rede…</div></div>';
    }
    if (v.semRede) {
      // Avisa, mas mantém o resto da tela no lugar (zerado) em vez de sumir.
      html += '<div class="home-card home-empty">' +
        '<div class="home-card-title">Nenhuma célula vinculada' + (v.souFull ? ' a esse filtro' : ' a você ainda') + '</div>' +
        '<div class="home-card-sub" style="margin-top:6px">' + (v.souFull
          ? 'Defina o discipulador e o obreiro de cada célula em Administração.'
          : 'Peça a um Pastor ou administrador para definir, em Administração, quais células estão sob a sua responsabilidade.') +
        '</div></div>';
    }

    // Clicar num quadro abre o Cadastro de Membros já filtrado por ele,
    // como já acontece ao clicar num cartão de célula.
    var kpiOpts = function (g) { return { onClick: v.abrirGrupo(g) }; };
    html += kpisHtml(v.kpis, kpiOpts);

    html += '<div class="home-grid3">' +
      '<div class="home-card">' +
      '<div class="home-card-title">Jornada espiritual</div>' +
      '<div class="home-card-sub">Batismo e Encontro com Deus</div>' +
      '<div class="home-rings">' +
      homeRing(v.batPct, '#149C88', 'Batizados', '<b style="color:#6B3FA0">' + v.faltamBat + '</b> ainda não batizados', { onClick: v.abrirPorBatismo }) +
      homeRing(v.encPct, '#3B5FDD', 'Encontro', '<b style="color:#6B3FA0">' + v.faltamEnc + '</b> ainda não fizeram', { onClick: v.abrirPorEncontro }) +
      '</div></div>' +

      '<div class="home-card">' +
      '<div class="home-card-title">Composição por posição</div>' +
      '<div class="home-card-sub">' + v.total + ' pessoas no recorte</div>' +
      '<div class="home-stack">' + v.posicoes.map(function (p) {
        return '<div title="' + escHtml(p.label + ': ' + p.n) + '" style="width:' + p.pct + '%;background:' + p.color + '"></div>';
      }).join('') + '</div>' +
      '<div class="home-legend">' + v.posicoes.map(function (p) {
        return '<div class="home-legend-row"><span class="home-dot" style="background:' + p.color + '"></span>' +
          '<span style="flex:1">' + escHtml(p.label) + '</span><b>' + p.n + '</b><span class="home-muted" style="width:36px;text-align:right">' + p.pct + '%</span></div>';
      }).join('') + '</div></div>' +

      '<div class="home-card">' +
      '<div class="home-card-title">Estado civil</div>' +
      '<div class="home-card-sub">Distribuição do recorte</div>' +
      '<div style="display:flex;flex-direction:column;gap:12px;margin-top:16px">' + v.civil.map(function (c) {
        return '<div><div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:5px"><span style="color:#44546a">' + escHtml(c.label) + '</span><b style="color:#14243a">' + c.n + '</b></div>' +
          '<div class="home-bar"><div style="width:' + c.w + '"></div></div></div>';
      }).join('') + (v.civil.length ? '' : '<div class="home-card-sub">Sem dados.</div>') +
      '</div></div>' +
      '</div>';

    html += '<div class="home-section">' +
      '<div><div class="home-section-title">' + (v.nCelulas === 1 ? 'Célula' : 'Células') + '</div>' +
      '<div class="home-card-sub">Clique numa célula para abrir o cadastro dela</div></div>' +
      '<button class="home-link" ' + cb(v.verCadastro) + '>Ver cadastro completo →</button>' +
      '</div>' +
      '<div class="home-cells">' + v.cells.map(function (c) {
        return '<button class="home-card home-cell" ' + cb(c.onClick) + '>' +
          '<div class="home-cell-head">' +
          '<div style="min-width:0"><div class="home-cell-name">' + escHtml(c.label) + '</div>' +
          '<div class="home-card-sub">' + (c.lideres ? 'Líder: ' + escHtml(c.lideres) : 'Sem líder cadastrado') + '</div></div>' +
          '<div style="text-align:right"><div class="home-cell-total">' + c.n + '</div><div class="home-muted" style="font-size:11px">' + (c.n === 1 ? 'pessoa' : 'pessoas') + '</div></div>' +
          '</div>' +
          '<div class="home-stack" style="margin-top:14px;height:8px">' + c.segs.map(function (s) {
            return '<div style="width:' + s.w + ';background:' + s.color + '"></div>';
          }).join('') + '</div>' +
          '<div class="home-cell-legend">' + c.segs.map(function (s) {
            return '<span><span class="home-dot" style="background:' + s.color + '"></span>' + s.n + ' ' + s.label + '</span>';
          }).join('') + (c.segs.length ? '' : '<span>Nenhuma pessoa ativa</span>') + '</div>' +
          '<div class="home-cell-foot">' +
          '<span class="home-pill">' + c.batPct + '% batizados</span>' +
          (v.souFull && c.discipulador ? '<span class="home-muted">Disc. ' + escHtml(c.discipulador) + '</span>' : '') +
          '</div></button>';
      }).join('') +
      (v.cells.length ? '' : '<div class="home-card home-card-sub">Nenhuma célula neste recorte.</div>') +
      '</div>';

    var temDisc = v.porDiscipulador.length > 0;
    html += '<div class="' + (temDisc ? 'home-grid2' : '') + '" style="margin-top:14px">';
    if (temDisc) {
      html += '<div class="home-card">' +
        '<div class="home-card-title">Rede por discipulador</div>' +
        '<div class="home-card-sub">Clique para ver só a rede de um discipulador</div>' +
        '<div style="margin-top:10px">' + v.porDiscipulador.map(function (d) {
          return '<div class="home-row' + (d.onClick ? '' : ' home-row-static') + '"' + (d.onClick ? ' ' + cb(d.onClick) : '') + '>' +
            '<div style="display:flex;align-items:center;gap:12px;min-width:0">' +
            '<div class="home-avatar' + (d.semDiscipulador ? ' home-avatar-vazio' : '') + '">' + escHtml(d.initials) + '</div>' +
            '<div style="min-width:0"><div style="font-weight:700;font-size:13.5px;color:#14243a">' + escHtml(d.nome) + '</div>' +
            '<div class="home-card-sub">' + d.celulas + (d.celulas === 1 ? ' célula' : ' células') + ' · ' + d.pessoas + ' pessoas</div></div></div>' +
            '<div style="display:flex;align-items:center;gap:10px"><span class="home-pill">' + d.batPct + '% batiz.</span>' +
            (d.onClick ? '<span class="home-muted">›</span>' : '') + '</div></div>';
        }).join('') + '</div></div>';
    }
    html += '<div class="home-card">' +
      '<div class="home-card-title">Aniversariantes de ' + escHtml(v.mesLabel) + '</div>' +
      '<div class="home-card-sub">' + v.aniversariantes.length + (v.aniversariantes.length === 1 ? ' pessoa' : ' pessoas') + ' no recorte</div>' +
      '<div class="home-bdays">' + v.aniversariantes.map(function (a) {
        return '<div class="home-bday' + (a.passou ? ' home-bday-passou' : '') + '">' +
          '<div class="home-bday-date' + (a.hoje ? ' home-bday-hoje' : '') + '"><b>' + a.dia + '</b><span>' + a.mes + '</span></div>' +
          '<div style="flex:1;min-width:0"><div style="font-weight:700;font-size:13px;color:#14243a">' + escHtml(a.nome) + '</div>' +
          '<div class="home-card-sub">' + escHtml(a.celulaLabel) + '</div></div>' +
          (a.hoje ? '<span class="home-pill home-pill-hoje">Hoje · ' + a.idade + ' anos</span>' : '<span class="home-muted" style="font-size:12px">' + a.idade + ' anos</span>') +
          '</div>';
      }).join('') + (v.aniversariantes.length ? '' : '<div class="home-card-sub" style="padding:8px 0">Ninguém faz aniversário neste mês.</div>') +
      '</div></div>';
    html += '</div>';

    html += '</div>';
    return html;
  }

  // ---------------------------------------------------------------------
  // Frequência — telas (Lançar / Histórico / Painel)
  // ---------------------------------------------------------------------

  // Casal divide a mesma rede: um filtro por uma pessoa também vale pelo
  // cônjuge dela (mesma regra do pode_ver_celula no banco).
  function mesmoResponsavel(idNaCelula, idFiltro) {
    if (!idNaCelula || !idFiltro) return false;
    if (idNaCelula === idFiltro) return true;
    var m = memberById(idFiltro);
    return !!(m && m.conjuge_id === idNaCelula);
  }

  // Células em que a pessoa logada pode lançar/consultar frequência —
  // espelha a RLS: acesso total vê todas; discipulador/obreiro (e o
  // cônjuge) veem as suas; líder vê a própria.
  // Texto curto do recorte que a pessoa está vendo, para a barra de contexto.
  function escopoDaTela(souFull) {
    var hf = state.homeFilters || {};
    var nomeDe = function (id) { var m = memberById(id); return m ? m.nome : ''; };
    if (souFull && (hf.discipulador || hf.obreiro)) return 'Rede de ' + (nomeDe(hf.discipulador || hf.obreiro) || 'discipulador');
    if (souFull) return 'Toda a igreja';
    var minhas = celulasDoUsuario(false);
    if (minhas.length === 1) return celulaLabel(minhas[0]);
    if (minhas.length > 1) return 'Sua rede · ' + minhas.length + ' células';
    return 'Sua célula';
  }

  function celulasDoUsuario(souFull) {
    var lista = currentCelulaList();
    if (souFull) return lista;
    var hier = state.celulaHierarquia || [];
    var ids = [meuMemberId(), state.meuConjugeId].filter(Boolean);
    var minhas = hier.filter(function (h) {
      return ids.indexOf(h.discipulador_id) >= 0 || ids.indexOf(h.obreiro_id) >= 0;
    }).map(function (h) { return h.celula; });
    var minha = state.meuPerfil && state.meuPerfil.celula;
    if (minha && minhas.indexOf(minha) < 0) minhas.push(minha);
    // minhas_celulas() (banco) também conta a supervisão de discipuladores.
    (state.minhasCelulas || []).forEach(function (c) { if (minhas.indexOf(c) < 0) minhas.push(c); });
    return lista.filter(function (c) { return minhas.indexOf(c) >= 0; });
  }

  function dataLabelIso(iso) {
    if (!iso) return '—';
    return new Date(iso + 'T00:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  function frequenciaVals(vals) {
    var ativos = data().filter(function (p) { return p.active !== false; });
    var hier = state.celulaHierarquia || [];
    var celulas = celulasDoUsuario(vals.souFull);
    var celulaAtual = state.freqCelula;
    var busca = (state.freqBusca || '').trim().toLowerCase();
    var noCulto = state.freqModo === 'culto';

    var daCelula = ativos.filter(function (p) { return p.celula === celulaAtual; })
      .sort(function (a, b) { return a.nome.localeCompare(b.nome, 'pt'); });
    var ids = daCelula.map(function (p) { return p.id; });
    var visiveis = busca ? daCelula.filter(function (p) { return p.nome.toLowerCase().indexOf(busca) >= 0; }) : daCelula;
    var marcados = noCulto ? state.freqPresencasCulto : state.freqPresencas;

    var statusCor = {
      'Visitante': ['#f1e8f7', '#6B3FA0'],
      'Frequentador Assíduo': ['#dcf3ef', '#0E7A68'],
      'Membro': ['#e4eefa', '#2E4FC7'],
    };
    var pessoas = visiveis.map(function (p) {
      var st = statusDeMembro(p);
      var cor = statusCor[st] || ['#eef2f7', '#5a6b80'];
      return {
        id: p.id, nome: p.nome,
        status: st === 'Frequentador Assíduo' ? 'FA' : st, statusBg: cor[0], statusFg: cor[1],
        funcao: funcaoDeMembro(p),
        presente: !!marcados[p.id],
        onToggle: function () { toggleFreqPresenca(p.id); },
      };
    });
    var presentes = ids.filter(function (id) { return marcados[id]; }).length;

    // ---- Painel / histórico ----
    var pf = state.freqPainel;
    var desde = isoMenosDias(Number(pf.periodo || 8) * 7);
    var hierDe = function (c) { return hier.filter(function (h) { return h.celula === c; })[0] || {}; };
    var noFiltro = function (celula, dataIso) {
      if (dataIso < desde) return false;
      if (pf.celula && celula !== pf.celula) return false;
      if (pf.obreiro && !mesmoResponsavel(hierDe(celula).obreiro_id, pf.obreiro)) return false;
      if (pf.discipulador && !mesmoResponsavel(hierDe(celula).discipulador_id, pf.discipulador)) return false;
      return true;
    };
    var encontros = (state.freqEncontros || []).filter(function (e) { return noFiltro(e.celula, e.data); });
    var cultos = (state.freqCultos || []).filter(function (c) { return noFiltro(c.celula, c.data); });
    var planilha = (state.freqPlanilha || []).filter(function (r) { return noFiltro(r.celula, r.data); });

    var soma = function (lista, campo) {
      return lista.reduce(function (acc, r) { return acc + Number(r[campo] || 0); }, 0);
    };
    var totalPessoas = soma(encontros, 'pessoas'), totalPresentes = soma(encontros, 'presentes');
    var cultoPessoas = soma(cultos, 'pessoas'), cultoPresentes = soma(cultos, 'presentes');

    var porCelula = {};
    var linhaDe = function (c) {
      return porCelula[c] || (porCelula[c] = { celula: c, encontros: 0, pessoas: 0, presentes: 0, visitantes: 0, cultos: 0, cultoPessoas: 0, cultoPresentes: 0 });
    };
    encontros.forEach(function (e) {
      var r = linhaDe(e.celula);
      r.encontros++; r.pessoas += Number(e.pessoas || 0); r.presentes += Number(e.presentes || 0);
      r.visitantes += Number(e.visitantes || 0);
    });
    cultos.forEach(function (c) {
      var r = linhaDe(c.celula);
      r.cultos++; r.cultoPessoas += Number(c.pessoas || 0); r.cultoPresentes += Number(c.presentes || 0);
    });
    var painelCelulas = Object.keys(porCelula).map(function (c) {
      var r = porCelula[c];
      return {
        celulaLabel: celulaLabel(c), encontros: r.encontros, pessoas: r.pessoas,
        presentes: r.presentes, ausentes: r.pessoas - r.presentes, visitantes: r.visitantes,
        culto: r.cultoPresentes,
        pctCelula: r.pessoas ? Math.round(r.presentes / r.pessoas * 100) : 0,
        pctCulto: r.cultoPessoas ? Math.round(r.cultoPresentes / r.cultoPessoas * 100) : 0,
      };
    }).sort(function (a, b) { return b.pessoas - a.pessoas; });

    // Células que ainda não lançaram a célula desta semana
    var inicioSemana = isoMenosDias(7);
    var semLancamento = celulas.filter(function (c) {
      return !(state.freqEncontros || []).some(function (e) { return e.celula === c && e.data >= inicioSemana; });
    }).map(celulaLabel);

    var abrirCelula = function (celula, dataIso) {
      return function () {
        setState({ freqTab: 'lancar', freqModo: 'celula', freqCelula: celula, freqData: dataIso });
        abrirEncontroFrequencia(celula, dataIso);
      };
    };
    var abrirCulto = function (celula, dataIso) {
      return function () {
        setState({ freqTab: 'lancar', freqModo: 'culto', freqCelula: celula, freqCultoData: dataIso });
        abrirCultoFrequencia(dataIso);
      };
    };

    var historico = encontros.slice().sort(function (a, b) { return b.data.localeCompare(a.data); }).map(function (e) {
      return {
        dataLabel: dataLabelIso(e.data), celulaLabel: celulaLabel(e.celula),
        pessoas: Number(e.pessoas || 0), presentes: Number(e.presentes || 0), visitantes: Number(e.visitantes || 0),
        pct: Number(e.pessoas) ? Math.round(Number(e.presentes) / Number(e.pessoas) * 100) : 0,
        onClick: abrirCelula(e.celula, e.data),
      };
    });
    var historicoCultos = cultos.slice().sort(function (a, b) { return b.data.localeCompare(a.data); }).map(function (c) {
      return {
        dataLabel: dataLabelIso(c.data), celulaLabel: celulaLabel(c.celula),
        pessoas: Number(c.pessoas || 0), presentes: Number(c.presentes || 0),
        pct: Number(c.pessoas) ? Math.round(Number(c.presentes) / Number(c.pessoas) * 100) : 0,
        onClick: abrirCulto(c.celula, c.data),
      };
    });

    // Histórico da planilha: totais, sem pessoa a pessoa. Fica separado
    // para não se misturar com os lançamentos feitos no Oikos.
    var planilhaLinhas = planilha.slice().sort(function (a, b) { return String(b.data).localeCompare(String(a.data)); }).map(function (r) {
      return {
        dataLabel: dataLabelIso(r.data), celulaLabel: celulaLabel(r.celula),
        membros: Number(r.membros || 0), fas: Number(r.fas || 0),
        visitantes: Number(r.visitantes || 0), kids: Number(r.kids || 0),
        total: Number(r.total != null ? r.total : (r.membros + r.fas + r.visitantes + r.kids)),
        rodizio: !!r.rodizio,
      };
    });
    var planilhaPorCelula = {};
    planilha.forEach(function (r) {
      var c = planilhaPorCelula[r.celula] || (planilhaPorCelula[r.celula] = { celula: r.celula, registros: 0, pessoas: 0 });
      c.registros++;
      c.pessoas += Number(r.total != null ? r.total : (r.membros + r.fas + r.visitantes + r.kids));
    });
    var planilhaResumo = Object.keys(planilhaPorCelula).map(function (c) {
      var r = planilhaPorCelula[c];
      return {
        celulaLabel: celulaLabel(c), registros: r.registros, pessoas: r.pessoas,
        media: r.registros ? Math.round(r.pessoas / r.registros) : 0,
      };
    }).sort(function (a, b) { return b.pessoas - a.pessoas; });

    var histPessoa = state.freqHistoricoPessoa;
    var lancamentoExiste = noCulto ? !!state.freqCulto : !!state.freqEncontro;
    return {
      souFull: vals.souFull,
      tab: state.freqTab,
      setTab: function (t) { return function () { setFreqTab(t); }; },
      modo: state.freqModo,
      setModo: function (m) { return function () { setFreqModo(m); }; },
      celula: celulaAtual, celulaLabelText: celulaLabel(celulaAtual),
      celulaOptions: celulas.map(function (c) { return { v: c, label: celulaLabel(c) }; }),
      travadoNaCelula: celulas.length === 1,
      data: noCulto ? state.freqCultoData : state.freqData,
      dataLabel: dataLabelIso(noCulto ? state.freqCultoData : state.freqData),
      onCelula: function (e) { setFreqCelula(e.target.value); },
      onData: function (e) { setFreqData(e.target.value); },
      busca: state.freqBusca,
      onBusca: function (e) { setState({ freqBusca: e.target.value }); },
      pessoas: pessoas, totalPessoas: daCelula.length, presentes: presentes,
      lancamentoExiste: lancamentoExiste,
      carregando: state.freqEncontroStatus === 'loading',
      salvando: state.freqSaving, salvo: state.freqSalvo, erro: state.freqErro,
      salvar: function () { salvarFrequencia(ids); },
      excluir: function () { excluirLancamentoFrequencia(); },
      marcarTodos: function (valor) { return function () { marcarTodosFreq(valor, ids); }; },
      visitante: state.freqVisitante, visitanteSaving: state.freqVisitanteSaving,
      visitanteErro: state.freqVisitanteErro, visitanteDuplicado: state.freqVisitanteDuplicado,
      abrirVisitante: function () { abrirVisitanteFrequencia(); },
      fecharVisitante: function () { fecharVisitanteFrequencia(); },
      onVisitante: function (key) { return function (e) { setVisitanteFrequencia(key, e.target.value); }; },
      salvarVisitante: function (e) { if (e && e.preventDefault) e.preventDefault(); salvarVisitanteFrequencia(); },
      usarExistente: function () { usarCadastroExistenteFrequencia(state.freqVisitanteDuplicado); },
      forcarNovoVisitante: function () { setVisitanteFrequencia('confirmarNovo', true); salvarVisitanteFrequencia(); },
      convidadoPorOptions: daCelula.map(function (p) { return { v: p.id, label: p.nome }; }),
      painel: pf,
      onPainel: function (key) { return function (e) { setFreqPainel(key, e.target.value); }; },
      discipuladores: vals.discipuladores, obreiros: vals.obreiros,
      painelCelulas: painelCelulas, semLancamento: semLancamento,
      kpis: {
        encontros: encontros.length, pessoas: totalPessoas, presentes: totalPresentes,
        ausentes: totalPessoas - totalPresentes,
        pctCelula: totalPessoas ? Math.round(totalPresentes / totalPessoas * 100) : 0,
        cultos: cultos.length, culto: cultoPresentes,
        pctCulto: cultoPessoas ? Math.round(cultoPresentes / cultoPessoas * 100) : 0,
        visitantes: soma(encontros, 'visitantes'), fas: soma(encontros, 'fas'), membros: soma(encontros, 'membros'),
      },
      historico: historico, historicoCultos: historicoCultos,
      planilhaLinhas: planilhaLinhas, planilhaResumo: planilhaResumo,
      historicoStatus: state.freqEncontrosStatus,
      pessoaOptions: ativos.slice().sort(function (a, b) { return a.nome.localeCompare(b.nome, 'pt'); }).map(function (p) { return { v: p.id, label: p.nome }; }),
      pessoaId: state.freqHistoricoPessoaId,
      onPessoa: function (e) { loadHistoricoPessoa(e.target.value); },
      histPessoaCarregando: histPessoa === 'loading',
      histPessoa: Array.isArray(histPessoa) ? histPessoa.map(function (r) {
        return { dataLabel: dataLabelIso(r.data), celulaLabel: celulaLabel(r.celula), presente: r.presente };
      }) : [],
    };
  }

  function freqToggle(ativo, label, cbAttr) {
    var bg = ativo ? '#149C88' : '#eef2f7';
    var fg = ativo ? '#fff' : '#8a99ab';
    return '<button type="button" ' + cbAttr + ' aria-pressed="' + (ativo ? 'true' : 'false') + '" style="min-width:76px;padding:10px 12px;border:none;border-radius:999px;background:' + bg + ';color:' + fg + ';font-size:12.5px;font-weight:700;cursor:pointer">' + label + '</button>';
  }

  function freqVisitanteHtml(v) {
    var f = v.visitante;
    var dup = v.visitanteDuplicado;
    return '<div class="home-card" style="margin-bottom:14px">' +
      '<div class="home-card-title">Adicionar visitante</div>' +
      '<div class="home-card-sub">Entra no cadastro do Oikos como Visitante da célula ' + escHtml(v.celulaLabelText) + ', já marcado como presente.</div>' +
      (v.visitanteErro ? adminBanner('error', v.visitanteErro) : '') +
      (dup
        ? '<div style="background:#faf1de;color:#a1780f;border-radius:12px;padding:12px 14px;font-size:12.5px;font-weight:600;margin:12px 0">' +
          'Já existe <b>' + escHtml(dup.nome) + '</b> cadastrado' + (dup.celula ? ' na célula ' + escHtml(celulaLabel(dup.celula)) : '') + '.' +
          '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">' +
          (dup.celula === v.celula
            ? '<button type="button" ' + cb(v.usarExistente) + ' style="padding:8px 14px;border:none;border-radius:999px;background:#149C88;color:#fff;font-size:12.5px;font-weight:700;cursor:pointer">Usar esse cadastro</button>'
            : '') +
          '<button type="button" ' + cb(v.forcarNovoVisitante) + ' style="padding:8px 14px;border:1px solid #d4deea;border-radius:999px;background:#fff;font-size:12.5px;font-weight:600;color:#4a5b70;cursor:pointer">É outra pessoa, cadastrar mesmo assim</button>' +
          '</div></div>'
        : '') +
      '<form ' + cb(v.salvarVisitante, 'submit') + ' style="display:flex;flex-direction:column;gap:12px;margin-top:12px">' +
      '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Nome</label>' +
      '<input type="text" id="freq-visitante-nome" value="' + escHtml(f.nome) + '" ' + cb(v.onVisitante('nome'), 'input') + ' placeholder="Nome do visitante" style="width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box"></div>' +
      '<div class="grid-form2">' +
      '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Telefone (opcional)</label>' +
      '<input type="text" id="freq-visitante-tel" value="' + escHtml(f.tel) + '" ' + cb(v.onVisitante('tel'), 'input') + ' placeholder="(00) 00000-0000" style="width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box"></div>' +
      optionalSelectField('Quem convidou (opcional)', cb(v.onVisitante('convidadoPor'), 'change'), v.convidadoPorOptions, f.convidadoPor, 'Não informado') +
      '</div>' +
      '<div style="font-size:12px;color:#7b8aa0">Data da visita: ' + escHtml(v.dataLabel) + '</div>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap">' +
      '<button type="submit"' + (v.visitanteSaving ? ' disabled' : '') + ' style="padding:10px 18px;border:none;border-radius:999px;background:#1B2344;color:#fff;font-size:13.5px;font-weight:700;cursor:pointer">' + (v.visitanteSaving ? 'Salvando…' : 'Adicionar visitante') + '</button>' +
      '<button type="button" ' + cb(v.fecharVisitante) + ' style="padding:10px 16px;border:1px solid #d4deea;border-radius:999px;background:#fff;font-size:13px;color:#6b7c93;font-weight:600;cursor:pointer">Cancelar</button>' +
      '</div></form></div>';
  }

  function freqLancarHtml(v) {
    var noCulto = v.modo === 'culto';
    var html = '';
    if (!v.celulaOptions.length) {
      return '<div class="home-card home-empty">' +
        '<div class="home-card-title">Nenhuma célula vinculada a você</div>' +
        '<div class="home-card-sub" style="margin-top:6px">Peça a um Pastor ou administrador para definir sua célula em Administração.</div></div>';
    }

    // Célula e culto acontecem em dias diferentes: cada um tem a sua data
    // e o seu lançamento.
    var botaoModo = function (modo, label) {
      var ativo = v.modo === modo;
      return '<button type="button" ' + cb(v.setModo(modo)) + ' style="flex:1;padding:11px 12px;border:none;border-radius:11px;background:' + (ativo ? '#fff' : 'transparent') + ';color:' + (ativo ? '#14243a' : '#6b7c93') + ';font-size:13.5px;font-weight:700;cursor:pointer;box-shadow:' + (ativo ? '0 2px 8px rgba(20,36,58,.12)' : 'none') + '">' + label + '</button>';
    };
    html += '<div style="display:flex;gap:4px;padding:4px;background:#e6ecf4;border-radius:14px;margin-bottom:14px">' +
      botaoModo('celula', 'Encontro da célula') + botaoModo('culto', 'Culto') + '</div>';

    html += '<div class="home-card" style="margin-bottom:14px">' +
      '<div class="grid-form2">' +
      '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">' + (noCulto ? 'Data do culto' : 'Data do encontro') + '</label>' +
      '<input type="date" id="freq-data" value="' + escHtml(v.data) + '" ' + cb(v.onData, 'change') + ' style="width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box"></div>' +
      (v.travadoNaCelula
        ? '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Célula</label>' +
          '<div style="margin-top:5px;padding:10px 12px;border:1px solid #e6ecf4;border-radius:11px;background:#f7f9fc;font-size:14px;font-weight:700">' + escHtml(v.celulaLabelText) + '</div></div>'
        : selectField('Célula', cb(v.onCelula, 'change'), v.celulaOptions, v.celula)) +
      '</div>' +
      '<div style="display:flex;gap:16px;flex-wrap:wrap;margin-top:14px;font-size:12.5px;color:#4a5b70">' +
      '<span><b style="color:#0E7A68">' + v.presentes + '</b> de ' + v.totalPessoas + (noCulto ? ' no culto' : ' na célula') + '</span>' +
      '<span class="home-muted">' + (v.lancamentoExiste ? 'Já registrado — dá para corrigir e salvar de novo' : 'Ainda não lançado') + '</span>' +
      '</div>' +
      (noCulto ? '<div class="home-card-sub" style="margin-top:8px">Marque quem da célula ' + escHtml(v.celulaLabelText) + ' esteve no culto desta data.</div>' : '') +
      '</div>';

    if (v.erro) html += adminBanner('error', v.erro);
    if (v.salvo) html += adminBanner('ok', noCulto ? 'Presença no culto registrada com sucesso.' : 'Frequência registrada com sucesso.');

    if (v.visitante) html += freqVisitanteHtml(v);

    html += '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px">' +
      '<input type="text" id="freq-busca" value="' + escHtml(v.busca) + '" ' + cb(v.onBusca, 'input') + ' placeholder="Buscar pessoa…" style="flex:1;min-width:180px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;background:#fff;font-size:14px">' +
      '<button type="button" ' + cb(v.marcarTodos(true)) + ' style="padding:9px 14px;border:1px solid #d4deea;border-radius:999px;background:#fff;font-size:12.5px;font-weight:600;color:#1B2344;cursor:pointer">Marcar todos</button>' +
      '<button type="button" ' + cb(v.marcarTodos(false)) + ' style="padding:9px 14px;border:1px solid #d4deea;border-radius:999px;background:#fff;font-size:12.5px;font-weight:600;color:#6b7c93;cursor:pointer">Limpar</button>' +
      (noCulto ? '' : '<button type="button" ' + cb(v.abrirVisitante) + ' style="padding:9px 14px;border:none;border-radius:999px;background:#149C88;color:#fff;font-size:12.5px;font-weight:700;cursor:pointer">+ Visitante</button>') +
      '</div>';

    html += '<div class="home-card" style="padding:6px 10px">' +
      '<div class="freq-linha freq-cab freq-linha-1col">' +
      '<div>Pessoa</div><div style="text-align:center">' + (noCulto ? 'Culto' : 'Presente') + '</div>' +
      '</div>' +
      v.pessoas.map(function (p) {
        return '<div class="freq-linha freq-linha-1col">' +
          '<div style="min-width:0"><div class="freq-nome">' + escHtml(p.nome) + '</div>' +
          '<div style="display:flex;gap:6px;align-items:center;margin-top:3px">' +
          '<span style="display:inline-block;padding:1px 8px;border-radius:999px;font-size:10.5px;font-weight:700;background:' + p.statusBg + ';color:' + p.statusFg + '">' + escHtml(p.status) + '</span>' +
          (p.funcao ? '<span style="font-size:10.5px;color:#8a99ab;font-weight:600">' + escHtml(p.funcao) + '</span>' : '') +
          '</div></div>' +
          '<div style="text-align:center">' + freqToggle(p.presente, p.presente ? 'Sim' : 'Não', cb(p.onToggle)) + '</div>' +
          '</div>';
      }).join('') +
      (v.pessoas.length ? '' : '<div style="padding:18px 8px;font-size:12.5px;color:#8a99ab">' + (v.carregando ? 'Carregando…' : 'Ninguém nesta célula ainda.') + '</div>') +
      '</div>';

    html += '<div class="freq-salvar">' +
      '<button type="button" ' + cb(v.salvar) + (v.salvando ? ' disabled' : '') + ' style="width:100%;padding:14px;border:none;border-radius:14px;background:linear-gradient(135deg,#1B2344,#2a4290);color:#fff;font-size:15px;font-weight:800;cursor:pointer;box-shadow:0 10px 24px -12px rgba(27,35,68,.8)">' +
      (v.salvando ? 'Salvando…' : (noCulto ? 'Salvar presença no culto' : 'Salvar frequência da célula')) + '</button>' +
      (v.lancamentoExiste
        ? '<button type="button" ' + cb(v.excluir) + ' style="width:100%;margin-top:8px;padding:10px;border:none;background:none;color:#a02020;font-size:12.5px;font-weight:700;cursor:pointer">Apagar este lançamento</button>'
        : '') +
      '</div>';
    return html;
  }

  function freqFiltrosHtml(v) {
    return '<div class="home-card" style="margin-bottom:14px">' +
      '<div class="grid-form4">' +
      selectField('Período', cb(v.onPainel('periodo'), 'change'), [
        { v: '1', label: 'Esta semana' }, { v: '4', label: 'Últimas 4 semanas' },
        { v: '8', label: 'Últimas 8 semanas' }, { v: '12', label: 'Últimas 12 semanas' },
        { v: '52', label: 'Último ano' },
      ], String(v.painel.periodo)) +
      optionalSelectField('Célula', cb(v.onPainel('celula'), 'change'), v.celulaOptions, v.painel.celula, 'Todas') +
      optionalSelectField('Discipulador', cb(v.onPainel('discipulador'), 'change'), v.discipuladores, v.painel.discipulador, 'Todos') +
      optionalSelectField('Obreiro/Rede', cb(v.onPainel('obreiro'), 'change'), v.obreiros, v.painel.obreiro, 'Todos') +
      '</div></div>';
  }

  function freqPainelHtml(v) {
    var k = v.kpis;
    var html = freqFiltrosHtml(v);
    html += '<div class="home-kpis" style="margin-top:0;margin-bottom:14px">' +
      kpiCard('Presentes na célula', k.presentes, k.pctCelula + '% de ' + k.pessoas + ' lançamentos', { gradient: true }) +
      kpiCard('Ausentes na célula', k.ausentes, 'no período', { valueColor: '#B0281E' }) +
      kpiCard('Presentes no culto', k.culto, k.pctCulto + '% dos lançados no culto', { valueColor: '#2E4FC7' }) +
      kpiCard('Encontros lançados', k.encontros, k.cultos + ' cultos lançados', { valueColor: '#0E7A68' }) +
      '</div>';
    html += '<div class="home-kpis" style="margin-top:0;margin-bottom:14px">' +
      kpiCard('Membros', k.membros, 'presenças lançadas na célula', { valueColor: '#1B2344' }) +
      kpiCard('Frequentadores Assíduos', k.fas, 'presenças lançadas na célula', { valueColor: '#149C88' }) +
      kpiCard('Visitantes', k.visitantes, 'presenças lançadas na célula', { valueColor: '#6B3FA0' }) +
      '</div>';

    // Cobrança de quem não lançou é assunto de quem supervisiona a rede
    // inteira — só Pastor/Pastor de Rede/admin veem.
    if (v.souFull && v.semLancamento.length) {
      html += '<div class="home-card home-empty" style="margin-bottom:14px">' +
        '<div class="home-card-title">Sem lançamento de célula nesta semana</div>' +
        '<div class="home-card-sub" style="margin-top:6px">' + escHtml(v.semLancamento.join(' · ')) + '</div></div>';
    }

    if (v.planilhaResumo.length) {
      html += '<div class="home-card" style="margin-bottom:14px">' +
        '<div class="home-card-title">Histórico da planilha, no mesmo período</div>' +
        '<div class="home-card-sub">Totais do formulário antigo. Ficam à parte porque não têm presença pessoa a pessoa, então não entram nos percentuais acima.</div>' +
        '<div style="display:flex;flex-direction:column;gap:8px;margin-top:12px">' +
        v.planilhaResumo.map(function (r) {
          return '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 10px;border-radius:10px;background:#f7f9fc">' +
            '<span style="font-size:13px;font-weight:700;color:#14243a">' + escHtml(r.celulaLabel) + '</span>' +
            '<span style="font-size:12px;color:#6b7c93">' + r.registros + ' encontros · <b style="color:#14243a">' + r.pessoas + '</b> pessoas · média ' + r.media + '</span>' +
            '</div>';
        }).join('') +
        '</div></div>';
    }

    var th = function (label, align) {
      return '<th style="text-align:' + align + ';padding:10px 12px;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;border-bottom:1px solid #e2e9f2">' + label + '</th>';
    };
    html += '<div style="background:#fff;border:1px solid #e2e9f2;border-radius:14px;box-shadow:0 1px 2px rgba(20,36,58,.04);overflow:hidden">' +
      '<div style="padding:18px 22px 6px"><div style="font-family:\'Spectral\',serif;font-weight:600;font-size:16px">Frequência por célula</div></div>' +
      '<div class="table-scroll"><table style="width:100%;border-collapse:collapse;font-size:13px"><thead>' +
      '<tr style="position:sticky;top:0;background:#f5f8fc;z-index:1">' +
      th('Célula', 'left') + th('Encontros', 'right') + th('Pessoas', 'right') + th('Presentes', 'right') +
      th('Ausentes', 'right') + th('% célula', 'right') + th('Culto', 'right') + th('% culto', 'right') + th('Visitantes', 'right') +
      '</tr></thead><tbody>' +
      v.painelCelulas.map(function (r) {
        var td = function (val, extra) { return '<td style="padding:11px 12px;text-align:right;color:#4a5b70;font-variant-numeric:tabular-nums' + (extra || '') + '">' + val + '</td>'; };
        return '<tr style="border-bottom:1px solid #f0f4f9">' +
          '<td style="padding:11px 12px;font-weight:700;color:#14243a">' + escHtml(r.celulaLabel) + '</td>' +
          td(r.encontros) + td(r.pessoas) + td(r.presentes) + td(r.ausentes) +
          td(r.pctCelula + '%', ';font-weight:700;color:#0E7A68') + td(r.culto) + td(r.pctCulto + '%') + td(r.visitantes) +
          '</tr>';
      }).join('') +
      (v.painelCelulas.length ? '' : '<tr><td colspan="9" style="padding:18px 22px;color:#8a99ab;font-size:12.5px">Nenhum lançamento no período escolhido.</td></tr>') +
      '</tbody></table></div></div>';
    return html;
  }

  function freqTabelaHistorico(titulo, subtitulo, linhas, colunaExtra, vazio) {
    var th = function (label, align) {
      return '<th style="text-align:' + align + ';padding:10px 12px;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;border-bottom:1px solid #e2e9f2">' + label + '</th>';
    };
    return '<div style="background:#fff;border:1px solid #e2e9f2;border-radius:14px;box-shadow:0 1px 2px rgba(20,36,58,.04);overflow:hidden;margin-bottom:14px">' +
      '<div style="padding:18px 22px 6px">' +
      '<div style="font-family:\'Spectral\',serif;font-weight:600;font-size:16px">' + escHtml(titulo) + '</div>' +
      '<div style="font-size:12.5px;color:#6b7c93;margin-top:2px">' + escHtml(subtitulo) + '</div></div>' +
      '<div class="table-scroll" style="max-height:340px;overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:13px"><thead>' +
      '<tr style="position:sticky;top:0;background:#f5f8fc;z-index:1">' +
      th('Data', 'left') + th('Célula', 'left') + th('Presentes', 'right') + th('Pessoas', 'right') + th('%', 'right') +
      (colunaExtra ? th(colunaExtra, 'right') : '') +
      '</tr></thead><tbody>' +
      linhas.map(function (r) {
        var td = function (val) { return '<td style="padding:11px 12px;text-align:right;color:#4a5b70;font-variant-numeric:tabular-nums">' + val + '</td>'; };
        return '<tr ' + cb(r.onClick) + ' data-hover style="cursor:pointer;border-bottom:1px solid #f0f4f9">' +
          '<td style="padding:11px 12px;font-weight:700;color:#14243a">' + escHtml(r.dataLabel) + '</td>' +
          '<td style="padding:11px 12px;color:#4a5b70">' + escHtml(r.celulaLabel) + '</td>' +
          td(r.presentes) + td(r.pessoas) + td(r.pct + '%') + (colunaExtra ? td(r.visitantes) : '') +
          '</tr>';
      }).join('') +
      (linhas.length ? '' : '<tr><td colspan="' + (colunaExtra ? 6 : 5) + '" style="padding:18px 22px;color:#8a99ab;font-size:12.5px">' + escHtml(vazio) + '</td></tr>') +
      '</tbody></table></div></div>';
  }

  function freqHistoricoHtml(v) {
    var carregando = v.historicoStatus === 'loading';
    var html = freqFiltrosHtml(v);
    html += freqTabelaHistorico('Encontros de célula', 'Clique numa linha para abrir aquele lançamento.', v.historico, 'Visitantes',
      carregando ? 'Carregando…' : 'Nenhum encontro de célula no período escolhido.');
    html += freqTabelaHistorico('Cultos', 'Presença da célula no culto, por data de culto.', v.historicoCultos, '',
      carregando ? 'Carregando…' : 'Nenhuma presença de culto lançada no período escolhido.');

    // Histórico da planilha antiga: totais por encontro, sem pessoa a
    // pessoa (era assim que o formulário coletava).
    if (v.planilhaLinhas.length) {
      var thP = function (label, align) {
        return '<th style="text-align:' + align + ';padding:10px 12px;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;border-bottom:1px solid #e2e9f2">' + label + '</th>';
      };
      html += '<div style="background:#fff;border:1px solid #e2e9f2;border-radius:14px;box-shadow:0 1px 2px rgba(20,36,58,.04);overflow:hidden;margin-bottom:14px">' +
        '<div style="padding:18px 22px 6px">' +
        '<div style="font-family:\'Spectral\',serif;font-weight:600;font-size:16px">Histórico da planilha <span style="color:#6b7c93;font-weight:500;font-family:\'Libre Franklin\'">· ' + v.planilhaLinhas.length + ' encontros</span></div>' +
        '<div style="font-size:12.5px;color:#6b7c93;margin-top:2px">Lançamentos feitos no formulário antigo, antes da aba Frequência. São totais por encontro — a planilha não registrava quem esteve presente.</div></div>' +
        '<div class="table-scroll" style="max-height:340px;overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:13px"><thead>' +
        '<tr style="position:sticky;top:0;background:#f5f8fc;z-index:1">' +
        thP('Data', 'left') + thP('Célula', 'left') + thP('Membros', 'right') + thP('FAs', 'right') +
        thP('Visitantes', 'right') + thP('Kids', 'right') + thP('Total', 'right') + thP('Tipo', 'right') +
        '</tr></thead><tbody>' +
        v.planilhaLinhas.map(function (r) {
          var td = function (val) { return '<td style="padding:11px 12px;text-align:right;color:#4a5b70;font-variant-numeric:tabular-nums">' + val + '</td>'; };
          return '<tr style="border-bottom:1px solid #f0f4f9">' +
            '<td style="padding:11px 12px;font-weight:700;color:#14243a">' + escHtml(r.dataLabel) + '</td>' +
            '<td style="padding:11px 12px;color:#4a5b70">' + escHtml(r.celulaLabel) + '</td>' +
            td(r.membros) + td(r.fas) + td(r.visitantes) + td(r.kids) +
            '<td style="padding:11px 12px;text-align:right;font-weight:700;color:#1B2344;font-variant-numeric:tabular-nums">' + r.total + '</td>' +
            '<td style="padding:11px 12px;text-align:right"><span style="display:inline-block;padding:2px 10px;border-radius:999px;font-size:11px;font-weight:600;background:' + (r.rodizio ? '#faf1de' : '#eef2f7') + ';color:' + (r.rodizio ? '#a1780f' : '#5a6b80') + '">' + (r.rodizio ? 'Ponte/Rodízio' : 'Célula') + '</span></td>' +
            '</tr>';
        }).join('') +
        '</tbody></table></div></div>';
    }

    html += '<div class="home-card">' +
      '<div class="home-card-title">Histórico de uma pessoa</div>' +
      '<div class="home-card-sub">Todas as presenças de célula registradas para ela.</div>' +
      '<div style="margin-top:12px;max-width:340px">' +
      optionalSelectField('Pessoa', cb(v.onPessoa, 'change'), v.pessoaOptions, v.pessoaId, 'Escolha uma pessoa') +
      '</div>' +
      (v.pessoaId
        ? (v.histPessoaCarregando
          ? '<div class="home-card-sub" style="margin-top:12px">Carregando…</div>'
          : (v.histPessoa.length
            ? '<div style="margin-top:12px;display:flex;flex-direction:column;gap:6px;max-height:280px;overflow:auto">' +
              v.histPessoa.map(function (r) {
                return '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;background:#f7f9fc">' +
                  '<span style="font-size:12.5px;font-weight:600;color:#14243a">' + escHtml(r.dataLabel) + '</span>' +
                  '<span style="font-size:12px;color:#6b7c93;flex:1">' + escHtml(r.celulaLabel) + '</span>' +
                  '<span class="home-pill" style="background:' + (r.presente ? '#e0f4ef' : '#f7e2e2') + ';color:' + (r.presente ? '#0E7A68' : '#a02020') + '">' + (r.presente ? 'Presente' : 'Ausente') + '</span>' +
                  '</div>';
              }).join('') + '</div>'
            : '<div class="home-card-sub" style="margin-top:12px">Nenhuma presença registrada para essa pessoa.</div>'))
        : '') +
      '</div>';
    return html;
  }

  function frequenciaHtml(v) {
    var aba = function (chave, label) {
      var ativo = v.tab === chave;
      return '<button type="button" ' + cb(v.setTab(chave)) + ' style="padding:9px 16px;border:1px solid ' + (ativo ? '#1B2344' : '#d4deea') + ';border-radius:999px;background:' + (ativo ? '#1B2344' : '#fff') + ';color:' + (ativo ? '#fff' : '#4a5b70') + ';font-size:13px;font-weight:700;cursor:pointer">' + label + '</button>';
    };
    var html = '<div class="home"><div style="display:flex;gap:8px;flex-wrap:wrap;margin:16px 0 14px">' +
      aba('lancar', 'Lançar') + aba('historico', 'Histórico') + aba('painel', 'Painel') +
      '</div>';
    html += v.tab === 'painel' ? freqPainelHtml(v) : (v.tab === 'historico' ? freqHistoricoHtml(v) : freqLancarHtml(v));
    return html + '</div>';
  }

  // ---------------------------------------------------------------------
  // Oikos IA — tela
  // ---------------------------------------------------------------------

  // Markdown mínimo (negrito, listas, tabelas e títulos) — o suficiente
  // pra resposta ficar legível sem trazer biblioteca nenhuma.
  function iaTextoHtml(texto) {
    var linhas = String(texto || '').split('\n');
    var html = '', lista = null, tabela = null;
    var inline = function (t) {
      return escHtml(t).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*]+)\*/g, '$1<i>$2</i>');
    };
    var fecharLista = function () {
      if (!lista) return;
      html += '<ul style="margin:8px 0 8px 18px;padding:0;display:flex;flex-direction:column;gap:5px">' +
        lista.map(function (i) { return '<li style="font-size:13.5px;line-height:1.55">' + inline(i) + '</li>'; }).join('') + '</ul>';
      lista = null;
    };
    var fecharTabela = function () {
      if (!tabela || !tabela.length) { tabela = null; return; }
      var cabecalho = tabela[0];
      var corpo = tabela.slice(1);
      html += '<div class="table-scroll" style="margin:10px 0"><table style="width:100%;border-collapse:collapse;font-size:13px">' +
        '<thead><tr style="background:#f7f9fc">' +
        cabecalho.map(function (c) { return '<th style="text-align:left;padding:8px 12px;font-size:10.5px;text-transform:uppercase;letter-spacing:.08em;color:#7b8aa0;font-weight:700;border-bottom:1px solid #e6ecf4">' + inline(c) + '</th>'; }).join('') +
        '</tr></thead><tbody>' +
        corpo.map(function (linha) {
          return '<tr style="border-bottom:1px solid #f0f4f9">' +
            linha.map(function (c) { return '<td style="padding:9px 12px;color:#14243a">' + inline(c) + '</td>'; }).join('') + '</tr>';
        }).join('') +
        '</tbody></table></div>';
      tabela = null;
    };

    linhas.forEach(function (linha) {
      var t = linha.trim();
      if (/^\|/.test(t)) {
        var celulas = t.replace(/^\||\|$/g, '').split('|').map(function (c) { return c.trim(); });
        if (celulas.every(function (c) { return /^:?-{2,}:?$/.test(c); })) return;  // separador
        (tabela || (tabela = [])).push(celulas);
        return;
      }
      fecharTabela();
      if (!t) { fecharLista(); return; }
      if (/^[-*•]\s+/.test(t)) { (lista || (lista = [])).push(t.replace(/^[-*•]\s+/, '')); return; }
      fecharLista();
      if (/^#{1,6}\s+/.test(t)) {
        html += '<div style="font-size:14.5px;font-weight:800;margin:12px 0 4px;color:#14243a">' + inline(t.replace(/^#{1,6}\s+/, '')) + '</div>';
        return;
      }
      html += '<p style="margin:8px 0;font-size:13.5px;line-height:1.6;color:#14243a">' + inline(t) + '</p>';
    });
    fecharLista(); fecharTabela();
    return html;
  }

  function oikosIaHtml(vals) {
    var html = '<div class="home">';

    // Compositor: fica fixo (position:sticky) no topo da área de conteúdo
    // — não some de vista conforme a conversa cresce. Em telas estreitas
    // vira position:static (ver CSS), pra não disputar espaço com a
    // barra superior do celular.
    html += '<div class="ia-composer">' +
      '<form ' + cb(vals.enviarIa, 'submit') + ' class="ia-composer-row">' +
      '<div class="ia-avatar">' + navIcon('ia') + '</div>' +
      '<div class="ia-input-wrap">' +
      '<input type="text" id="ia-pergunta" value="' + escHtml(vals.iaPergunta) + '" ' + cb(vals.onIaPergunta, 'input') + ' placeholder="Ex: quais células caíram de frequência no último mês?">' +
      '</div>' +
      '<button type="submit" class="ia-send"' + (vals.iaCarregando ? ' disabled' : '') + ' aria-label="' + (vals.iaCarregando ? 'Consultando' : 'Perguntar') + '">' + sendIcon + '</button>' +
      '</form>' +
      '<div class="ia-note">' +
      '<span>As respostas saem só dos dados lançados no Oikos, dentro do que a sua permissão alcança. Sem dado, o Oikos IA diz que não sabe — não inventa.</span>' +
      (vals.iaConversa.length ? '<button type="button" ' + cb(vals.limparIa) + '>Limpar conversa</button>' : '') +
      '</div>' +
      '<div class="ia-chips">' +
      vals.iaSugestoes.map(function (s) {
        return '<button type="button" class="ia-chip" ' + cb(vals.perguntarSugestao(s)) + '>' + escHtml(s) + '</button>';
      }).join('') +
      '</div></div>';

    // Conversa em ordem cronológica (a mais antiga primeiro — mesma ordem
    // em que state.iaConversa é preenchida), pergunta à direita em balão,
    // resposta à esquerda com o ícone do Oikos IA.
    if (!vals.iaConversa.length && !vals.iaCarregando) {
      html += '<div class="ia-thread"><div class="ia-empty">' +
        '<div class="ia-empty-ico">' + chatIcon + '</div>' +
        '<h3>Escolha uma sugestão ou digite sua pergunta</h3>' +
        '<p>O campo acima fica sempre visível — mesmo depois que a conversa começar a rolar.</p>' +
        '</div></div>';
      return html + '</div>';
    }

    html += '<div class="ia-thread">';
    html += vals.iaConversa.map(function (item) {
      return '<div class="ia-turn">' +
        '<div class="ia-q-row"><div class="ia-q-bubble">' + escHtml(item.pergunta) + '</div></div>' +
        '<div class="ia-a-row">' +
        '<div class="ia-a-avatar">' + navIcon('ia') + '</div>' +
        '<div class="ia-a-card">' +
        (item.erro
          ? '<div style="background:#f7e2e2;color:#a02020;border-radius:12px;padding:10px 14px;font-size:12.5px;font-weight:600">' + escHtml(item.erro) + '</div>'
          : iaTextoHtml(item.resposta)) +
        '</div></div></div>';
    }).join('');

    if (vals.iaCarregando) {
      html += '<div class="ia-turn">' +
        '<div class="ia-a-row">' +
        '<div class="ia-a-avatar">' + navIcon('ia') + '</div>' +
        '<div class="ia-a-card" style="color:#7b8aa0;font-size:13px">Consultando os dados do Oikos…</div>' +
        '</div></div>';
    }

    return html + '</div></div>';
  }

  // Cabeçalho das demais telas, no mesmo padrão do destaque do Início.
  // ---------------------------------------------------------------------
  // Relatórios — evolução da igreja, da rede de discipulado e da célula
  //
  // Cada nível abre no próprio recorte (a RLS garante o resto): líder na
  // célula, discipulador na rede, obreiro/pastor de rede nas redes que
  // acompanha, pastor/admin na igreja com filtro por discipulador.
  // Gráficos são SVG montados aqui, para servirem igual na tela, na
  // imagem do WhatsApp e no PDF.
  // ---------------------------------------------------------------------
  var REL_MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  var REL_MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  // Jornada Visitante → FA → Membro (paleta validada para daltonismo).
  var REL_COR = {
    visit: '#8A63C9', fa: '#149C88', membro: '#2E4FC7', linha: '#149C88', kids: '#3B6FD4',
    saiu: '#9aa8ba', perdido: '#B0281E', grade: '#edf1f7', eixo: '#8a99ab',
    tinta: '#14243a', suave: '#6b7c93', bom: '#0E7A68', bomFundo: '#e0f4ef',
    ruim: '#B0281E', ruimFundo: '#fbe7e5', neutroFundo: '#eef2f7',
  };
  var REL_FONTE = "'Plus Jakarta Sans', Arial, sans-serif";
  var REL_SITUACOES_SAIDA = ['inativo', 'transferido_celula', 'transferido_rede', 'transferido_igreja'];
  var relUltimo = null;          // gráficos da última tela, usados pelo compartilhar/PDF
  var relPresencaPedida = '';    // célula cuja presença por pessoa já foi pedida

  function relAttr(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function relCorta(txt, max) {
    txt = String(txt || '');
    return txt.length > max ? txt.slice(0, max - 1) + '…' : txt;
  }

  // Rótulo do eixo que não cabe numa linha: quebra em duas, de preferência
  // na barra ("Discipuladores / Obreiros"), senão no último espaço.
  function relDuasLinhas(txt, max) {
    txt = String(txt || '').trim();
    if (txt.length <= max) return [txt];
    var barra = txt.indexOf(' / ');
    var corte = barra > 0 && barra <= max ? barra : txt.lastIndexOf(' ', max);
    if (corte < 4) return [relCorta(txt, max)];
    return [txt.slice(0, corte).trim(), relCorta(txt.slice(corte).trim(), max)];
  }

  // Chaves 'AAAA-MM' dos últimos n meses (o atual incluído), recuados
  // `offset` meses — offset = n dá o período anterior, para comparar.
  function relMeses(n, offset) {
    var hoje = new Date();
    var lista = [];
    for (var i = n - 1 + offset; i >= offset; i--) {
      var d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
      lista.push(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'));
    }
    return lista;
  }

  function relMesCurto(chave) { return REL_MESES[Number(chave.slice(5, 7)) - 1]; }
  function relMesLongo(chave) { return REL_MESES_LONGOS[Number(chave.slice(5, 7)) - 1] + ' de ' + chave.slice(0, 4); }

  function relPeriodoLabel(meses) {
    var a = meses[0], b = meses[meses.length - 1];
    if (a.slice(0, 4) === b.slice(0, 4)) return REL_MESES_LONGOS[Number(a.slice(5, 7)) - 1] + ' a ' + relMesLongo(b);
    return relMesLongo(a) + ' a ' + relMesLongo(b);
  }

  function relIso(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function relSemanaDe(iso) {
    var d = new Date(String(iso).slice(0, 10) + 'T00:00:00');
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return relIso(d);
  }

  // Média de presentes por semana: soma dos presentes dividida pelas
  // semanas que tiveram lançamento. Numa célula só, é a média por encontro.
  function relMediaSemanal(registros) {
    if (!registros.length) return null;
    var semanas = {};
    var soma = 0;
    registros.forEach(function (r) { semanas[relSemanaDe(r.data)] = 1; soma += r.presentes; });
    return Math.round(soma / Object.keys(semanas).length);
  }

  // Dias com muitos cadastros de uma vez são a importação inicial da
  // planilha — essas pessoas não "chegaram" naquele dia.
  function relDiasImportacao(pessoas) {
    var porDia = {};
    pessoas.forEach(function (p) {
      var dia = String(p.created_at || '').slice(0, 10);
      if (dia) porDia[dia] = (porDia[dia] || 0) + 1;
    });
    var dias = {};
    Object.keys(porDia).forEach(function (d) { if (porDia[d] >= 15) dias[d] = true; });
    return dias;
  }

  function loadRelMovs() {
    if (!sb) return;
    setState({ relMovsStatus: 'loading' });
    sb.from('movimentacoes')
      .select('member_id, campo, valor_anterior, valor_novo, data, members(nome, celula, saida_detalhe)')
      .neq('campo', 'nota').gte('data', relMeses(24, 0)[0] + '-01')
      .order('data', { ascending: false }).limit(5000)
      .then(function (res) {
        if (res.error) { console.warn('Erro ao carregar movimentações do relatório:', res.error.message); setState({ relMovsStatus: 'error' }); return; }
        setState({ relMovs: (res.data || []).map(comMembroMaiusculo), relMovsStatus: 'ok' });
      });
  }

  // Presença de cada pessoa nos últimos 8 encontros de uma célula.
  function loadRelPresenca(celula) {
    if (!sb || !celula) return;
    relPresencaPedida = celula;
    setState({ relPresenca: { celula: celula, status: 'loading', encontros: [] } });
    sb.from('celula_encontros').select('data, presencas_celula(member_id, presente)')
      .eq('celula', celula).order('data', { ascending: false }).limit(8)
      .then(function (res) {
        if (!state.relPresenca || state.relPresenca.celula !== celula) return;
        if (res.error) { setState({ relPresenca: { celula: celula, status: 'error', encontros: [] } }); return; }
        setState({ relPresenca: { celula: celula, status: 'ok', encontros: (res.data || []).slice().reverse() } });
      });
  }

  function abrirRelatorios(souFull) {
    setState({ tab: 'rel', sidebarOpen: false });
    if (state.freqEncontrosStatus === 'idle' || state.freqEncontrosStatus === 'error') loadFrequencia();
    if (state.relMovsStatus !== 'ok' && state.relMovsStatus !== 'loading') loadRelMovs();
    // Discipuladores não têm célula, então a RLS esconde a linha deles em
    // `members`; o nome para o filtro vem do diretório (só id e nome).
    if (!souFull && state.directoryStatus === 'idle') loadDirectory();
  }

  function setRelFiltro(key, val) {
    setState(function (s) {
      var f = Object.assign({}, s.relFiltros);
      f[key] = val;
      if (key === 'discipulador') f.celula = '';
      return { relFiltros: f };
    });
  }

  function relNomePessoa(id) {
    var m = memberById(id);
    if (m) return m.nome;
    var d = (state.directory || []).filter(function (x) { return x.id === id; })[0];
    return d ? d.nome : '';
  }

  // Recorte atual: células que a pessoa enxerga, afinadas pelos filtros.
  function relEscopo(souFull) {
    var hier = state.celulaHierarquia || [];
    var hierDe = function (c) { return hier.filter(function (h) { return h.celula === c; })[0] || {}; };
    var base = souFull ? currentCelulaList() : celulasDoUsuario(false);
    var discIds = [];
    base.forEach(function (c) {
      var d = hierDe(c).discipulador_id;
      if (d && discIds.indexOf(d) < 0) discIds.push(d);
    });
    var f = state.relFiltros;
    var disc = f.discipulador && discIds.indexOf(f.discipulador) >= 0 ? f.discipulador : '';
    var doDisc = disc ? base.filter(function (c) { return hierDe(c).discipulador_id === disc; }) : base;
    var cel = f.celula && doDisc.indexOf(f.celula) >= 0 ? f.celula : '';
    var celulas = cel ? [cel] : doDisc;
    // Ninguém fica fora da conta. Na igreja inteira, quem ainda não tem
    // célula também é gente da igreja (`todaIgreja`). Num recorte de rede,
    // entra quem responde por ela, que costuma não ter célula própria — a
    // mesma regra do Início e do Cadastro. Numa célula só, não: ali o
    // recorte é a célula, não a rede.
    var todaIgreja = souFull && !disc && !cel;
    var pessoaIds = [];
    if (!cel) {
      (souFull ? [disc] : [meuMemberId(), state.meuConjugeId]).filter(Boolean).forEach(function (id) {
        var m = memberById(id);
        [id, m && m.conjuge_id].filter(Boolean).forEach(function (x) { if (pessoaIds.indexOf(x) < 0) pessoaIds.push(x); });
      });
    }
    return {
      base: base, discIds: discIds, disc: disc, doDisc: doDisc, cel: cel, celulas: celulas,
      pessoaIds: pessoaIds, todaIgreja: todaIgreja, unica: celulas.length === 1 ? celulas[0] : '',
    };
  }

  function relNivel(souFull, esc) {
    var pos = (state.meuPerfil && state.meuPerfil.posicao) || '';
    if (souFull) return { papel: pos === 'Pastor' ? 'Pastor' : 'Admin', titulo: 'Igreja', pdf: 'Relatório da igreja' };
    if (pos === 'Obreiro' || pos === 'Pastor de Rede') return { papel: pos, titulo: 'Suas redes', pdf: 'Relatório das redes' };
    if (esc.base.length > 1 || pos === 'Discipulador') return { papel: pos || 'Discipulador', titulo: 'Sua rede', pdf: 'Relatório da rede' };
    return { papel: pos || 'Líder', titulo: 'Sua célula', pdf: 'Relatório da célula' };
  }

  // ---- Números do relatório ----
  function relDados(esc, n) {
    var naCel = function (c) { return !!c && esc.celulas.indexOf(c) >= 0; };
    // Quem entra na conta (ver relEscopo): a célula dela está no recorte;
    // ou é a igreja inteira e a pessoa ainda não tem célula; ou é quem
    // responde pela rede, que costuma não ter célula própria.
    var celConta = function (cel, memberId) {
      return naCel(cel) || (esc.todaIgreja && !cel) || (!!memberId && esc.pessoaIds.indexOf(memberId) >= 0);
    };
    var noRecorte = function (p, cel) { return celConta(cel === undefined ? p.celula : cel, p.id); };
    var meses = relMeses(n, 0), antes = relMeses(n, n);
    var mesDe = function (iso) { return String(iso || '').slice(0, 7); };
    var noPeriodo = function (iso) { return meses.indexOf(mesDe(iso)) >= 0; };
    var noAnterior = function (iso) { return antes.indexOf(mesDe(iso)) >= 0; };

    // Frequência: lançamentos do Oikos + planilha antiga, sem contar duas
    // vezes o mesmo encontro. Rodízio (evento ponte) fica de fora.
    var regMap = {};
    (state.freqPlanilha || []).forEach(function (r) {
      if (r.rodizio || !naCel(r.celula)) return;
      var total = r.total != null ? Number(r.total) : Number(r.membros || 0) + Number(r.fas || 0) + Number(r.visitantes || 0) + Number(r.kids || 0);
      regMap[r.celula + '|' + String(r.data).slice(0, 10)] = { celula: r.celula, data: String(r.data).slice(0, 10), presentes: total };
    });
    (state.freqEncontros || []).forEach(function (e) {
      if (!naCel(e.celula) || !Number(e.pessoas)) return;
      regMap[e.celula + '|' + e.data] = { celula: e.celula, data: e.data, presentes: Number(e.presentes || 0) };
    });
    var regs = Object.keys(regMap).map(function (k) { return regMap[k]; });
    var freqSerie = meses.map(function (m) { return relMediaSemanal(regs.filter(function (r) { return mesDe(r.data) === m; })); });
    var freqAtual = relMediaSemanal(regs.filter(function (r) { return noPeriodo(r.data); }));
    var freqAntes = relMediaSemanal(regs.filter(function (r) { return noAnterior(r.data); }));

    // Chegadas: cadastros novos (sem a importação inicial).
    var todos = data();
    var importacao = relDiasImportacao(todos);
    var novos = todos.filter(function (p) {
      var dia = String(p.created_at || '').slice(0, 10);
      return dia && !importacao[dia] && noRecorte(p);
    }).map(function (p) { return { id: p.id, celula: p.celula, data: String(p.created_at).slice(0, 10) }; });

    // Movimentações no recorte (uma mudança de célula conta nas duas pontas).
    var movs = (state.relMovs || []).filter(function (m) {
      var cel = m.members && m.members.celula;
      if (m.campo === 'celula') return naCel(m.valor_anterior) || naCel(m.valor_novo);
      return celConta(cel, m.member_id);
    });
    var unicos = function (lista, chave) {
      var vistos = {};
      return lista.filter(function (m) { var k = chave(m); if (vistos[k]) return false; vistos[k] = true; return true; });
    };
    var avancos = unicos(movs.filter(function (m) {
      return (m.campo === 'status_pessoa' || m.campo === 'posicao') && m.valor_anterior !== m.valor_novo &&
        (m.valor_novo === 'Frequentador Assíduo' || m.valor_novo === 'Membro');
    }), function (m) { return m.member_id + '|' + m.valor_novo + '|' + mesDe(m.data); });
    var batismos = unicos(movs.filter(function (m) { return m.campo === 'batizado' && m.valor_novo === 'Sim'; }), function (m) { return m.member_id + '|' + mesDe(m.data); });
    var perdidos = unicos(movs.filter(function (m) { return m.campo === 'situacao_saida' && m.valor_novo === 'perdido'; }), function (m) { return m.member_id + '|' + mesDe(m.data); });
    var saidas = movs.filter(function (m) { return m.campo === 'situacao_saida' && REL_SITUACOES_SAIDA.indexOf(m.valor_novo) >= 0; });
    var trocas = movs.filter(function (m) { return m.campo === 'celula'; });
    var conta = function (lista, filtro) { return lista.filter(function (x) { return filtro(x.data); }).length; };

    var kpis = {
      freq: [freqAtual, freqAntes],
      novos: [conta(novos, noPeriodo), conta(novos, noAnterior)],
      avancos: [conta(avancos, noPeriodo), conta(avancos, noAnterior)],
      batismos: [conta(batismos, noPeriodo), conta(batismos, noAnterior)],
      perdidos: [conta(perdidos, noPeriodo), conta(perdidos, noAnterior)],
    };

    // Totais no fim de cada mês. O banco só guarda a situação de hoje, então
    // cada pessoa é "voltada no tempo": parte do cadastro atual e desfaz, da
    // mais nova para a mais antiga, as mudanças registradas depois do fim
    // do mês (status, célula e situação). Antes do primeiro cadastro do
    // sistema não há como saber — esses meses ficam sem dado.
    var inicioSistema = todos.reduce(function (min, p) {
      var dia = String(p.created_at || '').slice(0, 10);
      return dia && (!min || dia < min) ? dia : min;
    }, '');
    var mudancasDe = {};
    (state.relMovs || []).forEach(function (m) {
      if (['status_pessoa', 'posicao', 'celula', 'situacao_saida'].indexOf(m.campo) < 0) return;
      (mudancasDe[m.member_id] || (mudancasDe[m.member_id] = [])).push(m);
    });
    Object.keys(mudancasDe).forEach(function (id) {
      var lista = mudancasDe[id];
      // Status: usa status_pessoa; posicao só vale para cadastros antigos
      // que não têm nenhuma mudança de status_pessoa registrada.
      var temStatus = lista.some(function (m) { return m.campo === 'status_pessoa'; });
      mudancasDe[id] = lista.filter(function (m) { return m.campo !== 'posicao' || !temStatus; })
        .sort(function (a, b) { return String(b.data).localeCompare(String(a.data)); });
    });
    var statusDaPosicao = function (pos) {
      return pos === 'Visitante' || pos === 'Frequentador Assíduo' ? pos : (pos ? 'Membro' : null);
    };
    var fimDoMes = function (chave) {
      var d = new Date(Number(chave.slice(0, 4)), Number(chave.slice(5, 7)), 0);
      var hoje = new Date();
      return relIso(d > hoje ? hoje : d);
    };
    var totaisNoFimDe = function (chave) {
      var fim = fimDoMes(chave);
      if (!inicioSistema || fim < inicioSistema) return null;
      var r = { visit: 0, fa: 0, membro: 0, kids: 0, kidsVisit: 0, kidsFa: 0, kidsMembro: 0 };
      todos.forEach(function (p) {
        var criado = String(p.created_at || '').slice(0, 10);
        if (!criado || criado > fim) return;
        var st = statusDeMembro(p), cel = p.celula, sit = p.situacao_saida || (p.active === false ? 'inativo' : 'ativo');
        (mudancasDe[p.id] || []).forEach(function (m) {
          if (String(m.data).slice(0, 10) <= fim) return;
          if (m.campo === 'status_pessoa') st = m.valor_anterior || st;
          else if (m.campo === 'posicao') st = statusDaPosicao(m.valor_anterior) || st;
          else if (m.campo === 'celula') cel = m.valor_anterior;
          else if (m.campo === 'situacao_saida') sit = m.valor_anterior || 'ativo';
        });
        if (sit !== 'ativo' || !noRecorte(p, cel)) return;
        var chaveSt = st === 'Membro' ? 'membro' : st === 'Frequentador Assíduo' ? 'fa' : 'visit';
        if (p.tipo === 'Kids e Juvenis') {
          r.kids++;
          r[chaveSt === 'membro' ? 'kidsMembro' : chaveSt === 'fa' ? 'kidsFa' : 'kidsVisit']++;
        } else {
          r[chaveSt]++;
        }
      });
      return r;
    };
    var crescimento = meses.map(totaisNoFimDe);

    // Jornada: foto de hoje de quem está ativo no recorte.
    var ativos = todos.filter(function (p) { return p.active !== false && noRecorte(p); });
    var jornada = [
      ['Pessoas na rede', ativos.length],
      ['Frequentadores e membros', ativos.filter(function (p) { var s = statusDeMembro(p); return s === 'Frequentador Assíduo' || s === 'Membro'; }).length],
      ['Membros', ativos.filter(function (p) { return statusDeMembro(p) === 'Membro'; }).length],
      ['Batizados', ativos.filter(function (p) { return p.batizado === 'Sim'; }).length],
      ['Encontro com Deus', ativos.filter(function (p) { return p.encontro === 'Sim'; }).length],
      ['Liderança', ativos.filter(function (p) { return FUNCOES_MINISTERIAIS.indexOf(funcaoDeMembro(p)) >= 0; }).length],
    ];

    // Comparativo: média por encontro de cada célula, período x anterior.
    var comparativo = esc.celulas.map(function (c) {
      var daCel = regs.filter(function (r) { return r.celula === c; });
      var media = function (lista) { return lista.length ? Math.round(lista.reduce(function (a, r) { return a + r.presentes; }, 0) / lista.length) : null; };
      var atual = media(daCel.filter(function (r) { return noPeriodo(r.data); }));
      var ant = media(daCel.filter(function (r) { return noAnterior(r.data); }));
      return { celula: c, atual: atual, anterior: ant, encontros: daCel.filter(function (r) { return noPeriodo(r.data); }).length };
    });

    // Entradas e saídas no período, por célula (ou por mês, numa célula só).
    var chaveMov = function (m) { return m.member_id + '|' + m.campo + '|' + m.valor_novo; };
    var movPor = function (filtroData, filtroCelula) {
      var entraram = novos.filter(function (p) { return filtroData(p.data) && filtroCelula(p.celula); }).length +
        unicos(trocas.filter(function (m) { return filtroData(m.data) && filtroCelula(m.valor_novo); }), chaveMov).length;
      var sairam = unicos(trocas.filter(function (m) { return filtroData(m.data) && filtroCelula(m.valor_anterior); }), chaveMov).length +
        unicos(saidas.filter(function (m) { return filtroData(m.data) && filtroCelula(m.members && m.members.celula); }), chaveMov).length;
      var perd = perdidos.filter(function (m) { return filtroData(m.data) && filtroCelula(m.members && m.members.celula); }).length;
      return { entraram: entraram, sairam: sairam, perdidos: perd };
    };
    var movimentacoes = esc.unica
      ? meses.map(function (m) {
        var r = movPor(function (iso) { return mesDe(iso) === m; }, naCel);
        r.rotulo = relMesCurto(m); r.tip = relMesLongo(m);
        return r;
      })
      : esc.celulas.map(function (c) {
        var r = movPor(noPeriodo, function (x) { return x === c; });
        r.rotulo = celulaLabel(c); r.tip = celulaLabel(c);
        return r;
      }).concat((function () {
        // Quem está no recorte mas fora de qualquer célula também entra —
        // é a liderança que responde pela rede. Só aparece quando houve
        // alguma movimentação, para não poluir.
        var r = movPor(noPeriodo, function (x) { return !x; });
        if (!r.entraram && !r.sairam && !r.perdidos) return [];
        r.rotulo = 'Discipuladores / Obreiros'; r.tip = 'Discipuladores e obreiros, sem célula própria';
        return [r];
      })());

    var perdidosLista = perdidos.filter(function (m) { return noPeriodo(m.data); }).map(function (m) {
      return {
        nome: (m.members && m.members.nome) || '—',
        celula: celulaLabel(m.members && m.members.celula),
        mes: relMesLongo(mesDe(m.data)),
        detalhe: (m.members && m.members.saida_detalhe) || '',
      };
    });

    return {
      meses: meses, antes: antes, kpis: kpis, freqSerie: freqSerie, crescimento: crescimento,
      jornada: jornada, comparativo: comparativo, movimentacoes: movimentacoes,
      perdidosSerie: meses.map(function (m) { return perdidos.filter(function (x) { return mesDe(x.data) === m; }).length; }),
      perdidosLista: perdidosLista, temFrequencia: regs.length > 0,
    };
  }

  // ---- Gráficos (SVG em texto) ----
  function relSvg(w, h, label, corpo) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '" role="img" aria-label="' + relAttr(label) + '" font-family="' + relAttr(REL_FONTE) + '" style="display:block;width:100%;height:auto;overflow:visible">' +
      '<rect x="0" y="0" width="' + w + '" height="' + h + '" fill="#ffffff"></rect>' + corpo + '</svg>';
  }

  function relTexto(x, y, txt, o) {
    o = o || {};
    return '<text x="' + x + '" y="' + y + '" font-size="' + (o.size || 12) + '" font-weight="' + (o.weight || 600) + '" fill="' + (o.cor || REL_COR.eixo) + '"' +
      (o.anchor ? ' text-anchor="' + o.anchor + '"' : '') + '>' + escHtml(txt) + '</text>';
  }

  function relEscala(max) {
    var passo = max <= 5 ? 1 : max <= 10 ? 2 : max <= 30 ? 5 : max <= 60 ? 10 : max <= 150 ? 25 : 50;
    return { max: Math.max(passo, Math.ceil(max / passo) * passo), passo: passo };
  }

  function relGrade(L, R, W, y, escala) {
    var s = '';
    for (var g = 0; g <= escala.max; g += escala.passo) {
      s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(g) + '" y2="' + y(g) + '" stroke="' + REL_COR.grade + '" stroke-width="1"></line>' +
        relTexto(L - 8, y(g) + 4, g, { anchor: 'end' });
    }
    return s;
  }

  function relSvgLinha(meses, valores) {
    var W = 560, H = 250, L = 40, R = 36, T = 18, B = 30;
    var validos = valores.filter(function (v) { return v != null; });
    var escala = relEscala(Math.max.apply(null, validos.concat([1])) * 1.15);
    var x = function (i) { return L + (meses.length === 1 ? (W - L - R) / 2 : i * (W - L - R) / (meses.length - 1)); };
    var y = function (v) { return T + (H - T - B) * (1 - v / escala.max); };
    var corpo = relGrade(L, R, W, y, escala);
    var pontos = [];
    valores.forEach(function (v, i) { if (v != null) pontos.push([x(i), y(v), v, i]); });
    if (pontos.length > 1) {
      var area = 'M' + pontos[0][0] + ',' + y(0) + pontos.map(function (p) { return ' L' + p[0] + ',' + p[1]; }).join('') + ' L' + pontos[pontos.length - 1][0] + ',' + y(0) + ' Z';
      corpo += '<path d="' + area + '" fill="' + REL_COR.linha + '" fill-opacity="0.1"></path>' +
        '<path d="' + pontos.map(function (p, k) { return (k ? 'L' : 'M') + p[0] + ',' + p[1]; }).join(' ') + '" fill="none" stroke="' + REL_COR.linha + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"></path>';
    }
    pontos.forEach(function (p, k) {
      var ultimo = k === pontos.length - 1;
      corpo += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (ultimo ? 5.5 : 4) + '" fill="' + REL_COR.linha + '" stroke="#ffffff" stroke-width="2"></circle>';
      if (ultimo) corpo += relTexto(p[0] + 9, p[1] + 4, p[2], { size: 13.5, weight: 800, cor: REL_COR.tinta });
    });
    var faixa = (W - L - R) / Math.max(1, meses.length - 1);
    meses.forEach(function (m, i) {
      corpo += relTexto(x(i), H - 9, relMesCurto(m), { anchor: 'middle' });
      var v = valores[i], ant = i ? valores[i - 1] : null;
      var tip = relMesLongo(m) + '\n' + (v == null ? 'Sem lançamentos' : v + ' presentes por semana, em média') +
        (v != null && ant != null ? '\n' + (v - ant >= 0 ? '▲ +' : '▼ ') + (v - ant) + ' em relação ao mês anterior' : '');
      corpo += '<rect x="' + (x(i) - faixa / 2) + '" y="' + T + '" width="' + faixa + '" height="' + (H - T - B) + '" fill="transparent" data-tip="' + relAttr(tip) + '"></rect>';
    });
    return relSvg(W, H, 'Frequência média por mês', corpo);
  }

  // Colunas lado a lado por mês (uma por série). `series`: [[chave, nome, cor]];
  // uma série com o 4º item `true` só aparece na dica, sem coluna.
  // Mês sem dado (antes do sistema) aparece como "—".
  function relSvgColunas(meses, linhas, todasSeries, label) {
    var W = 560, H = 260, L = 34, R = 10, T = 24, B = 30;
    var series = todasSeries.filter(function (s) { return !s[3]; });
    var todos = [];
    linhas.forEach(function (r) { if (r) series.forEach(function (s) { todos.push(r[s[0]]); }); });
    var escala = relEscala(Math.max.apply(null, todos.concat([1])) * 1.12);
    var y = function (v) { return T + (H - T - B) * (1 - v / escala.max); };
    var faixa = (W - L - R) / meses.length;
    var gap = 2;
    var larg = Math.min(26, (faixa * 0.78 - gap * (series.length - 1)) / series.length);
    var grupo = larg * series.length + gap * (series.length - 1);
    // Número em cima de cada coluna só quando cabe (até 6 meses).
    var comNumeros = meses.length <= 6;
    var corpo = relGrade(L, R, W, y, escala);
    linhas.forEach(function (r, i) {
      var cx = L + faixa * i + faixa / 2;
      corpo += relTexto(cx, H - 9, relMesCurto(meses[i]), { anchor: 'middle' });
      if (!r) {
        corpo += relTexto(cx, y(0) - 6, '—', { anchor: 'middle', size: 13, cor: REL_COR.eixo });
        corpo += '<rect x="' + (cx - faixa / 2) + '" y="' + T + '" width="' + faixa + '" height="' + (H - T - B) + '" fill="transparent" data-tip="' + relAttr(relMesLongo(meses[i]) + '\nSem dados: antes do início do sistema') + '"></rect>';
        return;
      }
      series.forEach(function (s, k) {
        var v = r[s[0]], x = cx - grupo / 2 + k * (larg + gap);
        if (v) corpo += '<rect x="' + x + '" y="' + y(v) + '" width="' + larg + '" height="' + Math.max(1, y(0) - y(v)) + '" rx="3" fill="' + s[2] + '"></rect>';
        if (comNumeros) corpo += relTexto(x + larg / 2, y(v) - 5, v, { anchor: 'middle', size: 11, weight: 800, cor: REL_COR.tinta });
      });
      var tip = relMesLongo(meses[i]) + '\n' + todasSeries.map(function (s) { return r[s[0]] + ' ' + s[1]; }).join('\n');
      corpo += '<rect x="' + (cx - faixa / 2) + '" y="' + T + '" width="' + faixa + '" height="' + (H - T - B) + '" fill="transparent" data-tip="' + relAttr(tip) + '"></rect>';
    });
    return relSvg(W, H, label, corpo);
  }

  function relSvgJornada(etapas) {
    // R guarda duas colunas à direita da barra: o número e o "% do total".
    var W = 560, rowH = 38, L = 192, R = 140, T = 4;
    var H = T + etapas.length * rowH;
    var max = Math.max(1, etapas[0][1]);
    var corpo = '';
    etapas.forEach(function (e, i) {
      var yy = T + i * rowH, w = Math.max(3, (W - L - R) * e[1] / max);
      var pct = Math.round(e[1] / max * 100);
      corpo += relTexto(L - 12, yy + 23, e[0], { anchor: 'end', size: 13, weight: 700, cor: REL_COR.tinta }) +
        '<rect x="' + L + '" y="' + (yy + 8) + '" width="' + (W - L - R) + '" height="22" rx="4" fill="' + REL_COR.grade + '"></rect>' +
        '<rect x="' + L + '" y="' + (yy + 8) + '" width="' + w + '" height="22" rx="4" fill="' + REL_COR.membro + '" fill-opacity="' + (1 - i * 0.1).toFixed(2) + '"></rect>' +
        relTexto(L + w + 8, yy + 23, e[1], { size: 13, weight: 800, cor: REL_COR.tinta }) +
        (i ? relTexto(W - 4, yy + 23, pct + '% do total', { anchor: 'end', size: 12, weight: 700, cor: REL_COR.suave }) : '') +
        '<rect x="0" y="' + yy + '" width="' + W + '" height="' + rowH + '" fill="transparent" data-tip="' + relAttr(e[0] + '\n' + e[1] + ' pessoas' + (i ? ' · ' + pct + '% do total' : '')) + '"></rect>';
    });
    return relSvg(W, H, 'Jornada das pessoas', corpo);
  }

  function relChip(x, y, texto, variacao) {
    var cor = variacao > 0 ? REL_COR.bom : variacao < 0 ? REL_COR.ruim : REL_COR.suave;
    var fundo = variacao > 0 ? REL_COR.bomFundo : variacao < 0 ? REL_COR.ruimFundo : REL_COR.neutroFundo;
    return '<rect x="' + (x - 62) + '" y="' + y + '" width="62" height="22" rx="11" fill="' + fundo + '"></rect>' +
      relTexto(x - 31, y + 15, texto, { anchor: 'middle', size: 12, weight: 800, cor: cor });
  }

  function relSvgComparativo(linhas) {
    var itens = linhas.filter(function (l) { return l.atual != null; }).sort(function (a, b) { return b.atual - a.atual; });
    var W = 560, rowH = 38, L = 156, R = 116, T = 4;
    var H = T + Math.max(1, itens.length) * rowH;
    var max = relEscala(Math.max.apply(null, itens.map(function (i) { return i.atual; }).concat([1])) * 1.05).max;
    var corpo = '';
    itens.forEach(function (it, i) {
      var yy = T + i * rowH, w = Math.max(3, (W - L - R) * it.atual / max);
      var varPct = it.anterior ? Math.round((it.atual - it.anterior) / it.anterior * 100) : null;
      corpo += relTexto(L - 12, yy + 23, relCorta(celulaLabel(it.celula), 18), { anchor: 'end', size: 13, weight: 700, cor: REL_COR.tinta }) +
        '<rect x="' + L + '" y="' + (yy + 8) + '" width="' + w + '" height="22" rx="4" fill="' + REL_COR.linha + '"></rect>' +
        relTexto(L + w + 8, yy + 23, it.atual, { size: 13, weight: 800, cor: REL_COR.tinta }) +
        (varPct == null ? relTexto(W - 4, yy + 23, 'novo', { anchor: 'end', size: 12, weight: 700, cor: REL_COR.suave })
          : relChip(W - 4, yy + 8, (varPct > 0 ? '▲ +' : varPct < 0 ? '▼ ' : '■ ') + varPct + '%', varPct)) +
        '<rect x="0" y="' + yy + '" width="' + W + '" height="' + rowH + '" fill="transparent" data-tip="' + relAttr(celulaLabel(it.celula) + '\n' + it.atual + ' presentes por encontro, em média\n' + it.encontros + ' encontros no período' +
          (it.anterior != null ? '\nAntes: ' + it.anterior + ' por encontro' : '\nSem lançamentos no período anterior')) + '"></rect>';
    });
    return relSvg(W, H, 'Comparativo de células', corpo);
  }

  function relSvgMov(linhas) {
    var W = 560, rowH = 38, L = 150, R = 58, T = 24, pad = 26;
    var H = T + Math.max(1, linhas.length) * rowH;
    var maxL = Math.max(1, Math.max.apply(null, linhas.map(function (r) { return r.sairam + r.perdidos; })));
    var maxR = Math.max(1, Math.max.apply(null, linhas.map(function (r) { return r.entraram; })));
    var unit = (W - L - R - pad * 2) / (maxL + maxR);
    var cx = L + pad + maxL * unit;
    var corpo = relTexto(cx - 6, 12, '← saíram', { anchor: 'end', size: 12, weight: 700, cor: REL_COR.suave }) +
      relTexto(cx + 6, 12, 'entraram →', { size: 12, weight: 700, cor: REL_COR.suave }) +
      relTexto(W - 4, 12, 'saldo', { anchor: 'end', size: 12, weight: 700, cor: REL_COR.suave }) +
      '<line x1="' + cx + '" x2="' + cx + '" y1="' + (T - 4) + '" y2="' + H + '" stroke="#c9d4e2" stroke-width="1"></line>';
    linhas.forEach(function (r, i) {
      var yy = T + i * rowH, y0 = yy + 8;
      var saldo = r.entraram - r.sairam - r.perdidos;
      var rot = relDuasLinhas(r.rotulo, 18);
      corpo += rot.length === 1
        ? relTexto(L - 12, yy + 23, rot[0], { anchor: 'end', size: 13, weight: 700, cor: REL_COR.tinta })
        : relTexto(L - 12, yy + 17, rot[0], { anchor: 'end', size: 12, weight: 700, cor: REL_COR.tinta }) +
          relTexto(L - 12, yy + 30, rot[1], { anchor: 'end', size: 12, weight: 700, cor: REL_COR.tinta });
      if (r.sairam) corpo += '<rect x="' + (cx - r.sairam * unit) + '" y="' + y0 + '" width="' + Math.max(1, r.sairam * unit - 1) + '" height="22" rx="3" fill="' + REL_COR.saiu + '"></rect>';
      if (r.perdidos) corpo += '<rect x="' + (cx - (r.sairam + r.perdidos) * unit) + '" y="' + y0 + '" width="' + Math.max(1, r.perdidos * unit - (r.sairam ? 2 : 1)) + '" height="22" rx="3" fill="' + REL_COR.perdido + '"></rect>';
      if (r.sairam + r.perdidos) corpo += relTexto(cx - (r.sairam + r.perdidos) * unit - 6, yy + 23, r.sairam + r.perdidos, { anchor: 'end', size: 13, weight: 800, cor: REL_COR.tinta });
      if (r.entraram) corpo += '<rect x="' + (cx + 1) + '" y="' + y0 + '" width="' + Math.max(1, r.entraram * unit - 1) + '" height="22" rx="3" fill="' + REL_COR.linha + '"></rect>';
      corpo += relTexto(cx + r.entraram * unit + 6, yy + 23, r.entraram, { size: 13, weight: 800, cor: REL_COR.tinta });
      corpo += '<rect x="' + (W - 50) + '" y="' + y0 + '" width="46" height="22" rx="11" fill="' + (saldo > 0 ? REL_COR.bomFundo : saldo < 0 ? REL_COR.ruimFundo : REL_COR.neutroFundo) + '"></rect>' +
        relTexto(W - 27, yy + 23, (saldo > 0 ? '+' : '') + saldo, { anchor: 'middle', size: 13, weight: 800, cor: saldo > 0 ? REL_COR.bom : saldo < 0 ? REL_COR.ruim : REL_COR.suave });
      corpo += '<rect x="0" y="' + yy + '" width="' + W + '" height="' + rowH + '" fill="transparent" data-tip="' + relAttr(r.tip + '\n' + r.entraram + ' entraram\n' + r.sairam + ' transferidos ou inativos\n' + r.perdidos + ' perdidos\nSaldo: ' + (saldo > 0 ? '+' : '') + saldo) + '"></rect>';
    });
    return relSvg(W, H, 'Entradas e saídas', corpo);
  }

  function relSvgPerdidos(meses, valores) {
    var W = 560, H = 170, L = 34, R = 10, T = 22, B = 30;
    var escala = relEscala(Math.max(2, Math.max.apply(null, valores)));
    var y = function (v) { return T + (H - T - B) * (1 - v / escala.max); };
    var faixa = (W - L - R) / meses.length, larg = Math.min(40, faixa * 0.5);
    var corpo = relGrade(L, R, W, y, escala);
    valores.forEach(function (v, i) {
      var cx = L + faixa * i + faixa / 2;
      if (v) {
        corpo += '<rect x="' + (cx - larg / 2) + '" y="' + y(v) + '" width="' + larg + '" height="' + (y(0) - y(v)) + '" rx="4" fill="' + REL_COR.perdido + '"></rect>' +
          relTexto(cx, y(v) - 7, v, { anchor: 'middle', size: 13, weight: 800, cor: REL_COR.tinta });
      }
      corpo += relTexto(cx, H - 9, relMesCurto(meses[i]), { anchor: 'middle' }) +
        '<rect x="' + (cx - faixa / 2) + '" y="' + T + '" width="' + faixa + '" height="' + (H - T - B) + '" fill="transparent" data-tip="' + relAttr(relMesLongo(meses[i]) + '\n' + (v ? v + (v > 1 ? ' perdidos' : ' perdido') : 'Nenhum perdido')) + '"></rect>';
    });
    return relSvg(W, H, 'Perdidos por mês', corpo);
  }

  function relSvgPresenca(pessoas, encontros) {
    var W = 560, L = 150, T = 24, rowH = 30, cel = 30;
    var H = T + Math.max(1, pessoas.length) * rowH + 4;
    var passo = (W - L - 8) / Math.max(1, encontros.length);
    var corpo = '';
    encontros.forEach(function (e, j) {
      corpo += relTexto(L + passo * j + passo / 2, 13, e.data.slice(8, 10) + '/' + e.data.slice(5, 7), { anchor: 'middle' });
    });
    pessoas.forEach(function (p, i) {
      var yy = T + i * rowH;
      var alerta = p.faltasSeguidas >= 3;
      corpo += relTexto(L - 12, yy + 18, relCorta(p.nome, 18) + (alerta ? ' ⚠' : ''), { anchor: 'end', size: 13, weight: alerta ? 800 : 700, cor: alerta ? REL_COR.ruim : REL_COR.tinta });
      p.marcas.forEach(function (v, j) {
        var x = L + passo * j + (passo - cel) / 2;
        var fill = v === true ? REL_COR.linha : '#ffffff';
        var stroke = v === true ? 'none' : (v === false ? '#c9d4e2' : '#e6ecf4');
        corpo += '<rect x="' + x + '" y="' + (yy + 3) + '" width="' + cel + '" height="' + (rowH - 7) + '" rx="6" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.5"' +
          (v == null ? ' stroke-dasharray="3 3"' : '') + ' data-tip="' + relAttr(p.nome + ' · ' + dataLabelIso(encontros[j].data) + '\n' + (v === true ? 'Presente' : v === false ? 'Faltou' : 'Ainda não estava na lista')) + '"></rect>';
      });
    });
    return relSvg(W, H, 'Presença de cada pessoa', corpo);
  }

  // ---- Tela ----
  function relTrend(atual, anterior, menorMelhor) {
    if (atual == null || anterior == null) return '<span class="rel-trend rel-trend-flat">sem base anterior</span>';
    var dif = atual - anterior;
    var bom = menorMelhor ? dif < 0 : dif > 0;
    var cls = dif === 0 ? 'flat' : (bom ? 'up' : 'down');
    return '<span class="rel-trend rel-trend-' + cls + '">' + (dif === 0 ? '■ igual' : (dif > 0 ? '▲ +' : '▼ ') + dif) + ' vs antes</span>';
  }

  function relKpi(icon, valor, label, sub, trend) {
    var cor = KPI_CORES[icon] || ['#2E4FC7', '#e6ecfb'];
    return '<div class="home-card home-kpi">' + homeIcon(icon, cor[0], cor[1]) +
      '<div class="home-kpi-texto"><div class="home-kpi-value">' + (valor == null ? '—' : valor) + '</div>' +
      '<div class="home-kpi-label">' + escHtml(label) + '</div>' + trend +
      '<div class="home-kpi-sub">' + escHtml(sub) + '</div></div></div>';
  }

  var REL_SHARE_ICON = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"></path></svg>';

  function relLegendaHtml(legenda) {
    if (!legenda || !legenda.length) return '';
    return '<div class="rel-legenda">' + legenda.map(function (l) {
      return '<span><i style="background:' + l.cor + (l.borda ? ';border:1.5px solid ' + l.borda : '') + '"></i>' + escHtml(l.label) + '</span>';
    }).join('') + '</div>';
  }

  function relCardHtml(g, extra) {
    return '<div class="home-card rel-card">' +
      '<div class="rel-card-head"><div><div class="home-card-title">' + escHtml(g.titulo) + '</div>' +
      '<div class="home-card-sub">' + escHtml(g.sub) + '</div></div>' +
      '<button type="button" class="rel-share" title="Compartilhar como imagem" aria-label="Compartilhar ' + relAttr(g.titulo) + ' como imagem" ' + cb(g.compartilhar) + '>' + REL_SHARE_ICON + '</button></div>' +
      relLegendaHtml(g.legenda) +
      // chart + lista ficam juntos: num cartão de largura inteira eles
      // passam a dividir a linha, em vez de empilhar e esticar o cartão.
      '<div class="rel-corpo">' +
      (g.vazio ? '<div class="rel-vazio">' + escHtml(g.vazio) + '</div>' : '<div class="rel-chart">' + g.svg + '</div>') +
      (extra || '') +
      '</div>' +
      (g.nota ? '<div class="rel-nota">' + escHtml(g.nota) + '</div>' : '') +
      '</div>';
  }

  function relVals(vals) {
    var souFull = vals.souFull;
    var esc = relEscopo(souFull);
    var nivel = relNivel(souFull, esc);
    var n = Number(state.relFiltros.periodo) || 6;
    var d = relDados(esc, n);
    var hier = state.celulaHierarquia || [];

    var recorte = esc.unica ? 'Célula ' + celulaLabel(esc.unica)
      : esc.disc ? 'Rede de ' + (relNomePessoa(esc.disc) || 'discipulador') : nivel.titulo;
    var periodoLabel = relPeriodoLabel(d.meses);

    // Presença por pessoa: só quando o recorte é uma célula.
    var pr = state.relPresenca;
    if (esc.unica && relPresencaPedida !== esc.unica) {
      var alvo = esc.unica;
      relPresencaPedida = alvo;
      setTimeout(function () { loadRelPresenca(alvo); }, 0);
    }

    var compartilhar = function (id) { return function () { relCompartilharImagem(id); }; };
    var graficos = {};
    graficos.freq = {
      titulo: 'Evolução da frequência', sub: 'Média de presentes por semana nas células, mês a mês',
      svg: relSvgLinha(d.meses, d.freqSerie), legenda: [],
      vazio: d.temFrequencia ? '' : 'Ainda não há lançamentos de frequência neste recorte.',
      nota: 'Fonte: lançamentos em Frequência e a planilha antiga (sem os eventos de rodízio).',
      compartilhar: compartilhar('freq'),
    };
    var semHistorico = d.crescimento.some(function (r) { return !r; });
    graficos.cresc = {
      titulo: 'Visitantes, FAs e membros por mês', sub: 'Pessoas ativas no fim de cada mês, sem Kids e Juvenis',
      svg: relSvgColunas(d.meses, d.crescimento, [
        ['visit', 'visitantes', REL_COR.visit], ['fa', 'FAs', REL_COR.fa], ['membro', 'membros', REL_COR.membro],
      ], 'Total de visitantes, FAs e membros por mês'),
      legenda: [{ cor: REL_COR.visit, label: 'Visitantes' }, { cor: REL_COR.fa, label: 'FAs' }, { cor: REL_COR.membro, label: 'Membros' }],
      nota: 'Montado a partir do cadastro de hoje e das mudanças de status, célula e situação registradas em Movimentações.' +
        (semHistorico ? ' “—” = mês antes do início do sistema.' : ''),
      compartilhar: compartilhar('cresc'),
    };
    graficos.kids = {
      titulo: 'Kids e Juvenis por mês', sub: 'Kids e Juvenis ativos no fim de cada mês',
      svg: relSvgColunas(d.meses, d.crescimento, [
        ['kids', 'Kids e Juvenis no total', REL_COR.kids], ['kidsVisit', 'visitantes', null, true],
        ['kidsFa', 'FAs', null, true], ['kidsMembro', 'membros', null, true],
      ], 'Total de Kids e Juvenis por mês'),
      legenda: [],
      nota: 'Toque numa coluna para ver quantos são visitantes, FAs e membros.' + (semHistorico ? ' “—” = mês antes do início do sistema.' : ''),
      compartilhar: compartilhar('kids'),
    };
    graficos.jornada = {
      titulo: 'Jornada: de visitante a líder', sub: 'Situação de hoje de quem está ativo no recorte',
      svg: relSvgJornada(d.jornada), legenda: [], compartilhar: compartilhar('jornada'),
    };
    if (esc.unica) {
      var ativosCel = data().filter(function (p) { return p.active !== false && p.celula === esc.unica; })
        .sort(function (a, b) { return a.nome.localeCompare(b.nome, 'pt'); });
      var encontros = (pr && pr.celula === esc.unica && pr.status === 'ok') ? pr.encontros : [];
      var pessoas = ativosCel.map(function (p) {
        var marcas = encontros.map(function (e) {
          var reg = (e.presencas_celula || []).filter(function (x) { return x.member_id === p.id; })[0];
          return reg ? !!reg.presente : null;
        });
        var faltas = 0;
        for (var k = marcas.length - 1; k >= 0 && marcas[k] === false; k--) faltas++;
        return { nome: p.nome, marcas: marcas, faltasSeguidas: faltas };
      });
      graficos.comp = {
        titulo: 'Presença de cada pessoa', sub: 'Últimos 8 encontros — em vermelho, quem faltou 3 vezes seguidas',
        svg: relSvgPresenca(pessoas, encontros),
        legenda: [{ cor: REL_COR.linha, label: 'Presente' }, { cor: '#ffffff', borda: '#c9d4e2', label: 'Faltou' }],
        vazio: (!pr || pr.celula !== esc.unica || pr.status === 'loading') ? 'Carregando a presença da célula…'
          : !encontros.length ? 'Esta célula ainda não tem encontros lançados em Frequência.'
          : !pessoas.length ? 'Ninguém ativo nesta célula.' : '',
        nota: 'Ajuda a ver quem está se afastando antes de virar perdido.',
        compartilhar: compartilhar('comp'),
      };
    } else {
      var semDados = d.comparativo.filter(function (c) { return c.atual == null; }).length;
      graficos.comp = {
        titulo: 'Comparativo de células', sub: 'Presentes por encontro, e a variação contra o período anterior',
        svg: relSvgComparativo(d.comparativo), legenda: [],
        vazio: d.comparativo.some(function (c) { return c.atual != null; }) ? '' : 'Nenhuma célula do recorte tem lançamentos no período.',
        nota: semDados ? semDados + (semDados === 1 ? ' célula sem lançamento no período ficou de fora.' : ' células sem lançamento no período ficaram de fora.') : 'Toque numa barra para ver os detalhes.',
        compartilhar: compartilhar('comp'),
      };
    }
    graficos.mov = {
      titulo: esc.unica ? 'Movimentações da célula' : 'Movimentações por célula',
      sub: esc.unica ? 'Quem entrou e quem saiu, mês a mês' : 'Quem entrou e quem saiu de cada célula no período',
      svg: relSvgMov(d.movimentacoes),
      legenda: [{ cor: REL_COR.linha, label: 'Entraram' }, { cor: REL_COR.saiu, label: 'Saíram' }, { cor: REL_COR.perdido, label: 'Perdidos' }],
      vazio: d.movimentacoes.length ? '' : 'Nenhuma célula no recorte.',
      nota: 'Entraram = cadastros novos e quem chegou de outra célula. Saíram = transferidos e inativos. À direita, o saldo.',
      compartilhar: compartilhar('mov'),
    };
    var totalPerdidos = d.perdidosSerie.reduce(function (a, b) { return a + b; }, 0);
    graficos.perd = {
      titulo: 'Perdidos',
      sub: totalPerdidos ? totalPerdidos + (totalPerdidos > 1 ? ' pessoas saíram e não seguem' : ' pessoa saiu e não segue') + ' em outra igreja no período' : 'Quem saiu e não segue em outra igreja, mês a mês',
      svg: relSvgPerdidos(d.meses, d.perdidosSerie), legenda: [],
      nota: 'Os nomes aparecem só aqui e no PDF — a imagem para o WhatsApp leva apenas os números.',
      compartilhar: compartilhar('perd'),
    };

    var ordem = ['freq', 'cresc', 'kids', 'jornada', 'comp', 'mov', 'perd'];
    relUltimo = {
      graficos: graficos, ordem: ordem, recorte: recorte, periodoLabel: periodoLabel, nivel: nivel,
      kpis: d.kpis, n: n, perdidosLista: d.perdidosLista, comparativo: d.comparativo,
    };

    var discOptions = esc.discIds.map(function (id) { return { v: id, label: relNomePessoa(id) || 'Discipulador sem nome' }; })
      .sort(function (a, b) { return a.label.localeCompare(b.label, 'pt'); });
    return {
      souFull: souFull, nivel: nivel, recorte: recorte, periodoLabel: periodoLabel, n: n, dados: d, graficos: graficos,
      carregando: state.freqEncontrosStatus === 'loading' || state.relMovsStatus === 'loading' || state.membersStatus === 'loading',
      semCelulas: !esc.base.length,
      nCelulas: esc.celulas.length,
      filtros: { periodo: String(n), discipulador: esc.disc, celula: esc.cel },
      discOptions: discOptions.length > 1 ? discOptions : [],
      celulaOptions: esc.doDisc.length > 1 ? esc.doDisc.map(function (c) { return { v: c, label: celulaLabel(c) }; }) : [],
      filtrando: !!(esc.disc || esc.cel),
      onPeriodo: function (e) { setRelFiltro('periodo', e.target.value); },
      onDisc: function (e) { setRelFiltro('discipulador', e.target.value); },
      onCelula: function (e) { setRelFiltro('celula', e.target.value); },
      limpar: function () { setState(function (s) { return { relFiltros: Object.assign({}, s.relFiltros, { discipulador: '', celula: '' }) }; }); },
      pdf: function () { relPdf(); },
      resumo: function () { relResumoWhatsapp(); },
      hierCarregada: hier.length > 0,
    };
  }

  function relHtml(v) {
    var d = v.dados;
    var html = '<div class="home">' +
      '<section class="home-hero">' +
      '<div class="home-hero-top">' +
      '<div>' +
      '<div class="home-brand">Sistema OIKOS · Relatórios</div>' +
      '<div class="home-hello">' + escHtml(v.recorte) + '</div>' +
      '<div class="home-sub">Últimos ' + v.n + ' meses · ' + escHtml(v.periodoLabel) + ', comparado com os ' + v.n + ' meses anteriores</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">' +
      '<span class="home-chip">' + escHtml(v.nivel.papel) + '</span>' +
      '<span class="home-chip home-chip-soft">' + v.nCelulas + (v.nCelulas === 1 ? ' célula' : ' células') + ' no recorte</span>' +
      '</div></div>' +
      '<div class="home-filters">' +
      '<div class="home-filter"><label for="rel-periodo">Período</label>' +
      '<select id="rel-periodo" ' + cb(v.onPeriodo, 'change') + '>' +
      opt('3', 'Últimos 3 meses', v.filtros.periodo === '3') + opt('6', 'Últimos 6 meses', v.filtros.periodo === '6') + opt('12', 'Últimos 12 meses', v.filtros.periodo === '12') +
      '</select></div>' +
      (v.discOptions.length
        ? '<div class="home-filter"><label for="rel-disc">Discipulador</label>' +
          '<select id="rel-disc" ' + cb(v.onDisc, 'change') + '>' + opt('', 'Todos', !v.filtros.discipulador) +
          v.discOptions.map(function (o) { return opt(o.v, o.label, v.filtros.discipulador === o.v); }).join('') + '</select></div>'
        : '') +
      (v.celulaOptions.length
        ? '<div class="home-filter"><label for="rel-celula">Célula</label>' +
          '<select id="rel-celula" ' + cb(v.onCelula, 'change') + '>' + opt('', 'Todas', !v.filtros.celula) +
          v.celulaOptions.map(function (o) { return opt(o.v, o.label, v.filtros.celula === o.v); }).join('') + '</select></div>'
        : '') +
      (v.filtrando ? '<button class="home-clear" ' + cb(v.limpar) + '>Limpar filtros</button>' : '') +
      '</div>' +
      '</div>' +
      '<div class="rel-acoes">' +
      '<button type="button" class="rel-btn rel-btn-claro" ' + cb(v.pdf) + '>' + escHtml(v.nivel.pdf) + ' em PDF</button>' +
      '<button type="button" class="rel-btn" ' + cb(v.resumo) + '>' + whatsappIcon + ' Resumo no WhatsApp</button>' +
      '</div>' +
      '</section>';

    if (v.semCelulas) {
      return html + '<div class="home-card home-empty">' +
        '<div class="home-card-title">Nenhuma célula vinculada a você ainda</div>' +
        '<div class="home-card-sub" style="margin-top:6px">Peça a um Pastor ou administrador para definir, em Administração, quais células estão sob a sua responsabilidade.</div></div></div>';
    }
    if (v.carregando) {
      html += '<div class="home-card" style="margin-top:16px;color:#7b8aa0;font-size:13px">Carregando os dados do relatório…</div>';
    }

    var k = d.kpis;
    html += '<div class="home-kpis rel-kpis">' +
      relKpi('rede', k.freq[0], 'Frequência média', 'presentes por semana', relTrend(k.freq[0], k.freq[1])) +
      relKpi('visit', k.novos[0], 'Novos visitantes', 'cadastros no período', relTrend(k.novos[0], k.novos[1])) +
      relKpi('fa', k.avancos[0], 'Avançaram na jornada', 'viraram FA ou membro', relTrend(k.avancos[0], k.avancos[1])) +
      relKpi('batismo', k.batismos[0], 'Batismos', 'no período', relTrend(k.batismos[0], k.batismos[1])) +
      relKpi('perdidos', k.perdidos[0], 'Perdidos', 'saíram e não seguem em outra igreja', relTrend(k.perdidos[0], k.perdidos[1], true)) +
      '</div>';

    var perdLista = d.perdidosLista.length
      ? '<div class="rel-perd-lista">' + d.perdidosLista.map(function (p) {
        return '<div class="rel-perd-row"><div><div class="rel-perd-nome">' + escHtml(p.nome) + '</div>' +
          '<div class="rel-perd-meta">' + escHtml(p.celula) + (p.detalhe ? ' · “' + escHtml(p.detalhe) + '”' : '') + '</div></div>' +
          '<div class="rel-perd-mes">' + escHtml(p.mes) + '</div></div>';
      }).join('') + '</div>'
      : '<div class="rel-ok">✓ Nenhum perdido no período.</div>';

    var g = v.graficos;
    html += '<div class="rel-grid">' +
      relCardHtml(g.freq) + relCardHtml(g.cresc) + relCardHtml(g.kids) + relCardHtml(g.jornada) + relCardHtml(g.comp) +
      relCardHtml(g.mov) + relCardHtml(g.perd, perdLista) +
      '</div></div>';
    return html;
  }

  // ---- Compartilhar ----
  function relArquivoNome(titulo) {
    var base = (titulo + ' ' + (relUltimo ? relUltimo.recorte : '')).toLowerCase()
      .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return 'oikos-' + base + '-' + hojeIso() + '.png';
  }

  function relBaixar(blob, nome) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = nome;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function relEntregar(blob, nome, titulo) {
    var file = null;
    try { file = new File([blob], nome, { type: 'image/png' }); } catch (e) { file = null; }
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: titulo }).catch(function (err) {
        if (!err || err.name !== 'AbortError') relBaixar(blob, nome);
      });
      return;
    }
    relBaixar(blob, nome);
  }

  // Imagem vertical para o WhatsApp: cabeçalho com o recorte e o período,
  // o gráfico e a legenda escrita — dá para mandar sem explicar nada.
  function relCompartilharImagem(id) {
    var g = relUltimo && relUltimo.graficos[id];
    if (!g) return;
    if (g.vazio) { window.alert(g.vazio); return; }
    var svg = g.svg.replace(/ style="[^"]*"/, '');
    var img = new Image();
    img.onload = function () {
      var W = 1080, pad = 60, cw = W - pad * 2;
      var ch = Math.round(img.height * cw / img.width);
      var legH = g.legenda.length ? 70 : 0;
      var H = pad + 34 + 70 + 44 + 36 + ch + legH + 70 + pad;
      var canvas = document.createElement('canvas');
      canvas.width = W; canvas.height = H;
      var c = canvas.getContext('2d');
      c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, H);
      c.fillStyle = '#149C88'; c.fillRect(0, 0, W, 12);
      var y = pad + 24;
      c.textBaseline = 'alphabetic';
      c.fillStyle = '#0E7A68'; c.font = '800 24px Arial, sans-serif';
      c.fillText('SISTEMA OIKOS · VIDEIRA SCS', pad, y);
      y += 64; c.fillStyle = '#14243a'; c.font = '800 50px Arial, sans-serif';
      c.fillText(g.titulo, pad, y);
      y += 46; c.fillStyle = '#6b7c93'; c.font = '600 28px Arial, sans-serif';
      c.fillText(relUltimo.recorte + ' · ' + relUltimo.periodoLabel, pad, y);
      y += 36;
      c.drawImage(img, pad, y, cw, ch);
      y += ch;
      if (g.legenda.length) {
        y += 50; var x = pad;
        c.font = '600 26px Arial, sans-serif';
        g.legenda.forEach(function (l) {
          c.fillStyle = l.cor; c.fillRect(x, y - 20, 22, 22);
          if (l.borda) { c.strokeStyle = l.borda; c.lineWidth = 2; c.strokeRect(x, y - 20, 22, 22); }
          c.fillStyle = '#44546a'; c.fillText(l.label, x + 32, y);
          x += 32 + c.measureText(l.label).width + 36;
        });
      }
      y += 60; c.fillStyle = '#8a99ab'; c.font = '600 22px Arial, sans-serif';
      c.fillText('Gerado em ' + new Date().toLocaleDateString('pt-BR') + ' pelo Sistema OIKOS', pad, y);
      try {
        canvas.toBlob(function (blob) {
          if (!blob) { window.alert('Não foi possível gerar a imagem neste navegador.'); return; }
          relEntregar(blob, relArquivoNome(g.titulo), g.titulo);
        }, 'image/png');
      } catch (e) {
        window.alert('Este navegador bloqueou a geração da imagem. Use o PDF ou tente pelo Chrome.');
      }
    };
    img.onerror = function () { window.alert('Não foi possível gerar a imagem neste navegador.'); };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  function relKpiTexto(label, par, menorMelhor) {
    var atual = par[0], ant = par[1];
    var txt = label + ': *' + (atual == null ? '—' : atual) + '*';
    if (atual != null && ant != null && atual !== ant) txt += ' (' + (atual > ant ? '+' : '') + (atual - ant) + ' vs período anterior)';
    return txt;
  }

  // Números em texto, sem nomes, para colar em qualquer conversa.
  function relResumoWhatsapp() {
    if (!relUltimo) return;
    var k = relUltimo.kpis;
    var linhas = [
      '*Relatório Oikos — ' + relUltimo.recorte + '*',
      'Últimos ' + relUltimo.n + ' meses (' + relUltimo.periodoLabel + ')',
      '',
      '• ' + relKpiTexto('Frequência média por semana', k.freq),
      '• ' + relKpiTexto('Novos visitantes', k.novos),
      '• ' + relKpiTexto('Avançaram na jornada', k.avancos),
      '• ' + relKpiTexto('Batismos', k.batismos),
      '• ' + relKpiTexto('Perdidos', k.perdidos, true),
      '',
      'Gerado pelo Sistema OIKOS',
    ];
    window.open('https://wa.me/?text=' + encodeURIComponent(linhas.join('\n')), '_blank');
  }

  // Relatório completo para a reunião: indicadores, todos os gráficos e
  // os nomes dos perdidos (que não vão na imagem do WhatsApp).
  function relPdf() {
    if (!relUltimo) return;
    var u = relUltimo, k = u.kpis;
    var kpi = function (label, par) {
      return '<div class="kpi"><span>' + escHtml(label) + '</span><b>' + (par[0] == null ? '—' : par[0]) + '</b>' +
        '<small>antes: ' + (par[1] == null ? '—' : par[1]) + '</small></div>';
    };
    var body = '<style>.kpi span{font-size:11px;color:#6b7c93}.kpi small{font-size:10px;color:#8a99ab}' +
      '.graf{page-break-inside:avoid;margin:0 0 22px}.graf h2{font-size:14px;margin:0 0 2px}.graf p{font-size:11px;color:#6b7c93;margin:0 0 8px}' +
      '.leg{font-size:11px;color:#44546a;margin-top:6px}.leg i{display:inline-block;width:9px;height:9px;border-radius:2px;margin:0 5px 0 12px}' +
      '.graf svg{max-width:640px}</style>' +
      '<div class="kpis">' + kpi('Frequência média / semana', k.freq) + kpi('Novos visitantes', k.novos) +
      kpi('Avançaram na jornada', k.avancos) + kpi('Batismos', k.batismos) + kpi('Perdidos', k.perdidos) + '</div>';
    u.ordem.forEach(function (id) {
      var g = u.graficos[id];
      body += '<div class="graf"><h2>' + escHtml(g.titulo) + '</h2><p>' + escHtml(g.sub) + '</p>' +
        (g.vazio ? '<p>' + escHtml(g.vazio) + '</p>' : g.svg) +
        (g.legenda.length ? '<div class="leg">' + g.legenda.map(function (l) { return '<i style="background:' + l.cor + (l.borda ? ';border:1px solid ' + l.borda : '') + '"></i>' + escHtml(l.label); }).join('') + '</div>' : '') +
        '</div>';
      if (id === 'perd' && u.perdidosLista.length) {
        body += '<table><thead><tr><th>Perdido</th><th>Célula</th><th>Mês</th><th>Motivo anotado</th></tr></thead><tbody>' +
          u.perdidosLista.map(function (p) {
            return '<tr><td>' + escHtml(p.nome) + '</td><td>' + escHtml(p.celula) + '</td><td>' + escHtml(p.mes) + '</td><td>' + escHtml(p.detalhe || '—') + '</td></tr>';
          }).join('') + '</tbody></table>';
      }
    });
    var subtitulo = u.recorte + ' · últimos ' + u.n + ' meses (' + u.periodoLabel + '), comparado com os ' + u.n + ' anteriores · gerado em ' + new Date().toLocaleString('pt-BR');
    openPrintable(printableShell('Relatório — ' + u.recorte, subtitulo, body));
  }

  // Dica dos gráficos: um só balão, fora do #app (que é redesenhado a
  // cada mudança de estado), seguindo o mouse ou o toque.
  function relIniciarDicas() {
    var tip = document.createElement('div');
    tip.className = 'rel-tip';
    tip.hidden = true;
    document.body.appendChild(tip);
    var mover = function (e) {
      var alvo = e.target && e.target.closest ? e.target.closest('[data-tip]') : null;
      if (!alvo) { tip.hidden = true; return; }
      tip.textContent = alvo.getAttribute('data-tip');
      tip.hidden = false;
      var r = tip.getBoundingClientRect();
      var left = Math.min(window.innerWidth - r.width - 8, Math.max(8, e.clientX + 14));
      var top = e.clientY - r.height - 12;
      if (top < 8) top = e.clientY + 18;
      tip.style.left = left + 'px';
      tip.style.top = top + 'px';
    };
    document.addEventListener('pointermove', mover);
    document.addEventListener('pointerdown', mover);
    window.addEventListener('scroll', function () { tip.hidden = true; }, true);
  }

  var PAGE_HEADERS = {
    cadastro: ['Cadastro de Membros', 'Pessoas, indicadores e gráficos da rede'],
    freq: ['Frequência', 'Lançamento semanal da célula e do culto'],
    ia: ['Oikos IA', 'Pergunte em português sobre os dados da rede'],
    trilho: ['Trilho do Vencedor', 'Ceifeiros, Maturidade, CTL e Seminário Pastoral'],
    mov: ['Movimentações', 'Histórico de mudanças, perdidos e inativos'],
    novo: ['Novo Cadastro', 'Preencha os dados da pessoa. Fica salvo no banco e soma aos totais e gráficos.'],
    editar: ['Editar Cadastro', 'Mudanças de célula, posição, batismo ou encontro ficam registradas em Movimentações.'],
    hierarquia: ['Administração', 'Células, liderança e quem responde por cada célula'],
    mural: ['Mural de Avisos QG', 'Avisos rápidos do Pastor e da Administração para a liderança'],
    esbocos: ['Palavras do Culto', 'Repositório de esboços em PDF — a mesma palavra do culto e da célula'],
    encontro: ['Encontro com Deus', 'Palavras e materiais de cada edição, organizados por edição'],
    minhacelula: ['Dados da Célula', 'Nome, dia e horário — da sua célula, ou de toda a sua rede de discipulado'],
  };

  function pageHeaderHtml(vals) {
    var key = vals.isNovo ? (vals.isEditingMembro ? 'editar' : 'novo')
      : vals.isFreq ? 'freq' : vals.isIa ? 'ia'
      : vals.isTrilho ? 'trilho'
      : vals.isMural ? 'mural' : vals.isEsbocos ? 'esbocos' : vals.isEncontro ? 'encontro'
      : vals.isMov ? 'mov' : vals.isHierarquia ? 'hierarquia' : vals.isMinhaCelula ? 'minhacelula' : 'cadastro';
    var h = PAGE_HEADERS[key];
    return '<section class="home-hero page-hero">' +
      '<div class="home-brand">Sistema OIKOS</div>' +
      '<div class="page-hero-title">' + escHtml(h[0]) + '</div>' +
      '<div class="home-sub">' + escHtml(h[1]) + '</div>' +
      '</section>';
  }

  function personRow(p) {
    return '<tr ' + cb(p.onSelect) + ' data-hover style="cursor:pointer;border-bottom:1px solid #f0f4f9">' +
      '<td style="padding:11px 12px;text-align:right;color:#8a99ab;font-variant-numeric:tabular-nums">' + escHtml(p.numeroLabel) + '</td>' +
      '<td style="padding:11px 22px;font-weight:600;color:#14243a">' + escHtml(p.nome) + '</td>' +
      '<td style="padding:11px 12px;color:#4a5b70">' + escHtml(p.celulaLabel) + '</td>' +
      '<td style="padding:11px 12px;color:#4a5b70">' + escHtml(p.posicao) + '</td>' +
      '<td style="padding:11px 12px;text-align:center"><span style="display:inline-block;padding:2px 10px;border-radius:20px;font-size:11.5px;font-weight:600;background:' + p.batBg + ';color:' + p.batFg + '">' + escHtml(p.batizado) + '</span></td>' +
      '<td style="padding:11px 12px;text-align:center"><span style="display:inline-block;padding:2px 10px;border-radius:20px;font-size:11.5px;font-weight:600;background:' + p.encBg + ';color:' + p.encFg + '">' + escHtml(p.encontro) + '</span></td>' +
      '<td style="padding:11px 12px;text-align:center;color:#4a5b70;font-variant-numeric:tabular-nums">' + escHtml(p.nascLabel) + '</td>' +
      '<td style="padding:11px 22px;text-align:right;color:#4a5b70;font-variant-numeric:tabular-nums">' + escHtml(p.idadeLabel) + '</td></tr>';
  }

  function detailDrawerHtml(vals) {
    var sel = vals.sel;
    return '<div ' + cb(vals.closeDetail) + ' style="position:fixed;inset:0;background:rgba(20,36,58,.34);z-index:40;display:flex;justify-content:flex-end">' +
      '<div ' + cb(vals.stop) + ' style="width:380px;max-width:92vw;height:100%;background:#fff;box-shadow:-8px 0 30px rgba(20,36,58,.2);overflow:auto;padding:26px 26px 40px">' +
      '<div style="display:flex;justify-content:space-between;align-items:flex-start">' +
      '<div style="width:54px;height:54px;border-radius:50%;background:linear-gradient(150deg,#149C88,#1B2344);color:#fff;display:flex;align-items:center;justify-content:center;font-family:\'Spectral\',serif;font-weight:700;font-size:20px">' + escHtml(sel.initials) + '</div>' +
      '<button ' + cb(vals.closeDetail) + ' style="border:none;background:#eef2f7;width:32px;height:32px;border-radius:8px;cursor:pointer;color:#6b7c93;font-size:16px">✕</button>' +
      '</div>' +
      '<h2 style="font-family:\'Spectral\',serif;font-weight:700;font-size:21px;margin:16px 0 3px;line-height:1.2">' + escHtml(sel.nome) + '</h2>' +
      '<div style="font-size:13px;color:#6b7c93;margin-bottom:14px">' + escHtml(sel.posicao) + ' · ' + escHtml(sel.tipo) + '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px">' +
      (sel.podeEditar
        ? '<button ' + cb(sel.onEdit) + ' style="padding:9px 14px;border:1px solid #d4deea;border-radius:9px;background:#fff;font-size:12.5px;color:#1B2344;font-weight:600;cursor:pointer">Editar cadastro</button>'
        : '') +
      (vals.souAdminSistema
        ? '<button ' + cb(sel.onExcluir) + (sel.excluindo ? ' disabled' : '') + ' style="padding:9px 14px;border:1px solid #f3c6c6;border-radius:9px;background:#fff;font-size:12.5px;color:#B0281E;font-weight:600;cursor:pointer">' + (sel.excluindo ? 'Excluindo…' : 'Excluir') + '</button>'
        : '') +
      '</div>' +
      '<div style="display:flex;flex-direction:column;gap:1px;background:#eef2f7;border-radius:12px;overflow:hidden">' +
      sel.fields.map(function (f) {
        return '<div style="display:flex;justify-content:space-between;gap:12px;padding:12px 15px;background:#fff">' +
          '<div style="font-size:12.5px;color:#6b7c93">' + escHtml(f.label) + '</div>' +
          '<div style="font-size:13px;color:#14243a;font-weight:600;text-align:right">' + escHtml(f.value) + '</div></div>';
      }).join('') +
      '</div>' +
      '<div style="font-family:\'Spectral\',serif;font-weight:600;font-size:14px;margin:22px 0 10px">Histórico</div>' +
      (sel.historico.length
        ? '<div style="display:flex;flex-direction:column;gap:10px">' +
          sel.historico.map(function (h) {
            return '<div style="padding:10px 12px;background:#f5f8fc;border-radius:9px">' +
              '<div style="font-size:11px;color:#6b7c93;font-weight:600">' + escHtml(h.data) + ' · ' + escHtml(h.campoLabel) + '</div>' +
              '<div style="font-size:12.5px;color:#14243a;margin-top:2px">' + escHtml(h.desc) + '</div></div>';
          }).join('') +
          '</div>'
        : '<div style="font-size:12.5px;color:#6b7c93">Sem registros ainda.</div>') +
      '<div style="margin-top:14px;display:flex;gap:8px">' +
      '<input type="text" id="nota-input" value="' + escHtml(sel.novaNota) + '" ' + cb(sel.onNota, 'input') + ' placeholder="Adicionar nota…" style="flex:1;padding:9px 12px;border:1px solid #d4deea;border-radius:9px;font-size:13px">' +
      '<button ' + cb(sel.registrarNota) + ' style="padding:9px 14px;border:none;border-radius:9px;background:#1B2344;color:#fff;font-size:12.5px;font-weight:600;cursor:pointer">Adicionar</button>' +
      '</div>' +
      '</div></div>';
  }

  function selectField(label, cbAttr, options, current, placeholder) {
    return '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">' + escHtml(label) + '</label>' +
      '<select ' + cbAttr + (placeholder ? ' required' : '') + ' style="width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;background:#fff">' +
      (placeholder ? opt('', placeholder, current === '') : '') +
      options.map(function (o) { return opt(o.v, o.label, current === o.v); }).join('') +
      '</select></div>';
  }

  // Como selectField, mas a opção em branco nunca é "required" — pra
  // campos opcionais de verdade (ex: discipulador/obreiro responsável
  // ainda não definido).
  function optionalSelectField(label, cbAttr, options, current, emptyLabel) {
    return '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">' + escHtml(label) + '</label>' +
      '<select ' + cbAttr + ' style="width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;background:#fff">' +
      opt('', emptyLabel || 'Nenhum', current === '') +
      options.map(function (o) { return opt(o.v, o.label, current === o.v); }).join('') +
      '</select></div>';
  }

  function simNaoField(label, cbAttr, current) {
    return selectField(label, cbAttr, [{ v: 'Não', label: 'Não' }, { v: 'Sim', label: 'Sim' }], current);
  }

  // Vínculo de cônjuge — só aparece com estado civil "Casado (a)".
  // É opcional; ao salvar, o cônjuge herda célula e situação.
  function conjugeField(vals, f) {
    var selecionado = f.conjugeId
      ? '<div style="display:flex;align-items:center;gap:10px;margin-top:5px;padding:10px 12px;border:1px solid #d3e7dd;border-radius:9px;background:#f2f9f6">' +
        '<div style="flex:1;font-size:13.5px;font-weight:600;color:#237a5a">' + escHtml(f.conjugeNome || 'Cônjuge vinculado') + '</div>' +
        '<button type="button" ' + cb(vals.limparConjuge) + ' style="border:none;background:none;padding:0;color:#6b7c93;font-size:12px;font-weight:600;cursor:pointer">Remover</button>' +
        '</div>'
      : '<input type="text" id="novo-conjuge" value="' + escHtml(f.conjugeQuery || '') + '" ' + cb(vals.onNF('conjugeQuery'), 'input') + ' placeholder="Buscar pelo nome…" style="width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box">' +
        (vals.conjugeBusca.length
          ? '<div style="margin-top:8px;max-height:160px;overflow:auto;display:flex;flex-direction:column;gap:5px">' +
            vals.conjugeBusca.map(function (m) {
              return '<button type="button" ' + cb(vals.pickConjuge(m)) + ' style="text-align:left;padding:8px 10px;border:1px solid #e2e9f2;border-radius:8px;background:#fff;cursor:pointer;font-size:12.5px">' +
                '<b style="color:#14243a">' + escHtml(m.nome) + '</b> <span style="color:#6b7c93">· ' + escHtml(m.posicao) + (m.celula ? ' · ' + escHtml(celulaLabel(m.celula)) : '') + '</span></button>';
            }).join('') + '</div>'
          : ((f.conjugeQuery || '').trim() ? '<div style="margin-top:8px;font-size:12.5px;color:#6b7c93">Ninguém encontrado.</div>' : ''));

    return '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Cônjuge <span style="font-weight:500;color:#8a99ab">(opcional)</span></label>' +
      selecionado +
      '<div style="font-size:11.5px;color:#8a99ab;margin-top:6px">Ao salvar, o cônjuge passa a ter a mesma célula, posição, situação e nível de acesso deste cadastro.</div></div>';
  }

  function novoHtml(vals) {
    var f = vals.novoForm;
    var editing = vals.isEditingMembro;
    // Título e explicação ficam no cabeçalho da página (pageHeaderHtml).
    var html = '<div style="max-width:720px;margin:18px auto 60px">';

    if (vals.novoSalvo && !editing) {
      html += '<div style="background:#e2f2ea;color:#237a5a;border-radius:9px;padding:10px 14px;font-size:13px;font-weight:600;margin-bottom:16px">Pessoa cadastrada com sucesso.</div>';
    }
    if (vals.novoError) {
      html += '<div style="background:#f7e2e2;color:#a02020;border-radius:9px;padding:10px 14px;font-size:13px;font-weight:600;margin-bottom:16px">Erro: ' + escHtml(vals.novoError) + '</div>';
    }

    html += '<div style="background:#fff;border:1px solid #e2e9f2;border-radius:14px;padding:24px;box-shadow:0 1px 2px rgba(20,36,58,.04);display:flex;flex-direction:column;gap:16px">' +
      '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Nome completo</label>' +
      '<input type="text" id="novo-nome" value="' + escHtml(f.nome) + '" ' + cb(vals.onNF('nome'), 'input') + ' placeholder="Nome da pessoa" style="width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box" /></div>' +

      '<div class="grid-form2">' +
      selectField('Tipo de cadastro', cb(vals.onNF('tipo'), 'change'), TIPO_OPTIONS, f.tipo) +
      (celulaObrigatoria(posicaoDe(f.status, f.funcao))
        // "Sem célula definida" é uma escolha de verdade, não um campo
        // esquecido: quem fica assim entra na fila de Administração →
        // Sem célula, pro administrador alocar depois. Só acesso total
        // tem essa opção — a RLS (pode_ver_celula) não deixa um líder
        // criar nem enxergar alguém sem célula, e ele perderia a pessoa
        // de vista na hora. Pros outros, a célula continua obrigatória.
        ? (vals.souFull
          ? optionalSelectField('Célula', cb(vals.onNF('celula'), 'change'), vals.celulaOptionsForm, f.celula, 'Sem célula definida')
          : selectField('Célula', cb(vals.onNF('celula'), 'change'), vals.celulaOptionsForm, f.celula, f.celula ? undefined : 'Selecionar'))
        : '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Célula</label>' +
          '<div style="margin-top:5px;padding:10px 12px;border:1px dashed #d4deea;border-radius:9px;font-size:12.5px;color:#8a99ab">Não se aplica a esta posição</div></div>') +
      '</div>' +

      // Jornada e função são coisas diferentes: a pessoa anda
      // Visitante → FA → Membro, e sobre isso pode receber uma função.
      '<div class="grid-form2">' +
      selectField('Status na igreja', cb(vals.onNF('status'), 'change'), STATUS_OPTIONS, f.status) +
      optionalSelectField('Função ministerial', cb(vals.onNF('funcao'), 'change'), FUNCAO_OPTIONS, f.funcao, 'Nenhuma') +
      '</div>' +
      (f.funcao === 'Anfitrião' && f.status !== 'Membro'
        ? '<div style="background:#faf1de;color:#a1780f;border-radius:12px;padding:10px 14px;font-size:12.5px;font-weight:600">Anfitrião precisa estar como Membro.</div>'
        : '') +
      '<div class="grid-form2">' +
      optionalSelectField('Supervisor direto (opcional)', cb(vals.onNF('supervisorId'), 'change'), vals.supervisorOptions, f.supervisorId, 'Nenhum') +
      selectField('Estado civil', cb(vals.onNF('civil'), 'change'), [
        { v: 'Solteiro (a)', label: 'Solteiro(a)' }, { v: 'Casado (a)', label: 'Casado(a)' }, { v: 'Amasiado (a)', label: 'Amasiado(a)' },
        { v: 'Divorciado(a)', label: 'Divorciado(a)' }, { v: 'Viuvo (a)', label: 'Viúvo(a)' }
      ], f.civil) +
      '</div>' +

      (f.civil === 'Casado (a)' ? conjugeField(vals, f) : '') +

      '<div class="grid-form2">' +
      '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Data de nascimento' + (editing ? '' : ' *') + '</label>' +
      '<input type="date" id="novo-nasc"' + (editing ? '' : ' required') + ' value="' + escHtml(f.nasc) + '" style="width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box" />' +
      (editing ? '' : '<div style="font-size:11px;color:#8a99ab;margin-top:4px">Obrigatória para evitar cadastro duplicado.</div>') +
      '</div>' +
      '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Telefone de contato</label>' +
      '<input type="text" id="novo-tel" value="' + escHtml(f.tel) + '" ' + cb(vals.onNF('tel'), 'input') + ' placeholder="(00) 00000-0000" style="width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box" /></div>' +
      '</div>' +

      // type=text + inputmode=email: com type=email o cursor pula a cada
      // tecla, porque a tela é redesenhada enquanto se digita.
      '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">E-mail (opcional)</label>' +
      '<input type="text" inputmode="email" autocomplete="email" autocapitalize="none" id="novo-email" value="' + escHtml(f.email || '') + '" ' + cb(vals.onNF('email'), 'input') + ' placeholder="nome@email.com" style="width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box" />' +
      '<div style="font-size:11.5px;color:#8a99ab;margin-top:4px">Só contato. O acesso ao sistema continua sendo criado em Administração.</div></div>' +

      '<div class="grid-form2">' +
      simNaoField('Foi batizado?', cb(vals.onNF('batizado'), 'change'), f.batizado) +
      simNaoField('Já fez o Encontro com Deus?', cb(vals.onNF('encontro'), 'change'), f.encontro) +
      '</div>' +

      '<div style="font-size:12px;color:#6b7c93;font-weight:600;margin-top:6px">Trilho do Vencedor</div>' +
      '<div class="grid-form4">' +
      simNaoField('Ceifeiros', cb(vals.onNF('ceifeiros'), 'change'), f.ceifeiros) +
      simNaoField('Maturidade', cb(vals.onNF('maturidade'), 'change'), f.maturidade) +
      simNaoField('CTL', cb(vals.onNF('ctl'), 'change'), f.ctl) +
      simNaoField('Seminário Pastoral', cb(vals.onNF('seminario'), 'change'), f.seminario) +
      '</div>' +

      (editing ? (
        '<div style="font-size:12px;color:#6b7c93;font-weight:600;margin-top:6px">Saída da rede</div>' +
        '<div class="grid-form2">' +
        selectField('Situação', cb(vals.onNF('situacao'), 'change'), SITUACAO_OPTIONS, f.situacao) +
        '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Detalhe (opcional)</label>' +
        '<input type="text" id="novo-saida-detalhe" value="' + escHtml(f.saidaDetalhe) + '" ' + cb(vals.onNF('saidaDetalhe'), 'input') + ' placeholder="Ex: célula/rede/igreja para onde foi" style="width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box" /></div>' +
        '</div>'
      ) : '') +

      '<div style="display:flex;gap:10px;margin-top:8px">' +
      '<button ' + cb(vals.submitNovoMembro) + (vals.novoSaving ? ' disabled' : '') + ' style="flex:1;padding:12px;border:none;border-radius:9px;background:#1B2344;color:#fff;font-size:14px;font-weight:700;cursor:pointer">' + (vals.novoSaving ? 'Salvando…' : (editing ? 'Salvar alterações' : 'Cadastrar pessoa')) + '</button>' +
      (editing ? '<button ' + cb(vals.cancelEditMembro) + ' style="padding:12px 18px;border:1px solid #d4deea;border-radius:9px;background:#fff;color:#6b7c93;font-size:14px;font-weight:600;cursor:pointer">Cancelar</button>' : '') +
      '</div>' +
      '</div></div>';

    return html;
  }

  function trilhoHtml(vals) {
    var courseValues = { ceifeiros: 'Ceifeiros', maturidade: 'Maturidade', ctl: 'CTL', seminario: 'Seminário Pastoral' };
    var html = '<div>';

    html += '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:18px 0 20px">' +
      '<select ' + cb(vals.onTCelula, 'change') + ' style="padding:10px 12px;border:1px solid #d4deea;border-radius:9px;background:#fff;font-size:13px;color:#14243a;font-weight:500;cursor:pointer">' +
      opt('', 'Todos os líderes / células', vals.trilhoFilters.celula === '') +
      vals.trilhoCelulaOptions.map(function (o) { return opt(o.v, o.label, vals.trilhoFilters.celula === o.v); }).join('') +
      '</select>' +
      '<select ' + cb(vals.onTCurso, 'change') + ' style="padding:10px 12px;border:1px solid #d4deea;border-radius:9px;background:#fff;font-size:13px;color:#14243a;font-weight:500;cursor:pointer">' +
      opt('', 'Todos os cursos', vals.trilhoFilters.curso === '') +
      Object.keys(courseValues).map(function (k2) { return opt(k2, courseValues[k2], vals.trilhoFilters.curso === k2); }).join('') +
      '</select>' +
      '<button ' + cb(vals.clearTFilters) + ' style="padding:10px 14px;border:1px solid #d4deea;border-radius:9px;background:#fff;font-size:13px;color:#6b7c93;font-weight:600;cursor:pointer">Limpar</button>' +
      '</div>';

    html += '<div class="grid-kpi4" style="margin-bottom:16px">' +
      vals.trilhoKpis.map(function (k) {
        return '<div style="background:#fff;border:1px solid #e2e9f2;border-radius:14px;padding:16px 18px;box-shadow:0 1px 2px rgba(20,36,58,.04)">' +
          '<div style="font-size:11px;text-transform:uppercase;letter-spacing:.1em;color:#6b7c93;font-weight:600">' + escHtml(k.label) + '</div>' +
          '<div style="display:flex;align-items:baseline;gap:6px;margin-top:6px"><div style="font-family:\'Spectral\',serif;font-weight:700;font-size:32px;color:' + k.color + ';line-height:1.1">' + k.pct + '</div><div style="font-size:13px;color:#6b7c93">%</div></div>' +
          '<div style="font-size:12px;color:#6b7c93;margin-top:2px">' + k.done + ' de ' + k.total + ' adultos e jovens concluíram</div></div>';
      }).join('') +
      '</div>';

    html += '<div style="background:#fff;border:1px solid #e2e9f2;border-radius:14px;padding:20px 22px;box-shadow:0 1px 2px rgba(20,36,58,.04);margin-bottom:16px">' +
      '<div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:4px">' +
      '<div style="font-family:\'Spectral\',serif;font-weight:600;font-size:16px">Volume de pessoas por curso, por célula</div>' +
      '<div style="font-size:11px;color:#6b7c93;display:flex;gap:14px">' +
      vals.trilhoCourses.map(function (tc) { return '<span><b style="color:' + tc.color + '">■</b> ' + escHtml(tc.label) + '</span>'; }).join('') +
      '</div></div>' +
      '<div style="font-size:12.5px;color:#6b7c93;margin-bottom:16px">Quantidade de adultos e jovens que concluíram cada curso, empilhado por célula · clique no nome para filtrar</div>' +
      '<div style="display:flex;flex-direction:column;gap:13px">' +
      vals.trilhoStackedBars.map(function (c) {
        return '<div ' + cb(c.onClick) + ' style="cursor:pointer;padding:4px 5px;border-radius:8px;background:' + c.bg + '">' +
          '<div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:5px">' +
          '<div style="font-size:13px;color:#14243a;font-weight:' + c.weight + '">' + escHtml(c.label) + '</div>' +
          '<div style="font-size:12px;color:#6b7c93">' + escHtml(c.summary) + '</div></div>' +
          '<div style="height:20px;background:#eef2f7;border-radius:6px;overflow:hidden;display:flex;width:' + c.totalW + '">' +
          c.segs.map(function (s) { return '<div title="' + escHtml(s.title) + '" style="height:100%;width:' + s.w + ';background:' + s.color + '"></div>'; }).join('') +
          '</div></div>';
      }).join('') +
      '</div></div>';

    html += '<div style="background:#fff;border:1px solid #e2e9f2;border-radius:14px;box-shadow:0 1px 2px rgba(20,36,58,.04);overflow:hidden">' +
      '<div style="display:flex;align-items:baseline;justify-content:space-between;padding:18px 22px 14px">' +
      '<div style="font-family:\'Spectral\',serif;font-weight:600;font-size:16px">Cursos por pessoa <span style="color:#6b7c93;font-weight:500;font-family:\'Libre Franklin\'">· ' + vals.trilhoRows.length + ' adultos e jovens</span></div>' +
      '<div style="display:flex;gap:8px">' +
      '<button ' + cb(vals.shareTrilhoWhatsapp) + ' style="display:flex;align-items:center;gap:6px;padding:8px 14px;border:1px solid #d4deea;border-radius:9px;background:#fff;font-size:12.5px;color:#1B2344;font-weight:600;cursor:pointer">' + whatsappIcon + ' WhatsApp</button>' +
      '<button ' + cb(vals.downloadTrilhoPdf) + ' style="display:flex;align-items:center;gap:6px;padding:8px 14px;border:1px solid #d4deea;border-radius:9px;background:#fff;font-size:12.5px;color:#1B2344;font-weight:600;cursor:pointer"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#1B2344" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg> Baixar PDF</button>' +
      '</div></div>' +
      '<div class="table-scroll" style="max-height:440px;overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:13px"><thead>' +
      '<tr style="position:sticky;top:0;background:#f5f8fc;z-index:1">' +
      '<th style="text-align:left;padding:10px 22px;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;border-bottom:1px solid #e2e9f2">Nome</th>' +
      '<th style="text-align:left;padding:10px 12px;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;border-bottom:1px solid #e2e9f2">Célula</th>' +
      '<th style="text-align:left;padding:10px 22px;font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;border-bottom:1px solid #e2e9f2">Cursos concluídos</th>' +
      '</tr></thead><tbody>' +
      vals.trilhoRows.map(function (t) {
        return '<tr style="border-bottom:1px solid #f0f4f9">' +
          '<td style="padding:11px 22px;font-weight:600;color:#14243a">' + escHtml(t.nome) + '</td>' +
          '<td style="padding:11px 12px;color:#4a5b70">' + escHtml(t.celulaLabel) + '</td>' +
          '<td style="padding:11px 22px;color:#4a5b70">' + escHtml(t.cursosLabel) + '</td></tr>';
      }).join('') +
      '</tbody></table></div></div>';

    html += '</div>';
    return html;
  }

  // Tabela usada pelas duas listas de quem está fora da contagem
  // (Inativos e Transferidos/perdidos). A linha abre a ficha do membro.
  function foraDaContagemTabela(rows, vazioTexto) {
    var th = function (label, align, padding) {
      return '<th style="text-align:' + align + ';padding:9px ' + padding + ';font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;border-bottom:1px solid #e2e9f2">' + label + '</th>';
    };
    if (!rows.length) return '<div style="padding:20px 22px;font-size:12.5px;color:#6b7c93">' + escHtml(vazioTexto) + '</div>';
    // A coluna de ação só existe quando alguma linha tem ação (hoje, só
    // "Tirar da célula" na lista de Inativos, para quem é admin).
    var temAcao = rows.some(function (r) { return !!r.onAcao; });
    return '<div class="table-scroll" style="max-height:300px;overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:13px"><thead>' +
      '<tr style="position:sticky;top:0;background:#f5f8fc;z-index:1">' +
      th('Nº', 'right', '12px') + th('Nome', 'left', '22px') + th('Posição', 'left', '12px') +
      th('Situação', 'left', '12px') + th('Detalhe', 'left', '22px') + (temAcao ? th('', 'right', '22px') : '') +
      '</tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr ' + cb(r.onSelect) + ' data-hover style="cursor:pointer;border-bottom:1px solid #f0f4f9">' +
          '<td style="padding:9px 12px;text-align:right;color:#8a99ab;font-variant-numeric:tabular-nums">' + escHtml(r.numeroLabel) + '</td>' +
          '<td style="padding:9px 22px;font-weight:600;color:#14243a">' + escHtml(r.nome) + ' <span style="font-weight:500;color:#6b7c93">· ' + escHtml(r.celulaLabel) + '</span></td>' +
          '<td style="padding:9px 12px;color:#4a5b70">' + escHtml(r.posicao) + '</td>' +
          '<td style="padding:9px 12px;color:#4a5b70">' + escHtml(r.situacaoLabel) + '</td>' +
          '<td style="padding:9px 22px;color:#4a5b70">' + escHtml(r.detalhe) + '</td>' +
          (temAcao
            ? '<td style="padding:6px 22px;text-align:right">' + (r.onAcao
              ? '<button type="button" ' + cb(r.onAcao) + ' style="padding:6px 12px;border:1px solid #d4deea;border-radius:9px;background:#fff;font-family:inherit;font-size:12px;color:#1B2344;font-weight:700;cursor:pointer;white-space:nowrap">' + escHtml(r.acaoLabel) + '</button>'
              : '') + '</td>'
            : '') +
          '</tr>';
      }).join('') +
      '</tbody></table></div>';
  }

  // Movimentações: indicadores no topo, filtros, o histórico (que é o
  // conteúdo principal) e, no fim, as listas de quem está fora da
  // contagem — em abas, para uma tabela larga de cada vez em vez de duas
  // espremidas lado a lado.
  function movimentacoesHtml(vals) {
    var campoOptions = Object.keys(MOVIMENTACAO_LABELS).map(function (k) { return { v: k, label: MOVIMENTACAO_LABELS[k] }; });
    var filtrando = !!(vals.movFilters.celula || vals.movFilters.campo);
    var transferidos = vals.sairamRows.length - vals.totalPerdidos;
    var html = '<div class="home">';

    html += '<div class="home-kpis home-kpis-4">' +
      homeKpi('trocas', vals.movRows.length, 'Movimentações', filtrando ? 'no filtro atual' : 'registradas') +
      homeKpi('transferidos', transferidos < 0 ? 0 : transferidos, 'Transferidos', 'outra célula, rede ou igreja') +
      homeKpi('perdidos', vals.totalPerdidos, 'Perdidos', 'saíram e não seguem em outra igreja') +
      homeKpi('inativos', vals.inativosRows.length, 'Inativos', 'cadastrados, fora dos totais') +
      '</div>';

    // Perdidos por célula vira uma linha de etiquetas — só aparece quando
    // existe alguém, em vez de um cartão grande e vazio.
    if (vals.perdidosRows.length) {
      html += '<div class="home-card" style="margin-top:14px">' +
        '<div class="home-card-title">Perdidos por célula</div>' +
        '<div class="home-card-sub">Só quem saiu como "Perdido" — transferidos não entram nesta conta.</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:12px">' +
        vals.perdidosRows.map(function (r) {
          return '<span style="display:inline-flex;align-items:center;gap:8px;padding:6px 12px;border-radius:999px;background:#fbe7e5;color:#B0281E;font-size:12.5px;font-weight:700">' +
            escHtml(r.celula) + '<b style="font-size:13px">' + r.qtd + '</b></span>';
        }).join('') +
        '</div></div>';
    }

    // ---- Histórico (conteúdo principal da tela) ----
    html += '<div class="home-section">' +
      '<div><div class="home-section-title">Histórico de movimentações</div>' +
      '<div class="home-card-sub">Toda mudança de célula, status, função, batismo, encontro e situação, além das notas.</div></div>' +
      '</div>';

    html += '<div class="home-card" style="margin-bottom:14px">' +
      '<div class="grid-form2">' +
      optionalSelectField('Célula', cb(vals.onMFCelula, 'change'), vals.movCelulaOptions, vals.movFilters.celula, 'Todas as células') +
      optionalSelectField('Tipo de mudança', cb(vals.onMFCampo, 'change'), campoOptions, vals.movFilters.campo, 'Todos os tipos') +
      '</div>' +
      (filtrando
        ? '<button type="button" ' + cb(vals.limparMovFiltros) + ' style="margin-top:12px;padding:8px 14px;border:1px solid #d4deea;border-radius:999px;background:#fff;font-size:12.5px;font-weight:600;color:#6b7c93;cursor:pointer">Limpar filtros</button>'
        : '') +
      '</div>';

    var th = function (label, align, pad) {
      return '<th style="text-align:' + align + ';padding:10px ' + (pad || '12px') + ';font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;border-bottom:1px solid #e2e9f2">' + label + '</th>';
    };
    var corCampo = {
      celula: ['#e6ecfb', '#2E4FC7'], posicao: ['#efe8f8', '#6B3FA0'], status_pessoa: ['#e0f4ef', '#0E7A68'],
      funcao: ['#fdf1da', '#A1780F'], batizado: ['#dcf3ef', '#0E7A68'], encontro: ['#e4eefa', '#2E4FC7'],
      situacao_saida: ['#fbe7e5', '#B0281E'], nota: ['#eef2f7', '#5a6b80'],
    };
    html += '<div style="background:#fff;border:1px solid #e2e9f2;border-radius:14px;box-shadow:0 1px 2px rgba(20,36,58,.04);overflow:hidden">' +
      '<div class="table-scroll" style="max-height:560px;overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:13px"><thead>' +
      '<tr style="position:sticky;top:0;background:#f5f8fc;z-index:1">' +
      th('Data', 'left', '22px') + th('Pessoa', 'left') + th('Tipo', 'left') + th('Mudança', 'left', '22px') +
      '</tr></thead><tbody>' +
      vals.movRows.map(function (r) {
        var cor = corCampo[r.campo] || ['#eef2f7', '#5a6b80'];
        return '<tr style="border-bottom:1px solid #f0f4f9">' +
          '<td style="padding:11px 22px;color:#6b7c93;font-variant-numeric:tabular-nums;white-space:nowrap">' + escHtml(r.dataLabel) + '</td>' +
          '<td style="padding:11px 12px;min-width:0"><div style="font-weight:700;color:#14243a">' + escHtml(r.nome) + '</div>' +
          '<div style="font-size:11.5px;color:#8a99ab">' + escHtml(r.celulaLabel) + '</div></td>' +
          '<td style="padding:11px 12px"><span style="display:inline-block;padding:2px 10px;border-radius:999px;font-size:11.5px;font-weight:700;background:' + cor[0] + ';color:' + cor[1] + ';white-space:nowrap">' + escHtml(r.campoLabel) + '</span></td>' +
          '<td style="padding:11px 22px;color:#4a5b70">' + escHtml(r.desc) + '</td></tr>';
      }).join('') +
      (vals.movRows.length ? '' : '<tr><td colspan="4" style="padding:20px 22px;color:#8a99ab;font-size:12.5px">' +
        (vals.movStatus === 'loading' ? 'Carregando…' : (filtrando ? 'Nenhuma movimentação com esses filtros.' : 'Nenhuma movimentação registrada ainda.')) + '</td></tr>') +
      '</tbody></table></div></div>';

    // ---- Quem está fora da contagem: uma lista de cada vez ----
    var aba = function (chave, label, n) {
      var ativo = vals.movLista === chave;
      return '<button type="button" ' + cb(vals.setMovLista(chave)) + ' style="padding:9px 16px;border:1px solid ' + (ativo ? '#1B2344' : '#d4deea') + ';border-radius:999px;background:' + (ativo ? '#1B2344' : '#fff') + ';color:' + (ativo ? '#fff' : '#4a5b70') + ';font-size:13px;font-weight:700;cursor:pointer">' + label + ' · ' + n + '</button>';
    };
    var inativos = vals.movLista === 'inativos';
    html += '<div class="home-section">' +
      '<div><div class="home-section-title">Fora dos totais</div>' +
      '<div class="home-card-sub">' + (inativos
        ? 'Continuam cadastrados, mas não entram em nenhum total por célula.'
        : 'Transferidos e perdidos.') + ' Clique numa linha para abrir a ficha e editar.</div></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
      aba('fora', 'Transferidos e perdidos', vals.sairamRows.length) +
      aba('inativos', 'Inativos', vals.inativosRows.length) +
      '</div></div>';

    html += '<div style="background:#fff;border:1px solid #e2e9f2;border-radius:14px;box-shadow:0 1px 2px rgba(20,36,58,.04);overflow:hidden">' +
      (inativos
        ? foraDaContagemTabela(vals.inativosRows, 'Ninguém inativo no momento.')
        : foraDaContagemTabela(vals.sairamRows, 'Ninguém transferido ou perdido.')) +
      '</div>';

    // Mesma ficha da aba Cadastro, pra abrir/editar quem está fora da contagem.
    if (vals.selected) html += detailDrawerHtml(vals);

    html += '</div>';
    return html;
  }

  function muralHtml(vals) {
    var html = '<div class="home">';

    if (vals.souPastorOuAdmin) {
      html += '<div class="home-card" style="display:flex;gap:14px">' +
        '<div style="flex:0 0 auto;width:42px;height:42px;border-radius:12px;background:' + vals.muralComposeAvatarBg + ';color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:15px">' + escHtml(vals.muralComposeIniciais) + '</div>' +
        '<div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:10px">' +
        '<label for="mural-texto" style="font-size:11.5px;font-weight:700;color:#7b8aa0">Novo aviso para os líderes · Pastor e Admin podem publicar</label>' +
        '<textarea id="mural-texto" rows="3" maxlength="280" placeholder="Escreva um aviso para os líderes..." ' + cb(vals.onMuralTexto, 'input') + ' style="width:100%;box-sizing:border-box;border:1px solid #d4deea;border-radius:14px;padding:12px 14px;font:inherit;font-size:14px;color:#14243a;resize:vertical">' + escHtml(vals.muralTexto) + '</textarea>' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">' +
        '<span style="font-size:11.5px;color:#9aa8bc">' + (vals.muralTexto || '').length + '/280 · visível para todos os líderes</span>' +
        '<button type="button" ' + cb(vals.publicarMural) + (vals.muralSaving || !(vals.muralTexto || '').trim() ? ' disabled' : '') +
        ' style="border:none;background:linear-gradient(135deg,#1B2344,#2a4290);color:#fff;font:inherit;font-size:13px;font-weight:700;padding:11px 22px;border-radius:999px;cursor:pointer;opacity:' + (vals.muralSaving ? '.6' : '1') + '">' +
        (vals.muralSaving ? 'Publicando…' : 'Publicar') + '</button>' +
        '</div></div></div>';
    }

    html += '<div style="display:flex;flex-direction:column;gap:14px;margin-top:16px">';
    if (!vals.muralRows.length) {
      html += '<div class="home-card home-empty"><div class="home-card-title">' +
        (vals.muralStatus === 'loading' ? 'Carregando…' : 'Nenhum aviso ainda') + '</div>' +
        '<div class="home-card-sub" style="margin-top:6px">Quando o Pastor ou a Administração publicarem um aviso, ele aparece aqui.</div></div>';
    } else {
      html += vals.muralRows.map(function (p) {
        return '<div class="home-card" style="display:flex;gap:14px">' +
          '<div style="flex:0 0 auto;width:42px;height:42px;border-radius:12px;background:' + p.avatarBg + ';color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:15px">' + escHtml(p.iniciais) + '</div>' +
          '<div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:8px">' +
          '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
          '<span style="font-weight:700;font-size:14px;color:#14243a">' + escHtml(p.nome) + '</span>' +
          '<span style="font-size:11px;font-weight:700;padding:3px 9px;border-radius:999px;background:' + p.badgeBg + ';color:' + p.badgeColor + '">' + escHtml(p.cargo) + '</span>' +
          '<span style="font-size:12px;color:#9aa8bc">· ' + escHtml(p.tempoLabel) + '</span></div>' +
          '<p style="margin:0;font-size:14px;line-height:1.5;color:#2a3650;white-space:pre-wrap">' + escHtml(p.texto) + '</p>' +
          '<div style="display:flex;align-items:center;gap:16px;margin-top:2px">' +
          '<button type="button" ' + cb(p.onCurtir) + ' style="border:none;background:none;color:#7b8aa0;font:inherit;font-size:12.5px;font-weight:600;cursor:pointer;padding:4px 0">' +
          p.curtidas + (p.curtidas === 1 ? ' líder curtiu' : ' líderes curtiram') + '</button>' +
          (vals.souPastorOuAdmin ? '<button type="button" ' + cb(p.onExcluir) + ' style="border:none;background:none;color:#B0281E;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer;padding:4px 0">Excluir</button>' : '') +
          '</div></div></div>';
      }).join('');
    }
    html += '</div></div>';
    return html;
  }

  function esbocosHtml(vals) {
    var html = '<div class="home">';

    html += '<div class="home-card" style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">' +
      '<label for="esboco-busca" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)">Buscar esboço por título</label>' +
      '<input id="esboco-busca" type="search" value="' + escHtml(vals.esbocoBusca) + '" ' + cb(vals.onEsbocoBusca, 'input') + ' placeholder="Buscar esboço por título..." style="flex:1 1 220px;min-width:0;border:1px solid #d4deea;border-radius:11px;padding:9px 12px;font:inherit;font-size:13.5px">' +
      '<span style="font-size:12px;font-weight:700;color:#9aa8bc;white-space:nowrap">' + vals.esbocoRows.length + (vals.esbocoRows.length === 1 ? ' arquivo' : ' arquivos') + '</span>' +
      (vals.souAdminSistema
        ? '<button type="button" ' + cb(vals.esbocoFormAberto ? vals.fecharFormEsboco : vals.abrirFormEsboco) +
          ' style="border:none;background:linear-gradient(135deg,#1B2344,#2a4290);color:#fff;font:inherit;font-size:13px;font-weight:700;padding:10px 18px;border-radius:999px;cursor:pointer;white-space:nowrap">' +
          (vals.esbocoFormAberto ? 'Fechar formulário' : '+ Novo esboço') + '</button>'
        : '') +
      '</div>';

    if (vals.esbocoFormAberto) {
      html += '<div class="home-card" style="margin-top:14px;display:flex;flex-direction:column;gap:14px">' +
        '<div class="home-card-title">Novo esboço</div>' +
        (vals.esbocoErro ? '<div style="font-size:12.5px;color:#B0281E;font-weight:600">' + escHtml(vals.esbocoErro) + '</div>' : '') +
        '<div style="display:flex;gap:14px;flex-wrap:wrap">' +
        '<div style="flex:1 1 260px;display:flex;flex-direction:column;gap:6px">' +
        '<label for="esb-titulo" style="font-size:11.5px;font-weight:700;color:#7b8aa0">Título da palavra</label>' +
        '<input id="esb-titulo" type="text" value="' + escHtml(vals.esbocoForm.titulo) + '" ' + cb(vals.onEsbocoForm('titulo'), 'input') + ' placeholder="Ex.: Vencendo pelo Espírito" style="border:1px solid #d4deea;border-radius:11px;padding:10px 12px;font:inherit;font-size:13.5px"></div>' +
        '<div style="flex:0 1 200px;display:flex;flex-direction:column;gap:6px">' +
        '<label for="esb-data" style="font-size:11.5px;font-weight:700;color:#7b8aa0">Data do culto</label>' +
        '<input id="esb-data" type="date" value="' + escHtml(vals.esbocoForm.data) + '" ' + cb(vals.onEsbocoForm('data'), 'input') + ' style="border:1px solid #d4deea;border-radius:11px;padding:10px 12px;font:inherit;font-size:13.5px"></div>' +
        '</div>' +
        '<div style="display:flex;flex-direction:column;gap:6px">' +
        '<label for="esb-arquivo" style="font-size:11.5px;font-weight:700;color:#7b8aa0">Arquivo (PDF)</label>' +
        '<input id="esb-arquivo" type="file" accept=".pdf" style="font:inherit;font-size:13px"></div>' +
        '<div style="display:flex;justify-content:flex-end;gap:10px">' +
        '<button type="button" ' + cb(vals.fecharFormEsboco) + ' style="border:1px solid #d4deea;background:#fff;color:#1B2344;font:inherit;font-size:13px;font-weight:700;padding:10px 18px;border-radius:999px;cursor:pointer">Cancelar</button>' +
        '<button type="button" ' + cb(vals.publicarEsboco) + (vals.esbocoSaving ? ' disabled' : '') +
        ' style="border:none;background:#149C88;color:#fff;font:inherit;font-size:13px;font-weight:700;padding:10px 22px;border-radius:999px;cursor:pointer;opacity:' + (vals.esbocoSaving ? '.6' : '1') + '">' +
        (vals.esbocoSaving ? 'Publicando…' : 'Publicar esboço') + '</button>' +
        '</div></div>';
    }

    html += '<div style="display:flex;flex-direction:column;gap:12px;margin-top:14px">';
    if (!vals.esbocoRows.length) {
      html += '<div class="home-card home-empty"><div class="home-card-title">' +
        (vals.esbocosStatus === 'loading' ? 'Carregando…' : 'Nenhum esboço encontrado') + '</div></div>';
    } else {
      html += vals.esbocoRows.map(function (e) {
        return '<div class="home-card" style="display:flex;align-items:center;gap:16px">' +
          '<div style="flex:0 0 auto;width:42px;height:42px;border-radius:12px;background:#e0f4ef;color:#0E7A68;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px">PDF</div>' +
          '<div style="flex:1;min-width:0"><div style="font-weight:700;font-size:14.5px;color:#14243a">' + escHtml(e.titulo) + '</div>' +
          '<div style="font-size:12.5px;color:#9aa8bc;margin-top:3px">' + escHtml(e.dataLabel) + ' · publicado por ' + escHtml(e.autor) + '</div></div>' +
          '<div style="flex:0 0 auto;display:flex;gap:8px">' +
          (vals.souAdminSistema ? '<button type="button" ' + cb(e.onExcluir) + ' style="border:none;background:none;color:#B0281E;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer;padding:10px 6px">Excluir</button>' : '') +
          '<button type="button" ' + cb(e.onAbrir) + ' style="border:1px solid #d4deea;background:#fff;color:#1B2344;font:inherit;font-size:12.5px;font-weight:700;padding:10px 16px;border-radius:999px;cursor:pointer;white-space:nowrap">Abrir PDF</button>' +
          '</div></div>';
      }).join('');
    }
    html += '</div></div>';
    return html;
  }

  function encontroHtml(vals) {
    var html = '<div class="home">';
    var f = vals.encontroForm;

    html += '<div style="display:flex;justify-content:flex-end;margin-bottom:14px">' +
      (vals.souAdminSistema
        ? '<button type="button" ' + cb(vals.encontroFormAberto ? vals.fecharFormEncontro : vals.abrirFormEncontro) +
          ' style="border:none;background:linear-gradient(135deg,#1B2344,#2a4290);color:#fff;font:inherit;font-size:13px;font-weight:700;padding:10px 18px;border-radius:999px;cursor:pointer">' +
          (vals.encontroFormAberto ? 'Fechar formulário' : '+ Nova palavra') + '</button>'
        : '') + '</div>';

    if (vals.encontroFormAberto) {
      html += '<div class="home-card" style="margin-bottom:18px;display:flex;flex-direction:column;gap:14px">' +
        '<div class="home-card-title">Nova palavra</div>' +
        (vals.encontroErro ? '<div style="font-size:12.5px;color:#B0281E;font-weight:600">' + escHtml(vals.encontroErro) + '</div>' : '') +
        '<div style="display:flex;gap:14px;flex-wrap:wrap">' +
        '<div style="flex:1 1 240px;display:flex;flex-direction:column;gap:6px">' +
        '<label for="enc-edicao" style="font-size:11.5px;font-weight:700;color:#7b8aa0">Edição do Encontro</label>' +
        '<select id="enc-edicao" ' + cb(vals.onEncontroForm('edicaoId'), 'change') + ' style="border:1px solid #d4deea;border-radius:11px;padding:10px 12px;font:inherit;font-size:13.5px">' +
        opt('', 'Escolha a edição…', f.edicaoId === '') +
        vals.encontroEdicaoOptions.map(function (o) { return opt(o.v, o.label, f.edicaoId === o.v); }).join('') +
        opt('__nova__', '+ Criar nova edição', f.edicaoId === '__nova__') +
        '</select></div>' +
        '<div style="flex:1 1 240px;display:flex;flex-direction:column;gap:6px">' +
        '<label for="enc-titulo" style="font-size:11.5px;font-weight:700;color:#7b8aa0">Título da palavra</label>' +
        '<input id="enc-titulo" type="text" value="' + escHtml(f.titulo) + '" ' + cb(vals.onEncontroForm('titulo'), 'input') + ' placeholder="Ex.: Restauração e Propósito" style="border:1px solid #d4deea;border-radius:11px;padding:10px 12px;font:inherit;font-size:13.5px"></div>' +
        '</div>' +
        (f.edicaoId === '__nova__'
          ? '<div style="display:flex;gap:14px;flex-wrap:wrap">' +
            '<div style="flex:1 1 220px;display:flex;flex-direction:column;gap:6px">' +
            '<label for="enc-nova-edicao-titulo" style="font-size:11.5px;font-weight:700;color:#7b8aa0">Nome da nova edição</label>' +
            '<input id="enc-nova-edicao-titulo" type="text" value="' + escHtml(f.novaEdicaoTitulo) + '" ' + cb(vals.onEncontroForm('novaEdicaoTitulo'), 'input') + ' placeholder="Ex.: Encontro com Deus — Homens" style="border:1px solid #d4deea;border-radius:11px;padding:10px 12px;font:inherit;font-size:13.5px"></div>' +
            '<div style="flex:0 1 200px;display:flex;flex-direction:column;gap:6px">' +
            '<label for="enc-nova-edicao-periodo" style="font-size:11.5px;font-weight:700;color:#7b8aa0">Período</label>' +
            '<input id="enc-nova-edicao-periodo" type="text" value="' + escHtml(f.novaEdicaoPeriodo) + '" ' + cb(vals.onEncontroForm('novaEdicaoPeriodo'), 'input') + ' placeholder="Ex.: Setembro/2026" style="border:1px solid #d4deea;border-radius:11px;padding:10px 12px;font:inherit;font-size:13.5px"></div>' +
            '</div>'
          : '') +
        '<div style="display:flex;flex-direction:column;gap:6px">' +
        '<label for="enc-arquivo" style="font-size:11.5px;font-weight:700;color:#7b8aa0">Arquivo (PDF, Word ou áudio)</label>' +
        '<input id="enc-arquivo" type="file" accept=".pdf,.doc,.docx,.mp3,.m4a" style="font:inherit;font-size:13px"></div>' +
        '<div style="display:flex;justify-content:flex-end;gap:10px">' +
        '<button type="button" ' + cb(vals.fecharFormEncontro) + ' style="border:1px solid #d4deea;background:#fff;color:#1B2344;font:inherit;font-size:13px;font-weight:700;padding:10px 18px;border-radius:999px;cursor:pointer">Cancelar</button>' +
        '<button type="button" ' + cb(vals.publicarPalavraEncontro) + (vals.encontroSaving ? ' disabled' : '') +
        ' style="border:none;background:#149C88;color:#fff;font:inherit;font-size:13px;font-weight:700;padding:10px 22px;border-radius:999px;cursor:pointer;opacity:' + (vals.encontroSaving ? '.6' : '1') + '">' +
        (vals.encontroSaving ? 'Publicando…' : 'Publicar palavra') + '</button>' +
        '</div></div>';
    }

    if (!vals.encontroRows.length) {
      html += '<div class="home-card home-empty"><div class="home-card-title">' +
        (vals.encontroStatus === 'loading' ? 'Carregando…' : 'Nenhuma edição cadastrada ainda') + '</div></div>';
    } else {
      html += '<div style="display:flex;flex-direction:column;gap:18px">' +
        vals.encontroRows.map(function (ed) {
          return '<div style="display:flex;flex-direction:column;gap:10px">' +
            '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">' +
            '<span style="width:8px;height:8px;border-radius:50%;background:' + ed.cor + ';flex:0 0 auto"></span>' +
            '<span style="font-weight:800;font-size:15.5px;color:#1B2344">' + escHtml(ed.titulo) + '</span>' +
            '<span style="font-size:11.5px;font-weight:700;color:#9aa8bc">' + escHtml(ed.periodo) + ' · ' + ed.total + (ed.total === 1 ? ' palavra' : ' palavras') + '</span>' +
            '</div>' +
            '<div style="background:#fff;border:1px solid #e6ecf4;border-radius:18px;box-shadow:0 1px 2px rgba(20,36,58,.04),0 10px 26px -20px rgba(20,36,58,.25);overflow:hidden">' +
            (ed.palavras.length
              ? ed.palavras.map(function (p) {
                return '<div style="display:flex;align-items:center;gap:16px;padding:14px 20px;border-bottom:1px solid #eef2f7">' +
                  '<div style="flex:0 0 auto;width:38px;height:38px;border-radius:11px;background:#e0f4ef;color:#0E7A68;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:11px">PDF</div>' +
                  '<div style="flex:1;min-width:0"><div style="font-weight:700;font-size:14px;color:#14243a">' + escHtml(p.titulo) + '</div>' +
                  '<div style="font-size:12.5px;color:#9aa8bc;margin-top:2px">' + escHtml(p.dataLabel) + '</div></div>' +
                  '<div style="flex:0 0 auto;display:flex;gap:8px">' +
                  (vals.souAdminSistema ? '<button type="button" ' + cb(p.onExcluir) + ' style="border:none;background:none;color:#B0281E;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer;padding:10px 6px">Excluir</button>' : '') +
                  '<button type="button" ' + cb(p.onAbrir) + ' style="border:1px solid #d4deea;background:#fff;color:#1B2344;font:inherit;font-size:12.5px;font-weight:700;padding:10px 16px;border-radius:999px;cursor:pointer;white-space:nowrap">Abrir arquivo</button>' +
                  '</div></div>';
              }).join('')
              : '<div style="padding:14px 20px;color:#9aa8bc;font-size:12.5px">Nenhuma palavra nesta edição ainda.</div>') +
            '</div></div>';
        }).join('') +
        '</div>';
    }

    html += '</div>';
    return html;
  }

  function loginHtml(vals) {
    var campo = 'width:100%;box-sizing:border-box;margin-top:6px;padding:13px 14px;border-radius:14px;border:1px solid rgba(20,36,58,.14);background:rgba(255,255,255,.85);font-size:14px;font-family:inherit;color:#14243a';
    return '<div class="login-tela">' +
      '<div class="login-luz login-luz-1" aria-hidden="true"></div>' +
      '<div class="login-luz login-luz-2" aria-hidden="true"></div>' +

      '<div class="login-grid">' +

      '<div class="login-lado vidro-escuro">' +
      '<div>' +
      '<img class="login-logo" src="assets/logo-videira.png" alt="Videira Igreja em Células">' +
      '<div class="login-titulo">A rede inteira,<br>em um lugar só.</div>' +
      '<div class="login-texto">Células, frequência, a jornada de cada pessoa e os relatórios da igreja. Cada líder enxerga a sua parte.</div>' +
      '</div>' +
      '<div class="login-marcas">' +
      '<div><div style="font-size:22px;font-weight:800">Células</div><div style="font-size:11.5px;color:rgba(255,255,255,.66)">presença em 1 minuto</div></div>' +
      '<div><div style="font-size:22px;font-weight:800">Relatórios</div><div style="font-size:11.5px;color:rgba(255,255,255,.66)">prontos para o grupo</div></div>' +
      '</div>' +
      '</div>' +

      '<div class="login-card vidro-forte">' +
      '<div>' +
      '<div class="login-eyebrow">Acesso da liderança</div>' +
      '<h1 class="login-h1">Entrar</h1>' +
      '<div style="font-size:13.5px;color:#5a6b80">Use a conta Google que o administrador liberou para você.</div>' +
      '</div>' +
      (vals.loginError ? '<div style="background:rgba(176,40,30,.1);color:#a02020;border-radius:12px;padding:10px 13px;font-size:12.5px;font-weight:700">' + escHtml(vals.loginError) + '</div>' : '') +

      '<button type="button" ' + cb(vals.loginComGoogle) + ' style="display:flex;align-items:center;justify-content:center;gap:11px;width:100%;padding:16px;border:1px solid rgba(20,36,58,.12);border-radius:16px;background:#fff;font-family:inherit;font-size:15px;font-weight:800;color:#14243a;cursor:pointer;box-shadow:0 12px 26px -16px rgba(16,24,48,.5)">' +
      googleIcon + ' Continuar com Google</button>' +
      '<div style="font-size:11.5px;color:#6b7c93;text-align:center;margin-top:-8px;font-weight:600">Sem senha para decorar. É a mesma conta do seu celular.</div>' +

      '<div style="display:flex;align-items:center;gap:12px">' +
      '<div style="flex:1;height:1px;background:rgba(20,36,58,.12)"></div>' +
      '<div style="font-size:11px;color:#8a99ab;font-weight:700">ou</div>' +
      '<div style="flex:1;height:1px;background:rgba(20,36,58,.12)"></div>' +
      '</div>' +

      '<form ' + cb(vals.doLogin, 'submit') + ' style="display:flex;flex-direction:column;gap:11px">' +
      '<div><label for="login-email" style="font-size:12px;color:#5a6b80;font-weight:700">E-mail</label>' +
      '<input type="email" id="login-email" autocomplete="email" value="' + escHtml(vals.loginForm.email) + '" placeholder="voce@email.com" style="' + campo + '"></div>' +
      '<div><label for="login-senha" style="font-size:12px;color:#5a6b80;font-weight:700">Senha</label>' +
      '<input type="password" id="login-senha" autocomplete="current-password" value="' + escHtml(vals.loginForm.senha) + '" placeholder="••••••••" style="' + campo + '"></div>' +
      '<button type="submit"' + (vals.loginLoading ? ' disabled' : '') + ' style="margin-top:4px;padding:14px;border:none;border-radius:14px;background:linear-gradient(135deg,#1B2344,#2a4290);color:#fff;font-family:inherit;font-size:14.5px;font-weight:800;cursor:pointer;box-shadow:0 14px 28px -16px rgba(27,35,68,.9)">' +
      (vals.loginLoading ? 'Entrando…' : 'Entrar com e-mail') + '</button>' +
      '</form>' +

      '<div style="display:flex;gap:10px">' +
      '<button type="button" ' + cb(vals.irParaCadastroPublico) + ' style="flex:1;padding:12px;border-radius:14px;background:rgba(20,156,136,.12);border:1px solid rgba(20,156,136,.25);font-family:inherit;font-size:12.5px;font-weight:800;color:#0E7A68;cursor:pointer">Sou visitante</button>' +
      '<button type="button" ' + cb(vals.irParaLideranca) + ' style="flex:1;padding:12px;border-radius:14px;background:rgba(46,79,199,.1);border:1px solid rgba(46,79,199,.22);font-family:inherit;font-size:12.5px;font-weight:800;color:#2E4FC7;cursor:pointer">Já sou líder</button>' +
      '</div>' +
      '<div style="font-size:11.5px;color:#6b7c93;text-align:center;font-weight:600">Esqueceu a senha? Fale com o administrador — ele redefine em Administração → Acessos.</div>' +
      '</div>' +

      '</div></div>';
  }

  // "Já sou líder" — mesmo cartão do cadastro público. Etapas: inicio
  // (nome + função [+ célula]) → lista (Discipulador/Obreiro/Pastor
  // clicam no próprio nome) → novo (não está na lista) → enviado.
  function solicitacaoLiderancaHtml(v) {
    var f = v.lidForm;
    var campo = 'width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box';
    var rotuloFuncao = (FUNCOES_SOLICITACAO.filter(function (o) { return o.v === f.funcao; })[0] || {}).label || f.funcao;
    var corpo = '';
    // type=text + inputmode=email: com type=email o cursor pula a cada
    // tecla, porque a tela é redesenhada enquanto se digita.
    var campoEmail = '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">E-mail</label>' +
      '<input type="text" inputmode="email" autocomplete="email" autocapitalize="none" id="lid-email" value="' + escHtml(f.email) + '" ' + cb(v.onLid('email'), 'input') + ' placeholder="seuemail@gmail.com" style="' + campo + '">' +
      '<div style="font-size:11.5px;color:#8a99ab;margin-top:4px">É com ele que o administrador vai criar o seu acesso.</div></div>';

    var titulo = function (t, sub) {
      return '<div style="font-family:\'Spectral\',serif;font-weight:700;font-size:20px;margin-bottom:4px">' + escHtml(t) + '</div>' +
        '<div style="font-size:12.5px;color:#6b7c93;margin-bottom:18px">' + escHtml(sub) + '</div>';
    };
    var erro = v.lidErro
      ? '<div style="background:#f7e2e2;color:#a02020;border-radius:9px;padding:9px 12px;font-size:12.5px;font-weight:600;margin-bottom:14px">' + escHtml(v.lidErro) + '</div>'
      : '';
    var botao = function (texto, extra) {
      return '<button ' + (extra || 'type="submit"') + (v.lidSaving ? ' disabled' : '') + ' style="width:100%;padding:12px;border:none;border-radius:9px;background:#1B2344;color:#fff;font-size:14px;font-weight:700;cursor:pointer">' +
        (v.lidSaving ? 'Enviando…' : escHtml(texto)) + '</button>';
    };

    if (f.etapa === 'enviado' && v.lidResultado) {
      corpo = titulo(v.lidResultado.titulo, 'Liderança da Videira SCS') +
        '<div style="background:#e2f2ea;color:#237a5a;border-radius:12px;padding:14px;font-size:13.5px;font-weight:600;line-height:1.5">' + escHtml(v.lidResultado.texto) + '</div>';
    } else if (f.etapa === 'lista') {
      var posicoes = POSICOES_DA_FUNCAO[f.funcao] || [];
      var lista = (v.liderancas || []).filter(function (p) { return posicoes.indexOf(p.posicao) >= 0; })
        .sort(function (a, b) { return a.nome.localeCompare(b.nome, 'pt'); });
      var plural = { 'Discipulador': 'discipuladores', 'Obreiro': 'obreiros e pastores de rede', 'Pastor': 'pastores' }[f.funcao] || 'líderes';
      corpo = titulo('Encontre o seu nome', 'Estes são os ' + plural + ' cadastrados. Toque no seu nome.') + erro +
        '<div style="display:flex;flex-direction:column;gap:6px;max-height:44vh;overflow:auto">' +
        lista.map(function (p) {
          return '<button type="button" ' + cb(v.escolher(p)) + (v.lidSaving ? ' disabled' : '') + ' style="text-align:left;padding:12px 14px;border:1px solid #e2e9f2;border-radius:11px;background:#fff;cursor:pointer;font-size:14px;font-weight:700;color:#14243a">' +
            escHtml(p.nome) + ' <span style="font-size:11.5px;font-weight:600;color:#8a99ab">· ' + escHtml(p.posicao) + '</span></button>';
        }).join('') +
        (lista.length ? '' : '<div style="font-size:12.5px;color:#8a99ab;padding:8px 2px">' + (v.liderancasStatus === 'loading' ? 'Carregando…' : 'Ninguém cadastrado com essa função ainda.') + '</div>') +
        '</div>' +
        '<button type="button" ' + cb(v.naoEstou) + ' style="width:100%;margin-top:14px;padding:11px;border:1px dashed #c9d6ea;border-radius:11px;background:#fff;font-size:13px;font-weight:700;color:#0E7A68;cursor:pointer">Meu nome não está na lista</button>' +
        '<div style="margin-top:12px;text-align:center"><button type="button" ' + cb(v.voltarInicio) + ' style="border:none;background:none;color:#6b7c93;font-size:12.5px;font-weight:600;cursor:pointer">← Voltar</button></div>';
    } else if (f.etapa === 'novo') {
      corpo = titulo('Cadastro de ' + rotuloFuncao, 'Preencha seus dados. O administrador do sistema confere e libera o seu acesso à rede.') + erro +
        '<form ' + cb(v.enviarNovo, 'submit') + ' style="display:flex;flex-direction:column;gap:14px">' +
        '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Nome completo</label>' +
        '<input type="text" id="lid-nome" value="' + escHtml(f.nome) + '" ' + cb(v.onLid('nome'), 'input') + ' style="' + campo + '"></div>' +
        campoEmail +
        '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Telefone (opcional)</label>' +
        '<input type="text" id="lid-tel" value="' + escHtml(f.tel) + '" ' + cb(v.onLid('tel'), 'input') + ' placeholder="(00) 00000-0000" style="' + campo + '"></div>' +
        botao('Enviar cadastro') +
        '</form>' +
        '<div style="margin-top:12px;text-align:center"><button type="button" ' + cb(v.voltarInicio) + ' style="border:none;background:none;color:#6b7c93;font-size:12.5px;font-weight:600;cursor:pointer">← Voltar</button></div>';
    } else {
      var celulaOpts = (v.celulasPublicas || []).map(function (c) { return { v: c, label: celulaLabel(c) }; });
      corpo = titulo('Já sou líder', 'Conte quem você é e qual a sua função na rede.') + erro +
        '<form ' + cb(v.continuar, 'submit') + ' style="display:flex;flex-direction:column;gap:14px">' +
        '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Nome completo</label>' +
        '<input type="text" id="lid-nome" value="' + escHtml(f.nome) + '" ' + cb(v.onLid('nome'), 'input') + ' placeholder="Seu nome" style="' + campo + '"></div>' +
        selectField('Sua função', cb(v.onLid('funcao'), 'change'), FUNCOES_SOLICITACAO, f.funcao) +
        campoEmail +
        (FUNCOES_LIDER_DE_CELULA.indexOf(f.funcao) >= 0
          ? '<div class="grid-form2">' +
            selectField('Célula que você lidera', cb(v.onLid('celula'), 'change'), celulaOpts, f.celula, 'Selecionar') +
            '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Telefone (opcional)</label>' +
            '<input type="text" id="lid-tel" value="' + escHtml(f.tel) + '" ' + cb(v.onLid('tel'), 'input') + ' placeholder="(00) 00000-0000" style="' + campo + '"></div>' +
            '</div>'
          : '') +
        botao(FUNCOES_LIDER_DE_CELULA.indexOf(f.funcao) >= 0 ? 'Enviar' : 'Continuar') +
        '</form>';
    }

    return '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px">' +
      '<div style="width:100%;max-width:460px;background:#fff;border:1px solid #e2e9f2;border-radius:14px;padding:28px;box-shadow:0 4px 20px rgba(20,36,58,.08)">' +
      '<img src="assets/logo-videira.png" alt="Videira Igreja em Células" style="height:40px;width:auto;margin-bottom:16px">' +
      corpo +
      '<div style="margin-top:18px;padding-top:14px;border-top:1px solid #eef2f7;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap">' +
      '<button type="button" ' + cb(v.fechar) + ' style="border:none;background:none;padding:0;color:#6b7c93;font-size:12.5px;font-weight:600;cursor:pointer">← Sou visitante</button>' +
      '<button type="button" ' + cb(v.entrar) + ' style="border:none;background:none;padding:0;color:#2E4FC7;font-size:12.5px;font-weight:700;cursor:pointer">Já tenho acesso, quero entrar</button>' +
      '</div></div></div>';
  }

  // Tela do link de frequência — mesmo formato do cadastro público.
  function frequenciaPublicaHtml(vals) {
    var cartao = function (conteudo) {
      return '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px">' +
        '<div style="width:100%;max-width:460px;background:#fff;border:1px solid #e2e9f2;border-radius:14px;padding:28px;box-shadow:0 4px 20px rgba(20,36,58,.08)">' +
        '<img src="assets/logo-videira.png" alt="Videira Igreja em Células" style="height:40px;width:auto;margin-bottom:16px">' +
        conteudo + '</div></div>';
    };

    if (vals.fpStatus === 'loading' || vals.fpStatus === 'idle') {
      return cartao('<div style="font-size:13px;color:#6b7c93">Abrindo a frequência da sua célula…</div>');
    }
    if (vals.fpStatus === 'error') {
      return cartao(
        '<div style="font-family:\'Spectral\',serif;font-weight:700;font-size:20px;margin-bottom:4px">Não deu para abrir</div>' +
        '<div style="background:#f7e2e2;color:#a02020;border-radius:9px;padding:10px 12px;font-size:12.5px;font-weight:600;margin-top:12px">' + escHtml(vals.fpErro || '') + '</div>');
    }

    var marcados = vals.fpPessoas.filter(function (p) { return vals.fpMarcados[p.id]; }).length;
    var corpo =
      '<div style="font-family:\'Spectral\',serif;font-weight:700;font-size:20px;margin-bottom:4px">Frequência da célula</div>' +
      '<div style="font-size:12.5px;color:#6b7c93;margin-bottom:18px">' + escHtml(celulaLabel(vals.fpCelula)) + ' · marque quem esteve no encontro e salve.</div>' +
      (vals.fpErro ? '<div style="background:#f7e2e2;color:#a02020;border-radius:9px;padding:9px 12px;font-size:12.5px;font-weight:600;margin-bottom:14px">' + escHtml(vals.fpErro) + '</div>' : '') +
      (vals.fpSalvo
        ? '<div style="background:#e2f2ea;color:#237a5a;border-radius:9px;padding:12px 14px;font-size:13px;font-weight:600;margin-bottom:14px">Frequência registrada com sucesso — ' + vals.fpSalvo.presentes + ' de ' + vals.fpSalvo.total + ' presentes.</div>'
        : '') +
      '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Data do encontro</label>' +
      '<input type="date" id="fp-data" value="' + escHtml(vals.fpData) + '" ' + cb(vals.onFpData, 'change') + ' style="width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box"></div>' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin:14px 0 6px">' +
      '<div style="font-size:12.5px;color:#4a5b70"><b style="color:#0E7A68">' + marcados + '</b> de ' + vals.fpPessoas.length + ' presentes' +
      (vals.fpJaLancado ? ' <span style="color:#8a99ab">· já lançado, dá para corrigir</span>' : '') + '</div>' +
      '<div style="display:flex;gap:6px">' +
      '<button type="button" ' + cb(vals.marcarTodosFp(true)) + ' style="padding:7px 12px;border:1px solid #d4deea;border-radius:999px;background:#fff;font-size:12px;font-weight:600;color:#1B2344;cursor:pointer">Todos</button>' +
      '<button type="button" ' + cb(vals.marcarTodosFp(false)) + ' style="padding:7px 12px;border:1px solid #d4deea;border-radius:999px;background:#fff;font-size:12px;font-weight:600;color:#6b7c93;cursor:pointer">Limpar</button>' +
      '</div></div>' +
      '<div style="border:1px solid #e6ecf4;border-radius:12px;padding:4px 10px;max-height:46vh;overflow:auto">' +
      vals.fpPessoas.map(function (p) {
        var presente = !!vals.fpMarcados[p.id];
        return '<div class="freq-linha freq-linha-1col">' +
          '<div style="min-width:0"><div class="freq-nome">' + escHtml(p.nome) + '</div>' +
          (p.status && p.status !== 'Membro' ? '<div style="font-size:10.5px;color:#8a99ab;font-weight:600;margin-top:2px">' + escHtml(p.status === 'Frequentador Assíduo' ? 'FA' : p.status) + '</div>' : '') +
          '</div>' +
          '<div style="text-align:center">' + freqToggle(presente, presente ? 'Sim' : 'Não', cb(vals.onFpToggle(p.id))) + '</div>' +
          '</div>';
      }).join('') +
      (vals.fpPessoas.length ? '' : '<div style="padding:16px 4px;font-size:12.5px;color:#8a99ab">Ninguém cadastrado nesta célula ainda.</div>') +
      '</div>';

    if (vals.fpVisitante) {
      corpo += '<div style="border:1px solid #e6ecf4;border-radius:12px;padding:14px;margin-top:12px;background:#f7f9fc">' +
        '<div style="font-size:13px;font-weight:700;color:#14243a;margin-bottom:10px">Novo visitante</div>' +
        '<input type="text" id="fp-visitante-nome" value="' + escHtml(vals.fpVisitante.nome) + '" ' + cb(vals.onFpVisitante('nome'), 'input') + ' placeholder="Nome do visitante" style="width:100%;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box">' +
        '<input type="text" id="fp-visitante-tel" value="' + escHtml(vals.fpVisitante.tel) + '" ' + cb(vals.onFpVisitante('tel'), 'input') + ' placeholder="Telefone (opcional)" style="width:100%;margin-top:8px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box">' +
        '<div style="display:flex;gap:8px;margin-top:10px">' +
        '<button type="button" ' + cb(vals.salvarFpVisitante) + (vals.fpVisitanteSaving ? ' disabled' : '') + ' style="padding:9px 14px;border:none;border-radius:999px;background:#149C88;color:#fff;font-size:12.5px;font-weight:700;cursor:pointer">' + (vals.fpVisitanteSaving ? 'Salvando…' : 'Adicionar') + '</button>' +
        '<button type="button" ' + cb(vals.fecharFpVisitante) + ' style="padding:9px 14px;border:1px solid #d4deea;border-radius:999px;background:#fff;font-size:12.5px;font-weight:600;color:#6b7c93;cursor:pointer">Cancelar</button>' +
        '</div></div>';
    } else {
      corpo += '<button type="button" ' + cb(vals.abrirFpVisitante) + ' style="width:100%;margin-top:12px;padding:10px;border:1px dashed #c9d6ea;border-radius:12px;background:#fff;font-size:13px;font-weight:700;color:#0E7A68;cursor:pointer">+ Adicionar visitante</button>';
    }

    corpo += '<button type="button" ' + cb(vals.salvarFp) + (vals.fpSaving ? ' disabled' : '') + ' style="width:100%;margin-top:14px;padding:14px;border:none;border-radius:12px;background:linear-gradient(135deg,#1B2344,#2a4290);color:#fff;font-size:15px;font-weight:800;cursor:pointer">' +
      (vals.fpSaving ? 'Salvando…' : 'Salvar frequência') + '</button>';
    return cartao(corpo);
  }

  function cadastroPublicoHtml(vals) {
    var f = vals.publicForm;
    var celulaOpts = (vals.celulasPublicas || []).map(function (c) { return { v: c, label: celulaLabel(c) }; });
    // Quem visitou o culto e ainda não tem célula também se cadastra —
    // cai na fila de Administração → Sem célula.
    var celulaPlaceholder = vals.celulasPublicasStatus === 'loading' ? 'Carregando…' : 'Ainda não tenho célula';
    return '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px">' +
      '<div style="width:100%;max-width:460px;background:#fff;border:1px solid #e2e9f2;border-radius:14px;padding:28px;box-shadow:0 4px 20px rgba(20,36,58,.08)">' +
      '<img src="assets/logo-videira.png" alt="Videira Igreja em Células" style="height:40px;width:auto;margin-bottom:16px">' +
      '<div style="font-family:\'Spectral\',serif;font-weight:700;font-size:20px;margin-bottom:4px">Seja bem-vindo(a)!</div>' +
      '<div style="font-size:12.5px;color:#6b7c93;margin-bottom:20px">Preencha seus dados para se cadastrar na Videira SCS.</div>' +
      (vals.publicSalvo
        ? '<div style="background:#e2f2ea;color:#237a5a;border-radius:9px;padding:14px;font-size:13.5px;font-weight:600">Cadastro recebido, obrigado! Em breve alguém ' + (vals.publicSalvoSemCelula ? 'da igreja vai entrar em contato e te apresentar uma célula perto de você' : 'da célula vai entrar em contato') + '.</div>'
        : (
          (vals.publicError ? '<div style="background:#f7e2e2;color:#a02020;border-radius:9px;padding:9px 12px;font-size:12.5px;font-weight:600;margin-bottom:14px">Erro: ' + escHtml(vals.publicError) + '</div>' : '') +
          '<form ' + cb(vals.submitPublico, 'submit') + ' style="display:flex;flex-direction:column;gap:14px">' +
          '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Nome completo</label>' +
          '<input type="text" id="pub-nome" required value="' + escHtml(f.nome) + '" ' + cb(vals.onPF('nome'), 'input') + ' placeholder="Seu nome" style="width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box"></div>' +
          '<div class="grid-form2">' +
          selectField('Tipo', cb(vals.onPF('tipo'), 'change'), TIPO_OPTIONS, f.tipo) +
          optionalSelectField('Célula que você frequenta', cb(vals.onPF('celula'), 'change'), celulaOpts, f.celula, celulaPlaceholder) +
          '</div>' +
          '<div class="grid-form2">' +
          '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Data de nascimento</label>' +
          '<input type="date" id="pub-nasc" required value="' + escHtml(f.nasc) + '" style="width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box"></div>' +
          '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Telefone</label>' +
          '<input type="text" id="pub-tel" required value="' + escHtml(f.tel) + '" ' + cb(vals.onPF('tel'), 'input') + ' placeholder="(00) 00000-0000" style="width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box"></div>' +
          '</div>' +
          '<button type="submit"' + (vals.publicSaving ? ' disabled' : '') + ' style="padding:12px;border:none;border-radius:9px;background:#1B2344;color:#fff;font-size:14px;font-weight:700;cursor:pointer">' + (vals.publicSaving ? 'Enviando…' : 'Cadastrar') + '</button>' +
          '</form>'
        )) +
      '<div style="margin-top:16px;text-align:center">' +
      '<button ' + cb(vals.abrirLideranca) + ' style="border:none;background:none;padding:0;color:#2E4FC7;font-size:12.5px;font-weight:700;cursor:pointer">Já sou líder</button>' +
      '<div style="margin-top:8px"><button ' + cb(vals.voltarParaLogin) + ' style="border:none;background:none;padding:0;color:#8a99ab;font-size:12px;font-weight:600;cursor:pointer">Já tenho acesso, quero entrar</button></div>' +
      '</div></div></div>';
  }

  function carregandoHtml() {
    return '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center"><div style="font-size:13px;color:#6b7c93">Carregando…</div></div>';
  }

  // Primeiro acesso: a pessoa cria a própria senha antes de entrar.
  function trocarSenhaHtml(vals) {
    var campo = 'width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box';
    return '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px">' +
      '<div style="width:100%;max-width:380px;background:#fff;border:1px solid #e2e9f2;border-radius:14px;padding:28px;box-shadow:0 4px 20px rgba(20,36,58,.08)">' +
      '<img src="assets/logo-videira.png" alt="Videira Igreja em Células" style="height:40px;width:auto;margin-bottom:16px">' +
      '<div style="font-size:10.5px;letter-spacing:.16em;text-transform:uppercase;color:#0E7A68;font-weight:800;margin-bottom:6px">Primeiro acesso</div>' +
      '<div style="font-family:\'Spectral\',serif;font-weight:700;font-size:20px;margin-bottom:4px">Crie a sua senha</div>' +
      '<div style="font-size:12.5px;color:#6b7c93;margin-bottom:20px">Você entrou com a senha que o administrador criou. Escolha agora uma senha só sua — é com ela que você vai entrar daqui para frente.</div>' +
      (vals.trocaSenhaErro ? '<div style="background:#f7e2e2;color:#a02020;border-radius:9px;padding:9px 12px;font-size:12.5px;font-weight:600;margin-bottom:14px">' + escHtml(vals.trocaSenhaErro) + '</div>' : '') +
      '<form ' + cb(vals.salvarSenha, 'submit') + ' style="display:flex;flex-direction:column;gap:12px">' +
      '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Nova senha</label>' +
      '<input type="password" id="nova-senha" autocomplete="new-password" placeholder="pelo menos 6 caracteres" style="' + campo + '"></div>' +
      '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Repita a nova senha</label>' +
      '<input type="password" id="nova-senha2" autocomplete="new-password" style="' + campo + '"></div>' +
      '<button type="submit"' + (vals.trocaSenhaSaving ? ' disabled' : '') + ' style="margin-top:4px;padding:12px;border:none;border-radius:9px;background:#1B2344;color:#fff;font-size:14px;font-weight:700;cursor:pointer">' +
      (vals.trocaSenhaSaving ? 'Salvando…' : 'Salvar e entrar') + '</button>' +
      '</form>' +
      '<div style="margin-top:16px;text-align:center">' +
      '<button ' + cb(vals.logout) + ' style="border:none;background:none;padding:0;color:#6b7c93;font-size:12.5px;font-weight:600;cursor:pointer">Sair</button>' +
      '</div></div></div>';
  }

  function selfLinkHtml(vals) {
    var q = (vals.selfLinkQuery || '').toLowerCase();
    var results = (vals.directory || []).filter(function (m) { return !q || m.nome.toLowerCase().indexOf(q) >= 0; }).slice(0, 30);
    return '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px">' +
      '<div style="width:100%;max-width:440px;background:#fff;border:1px solid #e2e9f2;border-radius:14px;padding:28px;box-shadow:0 4px 20px rgba(20,36,58,.08)">' +
      '<div style="font-family:\'Spectral\',serif;font-weight:700;font-size:19px;margin-bottom:4px">Qual desses é você?</div>' +
      '<div style="font-size:12.5px;color:#6b7c93;margin-bottom:16px">Selecione seu nome no cadastro para vincular ao seu login. Se você ainda não está cadastrado, peça para um líder te cadastrar primeiro.</div>' +
      (vals.selfLinkError ? '<div style="background:#f7e2e2;color:#a02020;border-radius:9px;padding:9px 12px;font-size:12.5px;font-weight:600;margin-bottom:14px">Erro: ' + escHtml(vals.selfLinkError) + '</div>' : '') +
      '<input type="text" id="selflink-q" value="' + escHtml(vals.selfLinkQuery) + '" ' + cb(vals.onQuery, 'input') + ' placeholder="Buscar por nome…" style="width:100%;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box;margin-bottom:12px">' +
      (vals.directoryStatus === 'loading'
        ? '<div style="font-size:12.5px;color:#6b7c93">Carregando…</div>'
        : '<div style="max-height:300px;overflow:auto;display:flex;flex-direction:column;gap:6px">' +
          results.map(function (m) {
            return '<button ' + cb(vals.onPick(m.id)) + (vals.selfLinkSaving ? ' disabled' : '') + ' style="text-align:left;padding:10px 12px;border:1px solid #e2e9f2;border-radius:9px;background:#fff;cursor:pointer;font-size:13.5px">' +
              '<b style="color:#14243a">' + escHtml(m.nome) + '</b> <span style="color:#6b7c93">· ' + escHtml(celulaLabel(m.celula)) + '</span></button>';
          }).join('') +
          (results.length === 0 ? '<div style="font-size:12.5px;color:#6b7c93">Ninguém encontrado.</div>' : '') +
          '</div>') +
      '<div style="margin-top:16px;text-align:center">' +
      '<button ' + cb(vals.logout) + ' style="border:none;background:none;padding:0;color:#6B3FA0;font-size:11.5px;font-weight:600;cursor:pointer">Sair</button>' +
      '</div></div></div>';
  }

  // Quem entrou por login social e não tinha convite de um admin: não
  // pode escolher um nome que já existe (isso daria acesso aos dados de
  // outra pessoa) — só criar o próprio cadastro, sempre como Visitante.
  function autoCadastroSocialHtml(vals) {
    var f = vals.socialForm;
    var celulaOpts = (vals.celulasPublicas || []).map(function (c) { return { v: c, label: celulaLabel(c) }; });
    // Mesma regra do cadastro público: sem célula também dá, e a pessoa
    // entra na fila de Administração → Sem célula.
    var celulaPlaceholder = vals.celulasPublicasStatus === 'loading' ? 'Carregando…' : 'Ainda não tenho célula';
    return '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px">' +
      '<div style="width:100%;max-width:460px;background:#fff;border:1px solid #e2e9f2;border-radius:14px;padding:28px;box-shadow:0 4px 20px rgba(20,36,58,.08)">' +
      '<img src="assets/logo-videira.png" alt="Videira Igreja em Células" style="height:40px;width:auto;margin-bottom:16px">' +
      '<div style="font-family:\'Spectral\',serif;font-weight:700;font-size:20px;margin-bottom:4px">Complete seu cadastro</div>' +
      '<div style="font-size:12.5px;color:#6b7c93;margin-bottom:20px">Entrou como <b>' + escHtml(vals.userEmail) + '</b>. Preencha seus dados para concluir o seu cadastro. Se você já é líder e deveria ter acesso, peça para um administrador convidar esse e-mail.</div>' +
      (vals.socialError ? '<div style="background:#f7e2e2;color:#a02020;border-radius:9px;padding:9px 12px;font-size:12.5px;font-weight:600;margin-bottom:14px">Erro: ' + escHtml(vals.socialError) + '</div>' : '') +
      '<form ' + cb(vals.submitSocial, 'submit') + ' style="display:flex;flex-direction:column;gap:14px">' +
      '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Nome completo</label>' +
      '<input type="text" id="social-nome" required value="' + escHtml(f.nome) + '" ' + cb(vals.onSF('nome'), 'input') + ' placeholder="Seu nome" style="width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box"></div>' +
      '<div class="grid-form2">' +
      selectField('Tipo', cb(vals.onSF('tipo'), 'change'), TIPO_OPTIONS, f.tipo) +
      optionalSelectField('Célula que você frequenta', cb(vals.onSF('celula'), 'change'), celulaOpts, f.celula, celulaPlaceholder) +
      '</div>' +
      '<div class="grid-form2">' +
      '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Data de nascimento</label>' +
      '<input type="date" id="social-nasc" required value="' + escHtml(f.nasc) + '" style="width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box"></div>' +
      '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Telefone</label>' +
      '<input type="text" id="social-tel" required value="' + escHtml(f.tel) + '" ' + cb(vals.onSF('tel'), 'input') + ' placeholder="(00) 00000-0000" style="width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box"></div>' +
      '</div>' +
      '<button type="submit"' + (vals.socialSaving ? ' disabled' : '') + ' style="padding:12px;border:none;border-radius:9px;background:#1B2344;color:#fff;font-size:14px;font-weight:700;cursor:pointer">' + (vals.socialSaving ? 'Salvando…' : 'Concluir cadastro') + '</button>' +
      '</form>' +
      '<div style="margin-top:16px;text-align:center">' +
      '<button ' + cb(vals.logout) + ' style="border:none;background:none;padding:0;color:#6B3FA0;font-size:11.5px;font-weight:600;cursor:pointer">Sair</button>' +
      '</div></div></div>';
  }

  function adminCard(title, subtitle, inner) {
    return '<div style="background:#fff;border:1px solid #e2e9f2;border-radius:14px;padding:22px 24px;box-shadow:0 1px 2px rgba(20,36,58,.04);margin-bottom:16px">' +
      '<div style="font-family:\'Spectral\',serif;font-weight:600;font-size:16px;margin-bottom:4px">' + escHtml(title) + '</div>' +
      '<div style="font-size:12.5px;color:#6b7c93;margin-bottom:16px">' + escHtml(subtitle) + '</div>' +
      inner + '</div>';
  }

  function adminBanner(kind, text) {
    var bg = kind === 'ok' ? '#e2f2ea' : (kind === 'warn' ? '#faf1de' : '#f7e2e2');
    var fg = kind === 'ok' ? '#237a5a' : (kind === 'warn' ? '#a1780f' : '#a02020');
    return '<div style="background:' + bg + ';color:' + fg + ';border-radius:9px;padding:10px 14px;font-size:12.5px;font-weight:600;margin-bottom:14px">' + escHtml(text) + '</div>';
  }

  // Depois de autorizar um e-mail: o app não avisa ninguém, então
  // entrega a mensagem pronta pro admin mandar.
  function conviteProntoHtml(vals) {
    var c = vals.adminLiderConvite;
    return '<div style="background:#e2f2ea;border:1px solid #b9ded0;border-radius:11px;padding:14px 16px;margin-bottom:14px">' +
      '<div style="font-size:13px;font-weight:700;color:#237a5a">Acesso liberado para ' + escHtml(c.email) + '</div>' +
      '<div style="font-size:12px;color:#3f6b5b;margin-top:5px">Falta avisar a pessoa — o sistema não manda e-mail. Use a mensagem pronta abaixo:</div>' +
      '<pre style="white-space:pre-wrap;background:#fff;border:1px solid #d3e7dd;border-radius:8px;padding:10px 12px;font-size:11.5px;color:#14243a;margin:10px 0 0;font-family:inherit">' + escHtml(vals.conviteTexto) + '</pre>' +
      '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">' +
      '<button type="button" ' + cb(vals.compartilharConvite) + ' style="display:flex;align-items:center;gap:6px;padding:8px 14px;border:1px solid #149C88;border-radius:9px;background:#fff;font-size:12.5px;color:#0E7A68;font-weight:700;cursor:pointer">' + whatsappIcon + ' Enviar por WhatsApp</button>' +
      '<button type="button" ' + cb(vals.copiarConvite) + ' style="padding:8px 14px;border:1px solid #d4deea;border-radius:9px;background:#fff;font-size:12.5px;color:#4a5b70;font-weight:600;cursor:pointer">' + (vals.adminConviteCopiado ? 'Copiado!' : 'Copiar mensagem') + '</button>' +
      '<button type="button" ' + cb(vals.fecharConvite) + ' style="padding:8px 14px;border:none;background:none;font-size:12.5px;color:#6b7c93;font-weight:600;cursor:pointer">Fechar</button>' +
      '</div></div>';
  }

  // Reset de senha: o admin escolhe a pessoa, define uma senha
  // temporária e entrega a mensagem pronta. No primeiro acesso com essa
  // senha, a pessoa é obrigada a criar a dela (senha_trocada volta a false).
  function adminResetSenhaHtml(vals) {
    var f = vals.adminResetForm;
    var campo = 'width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box';
    var r = vals.adminResetFeito;
    var body = '' +
      (vals.adminResetErro ? adminBanner('error', vals.adminResetErro) : '') +
      (r
        ? '<div style="background:#e2f2ea;border:1px solid #b9ded0;border-radius:11px;padding:14px 16px;margin-bottom:14px">' +
          '<div style="font-size:13px;font-weight:700;color:#237a5a">Senha redefinida para ' + escHtml(r.email) + '</div>' +
          '<div style="font-size:12px;color:#3f6b5b;margin-top:5px">O sistema não avisa ninguém. Mande a mensagem abaixo — ao entrar, a pessoa vai criar a própria senha.</div>' +
          '<pre style="white-space:pre-wrap;background:#fff;border:1px solid #d3e7dd;border-radius:8px;padding:10px 12px;font-size:11.5px;color:#14243a;margin:10px 0 0;font-family:inherit">' + escHtml(vals.adminResetTexto) + '</pre>' +
          '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">' +
          '<button type="button" ' + cb(vals.compartilharReset) + ' style="display:flex;align-items:center;gap:6px;padding:8px 14px;border:1px solid #149C88;border-radius:9px;background:#fff;font-size:12.5px;color:#0E7A68;font-weight:700;cursor:pointer">' + whatsappIcon + ' Enviar por WhatsApp</button>' +
          '<button type="button" ' + cb(vals.copiarReset) + ' style="padding:8px 14px;border:1px solid #d4deea;border-radius:9px;background:#fff;font-size:12.5px;color:#4a5b70;font-weight:600;cursor:pointer">' + (vals.adminResetCopiado ? 'Copiado!' : 'Copiar mensagem') + '</button>' +
          '<button type="button" ' + cb(vals.fecharReset) + ' style="padding:8px 14px;border:none;background:none;font-size:12.5px;color:#6b7c93;font-weight:600;cursor:pointer">Fechar</button>' +
          '</div></div>'
        : '') +
      '<form ' + cb(vals.resetarSenha, 'submit') + ' style="display:flex;flex-direction:column;gap:14px">' +
      '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Pessoa (opcional — só para achar o e-mail)</label>' +
      '<input type="text" id="adminreset-busca" value="' + escHtml(f.query) + '" ' + cb(vals.onAdminResetQuery, 'input') + ' placeholder="Digite o nome" style="' + campo + '">' +
      (f.memberId ? '<div style="font-size:12px;color:#237a5a;font-weight:700;margin-top:6px">' + escHtml(f.nome) + ' selecionado(a) · <button type="button" ' + cb(vals.limparAdminReset) + ' style="border:none;background:none;padding:0;color:#6b7c93;font-size:12px;font-weight:600;cursor:pointer">trocar</button></div>' : '') +
      (vals.adminResetBusca.length
        ? '<div style="margin-top:8px;border:1px solid #e2e9f2;border-radius:10px;max-height:190px;overflow:auto">' +
          vals.adminResetBusca.map(function (m) {
            return '<button type="button" ' + cb(vals.pickAdminReset(m)) + ' style="display:block;width:100%;text-align:left;padding:9px 12px;border:none;border-bottom:1px solid #f0f4f9;background:#fff;font-size:13px;cursor:pointer">' +
              '<b style="color:#14243a">' + escHtml(m.nome) + '</b> <span style="color:#6b7c93">· ' + escHtml(m.email || 'sem e-mail no cadastro') + '</span></button>';
          }).join('') + '</div>'
        : '') +
      '</div>' +
      '<div class="grid-form2">' +
      '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">E-mail de login</label>' +
      '<input type="text" inputmode="email" autocomplete="off" autocapitalize="none" id="adminreset-email" placeholder="email@da.pessoa" style="' + campo + '"></div>' +
      '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Senha temporária</label>' +
      '<input type="text" id="adminreset-senha" autocomplete="off" placeholder="pelo menos 6 caracteres" style="' + campo + '">' +
      '<button type="button" ' + cb(vals.gerarSenhaTemporaria) + ' style="margin-top:6px;border:none;background:none;padding:0;color:#2E4FC7;font-size:12px;font-weight:700;cursor:pointer">Gerar senha</button></div>' +
      '</div>' +
      '<button type="submit"' + (vals.adminResetSaving ? ' disabled' : '') + ' style="align-self:flex-start;padding:11px 20px;border:none;border-radius:9px;background:#1B2344;color:#fff;font-size:13.5px;font-weight:700;cursor:pointer">' +
      (vals.adminResetSaving ? 'Redefinindo…' : 'Resetar senha') + '</button>' +
      '</form>';
    return adminCard('Reset de senha', 'Para quem esqueceu a senha ou precisa de uma nova. Vale só para login com e-mail e senha — quem entra com Google resolve pela própria conta Google.', body);
  }

  function adminBuscaCadastroHtml(vals) {
    var body = '' +
      '<div><label for="admin-busca-cadastro" style="font-size:12px;color:#6b7c93;font-weight:600">Nome da pessoa</label>' +
      '<input type="text" id="admin-busca-cadastro" value="' + escHtml(vals.adminBuscaCadastroQuery) + '" ' + cb(vals.onAdminBuscaCadastro, 'input') + ' placeholder="Digite o nome…" style="width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box"></div>' +
      (vals.adminBuscaCadastroResultados.length
        ? '<div style="margin-top:10px;border:1px solid #e2e9f2;border-radius:10px;max-height:260px;overflow:auto">' +
          vals.adminBuscaCadastroResultados.map(function (m) {
            return '<button type="button" ' + cb(m.onEditar) + ' style="display:flex;justify-content:space-between;align-items:center;gap:10px;width:100%;text-align:left;padding:10px 14px;border:none;border-bottom:1px solid #f0f4f9;background:#fff;font-size:13px;cursor:pointer">' +
              '<span><b style="color:#14243a">' + escHtml(m.nome) + '</b> <span style="color:#6b7c93">· ' + escHtml(m.posicao) + (m.celula ? ' · ' + escHtml(celulaLabel(m.celula)) : '') + '</span></span>' +
              '<span style="color:#2E4FC7;font-size:12px;font-weight:700;white-space:nowrap">Editar →</span></button>';
          }).join('') + '</div>'
        : (vals.adminBuscaCadastroQuery.trim() ? '<div style="margin-top:10px;font-size:12.5px;color:#6b7c93">Ninguém encontrado.</div>' : ''));
    return adminCard('Buscar e editar cadastro', 'Encontre qualquer pessoa cadastrada na rede — mesmo fora da sua célula — e abra a ficha para editar.', body);
  }

  function adminNovaCelulaHtml(vals) {
    var f = vals.adminCelulaForm;
    var body = '' +
      (vals.adminCelulaSalvo ? adminBanner('ok', 'Célula criada com sucesso.') : '') +
      (vals.adminCelulaError ? adminBanner('error', vals.adminCelulaError) : '') +
      '<form ' + cb(vals.criarCelula, 'submit') + ' style="display:flex;flex-direction:column;gap:14px">' +
      '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Nome da célula</label>' +
      '<input type="text" id="admincelula-nome" value="' + escHtml(f.nome) + '" ' + cb(vals.onAdminCelula('nome'), 'input') + ' placeholder="Ex: Família Esperança" style="width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box"></div>' +
      '<div class="grid-form2">' +
      optionalSelectField('Discipulador responsável', cb(vals.onAdminCelula('discipuladorId'), 'change'), vals.discipuladores, f.discipuladorId, 'Nenhum ainda') +
      optionalSelectField('Obreiro/Pastor responsável', cb(vals.onAdminCelula('obreiroId'), 'change'), vals.obreiros, f.obreiroId, 'Nenhum ainda') +
      '</div>' +
      '<button type="submit"' + (vals.adminCelulaSaving ? ' disabled' : '') + ' style="align-self:flex-start;padding:10px 18px;border:none;border-radius:9px;background:#1B2344;color:#fff;font-size:13.5px;font-weight:700;cursor:pointer">' + (vals.adminCelulaSaving ? 'Criando…' : 'Criar célula') + '</button>' +
      '</form>';
    return adminCard('Nova Célula', 'Cadastre uma célula nova pra ela aparecer nos formulários de cadastro (interno e público).', body);
  }

  function adminNovaLiderancaHtml(vals) {
    var f = vals.adminLiderForm;
    var modoBtn = function (modo, label) {
      var active = f.modo === modo;
      return '<button type="button" ' + cb(vals.setAdminLiderModo(modo)) + ' style="padding:8px 14px;border:1px solid ' + (active ? '#1B2344' : '#d4deea') + ';border-radius:8px;background:' + (active ? '#1B2344' : '#fff') + ';color:' + (active ? '#fff' : '#4a5b70') + ';font-size:12.5px;font-weight:600;cursor:pointer">' + label + '</button>';
    };
    var pessoaBlock = f.modo === 'novo'
      ? '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Nome completo</label>' +
        '<input type="text" id="adminlider-nome" value="' + escHtml(f.nome) + '" ' + cb(vals.onAdminLider('nome'), 'input') + ' placeholder="Nome da pessoa" style="width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box"></div>'
      : '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Buscar pessoa já cadastrada</label>' +
        '<input type="text" id="adminlider-busca" value="' + escHtml(f.query) + '" ' + cb(vals.onAdminLider('query'), 'input') + ' placeholder="Nome da pessoa" style="width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box">' +
        (f.memberId
          ? '<div style="margin-top:8px;font-size:12.5px;color:#237a5a;font-weight:600">Selecionada: ' + escHtml(f.nome) + '</div>'
          : (vals.adminLiderBusca.length
            ? '<div style="margin-top:8px;max-height:160px;overflow:auto;display:flex;flex-direction:column;gap:5px">' +
              vals.adminLiderBusca.map(function (m) {
                return '<button type="button" ' + cb(vals.pickAdminLiderExistente(m)) + ' style="text-align:left;padding:8px 10px;border:1px solid #e2e9f2;border-radius:8px;background:#fff;cursor:pointer;font-size:12.5px">' +
                  '<b style="color:#14243a">' + escHtml(m.nome) + '</b> <span style="color:#6b7c93">· ' + escHtml(m.posicao) + (m.celula ? ' · ' + escHtml(celulaLabel(m.celula)) : '') +
                  (m.email ? ' · ' + escHtml(m.email) : '') + '</span></button>';
              }).join('') + '</div>'
            : (f.query.trim() ? '<div style="margin-top:8px;font-size:12.5px;color:#6b7c93">Ninguém encontrado.</div>' : ''))) +
        '</div>';
    var body = '' +
      '<div style="display:flex;gap:8px;margin-bottom:16px">' + modoBtn('novo', 'Nova pessoa') + modoBtn('existente', 'Pessoa já cadastrada') + '</div>' +
      (vals.adminLiderSalvo && !vals.adminLiderConvite ? adminBanner('ok', 'Liderança cadastrada com sucesso.') : '') +
      (vals.adminLiderConvite ? conviteProntoHtml(vals) : '') +
      (vals.adminLiderError ? adminBanner('error', vals.adminLiderError) : '') +
      (vals.adminLiderSemDiscipulador ? adminBanner('warn', 'Essa célula ainda não tem discipulador responsável — defina um em "Nova Célula" ou na tabela abaixo antes de enviar.') : '') +
      '<form ' + cb(vals.submitAdminLider, 'submit') + ' style="display:flex;flex-direction:column;gap:14px">' +
      pessoaBlock +
      '<div class="grid-form2">' +
      selectField('Posição', cb(vals.onAdminLider('posicao'), 'change'), vals.posicoesAdminLideranca, f.posicao) +
      (celulaObrigatoria(f.posicao)
        ? selectField('Célula', cb(vals.onAdminLider('celula'), 'change'), vals.celulaOptionsForm, f.celula, 'Selecionar')
        : '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Célula</label>' +
          '<div style="margin-top:5px;padding:10px 12px;border:1px dashed #d4deea;border-radius:9px;font-size:12.5px;color:#8a99ab">Não se aplica a esta posição</div></div>') +
      '</div>' +
      '<label style="display:flex;align-items:center;gap:8px;font-size:13px;color:#14243a;font-weight:600;cursor:pointer">' +
      '<input type="checkbox"' + (f.criarLogin ? ' checked' : '') + ' ' + cb(function (e) { setAdminLiderField('criarLogin', e.target.checked); }, 'change') + '> Criar acesso de login agora' +
      '</label>' +
      (f.criarLogin
        ? '<div style="display:flex;gap:8px">' +
          ['senha', 'google'].map(function (tipo) {
            var ativo = (f.tipoLogin || 'senha') === tipo;
            var label = tipo === 'senha' ? 'Definir senha inicial' : 'Autorizar e-mail do Google';
            return '<button type="button" ' + cb(function () { setAdminLiderField('tipoLogin', tipo); }) + ' style="padding:7px 12px;border:1px solid ' + (ativo ? '#1B2344' : '#d4deea') + ';border-radius:8px;background:' + (ativo ? '#1B2344' : '#fff') + ';color:' + (ativo ? '#fff' : '#4a5b70') + ';font-size:12px;font-weight:600;cursor:pointer">' + label + '</button>';
          }).join('') +
          '</div>' +
          ((f.tipoLogin || 'senha') === 'google'
            ? '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">E-mail do Google</label>' +
              '<input type="email" id="adminlider-email" placeholder="pessoa@gmail.com" style="width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box">' +
              '<div style="font-size:11.5px;color:#8a99ab;margin-top:6px">Quando a pessoa entrar com o Google usando esse e-mail, o acesso é vinculado sozinho — sem senha.</div>' +
              '<div style="background:#faf1de;color:#a1780f;border-radius:8px;padding:9px 11px;font-size:11.5px;font-weight:600;margin-top:8px">O sistema <b>não envia e-mail</b> pra pessoa. Ao salvar, aparece aqui uma mensagem pronta pra você mandar por WhatsApp.</div></div>'
            : '<div class="grid-form2">' +
              '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">E-mail de login</label>' +
              '<input type="email" id="adminlider-email" placeholder="pessoa@exemplo.com" style="width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box"></div>' +
              '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Senha inicial</label>' +
              '<input type="text" id="adminlider-senha" placeholder="mínimo 6 caracteres" style="width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box"></div>' +
              '</div>')
        : '') +
      '<button type="submit"' + (vals.adminLiderSaving ? ' disabled' : '') + ' style="align-self:flex-start;padding:10px 18px;border:none;border-radius:9px;background:#1B2344;color:#fff;font-size:13.5px;font-weight:700;cursor:pointer">' + (vals.adminLiderSaving ? 'Salvando…' : 'Cadastrar') + '</button>' +
      '</form>';
    return adminCard('Nova Liderança', 'Cadastre um novo Pastor, Obreiro, Discipulador ou Líder — e, se quiser, já crie o login dele.', body);
  }

  function adminEditarCelulaHtml(vals) {
    var e = vals.adminCelulaEdit;
    // Se quem responde hoje mudou de posição, ainda aparece como "(atual)"
    // — senão o select mostraria "Nenhum" e salvar apagaria o vínculo.
    var comAtual = function (lista, id) {
      if (!id || lista.some(function (o) { return o.v === id; })) return lista;
      var m = memberById(id);
      return [{ v: id, label: (m ? m.nome : 'Pessoa fora da sua lista') + ' (atual)' }].concat(lista);
    };
    var novoNome = (e.nome || '').trim();
    var renomeando = !!novoNome && novoNome !== e.original;
    var body = '' +
      (vals.adminCelulaEditError ? adminBanner('error', vals.adminCelulaEditError) : '') +
      (renomeando ? adminBanner('warn', 'Ao salvar, todas as pessoas desta célula (' + vals.adminCelulaEditPessoas + ' ativas, mais inativas e transferidas) passam para o nome "' + novoNome + '". Se a planilha de Presença por Célula usa o nome antigo, atualize lá também.') : '') +
      '<form ' + cb(vals.salvarEdicaoCelula, 'submit') + ' style="display:flex;flex-direction:column;gap:14px">' +
      '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Nome da célula</label>' +
      '<input type="text" id="admincelula-edit-nome" value="' + escHtml(e.nome) + '" ' + cb(vals.onAdminCelulaEdit('nome'), 'input') + ' style="width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box"></div>' +
      '<div class="grid-form2">' +
      optionalSelectField('Discipulador responsável', cb(vals.onAdminCelulaEdit('discipuladorId'), 'change'), comAtual(vals.discipuladores, e.discipuladorId), e.discipuladorId, 'Nenhum') +
      optionalSelectField('Obreiro/Pastor responsável', cb(vals.onAdminCelulaEdit('obreiroId'), 'change'), comAtual(vals.obreiros, e.obreiroId), e.obreiroId, 'Nenhum') +
      '</div>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap">' +
      '<button type="submit"' + (vals.adminCelulaEditSaving ? ' disabled' : '') + ' style="padding:10px 18px;border:none;border-radius:9px;background:#1B2344;color:#fff;font-size:13.5px;font-weight:700;cursor:pointer">' + (vals.adminCelulaEditSaving ? 'Salvando…' : 'Salvar alterações') + '</button>' +
      '<button type="button" ' + cb(vals.cancelarEdicaoCelula) + ' style="padding:10px 16px;border:1px solid #d4deea;border-radius:9px;background:#fff;font-size:13px;color:#6b7c93;font-weight:600;cursor:pointer">Cancelar</button>' +
      '<button type="button" ' + cb(vals.excluirCelulaAtual) + (vals.adminCelulaExcluindo ? ' disabled' : '') + ' style="margin-left:auto;padding:10px 16px;border:1px solid #f3c6c6;border-radius:9px;background:#fff;font-size:13px;color:#B0281E;font-weight:600;cursor:pointer">' + (vals.adminCelulaExcluindo ? 'Excluindo…' : 'Excluir célula') + '</button>' +
      '</div>' +
      (vals.adminCelulaEditPessoas > 0 ? '<div style="font-size:11.5px;color:#8a99ab;margin-top:8px">Só é possível excluir uma célula sem ninguém cadastrado nela — hoje tem ' + vals.adminCelulaEditPessoas + ' pessoa(s). Transfira-as antes.</div>' : '') +
      '</form>';
    // Link que o líder usa para lançar a frequência sem login.
    var token = vals.adminLinkToken;
    body += '<div style="margin-top:18px;padding-top:16px;border-top:1px dashed #e6ecf4">' +
      '<div style="font-size:13.5px;font-weight:800;color:#14243a">Link de frequência (sem login)</div>' +
      '<div class="home-card-sub" style="margin-top:2px">O líder abre esse link no celular e lança a presença desta célula, sem precisar de conta. Gerar um link novo desativa o anterior.</div>' +
      (token
        ? '<div style="margin-top:10px;background:#f7f9fc;border:1px solid #e6ecf4;border-radius:10px;padding:10px 12px;font-size:11.5px;color:#4a5b70;overflow-wrap:anywhere">' + escHtml(vals.linkFrequenciaUrl(token)) + '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">' +
          '<button type="button" ' + cb(vals.compartilharLinkFrequencia(token)) + ' style="display:flex;align-items:center;gap:6px;padding:8px 14px;border:1px solid #149C88;border-radius:999px;background:#fff;font-size:12.5px;color:#0E7A68;font-weight:700;cursor:pointer">' + whatsappIcon + ' Enviar por WhatsApp</button>' +
          '<button type="button" ' + cb(vals.copiarLinkFrequencia(token)) + ' style="padding:8px 14px;border:1px solid #d4deea;border-radius:999px;background:#fff;font-size:12.5px;color:#4a5b70;font-weight:600;cursor:pointer">' + (vals.adminLinkCopiado ? 'Copiado!' : 'Copiar link') + '</button>' +
          '<button type="button" ' + cb(vals.gerarLinkFrequencia) + (vals.adminLinkSaving ? ' disabled' : '') + ' style="padding:8px 14px;border:none;background:none;font-size:12.5px;color:#a02020;font-weight:700;cursor:pointer">Gerar link novo</button>' +
          '</div>'
        : '<button type="button" ' + cb(vals.gerarLinkFrequencia) + (vals.adminLinkSaving ? ' disabled' : '') + ' style="margin-top:10px;padding:9px 16px;border:none;border-radius:999px;background:#149C88;color:#fff;font-size:12.5px;font-weight:700;cursor:pointer">' + (vals.adminLinkSaving ? 'Gerando…' : 'Gerar link de frequência') + '</button>') +
      '</div>';
    return adminCard('Editar célula · ' + celulaLabel(e.original), 'Altere o nome e quem responde por ela. As pessoas continuam na célula.', body);
  }

  // Pedidos feitos em "Já sou líder" (tela pública). "Liberar acesso"
  // preenche a Nova Liderança logo abaixo; ao salvar, o pedido fica
  // aprovado sozinho.
  function adminSolicitacoesHtml(vals) {
    var lista = vals.solicitacoes || [];
    if (!lista.length) return '';
    var rotulo = function (fn) { return (FUNCOES_SOLICITACAO.filter(function (o) { return o.v === fn; })[0] || {}).label || fn; };
    // Cada dado informado na tela "Já sou líder" em linha própria, com
    // rótulo — inclusive o que ficou em branco, para não passar batido.
    var dado = function (rotuloCampo, valor, destaque) {
      var vazio = !valor;
      return '<div style="min-width:0">' +
        '<div style="font-size:10.5px;text-transform:uppercase;letter-spacing:.08em;color:#8a99ab;font-weight:700">' + rotuloCampo + '</div>' +
        '<div style="font-size:13px;margin-top:2px;overflow-wrap:anywhere;' + (vazio ? 'color:#b08a2e;font-weight:600;font-style:italic' : 'color:#14243a;font-weight:' + (destaque ? '800' : '600')) + '">' +
        (vazio ? 'não informado' : escHtml(valor)) + '</div></div>';
    };
    var body = '<div style="display:flex;flex-direction:column;gap:12px">' +
      lista.map(function (s) {
        var ativo = vals.adminSolicitacaoId === s.id;
        var enviado = new Date(s.criado_em);
        var quando = enviado.toLocaleDateString('pt-BR') + ' às ' + enviado.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        return '<div style="padding:14px 16px;border:1px solid ' + (ativo ? '#3B5FDD' : '#e6ecf4') + ';border-radius:14px;background:' + (ativo ? '#eef3ff' : '#f7f9fc') + '">' +
          '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">' +
          '<div><div style="font-size:15px;font-weight:800;color:#14243a">' + escHtml(s.nome) + '</div>' +
          '<span style="display:inline-block;margin-top:5px;padding:2px 10px;border-radius:999px;font-size:11px;font-weight:700;background:' + (s.ja_cadastrado ? '#e0f4ef' : '#fdf1da') + ';color:' + (s.ja_cadastrado ? '#0E7A68' : '#A1780F') + '">' +
          (s.ja_cadastrado ? 'Já está no cadastro' : 'Pessoa nova') + '</span></div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
          (ativo
            ? '<span style="font-size:12px;color:#2E4FC7;font-weight:700;padding:8px 4px">Complete em "Nova Liderança" ↓</span>'
            : '<button type="button" ' + cb(vals.liberarSolicitacao(s)) + ' style="padding:8px 14px;border:none;border-radius:999px;background:#149C88;color:#fff;font-size:12.5px;font-weight:700;cursor:pointer">Liberar acesso</button>') +
          '<button type="button" ' + cb(vals.recusarSolicitacao(s)) + ' style="padding:8px 14px;border:1px solid #d4deea;border-radius:999px;background:#fff;font-size:12.5px;color:#a02020;font-weight:600;cursor:pointer">Recusar</button>' +
          '</div></div>' +
          '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-top:12px;padding-top:12px;border-top:1px dashed #dde5ef">' +
          dado('Função', rotulo(s.funcao)) +
          (FUNCOES_LIDER_DE_CELULA.indexOf(s.funcao) >= 0 ? dado('Célula que lidera', s.celula ? celulaLabel(s.celula) : '') : '') +
          dado('E-mail', s.email, true) +
          dado('Telefone', s.telefone) +
          dado('Enviado em', quando) +
          '</div></div>';
      }).join('') + '</div>';
    return adminCard('Pedidos de acesso · ' + lista.length,
      'Feitos em "Já sou líder", na tela de cadastro. "Liberar acesso" preenche a Nova Liderança abaixo — confira, crie o login e salve.', body);
  }

  var ACESSO_ESTADOS = {
    comacesso: ['Com acesso', '#0E7A68', 'rgba(14,122,104,.14)'],
    convidado: ['Convite enviado', '#A1780F', 'rgba(161,120,15,.16)'],
    semacesso: ['Sem acesso', '#B0281E', 'rgba(176,40,30,.12)'],
    sememail: ['Sem e-mail', '#6b7c93', 'rgba(20,36,58,.08)'],
  };

  function adminAcessosHtml(vals) {
    var linhas = vals.acessosLinhas;
    var marcados = linhas.filter(function (l) { return l.marcado; });
    var contaEstado = function (e) { return vals.acessosLinhas.length, (state.acessos || []).length ? null : null; };
    var filtroBtn = function (chave, label) {
      var on = vals.acessosFiltro === chave;
      return '<button type="button" ' + cb(vals.setAcessosFiltro(chave)) + ' style="padding:7px 13px;border-radius:999px;border:1px solid ' + (on ? 'transparent' : 'rgba(20,36,58,.12)') + ';background:' + (on ? '#1B2344' : 'rgba(255,255,255,.8)') + ';color:' + (on ? '#fff' : '#44546a') + ';font-family:inherit;font-size:12px;font-weight:800;cursor:pointer">' + escHtml(label) + '</button>';
    };
    var tag = function (estado) {
      var t = ACESSO_ESTADOS[estado] || ACESSO_ESTADOS.sememail;
      return '<span style="display:inline-block;padding:4px 10px;border-radius:999px;font-size:11.5px;font-weight:800;color:' + t[1] + ';background:' + t[2] + '">' + t[0] + '</span>';
    };

    var feito = vals.acessosFeito
      ? '<div style="background:rgba(14,122,104,.1);border:1px solid rgba(14,122,104,.3);border-radius:16px;padding:14px 16px;margin-bottom:14px">' +
        '<div style="font-size:13px;font-weight:800;color:#237a5a">' +
        (vals.acessosFeito.tipo === 'google' ? 'Acesso liberado para ' + vals.acessosFeito.pessoas.length + ' pessoa(s)' : (vals.acessosFeito.tipo === 'reset' ? 'Senha redefinida' : 'Login criado')) + '</div>' +
        '<div style="font-size:12px;color:#3f6b5b;margin-top:4px">O sistema não avisa ninguém. Mande a mensagem abaixo.</div>' +
        '<pre style="white-space:pre-wrap;background:#fff;border:1px solid rgba(20,36,58,.1);border-radius:12px;padding:11px 13px;font-size:11.5px;color:#14243a;margin:10px 0 0;font-family:inherit">' + escHtml(vals.acessosTexto) + '</pre>' +
        '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">' +
        '<button type="button" ' + cb(vals.compartilharAcesso) + ' style="display:flex;align-items:center;gap:6px;padding:9px 14px;border:1px solid rgba(20,156,136,.35);border-radius:12px;background:#fff;font-family:inherit;font-size:12.5px;color:#0E7A68;font-weight:800;cursor:pointer">' + whatsappIcon + ' Enviar por WhatsApp</button>' +
        '<button type="button" ' + cb(vals.copiarAcesso) + ' style="padding:9px 14px;border:1px solid rgba(20,36,58,.12);border-radius:12px;background:#fff;font-family:inherit;font-size:12.5px;color:#44546a;font-weight:700;cursor:pointer">' + (vals.acessosCopiado ? 'Copiado!' : 'Copiar') + '</button>' +
        '<button type="button" ' + cb(vals.fecharAcessoFeito) + ' style="padding:9px 14px;border:none;background:none;font-family:inherit;font-size:12.5px;color:#6b7c93;font-weight:700;cursor:pointer">Fechar</button>' +
        '</div></div>'
      : '';

    var selecao = marcados.length
      ? '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;background:rgba(20,156,136,.1);border:1px solid rgba(20,156,136,.3);border-radius:16px;padding:12px 14px;margin-bottom:12px">' +
        '<div style="font-size:12.5px;font-weight:800;color:#0E7A68">' + marcados.length + ' selecionado(s)</div>' +
        '<div style="font-size:12px;color:#44546a;flex:1;min-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + escHtml(marcados.map(function (m) { return m.nome; }).join(', ')) + '</div>' +
        '<button type="button" ' + cb(vals.liberarGoogle(marcados)) + (vals.acessosSaving ? ' disabled' : '') + ' style="display:flex;align-items:center;gap:8px;padding:10px 16px;border:none;border-radius:13px;background:linear-gradient(135deg,#16A394,#0E7A68);color:#fff;font-family:inherit;font-size:12.5px;font-weight:800;cursor:pointer">' +
        googleIcon + (vals.acessosSaving ? 'Liberando…' : 'Liberar com Google') + '</button>' +
        '<button type="button" ' + cb(vals.limparMarcadosAcessos) + ' style="border:none;background:none;font-family:inherit;font-size:12px;color:#6b7c93;font-weight:700;cursor:pointer">Limpar</button>' +
        '</div>'
      : '';

    var lista = linhas.length
      ? linhas.map(function (l) {
        var acao = l.estado === 'sememail'
          ? '<button type="button" ' + cb(vals.pedirEmail(l.id)) + ' style="padding:9px 14px;border:1px solid rgba(20,36,58,.14);border-radius:12px;background:rgba(255,255,255,.9);font-family:inherit;font-size:12px;font-weight:800;color:#1B2344;cursor:pointer">Preencher e-mail</button>'
          : (l.estado === 'comacesso'
            ? '<button type="button" ' + cb(vals.liberarSenha(l)) + ' style="padding:9px 14px;border:1px solid rgba(46,79,199,.25);border-radius:12px;background:rgba(255,255,255,.9);font-family:inherit;font-size:12px;font-weight:800;color:#2E4FC7;cursor:pointer">Resetar senha</button>'
            : '<button type="button" ' + cb(vals.liberarGoogle([l])) + (vals.acessosSaving ? ' disabled' : '') + ' style="display:flex;align-items:center;gap:7px;padding:9px 14px;border:none;border-radius:12px;background:#1B2344;color:#fff;font-family:inherit;font-size:12px;font-weight:800;cursor:pointer">' + googleIcon + 'Liberar</button>');
        return '<div class="acesso-linha">' +
          (l.podeLiberar
            ? '<input type="checkbox"' + (l.marcado ? ' checked' : '') + ' ' + cb(vals.toggleAcesso(l.id), 'change') + ' aria-label="Selecionar ' + escHtml(l.nome) + '" style="width:18px;height:18px;accent-color:#0E7A68">'
            : '<span></span>') +
          '<div style="min-width:0"><div style="font-size:13.5px;font-weight:800;overflow-wrap:anywhere">' + escHtml(l.nome) + '</div>' +
          '<div style="font-size:11.5px;color:#8a99ab">' + escHtml(l.posicao) + ' · ' + escHtml(l.celula) + '</div></div>' +
          '<div style="font-size:12.5px;color:#44546a;font-weight:600;overflow-wrap:anywhere;min-width:0">' + (l.email ? escHtml(l.email) : '<span style="color:#A1780F;font-weight:800">falta o e-mail</span>') + '</div>' +
          '<div>' + tag(l.estado) + (l.ultimoAcesso ? '<div style="font-size:11px;color:#8a99ab;margin-top:3px">entrou em ' + escHtml(l.ultimoAcesso) + '</div>' : '') + '</div>' +
          '<div style="display:flex;justify-content:flex-end">' + acao + '</div>' +
          '</div>';
      }).join('')
      : '<div style="padding:22px;text-align:center;font-size:13px;color:#7b8aa0">' +
        (vals.acessosStatus === 'loading' ? 'Carregando os acessos…'
          : vals.acessosStatus === 'error' ? 'Falta rodar supabase/add_painel_acessos.sql no Supabase.'
          : 'Ninguém nesse filtro.') + '</div>';

    var body = '' +
      (vals.acessosErro ? adminBanner('error', vals.acessosErro) : '') +
      feito +
      '<div style="display:flex;gap:9px;flex-wrap:wrap;align-items:center;margin-bottom:14px">' +
      '<input type="text" id="acessos-busca" value="' + escHtml(vals.acessosBusca) + '" ' + cb(vals.onAcessosBusca, 'input') + ' placeholder="Buscar pessoa ou e-mail…" style="flex:1 1 220px;min-width:0;padding:10px 13px;border-radius:14px;border:1px solid rgba(20,36,58,.12);background:rgba(255,255,255,.85);font-family:inherit;font-size:13px">' +
      filtroBtn('faltando', 'Falta liberar') + filtroBtn('convidados', 'Convite enviado') + filtroBtn('comacesso', 'Com acesso') + filtroBtn('todos', 'Todos') +
      (linhas.filter(function (l) { return l.podeLiberar; }).length > 1 ? '<button type="button" ' + cb(vals.marcarTodosAcessos(linhas)) + ' style="border:none;background:none;font-family:inherit;font-size:12px;color:#2E4FC7;font-weight:800;cursor:pointer">Selecionar todos</button>' : '') +
      '</div>' +
      selecao +
      '<div class="acesso-cab"><span></span><div>Pessoa</div><div>E-mail</div><div>Situação</div><div></div></div>' +
      '<div style="display:flex;flex-direction:column;gap:8px">' + lista + '</div>' +
      '<div style="display:flex;align-items:center;gap:10px;margin-top:14px;padding:11px 14px;border-radius:14px;background:rgba(46,79,199,.07);border:1px dashed rgba(46,79,199,.28);font-size:12.5px;color:#2E4FC7;font-weight:700">' +
      'Ninguém é cadastrado de novo aqui: a lista é o cadastro que já existe. Para dar acesso com senha em vez do Google, use "Nova Liderança" na aba Estrutura.' +
      '</div>' +
      '<div style="margin-top:12px"><label for="acesso-senha" style="font-size:11.5px;font-weight:800;color:#8a99ab">Senha temporária (para "Resetar senha")</label>' +
      '<input type="text" id="acesso-senha" placeholder="pelo menos 6 caracteres" style="width:100%;max-width:280px;margin-top:5px;padding:10px 13px;border-radius:13px;border:1px solid rgba(20,36,58,.12);background:rgba(255,255,255,.85);font-family:inherit;font-size:13px;display:block"></div>';

    return adminCard('Acessos', 'Quem já está no cadastro só precisa do e-mail. Marque vários e libere de uma vez.', body);
  }

  // Administração → Sem célula: a fila de quem está cadastrado sem
  // célula. Cada linha traz a pessoa, de onde ela veio e um select com
  // as células cadastradas — alocar é escolher e clicar.
  function adminSemCelulaHtml(vals) {
    var linhas = vals.semCelulaRows;
    var lista = linhas.length
      ? linhas.map(function (l) {
        return '<div class="semcel-linha">' +
          '<div style="min-width:0">' +
          '<button type="button" ' + cb(l.onFicha) + ' style="border:none;background:none;padding:0;font-family:inherit;font-size:13.5px;font-weight:800;color:#1B2344;text-align:left;cursor:pointer;overflow-wrap:anywhere">' + escHtml(l.nome) + '</button>' +
          '<div style="font-size:11.5px;color:#8a99ab">' + escHtml(l.posicao) + ' · ' + escHtml(l.tipo) + ' · ' + escHtml(l.numeroLabel) + '</div>' +
          '</div>' +
          '<div><span style="display:inline-block;padding:4px 10px;border-radius:999px;font-size:11.5px;font-weight:800;color:' +
          (l.fora ? '#A1780F;background:rgba(245,184,46,.18)' : '#0E7A68;background:rgba(14,122,104,.12)') + '">' + escHtml(l.situacaoLabel) + '</span></div>' +
          // id pra não perder o foco no redesenho que vem depois do change
          '<div><select id="semcel-sel-' + escHtml(l.id) + '" ' + cb(l.onEscolha, 'change') + ' aria-label="Célula de ' + escHtml(l.nome) + '" style="width:100%;padding:9px 11px;border-radius:12px;border:1px solid rgba(20,36,58,.14);background:#fff;font-family:inherit;font-size:13px">' +
          opt('', 'Escolher célula…', l.escolha === '') +
          l.celulaOptions.map(function (o) { return opt(o.v, o.label, l.escolha === o.v); }).join('') +
          '</select></div>' +
          '<div style="display:flex;justify-content:flex-end">' +
          '<button type="button" ' + cb(l.onAlocar) + (l.salvando || !l.escolha ? ' disabled' : '') +
          ' style="padding:9px 16px;border:none;border-radius:12px;background:' + (l.escolha ? '#1B2344' : 'rgba(20,36,58,.18)') + ';color:#fff;font-family:inherit;font-size:12.5px;font-weight:800;cursor:' + (l.escolha ? 'pointer' : 'default') + '">' +
          (l.salvando ? 'Alocando…' : 'Alocar') + '</button>' +
          '</div></div>';
      }).join('')
      : '<div style="padding:22px;text-align:center;font-size:13px;color:#7b8aa0">' +
        (vals.semCelulaBusca ? 'Ninguém com esse nome nesta fila.' : 'Ninguém esperando célula agora.') + '</div>';

    var body = '' +
      (vals.semCelulaErro ? adminBanner('error', vals.semCelulaErro) : '') +
      (vals.semCelulaFeito
        ? '<div style="display:flex;align-items:center;gap:10px;background:#e2f2ea;color:#237a5a;border-radius:9px;padding:10px 14px;font-size:12.5px;font-weight:600;margin-bottom:14px">' +
          '<span style="flex:1">' + escHtml(vals.semCelulaFeito) + '</span>' +
          '<button type="button" ' + cb(vals.fecharSemCelulaFeito) + ' style="border:none;background:none;padding:0;font-family:inherit;font-size:12px;color:#237a5a;font-weight:800;cursor:pointer">Fechar</button></div>'
        : '') +
      '<div style="display:flex;gap:9px;flex-wrap:wrap;align-items:center;margin-bottom:14px">' +
      '<input type="text" id="semcelula-busca" value="' + escHtml(vals.semCelulaBusca) + '" ' + cb(vals.onSemCelulaBusca, 'input') + ' placeholder="Buscar pessoa…" style="flex:1 1 220px;min-width:0;padding:10px 13px;border-radius:14px;border:1px solid rgba(20,36,58,.12);background:rgba(255,255,255,.85);font-family:inherit;font-size:13px">' +
      '<span style="font-size:12.5px;color:#6b7c93;font-weight:700">' + vals.semCelulaTotal + ' na fila</span>' +
      '</div>' +
      (vals.semCelulaTemInativo
        ? '<label style="display:flex;align-items:center;gap:8px;margin-bottom:14px;font-size:12.5px;color:#14243a;font-weight:600;cursor:pointer">' +
          '<input type="checkbox"' + (vals.semCelulaReativar ? ' checked' : '') + ' ' + cb(vals.setSemCelulaReativar, 'change') + ' style="width:17px;height:17px;accent-color:#0E7A68">' +
          'Ao alocar, marcar como Ativo quem está fora da contagem</label>'
        : '') +
      '<div class="semcel-cab"><div>Pessoa</div><div>Situação</div><div>Célula</div><div></div></div>' +
      '<div style="display:flex;flex-direction:column;gap:8px">' + lista + '</div>' +
      '<div style="display:flex;align-items:center;gap:10px;margin-top:14px;padding:11px 14px;border-radius:14px;background:rgba(46,79,199,.07);border:1px dashed rgba(46,79,199,.28);font-size:12.5px;color:#2E4FC7;font-weight:700">' +
      'Enquanto está sem célula, a pessoa só aparece para quem tem acesso total — nenhum líder a enxerga. Alocar resolve isso na hora.' +
      '</div>';

    return adminCard('Sem célula definida', 'Quem está cadastrado mas ainda não pertence a nenhuma célula. Escolha a célula e clique em Alocar.', body);
  }

  function hierarquiaHtml(vals) {
    var abaBtn = function (chave, label, n) {
      var on = vals.adminAba === chave;
      var bolinha = n
        ? '<span style="display:inline-block;margin-left:7px;padding:1px 7px;border-radius:999px;font-size:11px;font-weight:800;background:' + (on ? 'rgba(255,255,255,.22)' : 'rgba(176,138,46,.18)') + ';color:' + (on ? '#fff' : '#A1780F') + '">' + n + '</span>'
        : '';
      return '<button type="button" ' + cb(vals.setAdminAba(chave)) + ' style="padding:10px 18px;border-radius:999px;border:1px solid ' + (on ? 'transparent' : 'rgba(20,36,58,.12)') + ';background:' + (on ? '#1B2344' : 'rgba(255,255,255,.8)') + ';color:' + (on ? '#fff' : '#44546a') + ';font-family:inherit;font-size:13px;font-weight:800;cursor:pointer">' + escHtml(label) + bolinha + '</button>';
    };
    var html = '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:16px 0 16px">' +
      abaBtn('acessos', 'Acessos') + abaBtn('semcelula', 'Sem célula', vals.semCelulaTotal) + abaBtn('estrutura', 'Células e liderança') + '</div>';

    if (vals.adminAba === 'acessos') {
      html += adminSolicitacoesHtml(vals);
      html += adminAcessosHtml(vals);
      return html;
    }

    if (vals.adminAba === 'semcelula') {
      return html + adminSemCelulaHtml(vals);
    }

    html += '<div style="margin:0 0 20px;font-size:12.5px;color:#6b7c93">Cadastre novas células e liderança, e defina quem é o discipulador e o obreiro responsável por cada célula. Isso controla o que cada líder vê nos relatórios.</div>';
    html += adminBuscaCadastroHtml(vals);
    html += adminNovaCelulaHtml(vals);
    html += '<div id="admin-nova-lideranca">' + adminNovaLiderancaHtml(vals) + '</div>';
    html += adminResetSenhaHtml(vals);
    html += '<div style="font-family:\'Spectral\',serif;font-weight:600;font-size:16px;margin:20px 0 4px">Células cadastradas</div>' +
      '<div style="font-size:12.5px;color:#6b7c93;margin-bottom:12px">Clique em Editar para mudar o nome da célula ou quem responde por ela.</div>';
    if (vals.adminCelulaEditSalvo) html += adminBanner('ok', vals.adminCelulaEditSalvo);
    if (vals.adminCelulaEdit) html += adminEditarCelulaHtml(vals);
    var th = function (label, align, pad) {
      return '<th style="text-align:' + align + ';padding:10px ' + pad + ';font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:#6b7c93;font-weight:600;border-bottom:1px solid #e2e9f2">' + label + '</th>';
    };
    var naoDefinido = '<span style="color:#b08a2e;font-weight:600">Não definido</span>';
    html += '<div style="background:#fff;border:1px solid #e2e9f2;border-radius:14px;box-shadow:0 1px 2px rgba(20,36,58,.04);overflow:hidden">' +
      '<div class="table-scroll"><table style="width:100%;border-collapse:collapse;font-size:13px"><thead>' +
      '<tr style="position:sticky;top:0;background:#f5f8fc;z-index:1">' +
      th('Célula', 'left', '22px') + th('Pessoas', 'right', '12px') + th('Discipulador responsável', 'left', '12px') + th('Obreiro/Pastor responsável', 'left', '12px') + th('', 'right', '22px') +
      '</tr></thead><tbody>' +
      vals.hierarquiaRows.map(function (r) {
        return '<tr style="border-bottom:1px solid #f0f4f9' + (r.editando ? ';background:#eef3ff' : '') + '">' +
          '<td style="padding:12px 22px;font-weight:700;color:#14243a">' + escHtml(r.celulaLabelText) + '</td>' +
          '<td style="padding:12px;text-align:right;color:#4a5b70;font-variant-numeric:tabular-nums;white-space:nowrap">' +
          '<b style="color:#14243a">' + r.pessoas + '</b> ativo' + (r.pessoas === 1 ? '' : 's') +
          (r.totalCadastros > r.pessoas
            ? '<span style="color:#8a99ab" title="Inclui inativos, transferidos e perdidos, que não aparecem nas listas — mas contam ao excluir a célula."> · ' + r.totalCadastros + ' no total</span>'
            : '') +
          '</td>' +
          '<td style="padding:12px;color:#14243a">' + (r.discipuladorNome ? escHtml(r.discipuladorNome) : naoDefinido) + '</td>' +
          '<td style="padding:12px;color:#14243a">' + (r.obreiroNome ? escHtml(r.obreiroNome) : naoDefinido) + '</td>' +
          '<td style="padding:8px 22px;text-align:right">' +
          (r.editando
            ? '<span style="font-size:12px;color:#2E4FC7;font-weight:700">Editando…</span>'
            : '<button type="button" ' + cb(r.onEditar) + ' style="padding:7px 14px;border:1px solid #d4deea;border-radius:9px;background:#fff;font-size:12.5px;color:#1B2344;font-weight:700;cursor:pointer">Editar</button>') +
          '</td></tr>';
      }).join('') +
      '</tbody></table></div></div>';
    return html;
  }

  // Dados da Célula: mesma lógica visual de "Editar célula" da
  // Administração, só que sem discipulador/obreiro (isso continua só em
  // Administração) — quem chega aqui é Líder (própria célula) ou
  // Discipulador (rede), decidido em pode_editar_celula() no Supabase.
  function celulaDadosEditHtml(vals) {
    var e = vals.celulaDadosEdit;
    var diaOptions = '<option value="">Não definido</option>' + vals.diasSemana.map(function (d) {
      return '<option value="' + escHtml(d) + '"' + (e.dia === d ? ' selected' : '') + '>' + escHtml(d) + '</option>';
    }).join('');
    var body = '' +
      (vals.celulaDadosError ? adminBanner('error', vals.celulaDadosError) : '') +
      '<form ' + cb(vals.salvarDadosCelula, 'submit') + ' style="display:flex;flex-direction:column;gap:14px">' +
      '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Nome da célula</label>' +
      '<input type="text" id="celuladados-edit-nome" value="' + escHtml(e.nome) + '" ' + cb(vals.onCelulaDadosEdit('nome'), 'input') + ' style="width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box"></div>' +
      '<div class="grid-form2">' +
      '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Dia da célula</label>' +
      '<select ' + cb(vals.onCelulaDadosEdit('dia'), 'change') + ' style="width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box;background:#fff">' + diaOptions + '</select></div>' +
      '<div><label style="font-size:12px;color:#6b7c93;font-weight:600">Horário</label>' +
      '<input type="time" id="celuladados-edit-horario" value="' + escHtml(e.horario) + '" style="width:100%;margin-top:5px;padding:10px 12px;border:1px solid #d4deea;border-radius:9px;font-size:14px;box-sizing:border-box"></div>' +
      '</div>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap">' +
      '<button type="submit"' + (vals.celulaDadosSaving ? ' disabled' : '') + ' style="padding:10px 18px;border:none;border-radius:9px;background:#1B2344;color:#fff;font-size:13.5px;font-weight:700;cursor:pointer">' + (vals.celulaDadosSaving ? 'Salvando…' : 'Salvar alterações') + '</button>' +
      '<button type="button" ' + cb(vals.cancelarEdicaoDadosCelula) + ' style="padding:10px 16px;border:1px solid #d4deea;border-radius:9px;background:#fff;font-size:13px;color:#6b7c93;font-weight:600;cursor:pointer">Cancelar</button>' +
      '</div></form>';
    return adminCard('Editar célula · ' + celulaLabel(e.original), 'Mudar o nome move as pessoas e o histórico de frequência junto, automaticamente.', body);
  }

  function minhaCelulaHtml(vals) {
    var html = '<div style="margin:18px 0 20px;font-size:12.5px;color:#6b7c93">' +
      (vals.souFull ? 'Edite o nome, o dia e o horário de qualquer célula.'
        : vals.souDiscipulador ? 'Edite o nome, o dia e o horário de qualquer célula da sua rede de discipulado.'
        : 'Edite o nome, o dia e o horário da sua célula.') +
      '</div>';
    if (vals.celulaDadosSalvo) html += adminBanner('ok', vals.celulaDadosSalvo);
    if (vals.celulaDadosEdit) html += celulaDadosEditHtml(vals);
    if (!vals.celulaDadosRows.length) {
      html += '<div style="font-size:13px;color:#6b7c93">Nenhuma célula encontrada para editar.</div>';
      return html;
    }
    // Cards em vez de tabela: numa célula só (caso comum do Líder) ou
    // numa rede com várias, o botão Editar fica sempre visível — numa
    // tabela larga ele ficava fora da tela no celular, escondido atrás
    // de uma rolagem lateral que não é óbvia.
    var naoDefinido = '<span style="color:#b08a2e;font-weight:600">Não definido</span>';
    html += '<div style="display:flex;flex-direction:column;gap:12px">' +
      vals.celulaDadosRows.map(function (r) {
        return '<div style="background:#fff;border:1px solid #e2e9f2;border-radius:14px;padding:16px 18px;box-shadow:0 1px 2px rgba(20,36,58,.04)' + (r.editando ? ';background:#f5f8ff' : '') + '">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">' +
          '<div style="font-weight:700;font-size:14.5px;color:#14243a">' + escHtml(r.celulaLabelText) + '</div>' +
          (r.editando
            ? '<span style="font-size:12px;color:#2E4FC7;font-weight:700">Editando…</span>'
            : '<button type="button" ' + cb(r.onEditar) + ' style="padding:7px 14px;border:1px solid #d4deea;border-radius:9px;background:#fff;font-size:12.5px;color:#1B2344;font-weight:700;cursor:pointer">Editar</button>') +
          '</div>' +
          '<div style="display:flex;gap:24px;margin-top:10px;flex-wrap:wrap">' +
          '<div><div style="font-size:11px;color:#8a99ab;text-transform:uppercase;letter-spacing:.05em;margin-bottom:2px">Dia</div><div style="font-size:13.5px;color:#14243a">' + (r.dia ? escHtml(r.dia) : naoDefinido) + '</div></div>' +
          '<div><div style="font-size:11px;color:#8a99ab;text-transform:uppercase;letter-spacing:.05em;margin-bottom:2px">Horário</div><div style="font-size:13.5px;color:#14243a">' + (r.horario ? escHtml(r.horario) : naoDefinido) + '</div></div>' +
          '</div></div>';
      }).join('') +
      '</div>';
    return html;
  }

  function naoConfiguradoHtml() {
    return '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center">' +
      '<div style="max-width:420px">' +
      '<div style="font-family:\'Spectral\',serif;font-weight:700;font-size:19px;margin-bottom:8px">Supabase não configurado</div>' +
      '<div style="font-size:13px;color:#6b7c93">Preencha <code>config.js</code> com a URL e a anon key do seu projeto Supabase (veja <code>supabase/schema.sql</code> e <code>supabase/seed.sql</code>) para ativar o login e o cadastro.</div>' +
      '</div></div>';
  }

  // Campos "não controlados" (sem data-cb de evento; lidos direto do DOM
  // só na hora de enviar o formulário — ver submitNovoMembro(), doLogin(),
  // etc.) — necessário pra type=date/email/password não perderem o
  // cursor/valor a cada tecla. Só que como o app inteiro re-renderiza
  // (root.innerHTML) a cada mudança de QUALQUER campo da tela, digitar
  // num campo vizinho controlado (ex: Telefone) recria esses inputs do
  // zero e apaga o que a pessoa tinha digitado neles (ex: Data de
  // nascimento). Por isso preservamos o valor atual antes de trocar o
  // HTML e devolvemos ele depois.
  var UNCONTROLLED_FIELD_IDS = ['login-email', 'login-senha', 'nova-senha', 'nova-senha2', 'novo-nasc', 'pub-nasc', 'social-nasc', 'adminlider-email', 'adminlider-senha', 'adminreset-email', 'adminreset-senha', 'celuladados-edit-horario'];

  function render() {
    var root = document.getElementById('app');
    var active = document.activeElement;
    var focusInfo = null;
    if (active && root.contains(active) && active.id) {
      focusInfo = { id: active.id, start: active.selectionStart, end: active.selectionEnd };
    }
    var uncontrolledValues = {};
    UNCONTROLLED_FIELD_IDS.forEach(function (id) {
      var el = document.getElementById(id);
      if (el) uncontrolledValues[id] = el.value;
    });
    callbacks = {};
    cbSeq = 0;

    var html;
    if (!supabaseConfigured()) {
      html = naoConfiguradoHtml();
    } else if (state.fpToken) {
      // Link de frequência: não passa por login nenhum.
      html = frequenciaPublicaHtml({
        fpStatus: state.fpStatus, fpErro: state.fpErro, fpCelula: state.fpCelula,
        fpData: state.fpData, fpPessoas: state.fpPessoas, fpMarcados: state.fpMarcados,
        fpJaLancado: state.fpJaLancado, fpSaving: state.fpSaving, fpSalvo: state.fpSalvo,
        fpVisitante: state.fpVisitante, fpVisitanteSaving: state.fpVisitanteSaving,
        onFpData: function (e) { abrirFrequenciaPublica(e.target.value); },
        onFpToggle: function (id) { return function () { toggleFrequenciaPublica(id); }; },
        marcarTodosFp: function (valor) { return function () { marcarTodosPublico(valor); }; },
        salvarFp: function () { salvarFrequenciaPublica(); },
        abrirFpVisitante: function () { abrirVisitantePublico(); },
        fecharFpVisitante: function () { fecharVisitantePublico(); },
        onFpVisitante: function (key) { return function (e) { setVisitantePublico(key, e.target.value); }; },
        salvarFpVisitante: function () { salvarVisitantePublico(); },
      });
    } else if (state.isPublicCadastro && state.lidAberto) {
      html = solicitacaoLiderancaHtml({
        lidForm: state.lidForm, lidSaving: state.lidSaving, lidErro: state.lidErro, lidResultado: state.lidResultado,
        celulasPublicas: state.celulasPublicas, liderancas: state.liderancas,
        liderancasStatus: state.liderancasStatus,
        onLid: function (key) { return function (e) { setLidField(key, e.target.value); }; },
        continuar: function (e) { if (e && e.preventDefault) e.preventDefault(); continuarSolicitacao(); },
        escolher: function (p) { return function () { escolherNomeNaLista(p); }; },
        naoEstou: function () { setLidEtapa('novo'); },
        voltarInicio: function () { setLidEtapa('inicio'); },
        enviarNovo: function (e) { if (e && e.preventDefault) e.preventDefault(); enviarCadastroNovoLideranca(); },
        fechar: function () { fecharSolicitacaoLideranca(); },
        entrar: function () { fecharSolicitacaoLideranca(); voltarParaLogin(); },
      });
    } else if (state.isPublicCadastro) {
      html = cadastroPublicoHtml({
        abrirLideranca: function () { abrirSolicitacaoLideranca(); },
        publicForm: state.publicForm, publicSaving: state.publicSaving, publicError: state.publicError,
        publicSalvo: state.publicSalvo, publicSalvoSemCelula: state.publicSalvoSemCelula,
        celulasPublicas: state.celulasPublicas, celulasPublicasStatus: state.celulasPublicasStatus,
        onPF: function (key) { return function (e) { setPublicField(key, e.target.value); }; },
        submitPublico: function (e) { if (e && e.preventDefault) e.preventDefault(); submitPublico(); },
        voltarParaLogin: function () { voltarParaLogin(); },
      });
    } else if (!state.session) {
      // Sem sessão o sistema não mostra nada: a porta de entrada é sempre
      // o login. Só o cadastro de visitante (?cadastro), o "Já sou líder"
      // e o link de frequência (?frequencia=) vivem fora dele.
      html = loginHtml({
        loginForm: state.loginForm, loginError: state.loginError, loginLoading: state.loginLoading,
        doLogin: function (e) { if (e && e.preventDefault) e.preventDefault(); doLogin(); },
        loginComGoogle: function () { loginComGoogle(); },
        irParaCadastroPublico: function () { irParaCadastroPublico(); },
        irParaLideranca: function () { irParaCadastroPublico(); abrirSolicitacaoLideranca(); },
      });
    } else if (state.profile === null || state.profileStatus === 'loading') {
      html = carregandoHtml();
    } else if (precisaTrocarSenha()) {
      html = trocarSenhaHtml({
        trocaSenhaSaving: state.trocaSenhaSaving, trocaSenhaErro: state.trocaSenhaErro,
        salvarSenha: function (e) { if (e && e.preventDefault) e.preventDefault(); salvarNovaSenha(); },
        logout: function () { doLogout(); },
      });
    } else if (state.profile === false && isSocialSession()) {
      // Login social sem convite de admin: só pode criar o próprio
      // cadastro (nunca escolher alguém que já existe na lista).
      html = autoCadastroSocialHtml({
        socialForm: state.socialForm, socialSaving: state.socialSaving, socialError: state.socialError,
        celulasPublicas: state.celulasPublicas, celulasPublicasStatus: state.celulasPublicasStatus,
        userEmail: (state.session && state.session.user && state.session.user.email) || '',
        onSF: function (key) { return function (e) { setSocialField(key, e.target.value); }; },
        submitSocial: function (e) { if (e && e.preventDefault) e.preventDefault(); submitAutoCadastroSocial(); },
        logout: function () { doLogout(); },
      });
    } else if (state.profile === false) {
      html = selfLinkHtml({
        directory: state.directory, directoryStatus: state.directoryStatus,
        selfLinkQuery: state.selfLinkQuery, selfLinkSaving: state.selfLinkSaving, selfLinkError: state.selfLinkError,
        onQuery: function (e) { setSelfLinkQuery(e.target.value); },
        onPick: function (id) { return function () { selfLink(id); }; },
        logout: function () { doLogout(); },
      });
    } else {
      var vals = computeVals();
      html = '<div class="fundo-vidro" aria-hidden="true"><i></i><i></i><i></i></div>' +
        '<div class="app-shell">' +
        railHtml(vals) +
        '<div class="coluna">' +
        topbarHtml(vals) +
        '<main class="main-content">' +
        (vals.isHome ? homeHtml(homeVals(vals)) : vals.isRel ? relHtml(relVals(vals)) : pageHeaderHtml(vals)) +
        (vals.isCadastro ? cadastroHtml(vals) : '') +
        (vals.isFreq ? frequenciaHtml(frequenciaVals(vals)) : '') +
        (vals.isIa ? (vals.souFull ? oikosIaHtml(vals)
          : '<div class="home-card home-empty">' +
            '<div class="home-card-title">Oikos IA é restrito</div>' +
            '<div class="home-card-sub" style="margin-top:6px">Disponível para Pastor e administradores.</div></div>') : '') +
        (vals.isTrilho ? trilhoHtml(vals) : '') +
        (vals.isMov ? movimentacoesHtml(vals) : '') +
        (vals.isNovo ? novoHtml(vals) : '') +
        (vals.isHierarquia ? hierarquiaHtml(vals) : '') +
        (vals.isMinhaCelula ? (vals.podeEditarDadosCelula ? minhaCelulaHtml(vals)
          : '<div class="home-card home-empty">' +
            '<div class="home-card-title">Sem células para editar</div>' +
            '<div class="home-card-sub" style="margin-top:6px">Disponível para quem lidera uma célula ou é Discipulador.</div></div>') : '') +
        (vals.isMural ? muralHtml(vals) : '') +
        (vals.isEsbocos ? esbocosHtml(vals) : '') +
        (vals.isEncontro ? encontroHtml(vals) : '') +
        '</main></div>' +
        tabbarHtml(vals) +
        sheetHtml(vals) +
        '</div>';
    }
    root.innerHTML = html;
    UNCONTROLLED_FIELD_IDS.forEach(function (id) {
      if (!uncontrolledValues[id]) return;
      var el = document.getElementById(id);
      if (el) el.value = uncontrolledValues[id];
    });
    if (focusInfo) {
      var el = document.getElementById(focusInfo.id);
      if (el) {
        el.focus();
        if (typeof focusInfo.start === 'number' && el.setSelectionRange) {
          try { el.setSelectionRange(focusInfo.start, focusInfo.end); } catch (e) {}
        }
      }
    }
  }

  function handleEvt(e) {
    var el = e.target.closest('[data-cb]');
    if (!el) return;
    var evType = el.getAttribute('data-ev') || 'click';
    if (evType !== e.type) return;
    var fn = callbacks[el.getAttribute('data-cb')];
    if (fn) fn(e);
  }

  document.addEventListener('DOMContentLoaded', function () {
    var root = document.getElementById('app');
    root.addEventListener('click', handleEvt);
    root.addEventListener('change', handleEvt);
    root.addEventListener('input', handleEvt);
    root.addEventListener('submit', handleEvt);
    relIniciarDicas();
    if (supabaseConfigured()) {
      sb = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);
      if (state.fpToken) { abrirFrequenciaPublica(); render(); return; }
      checkSession();
      tryBridgeSessionFromTrilho();
      loadConfiguracoes();
      // Lista de células: usada pelo cadastro de visitante (?cadastro) e
      // pelo "Já sou líder". Fora isso, sem sessão não se carrega nada.
      if (state.isPublicCadastro) loadCelulasPublicas();
    }
    render();
  });
})();
