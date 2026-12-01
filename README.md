# Tercis — Plataforma de orçamentos e clientes

## Candidata 0.30.0-rc.4 — correções e operação (28-11-2026)

As correções financeiras, de paginação, pesquisa, recuperação e MFA estão
descritas em [Entregas de 28 de novembro](docs/correcoes-2026-11-28.md).
O ensaio de restauro compara dados, políticas, funções, donos e permissões
entre dois clusters PostgreSQL locais sem rede, incluindo o schema do portal.
Também deteta ficheiros corrompidos e alterações de permissões e executa
30 leitores concorrentes. O procedimento de MFA perdido, alertas e rollback
está em [Recuperação e operação](docs/recuperacao-e-operacao.md).

O catálogo tem 894 referências ilustradas: 398 fotografias verificadas,
494 imagens de família identificadas e duas imagens antigas preservadas.
A biblioteca distingue fotografia verificada, imagem de família e ausência
de imagem. As fotografias próprias e os custos da empresa são preservados.

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run test:frontend
npm.cmd run audit:catalog
npm.cmd run benchmark:workspace
npm.cmd run test:recovery:local
npm.cmd run build
npm.cmd run release:package
```

O ensaio de recuperação requer Docker e a imagem PostgreSQL indicada no script.
Usa apenas dados sintéticos e remove os containers criados. Não equivale a um
restauro noutro servidor nem a uma validação de produção. O pacote continua a
identificar a base remota como `not-verified`. O ZIP tem inventário SHA-256 e
empacotamento determinístico para os mesmos bytes de fonte/build; recompilações
em plataformas ou versões de ferramentas diferentes não são certificadas como
idênticas. As secções anteriores de rc.3 abaixo conservam o contexto histórico.


Aplicação React + TypeScript + Vite para gestão de orçamentos, catálogo, clientes, equipas e relatórios. Utiliza Supabase Auth/Postgres para dados reais e pode ser apresentada sem backend em **modo demonstração**.

O trabalho de integração do TERCIS 30 está na branch `feat/tercis-30-complete-integration`.
Consulte os resultados, critérios de aceitação e limites atuais em
[TERCIS 30 — auditoria](docs/TERCIS-30-AUDITORIA.md). As secções de revisões
anteriores abaixo são históricas e não certificam a configuração de produção.

## Candidata local 0.30.0-rc.3

Depois dos testes, gerar e verificar o pacote:

```bash
npm run build
python scripts/package-release.py
python scripts/package-release.py --verify .tools.local/release/tercis-30-candidate.zip
```

O ZIP contém o build, código, migrações e testes, com inventário SHA-256; o ficheiro `.zip.sha256` identifica o pacote completo. Exclui credenciais, `.env`, ferramentas locais e `node_modules`. É uma candidata local com alterações não commitadas; `database.status=not-verified` impede interpretá-la como publicação validada. A migração de aprovação já foi aplicada e verificada no projeto TERCIS. O novo documento comercial requer a migração `quote_commercial_document`, ainda dependente de autorização específica. Documentos antigos sem qualquer campo comercial novo podem usar o endpoint atómico anterior; campos novos nunca são descartados para forçar compatibilidade.

As provas atuais estão em [verificação real](docs/TERCIS-30-VERIFICACAO-REAL.json): autorização na base remota em leitura; Auth/MFA, aprovação, Storage privado e recuperação de palavra-passe com serviços Supabase reais locais; dump/restauro de 63 tabelas numa segunda base do mesmo cluster local. Não equivalem a um restauro de produção noutro servidor.

Verificações adicionais:

```bash
deno check --no-config --frozen --lock=supabase/functions/deno.lock --node-modules-dir=none supabase/functions/*/index.ts
node scripts/audit-catalog-images.mjs
node scripts/verify-hosted-approval.mjs
```

`verify-hosted-approval` só usa a chave pública de `.env.local`, exige o hostname TERCIS e verifica a recusa anónima sem alterações de dados. Os scripts `local-supabase-acceptance.mjs` e `local-postgres-restore.mjs` recusam ambientes remotos; exigem o projeto Docker descartável `tercis30-acceptance-local`, a configuração privada em `.tools.local/local-integration/status.json` e as migrações locais. Não apontar os testes de escrita a produção. As chaves de testes e dumps temporários não entram no pacote. O ensaio local foi parado após verificação; o CLI tinha publicado as portas em todas as interfaces apesar da opção de rede, pelo que esse comportamento deve ser corrigido/verificado antes de o repetir numa rede não confiável.

## Instalação

```bash
npm ci
cp .env.example .env.local
npm run dev
```

No Windows, copie `.env.example` para `.env.local` e configure os valores. Sem `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`, o website abre no modo demonstração, com exemplos locais que **não são dados reais nem estão sincronizados**.

## Validação

```bash
npm run typecheck
npm run build
npm run lint
```

O workflow `.github/workflows/tercis-quality.yml` verifica TypeScript, build e Chrome, além de executar as migrações numa base PostgreSQL 16 descartável. Os testes SQL abrangem onboarding, RLS, visibilidade do portal, isolamento administrativo, gravação atómica, conflitos de versão e rollback.

## Mudanças desta revisão

- Dashboard e lista de orçamentos sem estatísticas inventadas na conta real; valores calculados dos itens carregados.
- Separação do modo demonstração (dados locais) e Supabase real.
- Orçamentos guardados através de uma função PostgreSQL transacional que grava cabeçalho e itens de uma só vez; caso uma operação falhe, nenhuma das alterações é confirmada.
- Editor passa a utilizar o botão **Guardar** sem aprovações/envios simulados.
- Clientes ligados ao Supabase, com validação e permissões de interface.
- MFA TOTP real com Supabase Auth: configuração na segurança e confirmação no início de sessão para contas com segundo fator ativo.
- Corrigidos erros de TypeScript e controlos antigos que apresentavam comportamentos fictícios.

## Base de dados e segurança

**Não reaplique as migrações na instância existente sem reconciliar o histórico e obter autorização.** Valide primeiro numa base isolada. O projeto existente tem 65 registos reconciliados na auditoria da versão 30. As primeiras revisões acrescentaram, entre outras:

- `20261117112500_atomic_budget_save.sql`: função `save_budget_atomic` com `SECURITY INVOKER`, para respeitar RLS.
- `20261117114500_profiles_and_privilege_guard.sql`: campos de perfil e proteção contra autoatribuição de cargos, permissões e empresas.
- `20261117123000_secure_onboarding.sql`: impede privilégios administrativos automáticos; contas novas ficam inativas até aprovação e os perfis ficam mais protegidos.
- `20261117133500_client_portal_visibility.sql`: impede que clientes vejam notas, mensagens e anexos internos.
- `20261117135000_company_scope_boundaries.sql`: limita configurações, tipos de cliente e auditorias do `company_admin` à sua empresa.
- `20261117153000_budget_status_transitions.sql`: transições controladas e auditadas dos 11 estados.
- `20261117161500_client_safe_feeds.sql`: preços finais para clientes sem expor custos nem margens.
- `20261117163000_companies_write_guard.sql` e `20261117170000_customer_company_access.sql`: restringem escrita e consulta de clientes e a associação de orçamentos.
- `20261117174000_budget_commercial_write_guards.sql`: impede alterar preços e itens de propostas já submetidas e restringe a eliminação a rascunhos.
- `20261117175500_budget_submission_customer_check.sql`: não permite submeter orçamentos sem um cliente associado.
- `20261117181500_budget_initial_status_guard.sql`: impede a criação direta de propostas já aprovadas ou enviadas.
- `20261117183000_budget_audit_version_consistency.sql`: exige incremento de versão e regista cada mudança de estado, mesmo via API direta.
- `20261117185000_catalog_cost_privacy.sql`: esconde custos de fornecedores do catálogo personalizado a clientes, administradores da plataforma e administradores de empresa sem âmbito de organização definido.

Se a migração transacional não estiver instalada, a gravação de orçamentos devolve um erro explícito em vez de apagar os itens existentes. Cada orçamento tem agora controlo otimista de versão: uma edição antiga é rejeitada para não sobrescrever uma mais recente.

**Fiabilidade reforçada:** os utilizadores pendentes aparecem na lista de aprovação de administradores; a sessão ignora pedidos de perfil antigos após logout; falhas na atualização de uma lista não são confundidas com falhas de uma operação já confirmada. O MFA deixa de apresentar um carregamento infinito se a chamada de rede falhar. No modo demonstração, empresas e equipa são filtradas por papel; os filtros de 6 e 12 meses em Relatórios aplicam-se a todos os indicadores, não apenas ao gráfico.

**Limites importantes:** as migrações atuais distinguem a organização proprietária (`organization_id`) da empresa cliente (`company_id`). Os testes SQL exercitam o isolamento e a autorização numa base descartável; não certificam toda a configuração do Supabase remoto. Antes de comercializar, é necessário rever as políticas atuais, Auth/MFA, Storage e funções privilegiadas, e executar percursos com contas reais de organizações diferentes num ambiente autorizado. O CI não aplica migrações à produção.

## Modo demonstração

O modo demo apresenta contas e dados fictícios, identificados no ecrã. Pode criar/editar orçamentos de exemplo no armazenamento local do navegador; não deve introduzir dados de clientes reais. O registo de novas contas e as alterações ao perfil real ficam indisponíveis sem ligação ao Supabase.


## Regras comerciais de edição

- Um **administrador legado** pode associar clientes e atribuir responsáveis enquanto o documento estiver editável.
- Um **colaborador interno** pode preparar rascunhos seus/atribuídos, inicialmente sem cliente associado; a administração liga o cliente antes da submissão.
- Os estados **Rascunho, Rejeitado, Pedido de alterações e Expirado** permitem rever a informação comercial autorizada.
- Depois da submissão, os campos comerciais, os custos dos itens e a eliminação do orçamento ficam bloqueados. Alterações futuras exigem regressar a um estado de revisão permitido.
- A lista de orçamentos só mostra as ações de editar, duplicar e eliminar quando são permitidas para o utilizador e documento; propostas não editáveis abrem em consulta.
- O PostgreSQL executa as proteções essenciais; esconder um botão na interface, isoladamente, não é uma medida de segurança.

## Utilizadores, papéis e estados

A matriz de acesso por papel (administrador de plataforma, administrador legado, administrador de empresa, colaborador e cliente), os 11 estados dos orçamentos e os limites atuais de segurança estão documentados em [Perfis, permissões e estados](docs/perfis-permissoes-e-estados.md).

A revisão de erros, segurança, dependências e testes está em [Auditoria técnica — 17/11/2026](docs/auditoria-tecnica-2026-11-17.md).

## Próximos passos antes do lançamento

1. Rever o modelo existente de organizações e todas as políticas RLS, incluindo operações diretas à API e os privilégios administrativos atuais.
2. Aplicar e testar as migrações por ordem num Supabase de testes, usando contas reais de perfis diferentes; criar o administrador inicial por um fluxo controlado e nunca por primeiro registo público.
3. Validar o percurso criar → editar → guardar → reabrir → exportar, incluindo falhas de rede.
4. Testar em telemóvel, leitores de ecrã e navegadores principais.
5. Confirmar políticas de privacidade, backups, emails e gestão de sessões.

[Projeto original criado no Bolt](https://bolt.new/~/sb1-nx7spfpk).
