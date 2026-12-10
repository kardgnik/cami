# Gestão de Mesas

Sistema para administrar mesas de RPG por assinatura: jogadores, assinaturas, mesas, mestres, sessões e pagamentos.

## Como funciona

- **Jogadores** são os assinantes. Um jogador pode ter **uma ou mais assinaturas**.
- **Assinatura**: plano + plataforma de origem + método de pagamento. Cada assinatura cobre **até N mesas**, conforme o plano (campo "mesas incluídas").
- **Mesas** são de um **tipo** (VIP, Especial ou outros que você criar). Cada mesa tem um **mestre**, um **dia da semana** (opcional), vários jogadores (capacidade padrão de 6) e uma previsão de sessões por mês (padrão 2). A lista de mesas mostra as **vagas** de cada uma e filtra por "só com vagas", tipo, mestre e dia.
- **Passar do limite de jogadores**: quando uma mesa está cheia, a assinatura mostra a opção "Passar do limite de jogadores". Marcada, libera as mesas cheias para aquele jogador (ex.: 7 numa mesa de 6) sem mudar o limite cadastrado na mesa. A mesa aparece como "acima do limite" e fica sem vagas. O grupo fechado continua valendo.
- **Mestres** recebem conforme o **tipo de mesa**, e o valor pode ser **personalizado em cada mesa**:
  - **Por sessão** (padrão, R$ 35,00): um valor a cada sessão registrada.
  - **Por aluno, por mês** (ex.: English RPG, R$ 200,00 por aluno): o mestre recebe uma **mensalidade** = alunos da mesa × valor por aluno. As sessões dessas mesas ficam registradas sem valor. A mensalidade do mês é lançada pelo gerente em "Sessões e pagamentos" e passa a valer como qualquer outro valor a receber. Aluno = jogador com assinatura não cancelada vinculada à mesa.
- **Dois mestres na mesma mesa**: a mesa pode ter um segundo mestre. Eles mestram juntos: a sessão é registrada uma vez (por qualquer um dos dois ou pelo gerente) e gera um lançamento para cada mestre, cada um com o valor cheio; o custo previsto da mesa dobra. Excluir a sessão no painel do mestre tira dos dois o que ainda não foi pago. Um substituto lançado pelo gerente recebe sozinho. Mesas pagas por aluno têm um só mestre.
- **Faltas**: ao registrar a sessão de uma mesa (mestre ou gerente), aparece "Quem faltou?" com os jogadores da mesa. A falta é gravada uma vez por sessão (mesmo com dois mestres), aparece nas listas de sessões e na página do jogador (últimas faltas e total em 90 dias) e não muda o valor pago ao mestre. Se a sessão for excluída, as faltas dela saem junto.
- **Grupo fechado**: um plano pode ser marcado como "grupo fechado". Ao vincular uma mesa a uma assinatura desse plano, a mesa fica **sem vagas**: só entram nela outros jogadores com plano de grupo fechado (os integrantes do grupo).
- **Mais de um plano por jogador**: cada assinatura tem o seu plano e as suas mesas. Quem joga numa mesa Especial e numa normal tem duas assinaturas ("+ Adicionar outro plano" na página do jogador).
- **Data de vencimento (cobrança por Pix)**: quando o método de pagamento da assinatura é Pix (reconhecido pelo nome do método, ex.: "Pix"), a assinatura pede a **data de vencimento**, obrigatória. Ela é o primeiro vencimento; os seguintes caem no mesmo dia a cada período do plano (todo mês, a cada 3 meses...), e o dia 29, 30 ou 31 vira o último dia nos meses mais curtos. Ao escolher Pix, a data do início é sugerida. A página do jogador mostra a recorrência, o próximo vencimento e um aviso a partir de 3 dias antes. A visão geral avisa o gerente das assinaturas por Pix (ativas ou inadimplentes) ainda sem vencimento. Nos outros métodos o campo não aparece e fica vazio.
  - **Importar de uma planilha**: em "Jogadores" → **Importar vencimentos**, envie o CSV da planilha de cobranças (Google Planilhas: Arquivo → Fazer download → .csv; do Excel, com vírgula ou ponto e vírgula). Precisa das colunas de nome e dia da cobrança; telefone e e-mail ajudam. Cada linha é procurada entre os jogadores pelo telefone (com ou sem +55, DDD e o 9 do celular), pelo e-mail, pelo nome igual ou, como sugestão, pelo nome parecido. O dia vira a data do próximo vencimento ("15" → próximo dia 15; "10/01" → próximo 10 de janeiro; "23/01/27" → a própria data). A prévia mostra cada linha como **pronta**, **confira** (nome só parecido, vencimento já cadastrado diferente, plano não mensal com só o dia, ou cliente em mais de uma linha), **já está certo**, **não encontrado**, **não é Pix no sistema** ou **dia não reconhecido**, com as anotações da planilha. Só as linhas marcadas são gravadas; as "confira" começam desmarcadas. Dá para trocar a data e, para quem tem mais de uma assinatura por Pix, escolher qual. Ler a mesma planilha de novo não muda nada do que já está certo.
