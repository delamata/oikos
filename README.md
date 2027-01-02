# Sistema OIKOS — Videira SCS / Rede Oikos

App para cadastro de membros, presença no culto e movimentações da rede,
usado pelos líderes de célula. Front-end estático (HTML/JS puro, sem
build step) com [Supabase](https://supabase.com) como backend (banco de
dados + autenticação).

## Abas

- **Início** — tela que abre ao entrar: um resumo da rede de quem está logado (pessoas ativas, células, líderes, os indicadores — três cartões Membros/Frequentadores/Visitantes e, embaixo, as faixas adultos/jovens/kids, cada leitura somando o total —, Batismo e Encontro, composição por posição, estado civil, um cartão por célula e os aniversariantes do mês). O recorte depende de quem entra:
  - **Admin e Pastor** veem toda a rede e podem filtrar por **Obreiro** e por **Discipulador** (o filtro de discipulador só lista quem está sob o obreiro escolhido). Os filtros seguem a regra do casal: escolher a Simone mostra as células em que o André é o discipulador, e vice-versa; nos cartões o casal aparece junto ("André & Simone"). Veem também a **Rede por discipulador** — clicar num nome filtra por ele.
  - **Discipulador** vê só as células em que é o discipulador responsável; **Obreiro e Pastor de Rede**, as células em que são o obreiro responsável e as dos discipuladores que supervisionam; **Líder** e demais, a própria célula. Isso vem da tabela de Administração — se ninguém definiu a hierarquia, a tela avisa em vez de mostrar números vazios.
  - Clicar num cartão de célula abre o Cadastro de Membros já filtrado por ela.
- **Cadastro de Membros** — lista, filtros, KPIs e gráficos dos membros da rede. **Tipo** de cadastro: Adultos, Jovens ou Kids e Juvenis — cada tipo é contado pelo próprio nome nos indicadores; Jovens entram no Trilho do Vencedor junto com Adultos e podem ser vinculados como cônjuge. Posições: Visitante → Frequentador Assíduo (após 4 células seguidas) → Membro (após Encontro com Deus + batismo) → Líder em Treinamento, Anfitrião, Anjo da Guarda, Líder, Discipulador, Obreiro, Pastor de Rede, Pastor. A promoção é manual (o líder muda a posição no cadastro; fica registrado em Movimentações). Cada pessoa recebe um **Nº de matrícula** sequencial e único, atribuído automaticamente pelo banco de dados no momento do cadastro (inclusive pelo cadastro público) — nunca é reaproveitado, mesmo que o registro seja excluído depois.
- **Frequência** — lançamento semanal, pensado para o celular. Como a célula e o culto acontecem em **dias diferentes**, são **dois lançamentos separados**, cada um com a sua data: a chave no topo alterna entre **Encontro da célula** e **Culto**. O líder abre e já encontra a própria célula selecionada (quando só tem uma, ela fica fixa), a data de hoje para a célula e o domingo mais recente para o culto; marca os presentes e salva. Dá para **apagar um lançamento** (apaga o encontro da célula, ou a presença daquela célula naquele culto — o culto em si continua, porque é da igreja toda). Dá para adicionar um **visitante na hora** (nome, telefone, quem convidou), que entra no cadastro como Visitante daquela célula já marcado como presente — se o nome já existir, o sistema avisa e oferece usar o cadastro que já está lá, em vez de duplicar. Quem não quer entrar no sistema pode lançar pelo **link da célula** (veja "Frequência por link" abaixo). Três abas: **Lançar**, **Histórico** (duas listas — encontros de célula e cultos — com filtro por período/célula/discipulador/rede, mais o histórico de presença de uma pessoa) e **Painel** (presentes, ausentes, % de presença na célula e no culto, visitantes, FAs, membros, e quais células ainda não lançaram a semana). Nada é sobrescrito: corrigir um encontro atualiza a linha daquele encontro e a mudança fica registrada na auditoria.
- **Relatórios** — gráficos da evolução da igreja, da rede de discipulado e da célula, prontos para compartilhar. Veja "Relatórios" abaixo.
- **Oikos IA** — só para Pastor e administradores. Perguntas em português sobre os dados do Oikos ("quais células estão com queda de frequência?", "quantos visitantes tivemos neste mês?"), com sugestões clicáveis na tela. Veja "Oikos IA" abaixo.
- **Trilho do Vencedor** — acompanhamento dos cursos (Ceifeiros, Maturidade, CTL, Seminário Pastoral).
- **Apoio ao Líder** — três telas de apoio, visíveis a qualquer logado:
  - **Palavras do Culto** — repositório de esboços em PDF (a mesma palavra do culto e da célula). Upload e exclusão só pelo **Admin** do sistema.
  - **Encontro com Deus** — palavras agrupadas por edição (ex: "Encontro com Deus — Homens", período). Upload, criação de edição e exclusão só pelo **Admin**.
  - **Mural QG** — avisos rápidos, estilo feed, publicados pelo **Pastor** (cargo "Pastor") ou pelo **Admin**; qualquer logado lê e curte. Um indicador no menu mostra quantos avisos a pessoa ainda não leu; abrir o Mural marca tudo como lido.
- **Movimentações** — histórico de mudanças de célula/posição/batismo/encontro/situação por pessoa, mais notas manuais, e os relatórios de **Perdidos por Célula** (conta só quem saiu como "Perdido"; inativos e transferidos não entram nessa contagem), **Fora da contagem** (transferidos e perdidos) e **Inativos**. Nas duas últimas listas, clicar numa linha abre a ficha da pessoa — dá pra editar o cadastro dali, inclusive reativar quem voltou.
- **+ Novo Cadastro** — formulário de criação e edição de membros.
- **Administração** — só aparece para quem tem acesso total (Pastor/admin). Cadastra novas células e nova liderança (Pastor, Obreiro, Discipulador, Líder), com opção de já criar o login da pessoa; e define qual discipulador e qual obreiro são responsáveis por cada célula — isso controla o que cada líder enxerga (veja "Acesso por nível" abaixo). Detalhes em "Administração: novas células e liderança".

### Relatórios

Cada pessoa abre o Relatórios já no próprio nível — a mesma regra de
acesso do resto do sistema:

- **Líder** — só a própria célula.
- **Discipulador** — o geral da rede e cada célula que discipula (filtro de célula).
- **Obreiro e Pastor de Rede** — as redes que acompanham, com filtro por
  discipulador e por célula.
- **Pastor e Admin** — a igreja inteira, com filtro por discipulador e por célula.

Período: últimos 3, 6 (padrão) ou 12 meses, sempre comparado com o
mesmo número de meses anteriores. A tela traz:

- **Resumo do período** — frequência média por semana, novos visitantes,
  quem avançou na jornada (virou FA ou membro), batismos e perdidos, cada
  um com a variação contra o período anterior.
- **Evolução da frequência** — média de presentes por semana, mês a mês
  (lançamentos da Frequência + planilha antiga, sem os eventos de rodízio).
- **Visitantes, FAs e membros por mês** — três colunas por mês com o total
  de pessoas ativas em cada situação no fim do mês, sem Kids e Juvenis.
  Como o banco guarda só a situação de hoje, cada pessoa é "voltada no
  tempo" desfazendo as mudanças de status, célula e situação registradas
  em Movimentações depois daquele mês. Meses antes do primeiro cadastro do
  sistema aparecem como "—".
- **Kids e Juvenis por mês** — o total de Kids e Juvenis ativos no fim de
  cada mês, com a divisão visitante/FA/membro ao tocar na coluna.
- O indicador **Novos visitantes** conta os cadastros novos: dias com 15 ou
  mais cadastros de uma vez são tratados como a importação inicial e não contam.
- **Jornada** — foto de hoje: pessoas, FAs e membros, batizados, Encontro
  com Deus e liderança.
