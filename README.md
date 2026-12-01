# Prumo

Prumo é uma plataforma para apoiar o desenvolvimento de Trabalhos de
Conclusão de Curso (TCC), reunindo acompanhamento de etapas e prazos,
documentação do projeto e recursos de colaboração. O módulo de TCC usa Next.js
14 (App Router), TypeScript, PostgreSQL e Prisma.

## Módulo de TCC

O módulo de TCC está sendo desenvolvido incrementalmente em 10 etapas. Sua
arquitetura é declarativa e orientada a dados: modelos institucionais descrevem
estrutura, formatação, seções e regras de composição como dados validados, em
vez de embutir regras de uma instituição específica no código. Isso permite
configurar diferentes modelos institucionais sem acoplamento rígido a um
regulamento particular.

O modelo contempla projetos, autores, membros e papéis de acesso, seções,
versões, comentários e arquivos. O conteúdo do editor é um documento JSON
validado e versionado.

### Segurança e integridade

- A composição de modelos e a avaliação de condições usam estruturas
  declarativas conhecidas; não executam expressões fornecidas como código e não
  usam `eval` nem `new Function`.
- A validação de JSON bloqueia as chaves `__proto__`, `prototype` e
  `constructor`, acessores, protótipos personalizados, símbolos, referências
  circulares e outros valores que não pertencem a JSON seguro.
- Versões publicadas ou arquivadas são imutáveis. Projetos guardam snapshots
  independentes do modelo institucional, preservando a definição utilizada
  mesmo que o modelo original evolua.
- `AutorTcc` representa a autoria acadêmica declarada no projeto;
  `MembroProjetoTcc` representa um usuário da plataforma associado ao projeto e seu
  papel de acesso. São relações diferentes e não devem ser confundidas.
- Arquivos são registrados separadamente como `ArquivoTcc`. O documento do
  editor contém referências por ID (`fileId` ou `attachmentId`), não os
  arquivos em si.

### Etapas

- **Etapas 1 a 4:** concluídas e em commits.
- **Etapa 5:** APIs de seções, versões, comentários e arquivos implementadas
  neste worktree, aguardando aprovação.
- **Etapas 6 a 10:** planejadas.

A Etapa 5 não inclui telas ou componentes React. A Etapa 6 não foi iniciada e
depende de aprovação explícita.

### APIs da Etapa 5

- `GET /api/tcc/projects/:projectId/sections` consulta a árvore; `GET` e
  `PATCH /api/tcc/sections/:sectionId` consultam ou atualizam uma seção.
- Atualizações exigem `revisaoEsperada`; divergências retornam `409` com
  `estadoAtual`, sem substituir a revisão concorrente.
- `/api/tcc/sections/:sectionId/versions` lista ou cria snapshots; a rota de
  versão consulta snapshots e `/restore` restaura com snapshot de segurança.
- `/api/tcc/sections/:sectionId/comments` e `/:commentId` gerenciam comentários
  gerais ou ancorados por `blockId`.
- `/api/tcc/projects/:projectId/files` lista e recebe uploads multipart; os
  arquivos podem ser lidos por `/api/tcc/files/:fileId` (`?metadata=1` retorna
  apenas metadados). O limite padrão de arquivo é 10 MiB e pode ser ajustado
  por `TCC_FILE_MAX_SIZE_BYTES` até 50 MiB. O corpo multipart aceita esse limite
  mais 64 KiB de overhead; a aplicação conta os bytes efetivamente recebidos e
  interrompe o stream ao exceder o teto.

As rotas exigem sessão e verificam a associação ativa e o papel do membro no
projeto. O storage privado usa `.data/tcc-files` por padrão; `TCC_FILE_STORAGE_PATH`
pode indicar outro diretório privado fora de `public/`; diretórios públicos,
symlinks para `public/`, a raiz do projeto e a raiz do sistema são rejeitados.
Arquivos DOCX são verificados como pacotes OOXML (incluindo relacionamentos e
XML do documento), além da validação de MIME e tamanho.