- **Cobranças Pix** (menu do gerente e do financeiro): todas as assinaturas por Pix com data de vencimento, como na planilha de cobranças, ordenadas pelo vencimento (atrasadas primeiro). Cada linha mostra o vencimento em aberto, a recorrência e a situação: **atrasado**, **vence hoje**, **a cobrar** (até 5 dias antes) ou **em dia**, além de "cobrado em" e "pago até". No alto: total atrasado, o que vence nos próximos dias, o recebido no mês e quantas estão em dia; dá para filtrar pela situação e buscar por nome ou telefone.
  - **Cobrar** abre a mensagem pronta (com o primeiro nome, plano, valor, vencimento e o **Pix copia e cola com o valor**) para **abrir no WhatsApp** do jogador ou copiar; a cobrança fica anotada. O texto pode ser ajustado antes de mandar.
  - **Inadimplentes** (status da assinatura) ficam no **topo**, com a linha em destaque e o selo "Inadimplente" (mais "Atrasado" ou "Vence hoje" se o vencimento atual também pedir atenção). O primeiro total soma inadimplentes e atrasadas, e há filtro só de inadimplentes. Na coluna Situação, **Marcar inadimplente** / **Marcar em dia** (gerente ou financeiro) muda o status da assinatura ali mesmo: inadimplente vai para o topo; em dia volta a ativa. Atrasado sem ser inadimplente sai com **Pago**.
  - **Mais de uma assinatura vencendo no mesmo dia** (o mesmo jogador): vira uma linha só, com os planos e o **total somado**; a mensagem e o Pix vão com o total, e Pago/Desfazer valem para todas. Vencimentos em dias diferentes continuam em linhas separadas.
  - **Pago** abre a escolha **"Pagou até"**: só o vencimento atual ou vários de uma vez (2 meses, 3 meses... até 12), mostrando os vencimentos cobertos e o total. Marca todos como recebidos (cada um com o seu valor e a data) e a linha passa para o vencimento seguinte; **Desfazer** volta o último pagamento (um por vez).
  - Embaixo do nome aparecem as **observações** do cadastro do jogador e da assinatura (também na lista de Jogadores). Quem paga adiantado fica em dia até o vencimento seguinte ao último pago.
  - Vale o vencimento do período atual: se ele passou e não foi marcado como pago, a linha fica atrasada. Na primeira vez, marque como pago quem já pagou o mês atual (ex.: anotações "pagou nov e dez").
  - **Pix e mensagem** (só o gerente): a chave Pix que recebe as mensalidades, o nome e a cidade do recebedor e o texto da mensagem, com as variáveis {nome}, {plano}, {valor}, {vencimento} e {pix}.
  - Telefone brasileiro com DDD vira link do WhatsApp com o 55; número de outro país precisa estar cadastrado com "+" e o código do país.
