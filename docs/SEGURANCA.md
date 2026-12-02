# Auditoria de segurança (dezembro de 2026)

Revisão básica do código e da infraestrutura. Todas as correções foram feitas do lado do
sistema; nenhuma exige ação de quem usa (exceto entrar de novo uma vez, ver abaixo).

## O que foi verificado e está correto

| Área | Situação |
|---|---|
| **SQL injection** | Todas as consultas passam pelo Prisma, que envia os valores separados do comando SQL (parametrizado). A única consulta escrita à mão (`limparFaltasSemSessao`) não recebe nenhum valor de fora. |
| **Validação de entrada** | Todo formulário passa por um schema Zod no servidor antes de chegar ao banco (tipos, tamanhos, datas, valores). |
| **Permissões** | As 47 ações do servidor e todas as páginas conferem o perfil antes de fazer qualquer coisa (`lib/dal.ts`). O proxy é só uma primeira barreira. O mestre só mexe nas próprias sessões; o financeiro não cadastra, edita nem exclui. |
| **XSS (código malicioso em textos)** | O React escapa todo texto exibido. O único script embutido (tema claro/escuro) é fixo, sem dados de usuário. O QR code do Pix usa texto já filtrado. |
| **CSRF (ação disparada por outro site)** | As ações do Next conferem a origem da requisição, e o cookie é `SameSite=Lax`. |
| **Senhas** | Guardadas só como hash bcrypt (custo 12). Login com mensagem única para usuário ou senha errados, tempo de resposta igual e limite de tentativas. |
| **Cookie de sessão** | `HttpOnly` (scripts não leem), `Secure` em HTTPS, assinado com HS256 e segredo de 32+ bytes gerado com gerador criptográfico. |
| **Redirecionamento aberto** | O parâmetro `de` do login só aceita caminhos internos permitidos ao perfil. |
| **Erros** | Em produção, as páginas de erro não mostram detalhes técnicos. |

## O que foi corrigido

1. **Troca de senha derruba as outras sessões.** Antes, quem tinha o cookie continuava
   logado por até 7 dias mesmo depois de a senha mudar. Agora a sessão carrega uma impressão
   (HMAC) da senha e é conferida no banco a cada página e ação: se o gerente redefinir a
   senha de um mestre ou do financeiro, ou se a própria pessoa trocar, os outros aparelhos
   caem no login na hora. Quem trocou continua logado. Vale também para o gerente quando a
   senha muda pelo `.env` + `atualizar.bat`.
2. **Gerente conferido no banco.** A sessão do gerente agora também é validada no banco (antes
   só o mestre e o financeiro eram).
3. **Limite na troca de senha.** Até 5 erros na senha atual a cada 10 minutos; impede que
   alguém com um computador logado descubra a senha por tentativa.
4. **Cabeçalhos de segurança.** Política de conteúdo (CSP): o navegador só carrega scripts,
   imagens e conexões do próprio sistema, então mesmo um texto malicioso não conseguiria
   baixar código de fora nem mandar dados para outro site. Também: HTTPS obrigatório pelo
   domínio (HSTS), bloqueio de câmera/microfone/localização, isolamento de janelas.
5. **Banco no Docker só local.** O `docker-compose.yml` publicava o PostgreSQL (senha `cami`)
   para a rede inteira; agora só o próprio computador acessa a porta 5432.
6. **Usuário do banco com menos poder.** Novas instalações criam o usuário `cami` sem
   permissão de criar bancos (não é necessária).
7. **Dependência vulnerável.** O pacote `effect` (usado pelo Prisma) tinha uma falha de
   ReDoS; fixado na versão corrigida 3.22.4.
8. **Registro de ataques.** Bloqueios por excesso de tentativas de login aparecem na janela
   do servidor, com usuário e endereço.

**Efeito único da atualização:** as sessões abertas antes dela deixam de valer, então todos
(Camila, Felipe e mestres) precisam entrar de novo uma vez.

## Riscos que continuam (baixos) e sugestões

- **`cross-spawn` (crítico no `npm audit`)**: falha de injeção de comando no Windows, mas o
  pacote só é usado por ferramentas de desenvolvimento (ESLint) e por um comando do Prisma
  que o sistema não usa, sempre com argumentos fixos. Não é alcançável pela internet. A
  versão corrigida saiu em 28/11/2026; vale atualizar quando tiver algumas semanas de uso.
- **Endereço do cliente no limite de login**: vem dos cabeçalhos do túnel da Cloudflare. Na
  rede local alguém poderia falsificá-lo, mas o limite por usuário (60 erros em 10 min)
  continua valendo.
- **Scripts embutidos (`'unsafe-inline'`)**: necessários para o Next e o tema. Trocar por
  nonces deixaria todas as páginas sem cache; não compensa para este sistema.
- **Sem backup automático do banco**: sugestão do nosso lado, um `backup.bat` diário com
  `pg_dump` guardando as últimas cópias.
- **Quem marcou o pagamento**: hoje o sistema guarda quando a sessão foi paga, mas não por
  quem (Camila ou Felipe). Registrar isso seria uma migração simples, só de acréscimo.