- **Comparativo de células** — presentes por encontro no período e a
  variação. Com uma célula só no recorte, vira **Presença de cada pessoa**
  nos últimos 8 encontros, destacando quem faltou 3 vezes seguidas.
- **Movimentações por célula** — quem entrou (cadastros novos e quem
  chegou de outra célula), quem saiu (transferidos e inativos), perdidos
  e o saldo. Numa célula só, mês a mês.
- **Perdidos** — por mês, com a lista de nomes, célula e o motivo anotado.

Compartilhar: cada gráfico tem um botão que gera uma **imagem** pronta
para o WhatsApp (no celular abre o compartilhar; no computador baixa o
arquivo). A imagem dos Perdidos leva só os números — os nomes ficam na
tela e no PDF. O botão **Relatório … em PDF** abre todos os gráficos numa
folha para imprimir ou salvar em PDF, no nível de quem gerou; **Resumo no
WhatsApp** manda os números em texto, sem nomes.

Antes de usar, rode `supabase/add_relatorios_acesso.sql` (veja
"Configuração inicial") — ele também muda o acesso do Pastor de Rede.

### Quadros de indicadores filtram

Os filtros do Início conversam entre si: escolhido o **Obreiro /
Pastor**, a lista de discipuladores mostra só os da rede dele; escolhido
o **Discipulador**, a lista de obreiros mostra só quem responde pelas
células dele. E o recorte viaja junto: clicar num quadro de indicadores
ou em "Ver cadastro completo" abre o Cadastro de Membros **dentro
daquela rede** (uma faixa no topo diz em qual, com "Ver a igreja toda"
para sair), e lá o filtro de célula só oferece as células da rede. Só
com "Todos" nos dois filtros é que o Cadastro abre com a igreja inteira.

### Os indicadores

Os indicadores do Início e do Cadastro são **duas leituras do mesmo
grupo de pessoas**, e cada leitura soma o total de pessoas ativas do
recorte:

- **três cartões, por situação** — Membros (liderança inclusa),
  Frequentadores Assíduos, Visitantes;
- **uma linha de botões embaixo, por faixa** — adultos, jovens, kids e
  juvenis, terminando em "= as mesmas N pessoas".