- **Valor promocional**: na assinatura, marque "Valor promocional por um período" e informe o valor (ex.: R$ 39,90 em vez de R$ 79,80) e a duração em meses; a data final é calculada a partir do início e pode ser ajustada. Até essa data vale o promocional; no dia seguinte a assinatura passa sozinha ao valor do plano, sem precisar editar nada. A visão geral avisa as promoções que terminam nos próximos 30 dias e quanto a receita sobe.
- **Sessões**: o mestre registra no **painel do mestre** e a sessão já entra como "a receber". O valor é gravado no momento do registro, então mudanças de preço posteriores não alteram o histórico. O gerente (ou o financeiro) **marca como paga** em "Sessões e pagamentos", uma por uma, ou usa **Pagar** para quitar o mês de um mestre (em "Mestres", **Pagar** quita tudo o que está pendente, de todos os meses). Tipos de sessão:

  | Tipo | Mesa | Valor pago ao mestre |
  |---|---|---|
  | Sessão normal | obrigatória | valor da mesa |
  | Reposição | obrigatória; informa também a data da sessão reposta | valor da mesa |
  | Adiantamento | obrigatória; informa também a data prevista da sessão adiantada (pode ser futura, depois da data feita) | valor da mesa |
  | Sessão extra | obrigatória | valor da mesa |
  | Sessão dupla | obrigatória | **o dobro** do valor da mesa |
  | Oneshot paga | não tem; informa o **nome da oneshot** | valor de oneshot configurado em "Tipos de mesa" (padrão R$ 35,00) |

- **Excluir**: jogadores, assinaturas, mesas, mestres, planos, plataformas, métodos de pagamento, tipos de mesa e sessões podem ser excluídos.
  - **Mesa**: apaga também as sessões dela e os vínculos com assinaturas. As assinaturas e os jogadores continuam.
  - **Mestre**: apaga também as sessões dele. As mesas dele ficam sem mestre.
  - **Jogador**: apaga também as assinaturas dele.
  - **Planos, plataformas, métodos e tipos de mesa**: só podem ser excluídos quando nada os usa. Caso contrário, o sistema mostra o motivo.
  - Em todos os casos a confirmação diz o que vai junto. Para só parar de usar algo sem perder histórico, prefira **desativar**.
- **Modo escuro**: botão no menu (e na tela de login). Sem escolha salva, segue o tema do sistema operacional.
- **Plataformas** e **métodos de pagamento** têm taxa percentual e/ou fixa, descontada de cada cobrança.
- **Equipe**: em "Equipe", o gerente cadastra quem recebe **salário mensal fixo** (nome, função, salário e chave Pix). Quem está ativo entra como custo na visão geral; desativar tira do custo sem apagar o cadastro. Os mestres não entram aqui, porque recebem por sessão.
  - **Pagar salário**: a tela mostra um mês por vez (até o dia 5, o mês anterior), com o que já foi pago e o que falta. **Pagar** abre o mesmo QR code Pix dos mestres, com o salário e o mês; "Já paguei" marca como pago e grava o valor (um aumento depois não muda o que já foi pago). O gerente e o financeiro podem pagar e **desfazer**. Se o salário mudar enquanto a janela está aberta, nada é marcado e a tela volta com o valor novo.
  - Quem já tem salário pago registrado não pode ser excluído, só desativado, para manter o histórico.
- **Visão geral** mostra **entrada e saída**: receita líquida das assinaturas (já sem taxas), custo previsto e real com mestres, salários da equipe, valor a pagar aos mestres e o resultado do mês (receita líquida − mestres − equipe).

Há três acessos, pela mesma tela de login:

