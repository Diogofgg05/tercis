# Publicação e operação — 28 de novembro de 2026

## Provas obtidas

- Os 124 testes de frontend passaram, incluindo a recusa de pedidos sem credenciais nos quatro serviços externos ainda não configurados.
- O ensaio local aplica as 79 migrações e executa 69 regressões SQL antes de gerar o dump e restaurá-lo num segundo cluster PostgreSQL sem rede.
- O inventário inclui agora `tercis_portal`, donos e permissões efetivas dos schemas. O teste remove deliberadamente uma permissão do portal, confirma a deteção e restaura-a. Os inventários normalizam a ordem das ACLs, que pode mudar durante um restauro sem mudar as permissões.
- O ensaio testa 30 leitores concorrentes durante 12 segundos, verifica que houve transações e exige zero falhas. As provas ficam em `.tools.local/performance/concurrent-tenant-readers.json` e `.tools.local/recovery/independent-clusters.json`.
- O benchmark do catálogo voltou a executar depois da introdução das imagens de família; compara as mesmas 894 referências e exige resultados iguais nas duas implementações.
- A interface recebeu uma regra comum de foco por teclado, campos com letra de 16 px no telemóvel e alvos de toque de pelo menos 44 px nos controlos principais. As legendas de família ficaram mais legíveis.

Os ensaios de PostgreSQL usam identidades sintéticas e um substituto de Auth/Storage. Não demonstram um restauro de produção noutro servidor nem 30 sessões Auth reais no serviço alojado.

## Serviço ligado

O projeto Supabase encontrado é `tercis` (`kgqudzovqtuilabmzxwe`), em produção. Não foi encontrado projeto nem branch de staging. Estão instaladas apenas `platform-readiness` e `create-team-account`.

A revisão de permissões confirmou que as seis tabelas assinaladas como RLS sem políticas têm RLS ativo e não concedem SELECT a `anon` ou `authenticated`. Não se devem criar políticas permissivas só para fazer desaparecer o aviso. As 54 funções privilegiadas públicas não concedem EXECUTE a `anon` e têm configurações de execução explícitas. A autorização de cada operação continua a depender dos seus controlos e testes; esta contagem não certifica todas as funções. A proteção contra palavras-passe comprometidas continua desativada no serviço alojado.

## Instalação dos serviços externos

Os quatro módulos passam a devolver HTTP 401 para credenciais ausentes ou adivinhadas mesmo sem configuração, sem aceder à base de dados. O worker de email conserva o opt-in e não reclama trabalhos quando está desativado.

A revisão automática rejeitou a tentativa de instalar `quote-email-worker` em produção com `verify_jwt=false`. Não foi feita uma nova tentativa nem instalada uma alternativa para contornar a recusa. Os quatro módulos continuam preparados localmente. A instalação requer aprovação explícita; a ativação de emails requer também o remetente/domínio verificado, chaves Resend, URL da aplicação e destinatário autorizado para teste.

Os nomes dos segredos estão em `supabase/functions/.env.example`. As chaves devem ser configuradas nos segredos do projeto; não devem ser incluídas em ficheiros versionados nem no frontend. O antimalware e os alertas precisam, respetivamente, de um gateway ClamAV e de um recetor HTTPS autorizados.

## Staging e publicação

O teste real continua no workflow `tercis-staging.yml`, com projeto separado e contas de duas organizações, cliente e MFA. O ensaio de 30 sessões reais está em `tercis-staging-browser-load.yml`. Não foram executados sem esse ambiente e as credenciais apropriadas.

Foi criado um Site privado para a publicação do frontend, cuja identidade está em `.tools.local/sites/tercis-20261128/.openai/hosting.json`. O URL só deve ser considerado publicado depois de a ferramenta de alojamento confirmar o deploy. O Site privado serve para o proprietário verificar a aplicação; o acesso dos clientes depende da configuração de acesso e do alojamento final escolhido.

## Decisões e preparação posteriores

O deploy privado foi confirmado em `https://tercis-orcamentos-20261128.muddy-coin-0489.chatgpt.site`. O utilizador escolheu a mesma organização do projeto Tercis para o staging e delegou a escolha do acesso com preferência por segurança. Mantém-se o acesso por convite, combinado com as permissões da aplicação; adicionar clientes exige os seus endereços autorizados. Não existe domínio próprio associado ao Site.

A ferramenta Supabase cotou o novo projeto a **0 por mês**, em 28 de novembro de 2026. Ainda não foi criado; a ferramenta de custos exige confirmação da cotação. A região proposta é `eu-west-1`, igual à produção. O projeto não deve receber dados reais de clientes.

O utilizador indicou que ainda não tem conta Resend. A ativação e o envio real continuam pendentes dessa conta, de um remetente permitido e da configuração dos segredos. A revisão automática voltou a rejeitar a instalação do worker por considerar que faltava uma aprovação explícita. Não se deve repetir a instalação nem usar uma via alternativa enquanto essa aprovação não chegar.

`scripts/staging-write-smoke.mjs` acrescenta um ensaio com o mesmo leitor e gravador da aplicação: autenticação real com MFA, rascunho descartável, precisão de quatro casas, duas gravações concorrentes com uma única vencedora, rollback de um item inválido e recusa de acessos de outra organização e de clientes. O rascunho é eliminado no fim; não são alterados documentos de teste preexistentes nem publicados orçamentos.

O workflow de staging tem uma opção explícita para este ensaio. O script exige `TERCIS_STAGING_WRITE_ENABLED=true` e recusa o identificador de produção antes de autenticar. Os testes de origem, opt-in e TOTP passaram; a suite local passou a **127 testes**. Isto verifica as proteções do runner, mas não substitui a execução contra o futuro serviço de staging.