Em produção, configure também o proxy/ingress para aceitar no máximo o maior
limite configurado mais 64 KiB de overhead e para rejeitar corpos maiores antes
de encaminhá-los à aplicação. Por exemplo, com o limite máximo da aplicação de
50 MiB, use um limite de corpo de pelo menos 50 MiB + 64 KiB (como `51m` no
Nginx). O limite da aplicação continua ativo independentemente do proxy.

## Requisitos

- Node.js 20 ou superior e npm.
- Docker e Docker Compose para executar o PostgreSQL local.

## Desenvolvimento local

```bash
npm install
cp .env.example .env
docker compose up -d
npx prisma generate
npx prisma migrate deploy
npx prisma db seed
npm run dev
```

O servidor fica disponível em <http://localhost:3000>. Como alternativa, o
script `npm run setup` automatiza a inicialização do banco, instalação de
dependências, configuração inicial do `.env`, geração do cliente Prisma,
migrations e seed. Revise e preencha as variáveis do `.env` antes de usar
integrações externas.

## Variáveis de ambiente

Configure-as no arquivo `.env` local. Não versione credenciais:

| Variável | Uso |
| --- | --- |
| `DATABASE_URL` | Conexão PostgreSQL usada pelo Prisma. |
| `AUTH_SECRET` | Segredo da autenticação. Configure um valor forte e privado. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Configuração do servidor de envio de e-mail. |
| `LEMBRETE_EMAIL_DESTINO` | Destinatário configurado para lembretes. |
| `CRON_SECRET` | Segredo usado para proteger a execução do cron de lembretes. |
| `TCC_MODEL_MANAGER_IDS` | IDs de usuários autorizados a administrar modelos institucionais, separados por vírgula. Se estiver vazia ou ausente, ninguém recebe essa permissão (*deny-by-default*). |
| `TCC_FILE_STORAGE_PATH` | Diretório privado para arquivos do TCC; por padrão, `.data/tcc-files`. Não pode apontar para `public/`, symlink público, raiz do projeto ou raiz do sistema. |
| `TCC_FILE_MAX_SIZE_BYTES` | Tamanho máximo por arquivo em bytes; padrão 10 MiB, mínimo 1 byte e máximo configurável 50 MiB. O corpo multipart recebe mais 64 KiB para overhead. |

Os valores de exemplo estão em [.env.example](./.env.example). Nunca use
credenciais de exemplo em produção.

## Estrutura relevante

```text
app/
  (dashboard)/        Telas do sistema
  api/                Rotas de API
    tcc/              Endpoints do módulo de TCC
components/           Componentes da interface, incluindo components/ui/
lib/
  tcc/                Schemas, validação, autorização e serviços do módulo de TCC
  validations/        Schemas de validação compartilhados
  queries/            Consultas server-side
prisma/
  schema.prisma       Modelos de dados e relações
  migrations/         Histórico de migrations do banco
  seed.ts             Seed de desenvolvimento
scripts/              Scripts de setup e tarefas auxiliares
```

## Comandos de desenvolvimento e validação

```bash
npm run dev
npm test
npx tsc --noEmit
npx prisma validate
npx prisma generate
npm run build
git diff --check
```

`npm run dev` inicia o servidor local. Os demais comandos verificam testes,
tipos, schema e geração do Prisma, build de produção e whitespace do diff,
respectivamente. Testes E2E, quando necessários, podem ser executados com
`npm run test:e2e`.

## Commits e alterações locais

Prefira commits atômicos, com uma única intenção, seguindo
[Conventional Commits](https://www.conventionalcommits.org/), por exemplo
`docs: atualiza README do módulo TCC`. Antes de preparar um commit, confira
`git status` e revise o diff; adicione somente os arquivos da tarefa. Preserve
alterações preexistentes no worktree: não as descarte nem as inclua
acidentalmente no commit.