| Perfil | Acesso |
|---|---|
| Gerente | Painel completo. Criado pelo `npm run db:seed` com `ADMIN_USUARIO` e `ADMIN_PASSWORD`. |
| Financeiro | Para quem cuida dos pagamentos. Vê a visão geral (sem os avisos do gerente), a lista de mestres (com o total a receber no fim), a equipe (vê os salários, paga e desfaz pagamentos, sem cadastrar), as cobranças Pix (cobra e marca como pago, sem mudar a configuração) e "Sessões e pagamentos"; marca e desfaz pagamentos, lança as mensalidades e troca a própria senha. Não cadastra, edita nem exclui nada, e não abre jogadores, mesas, planos etc. O gerente cria o acesso em "Acessos" e pode desativá-lo a qualquer momento. |
| Mestre | `/mestre`: registra sessões, vê as próprias mesas e quanto tem a receber, troca a senha. O gerente cria o acesso (usuário e senha) em "Mestres". Não vê nenhum dado financeiro da empresa. |

**Mês das telas**: até o dia 5, a visão geral, "Sessões e pagamentos", a lista de mestres e o painel do mestre abrem no **mês anterior** (é quando se fecham os pagamentos dele); a partir do dia 6, no mês atual. As setas de mês continuam levando a qualquer mês.

**Editar um lançamento**: em "Sessões e pagamentos", o gerente usa **Editar** para corrigir tipo, data, data reposta ou prevista, nome da oneshot, valor, faltas e observações. Numa mesa com dois mestres, tipo, datas, faltas e observações mudam nos dois lançamentos, e o valor do outro mestre muda junto se era igual e ainda não foi pago. Lançamento já pago não muda de valor (desfaça o pagamento antes). Mesa e mestre não mudam por ali: exclua e registre de novo.

**Pagar com Pix**: o botão **Pagar** abre uma janela com o valor, o **QR code Pix** e o código copia e cola, gerados a partir da chave Pix do mestre (CPF, CNPJ, celular, e-mail ou chave aleatória). O pagamento é feito no app do banco, que mostra o nome do titular da chave para conferir; depois, "Já paguei" marca como pagos exatamente os lançamentos que formaram aquele valor (uma sessão registrada enquanto a janela estava aberta continua a receber). Se o mestre não tiver chave, ou ela não for reconhecida, a janela avisa e só marca como pago.

O login é por **nome de usuário** (letras minúsculas, números, ponto, hífen ou sublinhado), não por e-mail. E-mail é opcional em todo o sistema. No cadastro de jogador, nome e telefone são obrigatórios.

## Como o valor líquido é calculado

Para cada cobrança de uma assinatura:

```
taxa da plataforma = valor do plano × % da plataforma + valor fixo da plataforma
taxa do método     = valor do plano × % do método     + valor fixo do método
líquido            = valor do plano − taxa da plataforma − taxa do método
```

Exemplo: plano de R$ 100,00 vendido pela plataforma com taxa de 4,99% + R$ 0,40 e pago via Pix (sem taxa). A taxa é R$ 5,39 e o líquido fica em **R$ 94,61**. Se esse jogador está numa mesa VIP com 2 sessões por mês a R$ 35,00, o custo com o mestre é R$ 70,00 por mês.

Regras do cálculo:

- O percentual é arredondado ao centavo a cada cobrança.
- Na visão geral, planos não mensais são convertidos para o equivalente mensal. Um plano anual, por exemplo, é dividido por 12.
- Custo previsto com mestres por mês = Σ das mesas ativas que têm mestre: valor por sessão × sessões por mês ou, nas mesas pagas por aluno, alunos × valor por aluno.
- Resultado previsto = receita líquida mensal − custo previsto com mestres.
- As taxas usam sempre a configuração atual. Se a taxa de uma plataforma mudar, o líquido de todas as assinaturas dela muda junto. O sistema não guarda histórico de cobranças dos jogadores (só das sessões dos mestres).

A regra está em [`src/lib/finance.ts`](src/lib/finance.ts) e é coberta por testes em [`src/lib/finance.test.ts`](src/lib/finance.test.ts).

## Stack