Ninguém entra em dois grupos da mesma leitura nem fica de fora. Dentro
de cada cartão vem a composição dele pela outra leitura ("Adultos 124 ·
Jovens 8 · Kids e Juvenis 35"), que soma o número do cartão. Faixa sem
ninguém aparece ali zerada, em cinza — é o que mantém os três cartões do
mesmo tamanho, com o número, o rótulo e a linha tracejada na mesma
altura. Na linha de botões embaixo, faixa vazia é omitida: não há o que
filtrar.

Seis quadros do mesmo tamanho, como era antes, faziam parecer que os
seis se somavam — somados davam o dobro das pessoas. Com três cartões e
uma linha de faixas, cada leitura tem o seu lugar.

A conta sai de uma função só, `kpisDe()`, usada pelas duas telas — antes
cada uma calculava do seu jeito e elas divergiam. A regra de cada grupo
é o mesmo `GRUPOS_KPI` que o clique usa para filtrar, então o número
mostrado e o tamanho da lista filtrada são sempre iguais.

Clicar num cartão ou num botão de faixa filtra as listas, as tabelas e
os gráficos abaixo por aquele grupo. O que foi escolhido fica destacado,
uma faixa mostra quantas pessoas ficaram na seleção, e clicar de novo no
mesmo (ou em "Ver todos", ou em "Limpar") volta a mostrar todo mundo. Os
números **não** mudam quando um filtro está ativo: eles continuam sendo
o menu do filtro.
O filtro se combina com os outros (busca, tipo, célula, posição,
batismo, encontro). No **Início**, clicar num quadro abre o Cadastro de
Membros já filtrado por ele, como já acontece ao clicar num cartão de
célula.

### Nomes em maiúsculas

Nomes de pessoas (membros, FAs, visitantes, Kids e Juvenis) aparecem
sempre em MAIÚSCULAS em todas as telas: listas, ficha, Frequência,
Movimentações, Relatórios, PDFs e mensagens de WhatsApp. É só exibição —
no banco fica exatamente o que foi digitado, e é esse texto que volta ao
formulário de edição. A saudação do Início ("Boa tarde, André") também
mantém o nome como escrito. Quem faz isso é `nomeMaiusculo()`, aplicado
quando os dados chegam do Supabase (`comNomeMaiusculo`), então qualquer
tela nova já nasce com o nome em maiúsculas.

### Hierarquia: status, função e supervisão

O cadastro separa duas coisas que antes ficavam juntas no campo Posição:

- **Status na igreja** — a jornada da pessoa: **Visitante → Frequentador
  Assíduo (FA) → Membro**. Mudar o status **não apaga nada**: célula,
  presenças, trilho e histórico continuam, e a mudança fica registrada
  em Movimentações e na auditoria.
- **Função ministerial** — Anfitrião, Líder em Treinamento, Anjo da
  Guarda, Líder, Discipulador, Obreiro, Pastor de Rede ou Pastor. É
  **uma por vez**: quando um Líder é levantado Discipulador, a função
  muda (não acumula). Quem não tem função fica só com o status.
- **Supervisor direto** — monta a corrente Pastor → Obreiro / Pastor de
  Rede → Discipulador → Líder → célula. É preenchido automaticamente na
  migração, a partir do discipulador/obreiro já cadastrado em cada
  célula, e pode ser ajustado na ficha.

Regras aplicadas: **Anfitrião é sempre Membro e tem célula**;
Discipulador, Obreiro, Pastor de Rede e Pastor não têm célula.

O campo **Posição**, usado pelas telas, gráficos e regras de acesso,
continua existindo e é preenchido sozinho pelo banco (a função quando
existe, senão o status) — por isso nada do que já funcionava mudou.

### "Já sou líder" (pedido de acesso de liderança, sem login)

Na tela de cadastro público, o link **"Já sou líder"** abre um fluxo
para a liderança se identificar:

- A pessoa informa o **nome** e a **função**.
- O **e-mail é obrigatório** para toda a liderança, já na primeira tela
  — inclusive para quem depois se acha na lista. É com ele que o admin
  cria o login.
- **Líder de célula**: informa também **qual célula lidera**. O nome é
  conferido com o cadastro (sem diferenciar maiúsculas nem acentos). Se
  ela já existe, a tela diz que ela já está cadastrada e que deve
  procurar o administrador; se não, o pedido fica registrado e ela
  também é orientada a procurar o administrador.
- **Discipulador, Obreiro/Pastor de Rede e Pastor**: aparece a lista de
  quem já está cadastrado com aquela função, e a pessoa toca no próprio
  nome. Se não estiver na lista, preenche um cadastro curto. Nos dois
  casos a orientação é procurar o administrador para liberar o acesso à
  rede.

Nada disso dá acesso sozinho. Como no Oikos o nível de acesso vem da
função (um Pastor enxerga tudo), a tela pública **só cria um pedido** na
tabela `solicitacoes_lideranca` — quem não tem login não consegue ler
nem alterar esses pedidos (`supabase/add_solicitacoes_lideranca.sql`).

Os pedidos aparecem para Admin/Pastor em **Administração → Pedidos de
acesso**, cada um com todos os dados informados na tela — função,
célula (para Líder), e-mail, telefone e data/hora do envio; o que não
foi informado aparece como "não informado". Enquanto houver pedido
pendente, o item **Administração** do menu mostra um **alerta com a
quantidade** (no celular, um ponto no botão do menu). O sistema confere
pedidos novos a cada minuto, então o alerta acende sozinho, sem
recarregar a página. **Liberar acesso** preenche a "Nova Liderança" logo abaixo
(pessoa já cadastrada ou nova, com a função e a célula informadas); o
admin confere, cria o login e salva — e o pedido fica aprovado sozinho.
**Recusar** encerra o pedido. O link "Já tenho acesso, quero entrar"
continua levando ao login normal.

### Frequência por link (sem login)

Cada célula pode ter um **link próprio** para o líder lançar a presença
sem entrar no sistema — do mesmo jeito que o cadastro público funciona
para visitantes. O líder abre o link no celular, marca quem veio, pode
adicionar um visitante e salva.

Para gerar: **Administração → Células cadastradas → Editar → Gerar link
de frequência**. Dali dá para enviar por WhatsApp ou copiar. O link tem
o formato `…/index.html?frequencia=CODIGO`.

Por que o link tem um código, se o cadastro público é aberto: o cadastro
público só **cria** um visitante, enquanto aqui se **escreve a
frequência de uma célula que existe**. O código limita o link a uma
única célula, e nada além da presença daquela célula pode ser feito por
ele. Se um link vazar ou o líder mudar, clique em **Gerar link novo** —
o antigo deixa de funcionar na hora.

Por dentro (`supabase/add_frequencia_link.sql`): três funções que
conferem o código e rodam com privilégio próprio — abrir (devolve só
nome e status das pessoas daquela célula), salvar (cria/atualiza o
encontro, marcado com `origem = 'link'`) e adicionar visitante. A tabela
`members` continua fechada para quem não tem login.

### Histórico da planilha antiga

Os lançamentos que os líderes faziam no formulário Google (janeiro a
setembro de 2026, 55 encontros de Claudio e Renata, Josivan e Célia e
Otávio e Jô) foram importados para a tabela
`frequencia_planilha` e aparecem na aba **Frequência**: uma tabela
própria no **Histórico** e um resumo por célula no **Painel**.

Ficam **separados** dos lançamentos novos por um motivo: a planilha
registrava só **totais** por encontro (quantos membros, FAs, visitantes
e kids), não quem esteve presente. Juntar as duas coisas exigiria
inventar nomes para completar os totais antigos. Por isso os
percentuais de presença do Painel usam só os lançamentos feitos no
Oikos, que são pessoa a pessoa, e o histórico antigo aparece ao lado,
com os números como foram coletados.

Detalhes que valem saber:

- Ficaram **de fora, a pedido**: tudo de 2025 (52 encontros) e a célula
  **"Junior e Luciana"** (30 encontros), que não existe mais.
- A importação pode ser repetida: o script limpa a tabela antes de
  inserir, então rodar de novo não duplica — e quem já tinha importado
  2025 ou a Junior e Luciana fica com esses registros removidos. Para
  atualizar com o que entrar na planilha depois, é só me pedir para
  gerar o arquivo de novo.

### Auditoria

Mudanças importantes ficam gravadas na tabela `auditoria` por gatilho no
banco (não dá para burlar pelo navegador): quem alterou, quando, qual
registro, valor anterior e novo. Cobre função, status, célula,
supervisor, situação e cônjuge de cada pessoa, a hierarquia das células
e as correções de presença (célula e culto). Só quem tem acesso total
consegue ler. O histórico por pessoa continua aparecendo na ficha, em
Movimentações.

### Situação da pessoa

O campo **Situação** no cadastro define se a pessoa entra nos totais.
Só **Ativo** conta: aparece nas listas, nos KPIs e nos totais por
célula. Todo o resto sai de todas as contagens, mas continua
cadastrado com a célula de origem preservada no histórico:

- **Inativo** — continua sendo da rede, mas não está participando agora.
- **Transferido** (outra célula / outra rede / outra igreja).
- **Perdido** — saiu e não quer mais participar de nenhuma igreja. É o
  único que entra no relatório "Perdidos por Célula".

### Cônjuge

Com estado civil **Casado(a)**, o cadastro pode (opcionalmente) apontar
o cônjuge, escolhido entre os adultos e jovens já cadastrados. O vínculo vale
nos dois sentidos: ao salvar, o cônjuge também passa a apontar de
volta.

Ao salvar, o cônjuge **herda deste cadastro a célula, a posição, a
situação e o nível de acesso** — inclusive o "Admin". Ou seja: se o
André é Admin, a Simone passa a ter exatamente o mesmo acesso e a
mesma posição. As mudanças ficam registradas em Movimentações também
na ficha do cônjuge.

Duas coisas importantes:

- **Quem manda é o cadastro que você salvou.** Se os dois estiverem
  diferentes, o que vale é o de quem você acabou de editar — inclusive
  para tirar acesso. Salvando o cadastro de alguém que não é Admin, o
  cônjuge dele também deixa de ser.
- O "Admin" só é copiado se **quem está salvando tem acesso total**, e
  só se o cônjuge já tiver login. Se ele ganhar o login depois, é só
  salvar o casal de novo pra aplicar.

Trocar o estado civil para algo diferente de Casado(a), ou clicar em
"Remover", desfaz o vínculo dos dois lados.

## Cadastro público (sem login)

Um visitante pode se cadastrar sozinho, sem precisar de login: link "Sou
visitante, quero me cadastrar" na tela de entrada, ou direto pela URL
`index.html?cadastro` (bom para colocar num QR code na entrada). O
formulário é simplificado (nome, tipo, célula, nascimento, telefone) e
sempre grava a pessoa como "Visitante" — o RLS no banco garante isso
mesmo que alguém tente forçar outro valor.

A célula é o único campo opcional: quem ainda não tem uma escolhe
*"Ainda não tenho célula"* e cai na fila de **Administração → Sem
célula** (veja "Sem célula definida" abaixo).

## A tela de entrada

O login é um cartão de vidro sólido sobre um fundo escuro, com
"Continuar com Google" em primeiro lugar e e-mail/senha logo abaixo.

No computador são duas colunas: o convite à esquerda, o cartão à direita.
No celular elas empilham — o convite vira um cabeçalho enxuto e o cartão
aparece inteiro, sem rolagem lateral. Em tela curta (640px de altura ou
menos) o parágrafo do convite sai, para o botão de entrar caber sem rolar.

O layout mora em classes (`.login-tela`, `.login-grid`, `.login-lado`,
`.login-card`) no [index.html](index.html), e não em estilos inline no
app.js: inline nenhuma media query alcança, e foi assim que a tela de
celular nasceu errada.

## Todo mundo conta

Quem é da rede entra na conta mesmo sem célula. São dois casos:

- **Quem responde pela rede** (discipulador, obreiro, pastor) costuma não
  ter célula própria. Ao recortar a rede dele — no Início, no Cadastro ou
  nos Relatórios — ele e o cônjuge entram junto com as células.
- **Quem ainda não tem célula** (cadastro novo, liderança da igreja) conta
  na visão da igreja inteira.

Numa célula só, não: ali o recorte é a célula, e só quem está nela conta.

Nos Relatórios, o gráfico de entradas e saídas ganha uma barra
**Discipuladores / Obreiros** quando houve movimentação de quem está no
recorte sem célula própria. No Início, a lista de
células mostra só as células: quem não tem uma conta nos quadros de cima,
mas não ganha cartão próprio, então a soma dos cartões pode ficar abaixo
do total de pessoas ativas.

As médias de frequência e os gráficos por célula continuam só por célula:
quem não está em nenhuma não tem encontro semanal para entrar na média.

## O visual e o menu

A tela é de **vidro**: um fundo em degradê com manchas de luz e, por
cima, painéis translúcidos com desfoque. Onde o navegador não tem
`backdrop-filter`, o painel continua legível porque a cor já é quase
opaca. Sobre fundo escuro (o login) o vidro fica mais sólido
(`.vidro-forte`), para o texto passar no contraste.

**No computador**, o menu é uma faixa de ícones de 96px à esquerda, com
o nome embaixo de cada um e os destinos em grupos: Visão (Início,
Relatórios, Oikos IA), Pessoas (Cadastro, Movimentações), Encontros
(Frequência, Dados da Célula, Trilho, Turmas), Apoio (Palavras do Culto,
Encontro com Deus, Mural) e Sistema (Administração). O que era rodapé do
menu antigo virou **barra de contexto** no topo: busca por nome (que
leva ao Cadastro filtrado), o recorte atual, o botão Novo cadastro, o
sino dos pedidos de acesso e o botão "…", que abre o painel de conta.

**No celular**, a faixa some e aparece uma barra de abas embaixo:
Início, Pessoas, o botão central de lançar presença, Relatórios e
"Mais". O "Mais" abre o mesmo painel, com todos os destinos, a conta, o
"Sair", a sincronização e o nome da igreja.

Um destino novo entra em `destinosMenu()` (app.js) e aparece sozinho nos
três lugares.

## Sem login, só a tela de entrada

Quem abre o endereço do sistema vê **a tela de login**, e nada mais. Não
existe mais a consulta pública do Cadastro de Membros que existia antes
(a view `members_publico` foi removida do banco por
`supabase/remover_acesso_publico.sql`): nenhum nome, célula ou posição
sai do banco sem sessão — nem pela tela, nem pela API.

As únicas três coisas que continuam fora do login, cada uma na sua tela
e de propósito:

- **Cadastro de visitante** — `index.html?cadastro` ou o link "Sou
  visitante, quero me cadastrar" na tela de login (veja a seção acima).
  Só grava; não lê nada.
- **"Já sou líder"** — cria um pedido de acesso. Para a pessoa achar o
  próprio nome, duas funções substituem a view antiga:
  `liderancas_publicas()` lista **só** Discipulador, Obreiro, Pastor de
  Rede e Pastor, e `lider_ja_cadastrado(nome)` confere um nome de líder
  devolvendo só aquela pessoa, sem listar ninguém.
- **Frequência por link** — `index.html?frequencia=CODIGO`, com o código
  de cada célula (veja "Frequência por link").

## Troca de senha no primeiro acesso

Quando o administrador cria um login com senha inicial, essa senha é
conhecida por outra pessoa. No **primeiro acesso**, antes de qualquer
tela do sistema, aparece "Crie a sua senha": a pessoa escolhe a própria
senha (mínimo 6 caracteres, digitada duas vezes) e já entra. Nos acessos
seguintes, entra direto.

Vale só para quem entra com **e-mail e senha**. Quem entra com Google
nunca vê essa tela — a senha dessa conta é da Google, não do Oikos.

A marca fica em `profiles.senha_trocada`
(`supabase/add_troca_senha_primeiro_acesso.sql`): nasce `false` e vira
`true` quando a pessoa cria a senha. Quem já usava o sistema quando a
migração rodou foi marcado como resolvido e não é incomodado. Para
pedir a troca de novo a alguém (por exemplo, depois de você redefinir a
senha dessa pessoa na mão), rode no SQL Editor:

```sql
update profiles set senha_trocada = false where member_id = 'ID-DA-PESSOA';
```

## Acesso por nível de liderança

Cada login vê nos relatórios só o que está no seu escopo, decidido pela
**posição e célula do próprio cadastro da pessoa** (sem tabela de papéis
separada):

- **Pastor, ou marcado como admin** — vê e edita tudo.
- **Obreiro e Pastor de Rede** — veem as células em que estão marcados como
  obreiro responsável (Administração) e as células dos discipuladores que
  supervisionam (campo "Supervisor" na ficha do discipulador). Até o
  `add_relatorios_acesso.sql`, o Pastor de Rede via tudo; se alguém precisa
  continuar vendo tudo, marque essa pessoa como admin.
- **Discipulador** — vê os líderes/células diretamente abaixo dele.
- **Qualquer outra posição (Líder, Anfitrião, Membro, etc.)** — vê só a
  própria célula.
- **Cônjuge** — o casal divide a mesma rede: quem é casado com um
  discipulador ou obreiro vê as mesmas células que ele (ex: Simone
  Delamata vê a rede de discipulado do Andre Delamata), além da própria
  célula. Vale só para casais vinculados na ficha (Estado civil
  "Casado (a)" → Cônjuge) — veja `supabase/add_rede_conjuge.sql`, que
  também traz uma consulta pra achar discipuladores/obreiros ainda sem
  cônjuge vinculado.

Isso é reforçado por Row Level Security no Postgres (não é só escondido
na tela) — veja `supabase/add_rbac.sql`. Cadastro, Frequência (célula e
culto), Trilho e Movimentações seguem a hierarquia.

Como cada login descobre quem é: no primeiro acesso, aparece uma tela
"Qual desses é você?" — o próprio líder busca e seleciona seu nome no
cadastro, uma vez só.

## Dados da Célula (nome, dia e horário)

Aba **Dados da Célula**, visível no menu para Líder, Líder em Treinamento
e Discipulador (acesso total também vê, pela própria Administração):

- **Líder/Líder em Treinamento** edita só a própria célula.
- **Discipulador** edita todas as células da sua rede de discipulado.
- Os três campos são **nome**, **dia da célula** (um dia da semana fixo)
  e **horário**. Reatribuir discipulador/obreiro continua só em
  Administração.
- Renomear por aqui leva junto as pessoas, os encontros e o link de
  frequência da célula, igual ao "Editar célula" da Administração — é a
  mesma lógica, numa function separada (`editar_dados_celula()`) que só
  mexe nesses três campos.

Por dentro: `supabase/add_dados_celula.sql` adiciona as colunas
`celula_hierarquia.dia_semana`/`.horario`, a function `pode_editar_celula()`
(quem pode editar o quê) e `editar_dados_celula()`. Rode uma vez no SQL
Editor, depois do `add_frequencia.sql`.

## Administração: novas células e liderança

Na aba **Administração** (só acesso total):

- **Nova Célula** — cadastra uma célula nova (nome + discipulador/obreiro
  responsável, opcional na hora de criar). A partir daí ela já aparece em
  todos os seletores de célula do app, inclusive no cadastro público.
- **Células cadastradas** — lista cada célula com quantas pessoas tem,
  o discipulador e o obreiro responsáveis. A coluna Pessoas mostra
  "3 ativos"; quando a célula também tem gente fora da contagem
  (inativo, transferido, perdido), ela completa com "· 11 no total".
  É esse total que manda na hora de excluir a célula — sem ele, célula
  que a tela dizia vazia travava a exclusão sem explicação.

  O botão **Editar** abre um
  formulário para mudar o **nome** da célula e quem responde por ela.
  Renomear leva junto todas as pessoas da célula (ativas, inativas e
  transferidas) numa operação só, feita pela function `editar_celula()`
  (`supabase/add_editar_celula.sql`), que só aceita acesso total — os
  lançamentos de frequência acompanham o nome novo. O mesmo formulário
  tem o botão **Excluir célula**. Quem estava na célula **não some**:
  passa para "Sem célula definida" e espera na fila de Administração →
  Sem célula, de onde você realoca cada um. O que some de vez são os
  encontros de frequência daquela célula e as presenças lançadas neles.
  A function `excluir_celula()`
  ([`supabase/add_excluir_celula.sql`](supabase/add_excluir_celula.sql))
  trabalha em dois tempos: a primeira chamada não apaga nada, só diz
  quantas pessoas e quantos encontros estão em jogo, e a tela pergunta
  antes de confirmar.
  > A versão anterior recusava a exclusão de célula com gente ou
  > histórico. Ela travava até célula que a tela mostrava vazia, porque
  > a tela conta só quem está ativo e a função contava todas as linhas —
  > inativos e transferidos inclusive. Rode o arquivo de novo para pegar
  > a versão nova (ele troca a assinatura da função, então o `drop` no
  > começo é necessário).
- **Nova Liderança** — cadastra um novo Pastor, Obreiro, Discipulador ou
  Líder, escolhendo entre criar a pessoa do zero ou vincular a acesso a
  alguém já cadastrado. Regras aplicadas:
  - Discipulador, Obreiro, Pastor e Pastor de Rede **não têm** célula.
  - Líder **precisa** de uma célula, e essa célula precisa já ter um
    discipulador responsável definido (em Nova Célula ou na tabela mais
    abaixo) — é assim que todo líder fica vinculado a um discipulador.
  - Uma célula pode ter 0, 1 ou 2 líderes (normalmente um casal) — não é
    um campo separado, é só "quem tem posição Líder está com essa célula".
  - Tem a opção de já criar o **login** da pessoa (e-mail + senha
    inicial) na mesma tela, em vez de convidar depois pelo painel.

### Acessos (Administração)

Administração abre em duas abas: **Acessos** e **Células e liderança**.

A aba Acessos lista quem é liderança ou já tem e-mail no cadastro, com a
situação de cada um: **Com acesso**, **Convite enviado**, **Sem acesso**
ou **Sem e-mail**. A partir dela o administrador:

- **Libera com Google** em um clique — grava o convite em
  `member_invites`; quando a pessoa entra com o Google daquele e-mail,
  o vínculo acontece sozinho.
- **Libera vários de uma vez**: marca as caixas e usa "Liberar com
  Google". A mensagem pronta sai com a lista de nomes e e-mails.
- **Reseta a senha** de quem entra com e-mail (usa a Edge Function
  `admin-create-user`, ação `reset`), com a senha temporária digitada no
  campo embaixo da lista.
- **Preenche o e-mail** de quem está sem: o botão abre a ficha da pessoa.

Ninguém é recadastrado aqui: a lista é o cadastro que já existe. Quem
precisa de login com senha desde o começo continua sendo criado em
"Nova Liderança", na aba Células e liderança.

### Reset de senha (Administração)

Em **Administração → Reset de senha**, o administrador escolhe a pessoa
(a busca mostra o e-mail do cadastro), define uma senha temporária — o
botão "Gerar senha" sugere uma fácil de ditar — e clica em **Resetar
senha**. O sistema não envia e-mail: ele devolve a mensagem pronta, com
o endereço, o e-mail e a senha temporária, para mandar por WhatsApp ou
copiar.

Quando a pessoa entrar com essa senha, cai direto na tela "Crie a sua
senha" (o reset marca `profiles.senha_trocada` como `false`), então a
senha temporária serve uma vez só.

Vale para login com **e-mail e senha**. Quem entra com Google não tem
senha no Oikos — nesse caso a pessoa recupera pela própria conta Google.

Usa a mesma Edge Function do item abaixo (`admin-create-user`, agora com
a ação `reset`): **se você já tinha publicado essa function antes desta
versão, publique de novo** — senão o botão avisa que não conseguiu falar
com ela.

### Criar login com senha inicial (Edge Function)

A chave que o site usa no navegador (anon key) não tem permissão de criar
logins — só a chave secreta do projeto (`service_role`) pode, e ela nunca
pode aparecer no navegador. Por isso, criar login com senha inicial
direto na tela de Administração depende de uma pequena Edge Function
rodando no Supabase:

1. No painel do Supabase, vá em **Edge Functions → Deploy a new function**,
   nomeie como `admin-create-user`, e cole o conteúdo de
   [`supabase/functions/admin-create-user/index.ts`](supabase/functions/admin-create-user/index.ts).
   (Alternativa via linha de comando, se preferir: instale a
   [Supabase CLI](https://supabase.com/docs/guides/cli), rode
   `supabase link --project-ref SEU-PROJETO` e depois
   `supabase functions deploy admin-create-user`.)
2. Não precisa configurar nenhuma variável de ambiente — `SUPABASE_URL`,
   `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` já ficam disponíveis
   automaticamente pra toda Edge Function do projeto.
3. Pronto — a partir daí, o checkbox "Criar acesso de login agora" na
   aba Administração funciona.

Se você preferir não configurar isso, dá pra deixar o checkbox
desmarcado: a tela ainda cadastra a pessoa e a posição/célula dela
normalmente, e o login continua podendo ser criado do jeito de sempre
(**Authentication → Users → Invite user**, passo 5 abaixo).

## Sem célula definida

Uma pessoa pode estar cadastrada sem pertencer a célula nenhuma. Isso
acontece de propósito, em três caminhos:

- no **cadastro público** (e no auto-cadastro por Google), a célula
  deixou de ser obrigatória — quem visitou o culto e ainda não tem uma
  escolhe *"Ainda não tenho célula"*;
- em **"+ Novo Cadastro"**, quem tem acesso total pode escolher
  *"Sem célula definida"* (para um líder comum a célula continua
  obrigatória: o banco não o deixa criar nem enxergar alguém sem célula,
  e a pessoa sumiria da vista dele na hora);
- na lista de **Inativos** (aba Movimentações), o botão **Tirar da
  célula** manda um inativo para essa fila — o caso de quem parou de
  vir e vai voltar para outra célula. A situação não muda aí, só a
  célula.

Liderança sênior (Discipulador, Obreiro, Pastor, Pastor de Rede) também
não tem célula, mas por outro motivo, e **não** entra nessa fila. O
Anfitrião é o contrário: a tela exige célula dele, porque é na casa dele
que ela acontece.

> **Rode [`supabase/permitir_membro_sem_celula.sql`](supabase/permitir_membro_sem_celula.sql)
> antes de usar isso.** O `add_admin_area.sql` tinha criado o check
> `members_celula_required_check`, que só aceitava célula nula para
> liderança sênior. Sem derrubá-lo, os três caminhos acima falham com
> *"new row for relation members violates check constraint
> members_celula_required_check"*. A foreign key continua de pé: a
> célula, quando preenchida, tem que existir em `celula_hierarquia`.

### A tela (Administração → Sem célula)

A aba mostra quantas pessoas estão esperando. Cada linha traz o nome, a
posição, o tipo, a matrícula, a situação (Ativo, Inativo, transferido…)
e um seletor com as células cadastradas. Escolher e clicar em **Alocar**
grava a célula e registra a movimentação.

Quem está fora da contagem volta a ser **Ativo** ao ser alocado, se a
opção no topo da lista estiver marcada — é o caso comum de quem voltou.
Desmarque para só dar uma célula sem mudar a situação. Se a pessoa tem
cônjuge cadastrado, ele vai junto (entra e sai da fila com ela) e herda
célula e situação, como em qualquer edição de ficha — o aviso na tela
diz o nome de quem foi junto.

A fila fica na Administração porque o acesso é decidido pela célula
(`pode_ver_celula`): sem célula, **só quem tem acesso total enxerga a
pessoa** — nenhum líder a vê, nem nos relatórios. Por isso alocar é
urgente, e por isso a tela existe.

Como ninguém mais enxerga essas pessoas, o aviso precisa chegar sozinho:
o **sino** da barra de cima e o contador ao lado de **Administração** no
menu somam os pedidos de acesso e quem está esperando célula. Clicar no
sino abre direto a aba que tem o aviso.

Nos gráficos por célula (Início, Trilho) essa gente não aparece — não
está em célula nenhuma, e cada barra é uma célula. Ela continua contando
nos indicadores de total, como todo mundo.

## Excluir um cadastro

Na ficha da pessoa, quem é Pastor/administrador vê **Excluir cadastro**.
Serve pra tirar duplicado ou cadastro feito por engano — não é o caminho
pra quem saiu da igreja (aí é **Situação**, que guarda o histórico).

A exclusão passa pela function `excluir_membro()`
([`supabase/add_excluir_membro.sql`](supabase/add_excluir_membro.sql)),
em vez de apagar a linha direto. O motivo: várias tabelas apontam pra
`members`, inclusive as do **Trilho do Vencedor**, que é outro app e vive
no mesmo banco. Matrícula e presença de aula apontam com
`on delete restrict` — de propósito, pra ninguém sumir com o histórico de
curso de alguém sem querer. Resultado, antes: o delete direto voltava com
a mensagem crua do Postgres (*"violates foreign key constraint
enrollments_student_id_fkey on table enrollments"*) e quem estava na tela
não tinha o que fazer com aquilo.

Agora acontece assim:

1. O app pergunta se é pra excluir e chama a function **sem forçar**.
2. Se a pessoa estiver presa em alguma coisa, nada é apagado: a function
   devolve a lista em português — matrículas e presenças no Trilho,
   turmas em que é professor, células em que é discipulador/obreiro,
   login vinculado.
3. O app mostra essa lista e pergunta de novo, agora dizendo exatamente o
   que vai embora junto. Só nesse segundo "sim" a exclusão acontece, e aí
   a function limpa os vínculos na ordem certa.

Quem não quer perder o histórico de curso tem a saída óbvia: responder
"não" na segunda pergunta e, no Trilho do Vencedor, trocar o aluno da
matrícula antes (caso clássico de cadastro duplicado).

A function confere o acesso por conta própria (`meu_perfil().is_full`),
então o botão escondido não é a única trava. Ela também roda num banco
que não tenha o Trilho instalado — as tabelas dele são checadas com
`to_regclass` antes de qualquer consulta.

## Login com Google

A tela de entrada tem um botão **"Continuar com Google"**, além do
login por e-mail/senha de sempre. Ele funciona de dois jeitos, e a
diferença entre eles é o que mantém os dados protegidos:

- **Pessoa autorizada por um admin** — na aba Administração → Nova
  Liderança, escolha "Autorizar e-mail do Google" e informe o e-mail do
  Google dela (em vez de definir uma senha). Quando ela entrar com
  esse e-mail, o acesso é vinculado **sozinho** ao cadastro certo, sem
  precisar escolher nada.

  ⚠️ **O sistema não envia e-mail nenhum pra pessoa.** Autorizar só
  registra que aquele e-mail está liberado; quem avisa é você. Depois
  de salvar, a tela mostra uma **mensagem pronta** (com o link do site
  e o e-mail que ela precisa usar) e botões para **enviar por
  WhatsApp** ou copiar. Se ela entrar com outro e-mail Google, não
  vincula — cai como visitante novo.
- **Pessoa não convidada** (qualquer um com conta Google) — ela
  **não** consegue se vincular a um cadastro que já existe. Só pode
  criar um cadastro novo pra si mesma, sempre como "Visitante" — igual
  ao cadastro público, só que já com login. É por isso que a tela
  "Qual desses é você?" (onde dá pra escolher qualquer nome da lista)
  continua aparecendo **apenas** para quem entrou com e-mail/senha
  criada por um admin.

### Ativando o Google no Supabase (uma vez só)

Isso é configuração de painel, não código:

1. No [Google Cloud Console](https://console.cloud.google.com/apis/credentials),
   crie um **OAuth client ID** do tipo "Web application".
2. No Supabase, em **Authentication → Providers → Google**, ative o
   provedor e cole o **Client ID** e o **Client Secret**. Copie a
   *Callback URL* que o Supabase mostra ali e cole de volta no Google
   Cloud Console em "Authorized redirect URIs".
3. Em **Authentication → URL Configuration**, confira que a **Site
   URL** aponta pro endereço real onde o site está publicado (ex: a
   URL do GitHub Pages) e adicione-a também em "Redirect URLs".

Para testar depois de configurar: convide um e-mail de teste pela aba
Administração e entre com o Google desse e-mail (deve vincular
sozinho); depois entre com um Google diferente, sem convite (deve
oferecer só o formulário de cadastro novo, sem lista de nomes).

## Oikos IA

Aba visível só para Pastor, Pastor de Rede e administradores. O Pastor
pergunta em português ("quais células caíram de frequência nas últimas
quatro semanas?") e recebe a resposta com os números usados.

**Como a segurança funciona** (importante, e vale conferir):

1. O app manda **só a pergunta** para a Edge Function `oikos-ia`.
2. A function consulta o banco **com o token de quem perguntou**, nunca
   com a chave de administrador. Ou seja, a RLS continua valendo: a IA
   não alcança nada que a pessoa já não pudesse ver na tela.
3. A function calcula um **painel de indicadores** (números agregados e
   listas curtas) e envia **apenas esse painel** ao modelo. O banco não
   é enviado, e o modelo não escreve nem executa consultas.
4. O modelo é instruído a responder **só com esses dados**; sem dado
   suficiente, responde "Não existem informações suficientes no Oikos
   para responder essa pergunta." em vez de inventar.

### Publicar o Oikos IA (uma vez só)

**1. Criar a chave da Anthropic.** Em <https://console.anthropic.com>:
crie a conta, adicione crédito em **Billing** (é pré-pago; sem crédito a
API recusa) e vá em **Settings → API keys → Create Key**. Copie a chave
na hora — ela só aparece uma vez. Atenção: **a assinatura do Claude.ai
não vale aqui**; o uso por API é cobrado à parte, por uso.

**2. Guardar a chave no Supabase** (ela nunca vai para o navegador; não
coloque em `config.js`, que é público). No painel:
**Edge Functions → Secrets → Add new secret**, com o nome exatamente
`ANTHROPIC_API_KEY` e o valor da chave. Pela CLI seria
`supabase secrets set ANTHROPIC_API_KEY=sk-ant-...`.

**3. Publicar a function.** **Edge Functions → Deploy a new function**,
nome exatamente `oikos-ia` (é esse nome que o app chama — nome diferente
faz a tela dizer que não encontrou a function), e cole o conteúdo de
[`supabase/functions/oikos-ia/index.ts`](supabase/functions/oikos-ia/index.ts).
Deixe **Verify JWT ligado** (padrão): é o que garante que só quem está
logado chega até ela. Pela CLI: `supabase functions deploy oikos-ia`.
Se criar o segredo depois de publicar, publique de novo para a function
enxergar a chave.

**4. Testar.** Entre como Pastor/admin, abra **Oikos IA** e clique em
"Frequência das células esta semana". Se algo faltar, a própria tela diz
o quê: chave não configurada, function não encontrada, acesso não
autorizado, ou serviço de IA indisponível (código 502 costuma ser chave
inválida ou conta sem crédito).

**Atualizar depois de uma mudança no código.** O arquivo em
`supabase/functions/oikos-ia/index.ts` só vale alguma coisa depois de
publicado — mudar esse arquivo aqui no repositório não muda sozinho o
que está rodando no Supabase. Repita o passo 3 (cole o conteúdo
atualizado e publique de novo) toda vez que o arquivo mudar. Hoje o
painel já soma os cadastros por **tipo** (Adultos/Jovens/Kids e
Juvenis) e por **rede** (todas as células de um mesmo discipulador
juntas) — e também traz a **lista com nome** de quem tem uma função
(Líder, Líder em Treinamento, Anfitrião, etc.), não só a contagem.
Dá pra perguntar algo como "quantos cadastros por tipo tem a rede do
André?" ou "quem são os líderes da rede do André?".

**Custo e modelo.** Cada pergunta envia o painel de indicadores (poucos
KB) e recebe uma resposta curta — a ordem de grandeza é de centavos por
pergunta; acompanhe em **Usage** no console da Anthropic e defina um
limite de gasto em Billing. Para usar um modelo mais barato, crie o
segredo `OIKOS_IA_MODEL` (ex: `claude-haiku-4-5-20251001`) — não precisa
mexer no código.

Enquanto isso não for feito, a aba abre normalmente e cada pergunta
responde explicando o que falta configurar — nada quebra no resto do
sistema.

## Configuração inicial (uma vez só)

1. Crie um projeto gratuito em [supabase.com](https://supabase.com).
2. No **SQL Editor** do projeto, rode o conteúdo de [`supabase/schema.sql`](supabase/schema.sql) (cria as tabelas e as políticas de acesso).
3. Ainda no SQL Editor, rode [`supabase/seed.sql`](supabase/seed.sql) **uma única vez** para importar os membros já cadastrados anteriormente — rodar de novo duplica todo mundo (se isso acontecer, rode [`supabase/dedupe_members.sql`](supabase/dedupe_members.sql) para corrigir). Depois rode [`supabase/migrate_posicoes.sql`](supabase/migrate_posicoes.sql) uma vez para atualizar os cadastros importados para o novo modelo de posições.
   - Cadastro duplicado feito por engano (não pelo `seed.sql`)? Use [`supabase/dedupe_members_2026.sql`](supabase/dedupe_members_2026.sql) — é um script de limpeza em passos, pra rodar aos poucos e conferir cada resultado antes de apagar. Para um caso isolado, é mais simples abrir o cadastro em Cadastro de Membros e usar o botão **Excluir** (só aparece para quem tem `is_admin`).
   - Prevenção de duplicado tem duas camadas: o banco já barra (em qualquer tela, inclusive cadastro público) o mesmo nome + mesma data de nascimento (`members_nome_nasc_unique`, `supabase/add_unique_nome_nasc.sql`) — mas isso não pega nome repetido sem nascimento preenchido. Por isso **"+ Novo Cadastro"** passou a exigir a data de nascimento ao criar uma pessoa nova (editar um cadastro já existente sem nascimento continua liberado, só criar é que trava). O cadastro público e o auto-cadastro por Google já exigiam isso desde sempre; só **Administração → Nova Liderança → Nova pessoa** continua sem pedir nascimento (é só nome + posição + célula, pensado pra criar o login rápido de alguém já conhecido).
   - Se o seu projeto Supabase já existia **antes** do campo "Situação" (transferência/perdido) ser adicionado, rode também [`supabase/add_situacao_saida.sql`](supabase/add_situacao_saida.sql) uma vez — projetos novos já recebem isso direto do `schema.sql`.
4. Rode [`supabase/add_rbac.sql`](supabase/add_rbac.sql) uma vez (acesso por nível de liderança + cadastro público — veja as seções acima).
   - Se o seu projeto já existia **antes** do número de matrícula (coluna "Nº"), rode também [`supabase/add_numero.sql`](supabase/add_numero.sql) uma vez — projetos novos já recebem isso direto do `schema.sql`.
   - Se o seu projeto já existia **antes** do bloqueio de cadastro duplicado (mesmo nome + mesma data de nascimento), rode também [`supabase/add_unique_nome_nasc.sql`](supabase/add_unique_nome_nasc.sql) uma vez — projetos novos já recebem isso direto do `schema.sql`.
   - Se o seu projeto já existia **antes** da situação "Inativo", rode também [`supabase/add_situacao_inativo.sql`](supabase/add_situacao_inativo.sql) uma vez — projetos novos já recebem isso direto do `schema.sql`.
   - Se o seu projeto já existia **antes** do vínculo de cônjuge, rode também [`supabase/add_conjuge.sql`](supabase/add_conjuge.sql) uma vez — projetos novos já recebem isso direto do `schema.sql`.
   - Rode [`supabase/add_acesso_conjuge.sql`](supabase/add_acesso_conjuge.sql) uma vez, depois do `add_conjuge.sql` — é a function que copia o "Admin" para o cônjuge (o app sozinho não pode mexer nisso). Sem ela, célula/posição/situação ainda são herdadas, só o Admin que não.
   - Rode [`supabase/add_rede_conjuge.sql`](supabase/add_rede_conjuge.sql) uma vez, depois do `add_conjuge.sql` — faz o cônjuge de um discipulador/obreiro enxergar a mesma rede de discipulado.
   - Rode [`supabase/add_editar_celula.sql`](supabase/add_editar_celula.sql) uma vez, depois do `add_admin_area.sql` — permite editar (inclusive renomear) células existentes em Administração.
   - Rode [`supabase/add_excluir_celula.sql`](supabase/add_excluir_celula.sql) uma vez, depois do `add_frequencia.sql` — adiciona o botão **Excluir célula** em Administração. Quem já rodou a versão antiga precisa rodar de novo: a função mudou de assinatura e passou a mandar as pessoas da célula para "Sem célula definida" em vez de recusar a exclusão.
   - Rode [`supabase/add_dados_celula.sql`](supabase/add_dados_celula.sql) uma vez, depois do `add_frequencia.sql` — adiciona a aba **Dados da Célula** (nome/dia/horário editável por Líder e Discipulador, veja "Dados da Célula" acima).
   - Já rodou o `add_dados_celula.sql` antes de 2026-11-01? Rode também [`supabase/fix_rename_token_frequencia.sql`](supabase/fix_rename_token_frequencia.sql) uma vez — corrige um bug dele que impedia renomear uma célula que já tinha gerado link de frequência ("duplicate key value violates unique constraint celula_hierarquia_token_frequencia_key"). Quem roda o `add_dados_celula.sql` pela primeira vez já pega a versão corrigida, sem precisar deste arquivo.
   - Rode [`supabase/add_hierarquia_status.sql`](supabase/add_hierarquia_status.sql) uma vez, depois do `add_admin_area.sql` — separa status (Visitante/FA/Membro) de função ministerial, cria o supervisor, o catálogo de funções e a tabela de auditoria. Não apaga nem sobrescreve nada: as colunas novas são preenchidas a partir da posição atual de cada pessoa.
   - Rode [`supabase/add_reorganizar_rede.sql`](supabase/add_reorganizar_rede.sql) uma vez, depois do `add_hierarquia_status.sql` — quando um Discipulador ou um Obreiro/Pastor de Rede deixa de estar Ativo, reatribui automaticamente as células e as pessoas que reportavam a ele para quem já respondia um nível acima, até alguém cadastrar um substituto em Administração (veja "Acesso por nível" acima).
   - Rode [`supabase/add_transferencia_celula.sql`](supabase/add_transferencia_celula.sql) uma vez — quem já tem acesso à célula atual de alguém passa a poder transferi-la para qualquer célula cadastrada, mesmo fora da própria rede (antes, editar a célula de uma pessoa exigia acesso também ao destino, e travava com "new row violates row-level security policy" numa transferência legítima entre redes diferentes).
   - Rode [`supabase/add_frequencia.sql`](supabase/add_frequencia.sql) uma vez, **depois** do `add_hierarquia_status.sql` — cria o módulo de Frequência (encontros e presenças por célula), fecha `presencas_culto` por escopo de célula e atualiza `editar_celula()` para levar os encontros junto ao renomear.
   - Rode [`supabase/fix_auditoria_celula.sql`](supabase/fix_auditoria_celula.sql) se você já tinha rodado o `add_hierarquia_status.sql` antes desta correção — sem ele, alterar uma célula (trocar discipulador/obreiro ou gerar o link de frequência) falha com `record "new" has no field "id"`. Em instalação nova não precisa: o `add_hierarquia_status.sql` já vem corrigido.
   - Rode [`supabase/add_solicitacoes_lideranca.sql`](supabase/add_solicitacoes_lideranca.sql) uma vez — cria a tabela de pedidos do "Já sou líder" (veja a seção acima).
   - Rode [`supabase/add_frequencia_link.sql`](supabase/add_frequencia_link.sql) uma vez, depois do `add_frequencia.sql` — permite o lançamento de frequência por link, sem login (veja "Frequência por link" acima).
   - Rode [`supabase/add_frequencia_historico.sql`](supabase/add_frequencia_historico.sql) e depois [`supabase/importar_historico_planilha.sql`](supabase/importar_historico_planilha.sql) — criam e preenchem a tabela com o histórico da planilha Google (veja "Histórico da planilha antiga" acima).
   - Rode [`supabase/add_frequencia_separada.sql`](supabase/add_frequencia_separada.sql) uma vez, depois do `add_frequencia.sql` — separa o lançamento do culto do lançamento da célula (cada um com a sua data), já que as duas coisas acontecem em dias diferentes. Nenhuma presença já lançada é apagada.
   - Rode [`supabase/add_email_membro.sql`](supabase/add_email_membro.sql) uma vez — cria a coluna `email` em members (contato opcional do cadastro, não é login).
   - Rode [`supabase/preencher_email_membros.sql`](supabase/preencher_email_membros.sql) uma vez, logo depois — copia para o cadastro o e-mail de quem o sistema já conhece (login em auth.users, convite em member_invites, pedido aprovado em solicitacoes_lideranca). Não sobrescreve e-mail digitado na ficha, e rodar de novo não muda nada.
   - Rode [`supabase/add_painel_acessos.sql`](supabase/add_painel_acessos.sql) uma vez — cria `acessos_da_rede()`, que diz quem tem login, quem foi convidado e quando entrou. É o que alimenta Administração → Acessos.
   - Rode [`supabase/add_troca_senha_primeiro_acesso.sql`](supabase/add_troca_senha_primeiro_acesso.sql) uma vez — cria `profiles.senha_trocada` e marca quem já usa o sistema como resolvido; só os logins criados daqui para frente passam pela tela de criar a própria senha (veja "Troca de senha no primeiro acesso").
   - Rode [`supabase/add_relatorios_acesso.sql`](supabase/add_relatorios_acesso.sql) uma vez, depois do `add_rede_conjuge.sql` — Pastor de Rede deixa de ter acesso total (passa a ver as redes que acompanha, como o Obreiro), a supervisão de discipuladores passa a contar no acesso, e cria `minhas_celulas()`, usada pelo Relatórios. Antes, rode a consulta de conferência que está no fim do arquivo para ver o que cada Pastor de Rede vai passar a enxergar.
   - Rode [`supabase/permitir_membro_sem_celula.sql`](supabase/permitir_membro_sem_celula.sql) uma vez, depois do `add_admin_area.sql` — derruba o check que exigia célula em todo cadastro, liberando a fila de **Administração → Sem célula** (veja "Sem célula definida" acima). Instalação nova já recebe isso do próprio `add_admin_area.sql`.
   - Rode [`supabase/add_excluir_membro.sql`](supabase/add_excluir_membro.sql) uma vez — cria `excluir_membro()`, usada pelo botão **Excluir cadastro** (veja "Excluir um cadastro" acima). Sem ela o botão avisa que falta rodar este arquivo.
   - Rode [`supabase/add_ver_lideranca_sem_celula.sql`](supabase/add_ver_lideranca_sem_celula.sql) uma vez, depois do `add_relatorios_acesso.sql` — Discipulador, Obreiro, Pastor de Rede e Pastor não têm célula, então ninguém além de acesso total os via em **Cadastro de Membros** (mesmo a si próprio), nem o histórico ou a presença de culto deles. Agora cada um vê, nessa tela, a si mesmo e quem está diretamente acima dele na rede — Líder vê o discipulador e o obreiro da própria célula, Discipulador vê o obreiro/pastor de rede acima dele, e assim por diante; acesso total continua vendo todo mundo. Já rodou esse arquivo antes de 2026-11-09? Rode de novo — ele ganhou a parte de histórico/presença de culto depois (é seguro rodar de novo, não duplica nada).
5. Rode [`supabase/add_admin_area.sql`](supabase/add_admin_area.sql) uma vez, depois do `add_rbac.sql` (célula deixa de ser obrigatória pra liderança sênior, e vira uma tabela de verdade em vez de lista fixa — veja "Administração" acima). É um passo pra **todo mundo**, novo ou existente, não só quem já tinha o app rodando antes.
6. Rode [`supabase/add_public_cadastro_view.sql`](supabase/add_public_cadastro_view.sql) uma vez, depois do `add_admin_area.sql` — e **logo em seguida** [`supabase/remover_acesso_publico.sql`](supabase/remover_acesso_publico.sql), que apaga essa view (o sistema não tem mais consulta pública) e cria as funções `liderancas_publicas()` e `lider_ja_cadastrado()` usadas pelo "Já sou líder". Em instalação nova dá para pular o `add_public_cadastro_view.sql` e rodar só o `remover_acesso_publico.sql`. É um passo pra **todo mundo**.
7. Rode [`supabase/add_social_login.sql`](supabase/add_social_login.sql) uma vez, depois do `add_public_cadastro_view.sql` (convites por e-mail + auto-cadastro seguro pra quem entra com Google — veja "Login com Google" abaixo). Também é um passo pra **todo mundo**.
   - Rode [`supabase/add_apoio_lider.sql`](supabase/add_apoio_lider.sql) uma vez, depois do `add_rbac.sql` — cria o Mural QG, Palavras do Culto e Encontro com Deus (tabelas, permissões e o bucket de storage `apoio-lider` para os PDFs). É um passo pra **todo mundo**.
8. (Opcional) Ative o **login com Google** — veja "Login com Google" abaixo. Sem isso, o botão "Continuar com Google" aparece mas dá erro; o login por e-mail/senha continua funcionando normalmente.
9. (Opcional, mas recomendado) Publique a Edge Function `admin-create-user` — veja "Criar login com senha inicial" acima. Sem isso, a aba Administração continua funcionando, só sem o botão de criar senha na hora.
10. Em **Authentication → Users → Invite user**, crie um login (e-mail/senha) para cada líder que vai usar o app. Só o cadastro de uma pessoa nova é público — logins continuam sendo só os que você criar aqui (ou pela aba Administração, se configurou a Edge Function).
11. Em **Settings → API**, copie a **Project URL** e a **anon public key** e cole em [`config.js`](config.js):
    ```js
    window.SUPABASE_URL = 'https://SEU-PROJETO.supabase.co';
    window.SUPABASE_ANON_KEY = 'sua-anon-key';
    ```
    Esses valores são públicos por design do Supabase — a segurança dos dados vem das políticas de RLS em `schema.sql`/`add_rbac.sql`, não do sigilo dessas strings.
12. Faça login pela primeira vez (você) — a tela "Qual desses é você?" vai aparecer; selecione seu próprio cadastro.
13. Vire admin com acesso total: em **Authentication → Users**, copie o seu
    `User UID`, depois rode no SQL Editor (`auth.uid()` não funciona aqui —
    o SQL Editor não roda como um usuário logado do app):
    ```sql
    update profiles set is_admin = true where user_id = 'COLE-SEU-USER-UID-AQUI';
    ```
14. Com acesso total, abra a aba **Administração** pra cadastrar células, liderança, e definir o discipulador/obreiro de cada célula.

## Rodando localmente

```bash
python -m http.server 8080
```
depois abra `http://localhost:8080`.

## Atualizando o código (`app.js`/`config.js`)

`index.html` carrega esses dois arquivos com `?v=N` no final
(`app.js?v=2`). Navegadores guardam JS em cache agressivamente; sempre
que editar `app.js` ou `config.js`, aumente esse número em
`index.html` para garantir que quem já tinha o site aberto (ou em cache)
puxe a versão nova.

## Publicando (GitHub Pages)

O app é 100% estático, então pode ser hospedado direto pelo GitHub Pages:
**Settings → Pages → Deploy from a branch → `main` / `/ (root)`**.
Isso exige que o repositório seja público (dado pessoal não fica mais no
Git — só no Supabase, atrás de login).