- [Next.js 16](https://nextjs.org) (App Router, Server Actions, Cache Components) + TypeScript
- Tailwind CSS 4
- PostgreSQL + [Prisma 7](https://www.prisma.io)
- Sessão em cookie JWT assinado ([jose](https://github.com/panva/jose)) e senha com bcrypt
- Zod para validação e Vitest para testes

## Instalação no Windows (recomendado)

Depois de clonar o repositório, abra a pasta no Explorador de Arquivos e dê **duplo clique**:

| Arquivo | O que faz |
|---|---|
| `instalar.bat` | Instala tudo na primeira vez (ver abaixo). Pode ser rodado de novo sem perder dados. |
| `iniciar.bat` | Abre o sistema e o navegador. Para parar, feche a janela. |
| `atualizar.bat` | Baixa a versão mais recente e atualiza o banco, com backup automático antes. |

O `instalar.bat`:

1. Confere o **Node.js** (20.9+) e, se faltar, oferece instalar com o `winget`.
2. Pergunta onde o banco vai rodar: **Docker Desktop**, um **PostgreSQL já instalado** (cria o usuário e o banco `cami`) ou **instala o PostgreSQL 16** pelo `winget`.
3. Pede o **usuário e a senha do gerente** e cria o `.env`, com segredos gerados automaticamente.
4. Instala as dependências, cria as tabelas, cadastra o gerente e os dados iniciais e gera o build.

O `atualizar.bat` confere se o sistema está fechado e se não há arquivos alterados na pasta. Em seguida faz **backup do banco** em `backups\` (guarda os 10 mais recentes), roda `git pull`, atualiza as dependências, aplica as migrações e gera o build de novo.

Para os mestres acessarem pelo celular na mesma rede, use o endereço `http://<ip-do-computador>:3000` que o `iniciar.bat` mostra. Na primeira execução, permita o acesso em "Redes privadas" quando o Firewall do Windows perguntar.

Se o Windows bloquear o script ("execução de scripts foi desabilitada"), use sempre os arquivos `.bat`: eles já chamam o PowerShell com a permissão necessária só para esses scripts.

## Rodando localmente (manual, qualquer sistema)

Requisitos: Node.js 20.9 ou mais recente e Docker (ou um PostgreSQL já instalado).

1. Suba o banco:

   ```bash
   docker compose up -d
   ```

2. Copie o arquivo de ambiente e ajuste os valores. Defina pelo menos `SESSION_SECRET`, `ADMIN_USUARIO` e `ADMIN_PASSWORD`.

   ```bash
   cp .env.example .env
   ```

3. Instale as dependências. Isso também gera o cliente Prisma.

   ```bash
   npm install
   ```

4. Crie as tabelas:

   ```bash
   npm run db:migrate
   ```

5. Crie o login do gerente. O seed também cadastra Pix, Cartão de crédito, Boleto e a plataforma "Venda direta" (todos sem taxa) e os tipos de mesa VIP e Especial (R$ 35,00 por sessão).

   ```bash
   npm run db:seed
   ```

6. Inicie o servidor de desenvolvimento:

   ```bash
   npm run dev
   ```

Acesse http://localhost:3000 e entre com o `ADMIN_USUARIO` e o `ADMIN_PASSWORD` do `.env`.

Para trocar o usuário ou a senha do gerente, altere `ADMIN_USUARIO`/`ADMIN_PASSWORD` no `.env` e rode `npm run db:seed` de novo (ou o `atualizar.bat`). Se houver um único gerente, o seed o renomeia em vez de criar outro. Rodar o seed outra vez não sobrescreve taxas que você já ajustou.

Instalações feitas antes do login por usuário tinham `ADMIN_EMAIL` no `.env`. Nesse caso o usuário do gerente passa a ser a parte antes do `@` (ex.: `gerente@empresa.com` → `gerente`), e o mesmo vale para os mestres já cadastrados.

## Segurança

Resumo da auditoria, do que foi corrigido e dos riscos que continuam: [docs/SEGURANCA.md](docs/SEGURANCA.md). Trocar a senha de alguém (ou a pessoa trocar a própria) desconecta na hora os outros aparelhos dessa conta.

## Acesso pela internet (Cloudflare Tunnel)

Para acessar por um subdomínio (ex.: `https://mdl.luisk.com.br`) sem abrir portas no roteador:

1. O DNS do domínio precisa estar na Cloudflare. Os registros que já apontam para outros servidores continuam funcionando.
2. No painel da Cloudflare: **Zero Trust → Networks → Tunnels → Create a tunnel → Cloudflared**. Dê um nome e copie o comando `cloudflared.exe service install <token>`.
3. Rode esse comando no **PowerShell como Administrador**, no computador onde o sistema está instalado. Isso instala o túnel como serviço do Windows.
4. Em **Public Hostname**: subdomínio `mdl`, domínio `luisk.com.br`, serviço `HTTP` → `localhost:3000`.
5. Deixe o `iniciar.bat` rodando.

Se, pelo domínio, os formulários falharem com "Invalid Server Actions request" na janela do `iniciar.bat`, adicione `DOMINIO_PUBLICO="mdl.luisk.com.br"` ao `.env` e rode o `atualizar.bat` (o build precisa ser refeito).

Pelo domínio (https) o cookie de login já é marcado como seguro automaticamente; pelo endereço `http://` da rede local continua funcionando por causa do `COOKIE_SECURE="false"` que o instalador grava.

O login tem um freio contra tentativa de adivinhar senha: depois de 8 senhas erradas para o mesmo usuário vindas do mesmo endereço, é preciso esperar até 10 minutos. Reiniciar o sistema zera a contagem. O painel também pede aos buscadores que não o indexem e não pode ser embutido em outros sites.

## Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` / `npm start` | Build e servidor de produção |
| `npm test` | Testes unitários (cálculo, formatação e validação) |
| `npm run typecheck` | Checagem de tipos |
| `npm run lint` | ESLint |
| `npm run db:migrate` | Cria ou aplica migrações em desenvolvimento |
| `npm run db:deploy` | Aplica migrações em produção |
| `npm run db:seed` | Cria ou atualiza o gerente e os cadastros iniciais |

## Publicando

Funciona em qualquer hospedagem de Next.js com um PostgreSQL acessível. Por exemplo, Vercel com Neon ou Supabase:

1. Crie o banco e configure `DATABASE_URL`, `SESSION_SECRET`, `ADMIN_USUARIO` e `ADMIN_PASSWORD` nas variáveis de ambiente da hospedagem.
2. Rode `npm run db:deploy` e `npm run db:seed` apontando para o banco de produção.
3. Faça o deploy. O `postinstall` gera o cliente Prisma durante o build.

Em produção o cookie de sessão é marcado como `Secure`, então o site precisa estar em HTTPS. Numa instalação local acessada por `http://` a partir de outros aparelhos, defina `COOKIE_SECURE="false"`. O `instalar.bat` já faz isso.

## Estrutura

```
prisma/
  schema.prisma        modelos: Gerente, Financeiro, Mestre, Jogador, Assinatura, Mesa, TipoMesa, Sessao, Plano, Plataforma, MetodoPagamento
  migrations/          migrações SQL
  seed.ts              gerente + cadastros iniciais
src/
  proxy.ts             redireciona para /login quem não tem sessão e separa gerente/financeiro/mestre
  lib/
    finance.ts         cálculo de taxas e valor líquido (funções puras)
    format.ts          moeda, percentual e leitura de números em pt-BR
    validations.ts     schemas Zod dos formulários
    datas.ts           mês atual e intervalos no fuso de Brasília
    session.ts, dal.ts sessão e verificação de perfil em páginas e actions
    pix.ts             Pix copia e cola (BR Code) para o QR code de pagamento
  app/
    login/             tela de login
    (admin)/           painel do gerente (visão geral, jogadores, mesas, mestres, sessões, equipe, planos, acessos...)
                       e do financeiro (visão geral, mestres, sessões e equipe, sem cadastros)
    mestre/            painel do mestre
```

Valores monetários ficam no banco em **centavos** e percentuais em **pontos-base** (4,99% = 499), sempre como inteiros, para evitar erros de arredondamento.
