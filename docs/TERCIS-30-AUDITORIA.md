# TERCIS 30 — auditoria e implementação da Etapa 1

> Revis?o local de 23-11-2026: candidata **0.30.0-rc.4**. Consultar
> [provas atuais](TERCIS-31-VERIFICACAO-LOCAL.json) e
> [procedimentos de recupera??o, MFA, alertas e rollback](recuperacao-e-operacao.md).
> Restauro validado em dois clusters locais; servidor independente ainda n?o
> dispon?vel. Cat?logo: 400 refer?ncias ilustradas, 393 fotos exatas verificadas.
> RPC de conversas em lote preparada e testada localmente; n?o aplicada ao servidor.
> As sec??es abaixo mant?m as provas e limita??es hist?ricas de rc.3.


## Aprovação aplicada no Supabase real; recuperação e ensaio de restauro — 21-11-2026

Estado atual: candidata **0.30.0-rc.3**. A autorização do utilizador foi usada para aplicar a migração de aprovação no projeto `kgqudzovqtuilabmzxwe` (TERCIS). As secções anteriores abaixo são históricas.

### Feito no servidor real

- Migração `tercis_20261121112428_account_approval_directory`, versão remota **20261121175332**, aplicada com sucesso. Histórico passou de 65 para 66 migrações. O SHA-256 do corpo da função instalada coincide exatamente com o ficheiro local: `23bd489b47e540389a3e624d202d80638d5707940c7a7ee2ba7489a2e0092496`.
- Função `SECURITY DEFINER` com `search_path` vazio; execução anónima revogada, execução autenticada concedida, administrador ativo/MFA/organização verificados no corpo.
- Verificação repetível `supabase/audits/account_directory_live_readonly.sql`: duas organizações reais existentes, totais e paginação corretos, nenhuma conta da outra organização; administrador AAL1 e colaborador recusados. Usa claims SQL numa transação READ ONLY/ROLLBACK; **não é um login Auth remoto**.
- `node scripts/verify-hosted-approval.mjs`: pedido HTTP ao RPC real usando apenas chave pública; **401 / 42501**, acesso anónimo recusado e sem erro de função/migração inexistente.
- Contagens antes/depois preservadas: **5 perfis e 5 orçamentos**. Não foram aprovadas/suspensas contas existentes automaticamente. Não houve alteração de main, commit, push ou deploy.
- Cópia das definições anteriores de funções guardada em `.tools.local/remote-prechange-functions.sql` (não empacotada). Comprovativo sem dados pessoais/segredos em `docs/TERCIS-30-VERIFICACAO-REAL.json`.

### Bloqueio de aprovação automática

A revisão automática **recusou** a aplicação de `20261121112859_quote_commercial_document.sql`: considerou a autorização explícita limitada à aprovação de contas e exigiu autorização específica para a nova coluna, trigger e substituição das funções de gravação/feed comercial. Foi feita essa pergunta ao utilizador; a migração **não foi aplicada**, nem foi contornada por execução SQL alternativa. A otimização RLS `20261120194218_optimize_rls_statement_identity.sql` também continua só local e não foi tentada remotamente nesta execução.

Compatibilidade segura implementada em `src/lib/budgetSave.ts`: só um documento sem propriedade comercial original, sem novos campos, e uma resposta `PGRST202` podem recorrer a `save_budget_atomic_with_ref`. Permissões, conflitos de versão, campos públicos novos e limpeza explícita de campos nunca fazem fallback. Confirmação de ID/versão/referência continua obrigatória. UI apresenta indisponibilidade sem mensagens técnicas de migração. Assim, a autorização pendente não impede guardar documentos antigos nem permite perder dados públicos silenciosamente.

### Provas com serviços reais locais

O Docker Desktop foi iniciado e o Supabase descartável `tercis30-acceptance-local` arrancou com as **68 migrações locais**, confirmações de email ativas e TOTP MFA ativo. Auth, API/PostgREST, Realtime, Storage e caixa de email local arrancaram; não foram criados projetos pagos nem usados dados de produção. `scripts/local-supabase-acceptance.mjs` executou e passou cinco grupos de aceitação:

1. Login real de identidades descartáveis criadas pelo Auth Admin local; administrador AAL1 recusado, enrollment/challenge TOTP real e sessões AAL2 verificadas.
2. Convite real, aceitação, conta pendente na consulta, aprovação e recusa de administração por outra organização.
3. Gravação comercial via PostgREST, leitura negada entre organizações e suspensão que retira acesso imediatamente, apesar de o JWT anterior continuar válido.
4. Upload/download real de Storage privado; outra organização recusada; eliminação e restauro do ficheiro descartável com **SHA-256 idêntico**.
5. Email de recuperação realmente recebido pela caixa local Mailpit (nenhum destinatário externo), verificação do token, mudança de palavra-passe, senha antiga recusada/nova aceite; conta suspensa não é reativada pela recuperação.

`scripts/local-postgres-restore.mjs` fez dump completo e restauro numa segunda base local: **63 tabelas** dos esquemas aplicação/Auth/Storage comparadas por contagem e SHA-256; políticas RLS, definições de funções e ACLs coincidentes; acesso entre organizações continua recusado após o restauro. A primeira tentativa detetou falta de privilégios para restaurar proprietários Auth; a repetição usou o administrador do cluster local, sem remover owners/ACLs nem desativar RLS. **É outra base no mesmo cluster, não outro host nem um ensaio de restauro de produção**. Relatórios em `.tools.local/local-integration/{acceptance.json,restore-report.json}`.

O CLI publicou as portas em todas as interfaces apesar de a rede ter sido criada com a opção de binding a loopback. Isto foi identificado na verificação final; o projeto descartável foi **parado**, preservando os volumes. As chaves locais e logs privados estão ignorados e não entram na release. A configuração de binding deve ser validada antes de repetir o ensaio; não se afirma que aquele binding tenha sido respeitado.

### Correções locais adicionais

- Recuperação Auth: novo `PasswordRecoveryView`, ativado pelo evento real `PASSWORD_RECOVERY` do SDK e antes do bloqueio por perfil/MFA da aplicação. Usa `auth.updateUser`; não aprova contas nem altera/revoga fatores. Sessão de recuperação associada ao utilizador, validação de 12 caracteres/confirmação, erros e estado de sucesso. Depois retorna aos gates normais. A recuperação de segundo fator perdido ainda precisa de procedimento operacional.
- Chat: cópia local de texto por utilizador/organização/destinatário, recuperável após navegação/reload, com validade de sete dias verificada ao ler; não guarda anexos nem tokens. Uma confirmação de envio não elimina uma cópia de texto mais recente. Falha de storage fica visível e impede saída sem confirmação; anexo pendente também pede confirmação ao mudar de conversa. Isto não constitui limpeza programada de todos os dados locais em dispositivos partilhados.
- Chamadas: recuperação passa de polling fixo de dois segundos em repouso para 15 s com Realtime/visível, 30 s oculto, 5 s sem Realtime e backoff limitado a 30 s. Chamada ativa mantém dois segundos e rearma o timer ao mudar de chamada; foco/rede recuperam imediatamente quando apropriado. Intervalos testados; não se afirma benchmark de latência de produção nem chamadas entre redes reais.
- Edge Functions: **seis verificadas com Deno 2.9.6**; corrigidos dois erros de tipos WebCrypto no webhook (ArrayBuffer), com assinatura HMAC-SHA256 real testada, payload alterado e assinatura expirada recusados. Dependências Deno em lockfile; check obrigatório no CI. Não foram publicadas Edge Functions.
- Auditoria de fotografias ligada ao CI: 894 referências, 385 fotos exatas verificadas, **zero inconsistências automáticas detetadas**; 502 continuam sem foto verificada. Não certifica visualmente todas as imagens.

### Validação e pendentes

`typecheck` e `lint` passaram sem avisos; **78 testes frontend passaram**. As regressões de navegador `access_recovery_phase30`, `page_fixes_phase30`, `approval_recovery_commercial_phase30`, `session_phase30` passaram; as novas provas reais locais acima são separadas dos transportes controlados dessas suites. O CI está preparado, mas não foi executado no GitHub porque não houve push.

Ainda pendentes: autorização específica da migração comercial e, separadamente, da otimização RLS; validação de sessões/MFA e operações de escrita com contas reais em produção; restauro independente de produção/outro host; chamadas entre redes, TURN e scanner operacional se forem comercializados; N+1 dos previews, recuperação de segundo fator, restantes limites/operacionalização comercial. O advisor remoto devolveu seis informações de tabelas RLS sem políticas (tabelas RPC-only), avisos de funções definer executáveis autenticadas (APIs intencionais com guard) e proteção contra passwords comprometidas desativada. Não foram removidos guards/RLS nem ativados serviços pagos para eliminar avisos. **Etapa 1 continua aberta; não há certificação comercial geral.**

Ficheiros novos desta execução: `src/auth/PasswordRecoveryView.tsx`, `src/lib/{chatDrafts,recoveryPolling,budgetSave}.ts`, `scripts/{local-supabase-acceptance,local-postgres-restore,verify-hosted-approval}.mjs`, `supabase/audits/account_directory_live_readonly.sql`, `supabase/functions/deno.lock`, `tests/frontend/{chat-recovery-polling,webhook-signature,budget-save-compatibility}.test.mjs`, `tests/e2e/access_recovery_phase30.py`, `docs/TERCIS-30-VERIFICACAO-REAL.json`. Alterados os componentes/Auth/fixtures/workflow, README e versão do pacote mencionados nesta secção. Nenhum ficheiro do projeto foi eliminado.

## Revisão por páginas e integração dos acessos nos convites — 21-11-2026 (histórico)

Estado atual: candidata local **0.30.0-rc.2**. O bloco de aprovação foi retirado da página principal de Equipa, conforme pedido. Não foram aplicadas migrações remotas, nem feitos commits, push ou deploy. A análise e os números anteriores abaixo são históricos.

| Página / fluxo | Problema concreto e alteração efetiva | Verificação nesta execução |
|---|---|---|
| Equipa / convites | A consulta administrativa corria logo ao abrir Equipa e mostrava um erro técnico de migração. Agora está em **Convites → Contas e acessos**, carregada só ao abrir esse separador. Retirada a descrição pedida; erro de indisponibilidade compreensível, com tentativa novamente. Pesquisa de convites por nome, email e estado, carregamento separado de lista vazia. Contadores de colegas passaram a dizer membros/inativos em vez de contas totais/pendentes. | Navegador: nenhuma consulta de contas na página principal ou separador de convites; pesquisa `ACEITE`; RPC indisponível sem mensagens sobre SQL/Supabase; nova tentativa recupera a lista. Aprovação e suspensão continuam cobertas por SQL e UI. |
| Catálogo | Escape/Cancelar descartavam artigos editados sem aviso. Guard de formulário sujo no fecho, navegação e antes de fechar o browser; baseline definido separadamente ao criar/editar; campos bloqueados enquanto grava. | Navegador: editar código, cancelar Escape, manter texto; confirmar descarte e fechar. Regressão anterior de histórico de preços e de biblioteca/empresa passou. |
| Mensagens | O refresh da página recente reativava o botão de mensagens antigas depois de esgotar o histórico. Leituras recentes e antigas usavam o mesmo contador de pedidos e podiam invalidar-se mutuamente. | Cursor de fim só é atualizado na leitura inicial ou ao pedir páginas antigas; contadores e estados de carregamento separados; invalidação ao mudar de conversa/pesquisa. Navegador: 51 mensagens, carregar a última antiga, refresh/foco com 50 recentes, botão continua removido e mensagem antiga continua visível. |
| Orçamentos / anexos | Lista/galeria só recebiam os primeiros 100 anexos. | Paginação por `created_at,id`, 50 por pedido e contagem exata; acumulação sem duplicados, erro/retry e proteção contra respostas de outro orçamento. Navegador e teste frontend alcançaram 131 anexos mesmo com API limitada a 23 por pedido e datas iguais, sem expor outro orçamento. Sem downloads nem uploads reais. |
| Dashboard | Apenas um indicador era validado; métricas inválidas restantes podiam parecer valores comerciais válidos. | Todos os seis indicadores são validados como números finitos não negativos; contadores inteiros. Navegador: volume inválido é rejeitado e os valores locais ficam assinalados como provisórios. |
| Relatórios | Não recalculavam quando os orçamentos mudavam; não tinham atualização manual; valores e chaves de mês inválidos podiam causar NaN ou erro de renderização. | Reconsulta ligada aos orçamentos/contexto de organização/papel; botão Atualizar relatório; validação de totais, contagens, estados e meses. Navegador: atualização do conjunto de orçamentos gera nova consulta; mês inválido é recusado sem crash/NaN. |
| Orçamentos / impressão / consulta | Falha de popup lançava erro não tratado ao exportar. | Editor e modal de consulta mostram erro local, sem perder documento; erro de exportação reiniciado ao mudar de orçamento. Navegador: `window.open` bloqueado produz aviso e o editor continua funcional; consulta modal e impressão comercial continuam a passar. |
| Clientes / definições / permissões / administração | Revistos através das regressões existentes de formulário, isolamento do contexto, navegação, respostas administrativas inválidas e recuperação. Não se afirma que estas páginas estejam livres de todos os bugs. | Suites de integração e recuperação passaram. A prova com Supabase real e restauro integral continua pendente. |

Ficheiros desta revisão: `.gitignore`, `package.json`, `package-lock.json`, `README.md`, `.github/workflows/tercis-quality.yml`, `scripts/package-release.py`; `src/components/AccountDirectory.tsx`, `BudgetAttachments.tsx`, `BudgetConsultationDialog.tsx`; `src/views/TeamView.tsx`, `CatalogView.tsx`, `Dashboard.tsx`, `ReportsView.tsx`, `BudgetEditor.tsx`, `chat/DirectChatView.tsx`; `src/lib/attachmentPages.ts` (novo); `tests/frontend/attachment-pages.test.mjs` (novo); `tests/e2e/page_fixes_phase30.py` (novo), `approval_recovery_commercial_phase30.py`, `fixtures/notification-backend.mjs`; este relatório. Nenhum ficheiro eliminado. Os caches Python passaram a ser ignorados, sem apagar ficheiros.

Comandos e resultados confirmados: `npm.cmd run typecheck`, `npm.cmd run lint` (sem avisos), `npm.cmd run test:frontend` (**72 passaram**); `node .tools.local/verify-permissions.mjs --ci` (**58 regressões SQL**, 68 migrações locais); `node tests/e2e/build-notification-fixture.mjs` e suites Edge `page_fixes_phase30`, `approval_recovery_commercial_phase30`, `module_integration_phase30`, `recovery_pagination_phase30`, `quote_catalog_design_phase30`, `consultation_modal_phase30`, `notification_flow_phase30` (**passaram**). Build, pacote e restantes suites são confirmados na entrega desta revisão. As suites usam demo ou transporte controlado; não provam Supabase real.

Pendentes: a consulta administrativa continua a exigir a migração já preparada no servidor; movê-la de sítio não instala essa migração. Mantêm-se o ensaio real entre organizações, recuperação integral, proteção/recuperação de drafts de chat, polling/N+1 e outros bloqueadores comerciais da auditoria anterior. **Etapa 1 aberta.**

As oito suites gerais foram repetidas nesta revisão e passaram: `main_smoke`, `workspace_premium_smoke`, `unified_forms_smoke`, `workspace_consistency_phase23`, `page_redesign_phase24`, `chat_clients_phase25`, `system_quality_phase26`, `sidebar_navigation_phase27`. Os dois ficheiros preexistentes de request guard continuam com os hashes originais. Estado acumulado de `git diff --stat`: **60 ficheiros rastreados, 6139 inserções e 688 eliminações**, incluindo alterações anteriores; os não rastreados não são contados nesse resumo. As listagens completas são atualizadas em `.tools.local/release/git-status.txt` e `git-diff-stat.txt`.

## Correções dos bloqueadores e candidata local — 21-11-2026 (revisão anterior)

Esta secção substitui o estado dos problemas corrigidos na avaliação histórica abaixo. Houve alterações reais de código e testes; não houve alterações ao Supabase remoto, main, commits, push ou deploy. A Etapa 1 e a aprovação comercial geral **continuam abertas**.

### Implementado nesta execução

- **C01 — aprovação:** RPC `tercis_account_directory` separada do diretório de colegas, com organização obtida do perfil autenticado, administrador ativo, MFA AAL2, paginação de 25, pesquisa e filtros. Inclui contas `client` inativas e suspensas sem as divulgar a colegas. Equipa reutiliza a edição existente; atualiza a consulta após guardar; contas próprias/protegidas não apresentam uma ação utilizável. Não distingue aprovação pendente de suspensão porque o modelo atual só regista `active`.
- **C02 — arranque:** preferências opcionais toleram `SecurityError` em ambos os storages. Escrita indisponível devolve falha; login demo explica a indisponibilidade. As cópias de trabalho continuam com armazenamento estrito e não simulam gravações.
- **C03/C04 — perda de trabalho:** perfil e modal de clientes têm guard de navegação e `beforeunload`; Escape, Cancelar, fechar e fundo usam a mesma confirmação do modal. Refresh do mesmo perfil não substitui edições por guardar. Outros formulários, chat e restauro de rascunhos do perfil após crash ainda não têm proteção equivalente.
- **Documento comercial:** `commercial_document` separado de `notes`, com emitente/nome, NIF, morada, email, condições de pagamento e notas públicas. Edição, autosave/cópia local, gravação atómica, consulta, preview e impressão usam estes dados. Email preparado usa apenas campos públicos e permanece desativado. Snapshot publicado fixa os campos; feed do cliente usa o snapshot e não o rascunho posterior. Trigger valida chaves, tipos e tamanho e impede alterações em versões publicadas/arquivadas. Gravação antiga sem o campo preserva-o. Novo endpoint `save_budget_commercial` falha explicitamente numa base sem a migração, em vez de ignorar os campos.
- **Release:** versão `0.30.0-rc.1`, empacotador com inventário e verificação SHA-256, build e código/testes/migrações no ZIP; CI preparada para publicar artefacto de candidata após build. Não é uma release publicada nem validada em produção.

### Provas executadas

- `npm.cmd run typecheck`: passou.
- `npm.cmd run lint`: passou, sem erros ou avisos.
- `npm.cmd audit --omit=dev --audit-level=high`: zero vulnerabilidades de produção reportadas pelo npm nesta execução.
- `npm.cmd run test:frontend`: 70 testes passaram, incluindo storage indisponível e renderização pública/escape HTML do email sem envio.
- `node .tools.local/verify-permissions.mjs --ci`: 68 migrações aplicadas em PostgreSQL/PGlite isolado; 58 regressões SQL passaram. Novas regressões: convite aceite → consulta → aprovação → suspensão/cliente; AAL1, inativo, colaborador e outro tenant recusados. Documento persistido, rollback de campo inválido, compatibilidade com gravação antiga, publicação imutável e revisão privada não exposta.
- Edge headless: novas suites `approval_recovery_commercial_phase30.py` e `blocked_storage_phase30.py` passaram. Perfil retido ao cancelar saída e após refresh; modal de cliente retido ao cancelar Escape; aprovação e atualização da consulta; campos comerciais no preview, cópia e pedido de gravação; login real da aplicação com ambos os storages bloqueados.
- Regressões Edge existentes: notificações, integração entre módulos, recuperação/paginação, catálogo/editor, consulta modal, mensagens/lote, fotografias, e oito suites de navegação/design/responsividade passaram. Impressão verificada com emitente e condições, HTML escapado e sem notas internas. Transportes controlados nas suites de integração; estas não provam Supabase Auth/Realtime/Storage reais.
- `git diff --check`: passou; Git apenas informou normalização de finais de linha em ficheiros previamente alterados.
- Os dois ficheiros preexistentes `requestGuard.ts` e `request-guard.test.mjs` mantêm os SHA-256 registados.
- `python tests/package_release_test.py`: quatro testes passaram (inventário válido, bytes alterados, caminhos inseguros e duplicados). `scripts/package-release.py` gerou e verificou o ZIP local; o SHA-256 do pacote completo está no ficheiro `.zip.sha256`. A verificação também rejeita build cujo manifesto não corresponde ao código atual. O aviso de Browserslist desatualizado no build permanece; não foi feita atualização automática das dependências.

### Bloqueadores que permanecem

1. Migrações locais `20261120194218_optimize_rls_statement_identity.sql`, `20261121112428_account_approval_directory.sql` e `20261121112859_quote_commercial_document.sql` não foram aplicadas remotamente nesta execução. O endpoint novo só deve acompanhar uma publicação autorizada da migração.
2. Falta ensaio com duas organizações e utilizadores Supabase reais, sessões/JWT/MFA reais, Storage e Realtime. Os testes SQL exercitam PostgreSQL/RLS com stand-ins locais de Auth.
3. Recuperação de rascunhos/quota/concorrência foi testada; restauro integral de Postgres/Auth/Storage continua por demonstrar. `docker info` falhou porque o daemon Docker Desktop Linux não está disponível; não existem `psql`/`pg_dump` no PATH. Workflows de staging de recuperação existentes não foram executados.
4. Documento não tem ainda identidade legal central configurada/verificada nem logótipo do emitente; dados são confirmados por proposta. Impressão continua baseada no browser, sem PDF arquivado automaticamente. Email e pagamentos continuam desativados.
5. Problemas históricos C05/C06 (cursor de histórico e limite de anexos), proteção dos restantes formulários/chat, polling/N+1, medição de carga real e restantes critérios operacionais mantêm-se pendentes. Não se avançou para expansão funcional antes de resolver estes gates.

### Ficheiros desta correção

Alterados: `package.json`, `package-lock.json`, `README.md`, `.github/workflows/tercis-quality.yml`; `src/App.tsx`, `main.tsx`, `types.ts`, `pdf.ts`, `auth/AuthContext.tsx`; `components/Sidebar.tsx`, `WorkspaceTopbar.tsx`, `QuotePreview.tsx`; `views/TeamView.tsx`, `SettingsView.tsx`, `CompaniesView.tsx`, `BudgetEditor.tsx`, `BudgetDetail.tsx`; `lib/draftRecovery.ts`; `supabase/functions/quote-email-worker/index.ts`; `tests/frontend/integrations.test.mjs`, `tests/e2e/fixtures/notification-backend.mjs`, `tests/e2e/quote_catalog_design_phase30.py`; este relatório.

Criados: `src/components/AccountDirectory.tsx`, `CommercialDocumentFields.tsx`; `src/lib/browserStorage.ts`, `unsavedChanges.ts`; as duas migrações de aprovação/documento; `tests/sql/account_approval_regression.sql`, `commercial_document_regression.sql`; `tests/frontend/browser-storage.test.mjs`; as duas suites Edge acima; `scripts/package-release.py`. Nenhum ficheiro eliminado. Algumas alterações assentam em ficheiros que já estavam não rastreados; todo o trabalho anterior foi preservado.

Teste adicional criado: `tests/package_release_test.py`. A proteção do perfil também é consultada antes de terminar sessão, abrir orçamento por notificação e restaurar um rascunho. Suite de sessão/autenticação executada com transporte controlado; não substitui login Supabase real.

Estado final recolhido na branch `feat/tercis-30-complete-integration`: `git diff --stat` apresenta **59 ficheiros rastreados, 6060 inserções e 649 eliminações**, incluindo todo o trabalho anterior. Existem **468 ficheiros não rastreados** (a maioria já preexistente, incluindo fotografias); não estão incluídos no `diff --stat`. As listagens completas estão em `.tools.local/release/git-status.txt` e `git-diff-stat.txt`. Não foram eliminados ou adicionados ao índice ficheiros. O ZIP inclui os ficheiros de código/ativos não rastreados necessários para reconstruir a candidata.

## Avaliação como comprador — 21-11-2026 (histórico anterior às correções acima)

**Decisão: não comprar como SaaS terminado nem autorizar lançamento comercial geral neste estado.** Admitiria um piloto acompanhado, com funcionalidades contratadas muito bem delimitadas, depois de corrigir os bloqueadores abaixo. A interface e os controlos já existentes permitem uma demonstração credível; faltam percursos completos de operação, recuperação, administração e entrega de uma versão verificável.

Esta execução é uma avaliação, não uma implementação de correções. Não foram alterados ficheiros funcionais, contas, dados remotos, main, commits ou pushes. Foi revisto o código atual, incluindo as alterações locais anteriores. Os problemas abaixo distinguem reprodução em navegador/SQL isolado, conclusões diretamente sustentadas pelo código e preparação operacional ainda não demonstrada. Não é possível garantir que esta lista contenha todos os defeitos.

### Bugs e incompatibilidades concretas

| ID / prioridade | Problema e consequência para quem compra | Evidência e reprodução | Correção / aceitação esperada |
|---|---|---|---|
| C01 / P1 | **Contas convidadas ficam sem percurso normal de aprovação.** A conta pública nasce `client`, inativa; aceitar convite associa a organização, mas não muda o papel. O diretório que alimenta Equipa exclui `client`. O administrador não encontra a pessoa para aprovar. Converter um colaborador em cliente também o retira desse diretório. | **Reproduzido em PGlite com as 66 migrações**: convite aceite, perfil `client`, `active=false`, organização associada; `shownInTeam=false`, equipa com apenas o administrador. `secure_onboarding.sql:10`, `revoke_organization_invites.sql:51-80`, `platform_pages_and_scoped_team.sql:3-12`, `App.tsx:282`, `TeamView.tsx:91`. O teste SQL existente exige excluir clientes da equipa; falta um diretório separado de aprovação/contas do portal. | Separar colegas internos, contas pendentes e utilizadores clientes. O administrador deve aprovar/suspender os três casos pelos fluxos autorizados; cobrir convite → aprovação → primeiro acesso e posterior suspensão. |
| C02 / P1 | **Ecrã branco quando o armazenamento do navegador está bloqueado.** A aplicação não chega ao login nem explica como recuperar. | **Reproduzido no Vite local** com getter `localStorage` a lançar `SecurityError`: erro `Storage denied`, corpo da página vazio. `src/main.tsx:13` lê armazenamento antes de montar React; outras leituras de preferências também não estão protegidas. | Leitura/escrita tolerante a indisponibilidade, defaults seguros e estado de recuperação visível. Testar storage negado, quota esgotada e falha em `sessionStorage`. |
| C03 / P1 | **Edição de perfil perde-se ao navegar sem aviso.** A proteção contra perda de trabalho foi implementada para orçamentos, mas não é transversal. | **Reproduzido na UI React real com transporte controlado**: editar nome, abrir painel, voltar às definições; zero diálogos de confirmação, texto perdido. `SettingsView.tsx:27-45`; proteção de saída em `App.tsx` depende de `unsaved` do editor. Nenhuma gravação remota foi feita na reprodução. | Guard de formulário sujo e recuperação ou confirmação consistente em perfil, clientes e catálogo; não confundir alteração de separador com gravação. |
| C04 / P2 | **Modal de cliente fecha sem confirmação de alterações.** Escape, fechar ou clicar no fundo podem descartar o formulário. | Inspeção: `CompaniesView.tsx:416` passa `onClose={()=>setIsOpen(false)}` e só bloqueia durante `saving`; `WorkspaceDialog.tsx:43-46,75-76` fecha por Escape/fundo. Não foi feita gravação real nem reprodução adicional do modal nesta execução. | Reutilizar proteção de edição por guardar no fecho e navegação; manter confirmação apenas quando existe alteração. |
| C05 / P2 | **Fim da paginação do chat pode ser desfeito pelo refresh.** Depois de esgotar mensagens antigas, o refresh da página mais recente volta a marcar `more=true` se houver 50 mensagens recentes. O botão de histórico reaparece sem novos resultados antigos. | Inspeção: `DirectChatView.tsx:59-74`, em particular `setMore(rows.length===PAGE_SIZE)` sem distinguir `before`; refresh/foco/poll em `92-95` usa o mesmo método. Falta teste integrado específico deste cenário. | Estado de cursor e fim do histórico separado da atualização das mensagens recentes; testar 50/51/100 mensagens e refresh posterior. |
| C06 / P2 | **Anexos acima dos 100 deixam de ser alcançáveis pela lista e galeria.** Não existe navegação para os anteriores. | Inspeção: `BudgetAttachments.tsx:69-73` termina em `.limit(100)`; a galeria recebe apenas esse subconjunto. Não foi carregado um orçamento real com 101 anexos. | Paginação completa ou limite de negócio explícito e imposto também no servidor; testar 101+ anexos sem perder acesso aos primeiros. |
| C07 / P2 | **Centro de notificações limita propostas a dez e conta apenas essas dez.** Não existe total nem ação equivalente a “ver todas” para propostas, embora exista para mensagens. | `lib/notifications.ts:21-22`, `NotificationCenter.tsx:40-49`. Classificação por inspeção, não por conta real com fila superior a dez. | Total exato separado da prévia; abrir lista filtrada completa. |
| C08 / P2 | **Navegação não tem URLs por página/documento.** Não se pode guardar/partilhar uma ligação interna útil; recarregar repõe a página inicial; Back/Forward não correspondem ao trabalho dentro da aplicação. | **URL observada no navegador**: painel e Clientes mantêm `http://127.0.0.1:5180/`. `App.tsx:82` guarda a navegação apenas em `useState`; sem integração com History/rotas. | Rotas com identificadores estáveis e gates de autorização; Back/Forward, reload e links diretos testados. |
| C09 / P2 | **Email da proposta e destinatário do envio não são a mesma fonte.** O campo `client_email` aparece no editor/prévia, mas o envio procura sempre `budget.company.email`. | `BudgetEditor.tsx:612-615`, `QuotePreview.tsx:12`, `QuoteEmailDelivery.tsx:49-63`. Há confirmação explícita do destinatário, o que mitiga envio inadvertido; não foi enviado email. | Definir se existe destinatário específico por proposta ou apenas contacto informativo; mostrar e validar a mesma escolha na edição, confirmação e servidor. |
| C10 / P2 | **Lote de 500 torna-se uma ação inutilizável quando restam menos de 500 referências.** O backend local recusa corretamente inventar artigos, mas a UI continua a anunciar a ação fixa. | `ManufacturerLibrary.tsx:17,45`; `manufacturerCatalog.ts:7,24`: erro explícito quando há menos de 500 novos. Não é perda de artigos nem bug de atomicidade; é fluxo comercial incompleto. | Escolher quantidade até ao número disponível, importar restantes e esconder ações impossíveis. |
| C11 / P2 | **Relatórios podem permanecer desatualizados enquanto a página está aberta.** O efeito do resumo não depende das alterações dos orçamentos e não existe botão de atualizar no relatório. | `ReportsView.tsx:33-66`: dependências `demoMode`, `profile.id`, período, estado e cliente; não acompanha o refresh de dados do App. Classificação por inspeção; não foi medida a demora em produção. | Invalidar resumo em alterações relevantes/retorno de foco, com atualização explícita e data da última atualização. |

P1 significa bloquear o lançamento geral até corrigir o percurso; P2 significa resolver antes de depender do produto em operação recorrente. Estas prioridades são de produto, não severidades de vulnerabilidade.

### Funcionalidades que eu não aceitaria como acabadas numa compra

- **Documento comercial sem identidade completa do emitente.** `QuotePreview.tsx:9` usa TERCIS fixo; `pdf.ts:548-582` apresenta um cabeçalho genérico, cliente e responsável, sem montagem da identidade fiscal/morada/logo da organização emissora. Um comprador precisa de apresentar a sua empresa no documento. Isto é requisito de apresentação/negócio, não uma conclusão sobre conformidade fiscal.
- **Faltam condições comerciais próprias, separadas das notas internas.** O editor só oferece `budget.notes` como “Observações internas”; a prévia e o PDF comercial omitem-nas corretamente. Não é solução tornar essas notas públicas. Falta um campo público específico para pagamento, entrega, exclusões e observações ao cliente, persistido na versão publicada.
- **PDF é impressão do navegador.** `pdf.ts:637-647` abre HTML e chama `print()`. Funciona como impressão/salvar PDF, mas não entrega um ficheiro PDF gerado e arquivado automaticamente. Paginação longa, cabeçalhos repetidos, nomes de ficheiro e resultado entre navegadores precisam de aceitação própria.
- **Templates e histórico de versões não estão terminados como produto.** Existem `quote_templates` e `budget_versions` no SQL; não encontrei UI ativa para escolher/editar templates ou comparar/restaurar versões. Controlo otimista de versão e snapshots publicados existem, mas são funcionalidades diferentes.
- **Perfis e permissões é sobretudo consulta.** A matriz de `AccessView.tsx` explica papéis de base; não cria papéis personalizados nem implementa um editor completo de concessão/revogação. `permissionsFor` adiciona permissões às do papel, não consegue subtrair uma capacidade do papel. Não vender como gestão granular de papéis pronta.
- **Aprovação, suspensão e acesso de clientes precisam de percursos separados.** C01 impede gestão normal de certas contas. Estados “pendente/inativa” aparecem combinados na administração e não explicam necessariamente ao utilizador se aguarda aprovação ou foi suspenso.
- **Provisionamento manual tem limitações claras.** Criar contas com confirmação humana e palavra-passe inicial é real e útil sem email, mas o administrador conhece essa palavra-passe e não existe obrigação de a mudar no primeiro acesso. Não foi identificado bypass de autorização nesse endpoint; é uma melhoria de operação/segurança de contas.
- **Recuperação de acesso é pouco guiada.** O email de recuperação redireciona para a raiz e manda procurar Definições → Segurança (`LoginView.tsx:26-30`), em vez de abrir um percurso dedicado. Contas inativas ou bloqueadas por MFA podem não conseguir chegar a esse ecrã; recuperação de segundo fator e suporte precisam de procedimento concreto. Não foi enviado email nem testado TOTP real nesta execução.
- **Catálogo não equivale a centenas de artigos prontos a orçamentar.** Última verificação anterior: 564 artigos reais, 500 importados com custo por confirmar; devem continuar bloqueados no editor até validar custos. Biblioteca editorial: 894 referências, 502 sem foto confirmada e 392 ilustradas. Não confundir biblioteca, artigos da empresa e preços validados. Estes números não foram novamente consultados no Supabase nesta auditoria.
- **Clientes/fornecedores não constituem um ERP de compras.** As relações consentidas entre empresas existem; não encontrei um percurso completo de pedido de compra, receção, stock, encomenda e reconciliação de custos. Só é um bloqueador se essas capacidades forem prometidas na venda.
- **Serviços opcionais continuam condicionais.** Pagamentos estão explicitamente desativados; envio de propostas exige configuração futura; chamadas em redes restritas exigem TURN; anexos de orçamento dependem de scanner e agendamento operacionais. A ausência de Stripe/domínio próprio não impede piloto nem venda manual, mas impede anunciar serviços não demonstrados. Não ativar integrações pagas para contornar a avaliação.
- **Planos e limites de utilização ainda não são produto.** `integration-config.ts:19` fixa billing desativado; não encontrei quotas comerciais por organização para utilizadores, mensagens, documentos e armazenamento. Podem existir limites técnicos por ficheiro; não substituem limites de subscrição.

### Eficiência e arquitetura

1. **Polling de chamadas mesmo sem chamada:** `CallProvider.tsx:180` consulta a cada dois segundos em todas as páginas de conta real ativa. Derivação do código: até 30 consultas/minuto por separador, cerca de 1800/hora, sem contar heartbeats. Não é medição de tráfego real. Usar eventos com recuperação controlada, backoff e pausa quando apropriado.
2. **Polling de notificações e chat sobreposto ao Realtime:** notificações a cada 15 segundos fazem três consultas; conversa aberta recarrega histórico a cada cinco segundos; foco dispara mais leituras. A estratégia melhora recuperação, mas falta coordenar invalidação, cancelamento e backoff. Tráfego real/p95 não foi medido.
3. **Prévia de conversas faz N consultas:** `messageSearch.ts:57-70` faz uma leitura por contacto, concorrência quatro. Uma RPC agregada por utilizador resolveria melhor a caixa de entrada; testar centenas de contactos.
4. **Diretório inteiro no arranque:** `App.tsx:266,296` chama `readAllCompanies`; `directorySearch.ts:14-26` lê todas as empresas em páginas de 100. A paginação ficou completa, mas continua a carregar tudo mesmo antes de entrar em Clientes. Usar procura de opções no servidor e carregar por módulo.
5. **Ordenação de clientes por número de propostas lê todos os IDs:** `directorySearch.ts:34-55` ordena no browser. Correto para completude, caro para grandes contas. Levar contagem/ordenação/paginação à mesma consulta autorizada no servidor.
6. **Pesquisa de notas varre conjuntos grandes:** `messageSearch.ts:14-50` pagina todas as mensagens/cabeçalhos e combina resultados na aplicação. Melhor do que cortar resultados, mas não é paginação eficiente por conversa; avaliar índices e pesquisa no servidor com dados representativos.
7. **Contexto de empresa da plataforma é global ao perfil:** `tercis_enter_organization` altera `profiles.organization_id`. Dois separadores do mesmo proprietário partilham o contexto persistido. A UI remonta ao receber perfil atualizado, o que é positivo; falta aceitar e testar explicitamente o comportamento de dois espaços de trabalho simultâneos. Não foi demonstrado acesso indevido entre utilizadores.
8. **Ficheiros grandes e responsabilidades misturadas:** `App.tsx` tem 906 linhas e coordena navegação, cache, dados, gravação, recuperação e transições; editor 762, PDF 654. Extrair por domínio e contrato, preservando testes, em vez de um refactor indiscriminado.
9. **Código legado paralelo continua no projeto:** grafo estático anterior identifica componentes de lista/editor auxiliar, `views/chat.tsx` e vários módulos de `views/chat/` sem ligação a `src/main.tsx`. O chat legado ainda contém dados fictícios. Não foi encontrado caminho ativo que o apresente em produção; dívida de manutenção, não prova de simulação do chat atual. `storage.ts`/`excel.ts` também têm consumidores de testes, pelo que não devem ser apagados apenas por não estarem no grafo do bundle.
10. **Esquema evoluiu por substituições sucessivas de funções/políticas:** 66 migrações locais. Isso não é, por si só, um defeito; torna necessário rever o esquema final e os grants efetivos. Não reescrever migrações já aplicadas nem reorganizar tabelas sem contrato e plano de migração.

### O que falta provar antes de vender

- Testes reais ponta a ponta com contas de organizações diferentes, MFA, portal, Storage, Realtime, suspensões e recuperação. As fixtures atuais testam React com transporte controlado; não certificam Auth nem gateway em produção.
- A bateria local passou mas **não apanhou C01–C03**. Acrescentar regressões que atravessem o percurso completo e não apenas a função/componente isolado.
- `tsconfig.app.json` inclui apenas `src`; o typecheck desta aplicação não verifica os Edge Functions Deno. O workflow atual não tem check Deno dedicado. Testar handlers, webhooks, worker e falhas de provisionamento.
- A auditoria de fotografias/seeds/índice compacto é um comando útil que não encontrei ligado como execução obrigatória no workflow. Evitar regressão de correspondência das imagens na próxima importação.
- Release gerada nesta execução: versão **0.29.0**, 66 migrações locais, `database.status=not-verified`. Há alterações e ficheiros não rastreados; não existe entrega limpa equivalente à versão demonstrada. O manifesto tem fingerprint do conteúdo, o que é positivo; ainda falta empacotar a release e verificar a base efetiva. Não foi feito commit, push ou deploy.
- Backup/restauro completo de dados + Storage, alertas, rollback, suporte e resposta a incidentes continuam sem prova atual de produção nesta execução. Scripts e verificações locais não substituem um ensaio com os serviços reais.
- Não avaliada conformidade legal nem preparados contratos, condições de serviço, retenção e pedidos de acesso/eliminação. Eu pediria evidência dos processos e das responsabilidades antes de entregar dados de uma empresa; esta observação não é aconselhamento jurídico.
- Não executados testes de carga real, p95/p99, Safari/Firefox ou leitor de ecrã. Visualmente, a base branco/azul é consistente, mas há microtexto de 10–11 px, datas ISO na prévia e mistura de “tu”, “você” e inglês que diminuem a qualidade percebida. Rever com utilizadores e testes de acessibilidade, sem alegar uma violação de contraste não medida.

### Segurança: conclusão limitada

Foi usada a skill Codex Security em leitura, scan `e79c7566-2060-4c63-97f3-36e4e4eb3433`. Não ficou estabelecida uma vulnerabilidade explorável nos caminhos selecionados; isto **não certifica segurança global**. Foram revistos identidade/MFA, provisioning, limites de contacto e alguns pontos de Storage/renderização. MFA tem checks no servidor; provisioning verifica identidade e âmbito; o scanner de anexos de orçamento falha fechado; PDF comercial não revela notas internas por defeito. A revisão integral de todas as políticas RLS e `SECURITY DEFINER`, dependências atuais e serviços reais continua pendente. Não houve auditor independente nem exploração remota.

Os ficheiros de chat permitem descarregar anexos através de um bucket próprio sem integrar a quarentena dos anexos de orçamento. Não anunciar “todos os ficheiros analisados por antivírus”. Os rascunhos locais contêm dados comerciais e não têm TTL; definir retenção/limpeza em dispositivos partilhados. Estas observações são riscos de preparação operacional, não vulnerabilidades confirmadas neste scan.

### Validação realmente executada nesta auditoria

- `git status --short` e inspeção do estado/branch; alterações anteriores preservadas.
- `npm.cmd run typecheck`: aprovado. `npm.cmd run lint`: aprovado. `npm.cmd run test:frontend`: **67/67 aprovados**.
- `npm.cmd run build`: aprovado em 6,21 s neste ensaio. Chunk principal 314,97 kB (86,96 gzip); biblioteca de fabricantes 474,82 kB (29,74 gzip), carregada separadamente. Aviso Browserslist desatualizado. Não foi feito benchmark de carregamento real.
- `node .tools.local/verify-permissions.mjs --ci`: **56 verificações SQL aprovadas**, 66 migrações aplicadas em PGlite isolado.
- `python .tools.local/run-browser-suites.py`: **8 suites aprovadas**: main_smoke, workspace_premium, unified_forms, workspace_consistency_phase23, page_redesign_phase24, chat_clients_phase25, system_quality_phase26, sidebar_navigation_phase27. Edge/Chromium local. Primeira tentativa falhou por PYTHONPATH relativo ao diretório do runner; repetida com caminho absoluto existente e aprovada, sem remover testes.
- Reprodução adicional C01: SQL isolado com utilizador novo, convite aceite e diretório de equipa; confirmado. C02: getter de armazenamento a lançar erro no arranque; confirmado em navegador. C03: perfil editado na fixture de React, sair/voltar sem gravar; confirmado. C08: painel e Clientes na mesma URL, observado em navegador.
- Não executados nesta auditoria: emails reais, chamadas entre dispositivos/redes, antivírus real, recuperação remota, auditoria online atualizada das dependências, inspeção do dashboard Supabase atual ou migrações remotas. Nenhum teste mock foi apresentado como prova desses serviços.

### Ordem de investimento que eu exigiria como comprador

1. Resolver C01–C03 e adicionar regressões; garantir aprovação, acesso, gravação, saída e recuperação sem perda.
2. Definir o produto mínimo vendável: orçamentos, clientes, catálogo e portal, deixando integrações condicionais claramente fora da promessa até demonstração real.
3. Completar identidade do emitente, condições públicas, documento final e destinatário; demonstrar criar → guardar → publicar → cliente consultar/responder → histórico.
4. Validar Auth/RLS/Storage com duas organizações e ensaiar backup/restauro/rollback; entregar release reproduzível e versionada.
5. Medir e reduzir polling/N+1/overfetch com volume real; terminar paginação de anexos/notificações e estado de paginação do chat.
6. Só depois ampliar catálogo, papéis, templates, relatórios avançados e subscrições. Mais componentes ou mais bibliotecas npm não resolvem os bloqueadores encontrados.

**Critério de compra:** eu pagaria por um fluxo pequeno, estável e suportado que possa verificar com os meus dados. Ainda não aceitaria a promessa de plataforma SaaS completa e pronta a operar sem acompanhamento.

## Fotografias encontradas na Internet — 21-11-2026

Pedido: procurar fotografias para todas as referências, aceitando também lojas e distribuidores, sem voltar a associar imagens de calibres diferentes.

### Resultado efetivo e limites

- Catálogo editorial local: **894 referências; 392 ilustradas**, contra 11 no início desta execução. Existem **385 correspondências verificadas por referência exata** (384 ABB e uma Schneider Electric), mais sete imagens legadas únicas preservadas. Foram adicionadas 381 fotografias verificadas. **502 referências locais continuam sem fotografia confirmada**; o pedido de cobertura total não está concluído.
- Consultadas as páginas públicas das 838 referências ABB inicialmente sem imagem. Depois do primeiro levantamento, realizada pesquisa na Internet para as **511 referências ainda em falta**, com páginas candidatas encontradas para 470; resultados guardados em `data/catalog-photo-search-results.json`. Foram consultadas essas 470 páginas candidatas. O levantamento não prova inexistência de outras fotografias na Internet.
- 442 ligações candidatas guardadas; 423 ficheiros obtidos e revistos visualmente. Foram aprovados 381 novos ficheiros e rejeitados 42 por marcação/modelo/polos diferentes, imagem genérica ou ilegível. Outros 19 downloads falharam ou não cumpriram os critérios de formato/resolução. Imagens rejeitadas não foram publicadas no catálogo.
- Exemplos rejeitados: D16 associado a D13; C10 mostrado em páginas de referências B25, K63 e D25; imagens de caixas/indisponibilidade; fotografias com número de polos diferente. Ter o número de referência na página não foi considerado confirmação suficiente.
- Fotografia Schneider LC1D12BD obtida na [página pública do fabricante](https://www.se.com/in/en/product/LC1D12BD/tesys-d-contactor-3p3-no-ac3-440-v-12-a-24-v-dc-coil/): marcações LC1 D12 BD e 24V DC visíveis. A fotografia ABB S201P-K2 foi obtida num distribuidor e também revista. As fontes de cada imagem, resolução original, checksum e decisão estão nos registos JSON.
- **Supabase real: 564 artigos ativos preservados, agora 363 com fotografia**, contra 11 antes desta execução. Foram acrescentadas 352 associações nos artigos já registados. As outras referências editoriais não foram criadas no banco de dados nesta operação. Atualização limitada ao catálogo TERCIS (`tercis-legacy`), aos campos `image_url` e `image_caption`, por fabricante + referência + código. Fotografias personalizadas foram preservadas; hash de todos os restantes campos e contagem global conferidos dentro da transação. Sem alterações de esquema, RLS, custos, main, commit, push ou publicação do frontend.
- As imagens novas estão em `public/catalog/verified/`. Estão disponíveis ao executar esta versão local. Uma instalação publicada anterior só terá estes ficheiros depois de publicar o código/ativos atualizados; não foi efetuado deploy.

### Código e dados alterados nesta execução

- `manufacturerPhotos.ts`: reconhece o espaço de imagens verificadas; recusa código/referência contraditórios; suporta outros fabricantes. Teste de regressão apanhou e corrigiu uma extensão de ficheiro desconhecida que era tratada como fotografia personalizada.
- `product-photo-display.json`: índice compacto usado pelo frontend, separado da proveniência detalhada. No build medido, o chunk CatalogView baixou de 223,88 kB para 84,00 kB nesta implementação; gzip de 38,93 para 14,69 kB. Isto mede tamanho de bundle, não latência real em produção.
- `collect-catalog-photo-candidates.py`: downloads limitados, validação de imagem/dimensões, cache por checksum, armazenamento de candidatos fora dos ativos publicados. `catalog-photo-review-sheets.py`: comparação visual local.
- `import-reviewed-catalog-photos.py`: só importa decisões aprovadas ligadas ao checksum dos bytes revistos. `download-abb-product-photos.py` preserva as novas associações em regenerações futuras. `sync-catalog-seeds.mjs` executado para alinhar ambos os seeds existentes.
- `abb-product-photos.json`, `vendor-product-photos.json`, `catalog-images.json`, três fontes editoriais e dois seeds atualizados. `catalog-photo-candidates.json` e `catalog-photo-review.json` mantêm as decisões; `catalog-photo-missing.json` lista as 502 referências pendentes e páginas encontradas.
- `prepare-reviewed-photo-sync.mjs`: gera SQL de atualização restrita para revisão, sem ligação automática ao Supabase. `reviewed_photo_sync_regression.mjs`: aplica 66 migrações localmente e exercita a atualização duas vezes, verificando referências, imagem personalizada, referência não verificada, custos e número de artigos.

### Verificações desta execução

- `npm.cmd run typecheck`: aprovado. `npm.cmd run lint`: aprovado, sem avisos ESLint. `npm.cmd run test:frontend`: **67/67 aprovados**.
- `npm.cmd run build`: aprovado. Aviso não bloqueante: base Browserslist desatualizada; não foram atualizadas dependências apenas para ocultar o aviso.
- `node scripts/audit-catalog-images.mjs`: **zero inconsistências** nas regras verificadas, incluindo correspondência dos seeds, ficheiros, checksums e índice compacto. Não é certificação por OCR.
- `node tests/sql/reviewed_photo_sync_regression.mjs` com PGlite local: aprovado, incluindo idempotência e preservação de dados.
- `node tests/e2e/build-notification-fixture.mjs` e `python tests/e2e/product_photos_phase30.py`: aprovados no Edge/Chromium, desktop 1440 e telemóvel 390, DPR 2, usando fotografias locais reais. O backend desta suite é controlado; não certifica autenticação/Storage/RLS em produção. Verificação remota feita separadamente por SQL real.
- `git diff --check`: aprovado. Os dois ficheiros preexistentes requestGuard e respetivo teste mantêm os checksums anteriores.
- Não repetida a bateria geral de 17 suites/56 verificações SQL do relatório anterior: esta execução incidiu em dados/fotografias, resolução de imagens, bundle e atualização dos metadados. Não executados Safari/Firefox, carga ou auditoria integral de segurança. A Etapa 1 e a cobertura de todas as fotografias **não foram declaradas concluídas**.

### Comandos principais

`python scripts/collect-catalog-photo-candidates.py`; `python scripts/catalog-photo-review-sheets.py`; `python scripts/import-reviewed-catalog-photos.py`; `node scripts/sync-catalog-seeds.mjs`; `node scripts/sync-catalog-photo-display.mjs`; `node scripts/prepare-reviewed-photo-sync.mjs`; `node scripts/audit-catalog-images.mjs`; `npm.cmd run typecheck`; `npm.cmd run lint`; `npm.cmd run test:frontend`; `npm.cmd run build`; `node tests/sql/reviewed_photo_sync_regression.mjs`; `node tests/e2e/build-notification-fixture.mjs`; `python tests/e2e/product_photos_phase30.py`; `git status --short`; `git diff --stat`; `git diff --check`. Pesquisa e verificação remota efetuadas pelas ferramentas web e Supabase, sem credenciais no frontend.

Próximo trabalho: obter e verificar outras imagens para as 502 referências pendentes, recorrendo a fontes alternativas/fornecedores quando a imagem pública é genérica, antes de as associar ao artigo. Mantêm-se os bloqueadores de segurança e integração já descritos nas secções anteriores.

## Correção de correspondência entre referência e fotografia — 20-11-2026

O utilizador identificou corretamente que `2CDS251001R0255` é **ABB S201-B25 (curva B, 25 A)** e que a fotografia C16 não corresponde. A implementação anterior atribuía fotografias por família/polos; foi um erro, e uma legenda de família não o resolvia. Esta secção substitui essa orientação anterior.

### Correções efetivas

- `manufacturerPhotos.ts` deixa de escolher imagens pela família. As associações verificadas são por **fabricante + referência exata**, com modelo e marcação revistos. Um código ABB que contradiga a referência impede a fotografia. Imagens personalizadas não são substituídas automaticamente.
- A referência B25 tem agora fotografia original com **B25 visível**, sem alterar marcações por edição: [página oficial ABB](https://new.abb.com/products/2CDS251001R0255/s201-b25), [fotografia original](https://cdn.productimages.abb.com/9PAA00000098048_720x540.jpg). Ficheiro local: `public/catalog/abb-2cds251001r0255.jpg`.
- Foram identificados 27 caminhos editoriais de fotografias partilhadas/ilustrativas, abrangendo ABB, Hager e outros fabricantes. As associações não verificadas foram retiradas. A aplicação informa **Sem fotografia verificada para esta referência**, em vez de mostrar outro calibre. Não foram eliminados componentes, dados técnicos ou custos.
- O registo ABB de imagens conserva quatro correspondências visualmente verificadas: S201-C16, S202-C6, S203-C16 e S201-B25. A imagem S204 anteriormente utilizada mostrava uma marcação diferente e deixou de ser apresentada para S204-C16. As sete restantes imagens legadas únicas foram também inspecionadas visualmente; a auditoria automática não as certifica por OCR.
- O gerador antigo `prepare-abb-photos.py` passou a encaminhar para o gerador por referência exata; já não volta a atribuir uma fotografia genérica a todas as variantes.
- Os seeds `expanded_catalog.sql` e `catalog_enrichment.sql` também continham associações antigas. Foram sincronizados com os dados corrigidos por `scripts/sync-catalog-seeds.mjs`, sem executar seeds na base remota.
- Foi acrescentado `scripts/audit-catalog-images.mjs`, que verifica as **894 referências editoriais**, associações repetidas, correspondência dos modelos ABB B/C/D com códigos de encomenda, existência e hash das imagens verificadas e alinhamento dos seeds. Resultado: zero divergências nas verificações implementadas. Não é prova de que todas as especificações de todos os fabricantes foram verificadas manualmente.

### Correção no Supabase real, após autorização específica

A primeira tentativa remota foi rejeitada pela revisão automática: considerou que a autorização anterior dos 500 artigos não abrangia retirar URLs em muitas associações. Foi solicitada aprovação específica e o utilizador respondeu **Sim, corrigir todas as associações identificadas**. Só depois foi repetida a operação.

A operação autorizada abrangeu os caminhos editoriais conhecidos em até 297 artigos da organização `tercis-legacy`. A transação comparou todos os campos dos registos, excluindo apenas `image_url` e `image_caption`, antes/depois; divergências teriam provocado rollback. O teste local adicional preservou custos, referências e fotografia personalizada.

Leitura posterior do Supabase confirmou:

- `2CDS251001R0255` → `ABB-S201-B25` → `/catalog/abb-2cds251001r0255.jpg`.
- Legenda: **Fotografia verificada: ABB S201-B25 · 2CDS251001R0255.**
- **564 componentes ativos**, sem alterações aos restantes campos protegidos.
- **11 artigos com fotografia**; os restantes aguardam imagens com correspondência confirmada. Os 500 novos componentes não foram apagados nem reinseridos.

SQL preparado e aplicado: `.tools.local/correct-catalog-photo-references.sql`. Teste local: `.tools.local/verify-photo-correction.mjs`. Nenhuma migração de esquema/RLS foi aplicada, nem houve commit, push ou publicação do frontend. A imagem nova e a política de associação na interface exigem a versão frontend atualizada no ambiente onde a aplicação é executada.

### Revisão da plataforma e evidência

- Typecheck, lint e build passaram. **67 testes frontend**, **56 testes SQL locais** e **17 suites de navegador** passaram nesta execução, cobrindo dashboard, clientes, catálogo, propostas, chat, equipa, permissões, definições, navegação, administração e mudança de sessão/organização.
- A suite de fotografias verifica B25 por referência, bloqueio da imagem genérica incorreta, dimensões reais, encaixe completo, desktop e telemóvel. A suite de catálogo passou a usar a referência C16 para validar a fotografia C16, em vez de presumir que a imagem servia para C6.
- As verificações de atribuição/legibilidade e os checksums não substituem OCR ou verificação manual de todos os artigos. As fontes de imagens não verificadas deixam de ser apresentadas como se correspondessem à peça.
- `audit-contracts.mjs` não encontrou divergências de nomes/argumentos literais nas 50 RPCs comparadas com o snapshot disponível; não certifica todas as colunas, chamadas dinâmicas ou permissões reais.
- Capturas revistas: `.tools.local/abb-b25-1440.png` e `.tools.local/abb-b25-390.png`. Relatório do catálogo: `.tools.local/catalog-photo-audit.json` — 894 referências, 11 com fotografia, quatro fotos ABB verificadas e 27 caminhos genéricos bloqueados.

### Limites da revisão global

Não se declara que todos os erros de toda a plataforma foram encontrados. Permanecem a revisão integral das funções SECURITY DEFINER/políticas sobrepostas, a aplicação autorizada da migração de otimização local, testes no runtime Deno/Edge real e medições de carga na infraestrutura Supabase. Os avisos e bloqueadores anteriores continuam registados abaixo. Nenhuma política de segurança foi desativada para obter testes verdes.

---

## Revisão das fotografias e estado real da arquitetura — 20-11-2026

Foi corrigido o recorte da fotografia reportado pelo utilizador. `.product-photo` usava uma grelha com um elemento substituído de altura percentual e dimensão intrínseca, permitindo que a imagem excedesse a caixa e fosse cortada por `overflow:hidden`. A apresentação passa a flex com limites explícitos, `object-fit:contain` e centralização, mostrando a peça completa.

As quatro fotografias S201/S202/S203/S204 foram substituídas na aplicação por recursos oficiais ABB de **540×540 píxeis nativos**. A fotografia anterior S201 extraída do PDF tinha 160×310. Os downloads foram guardados sem retoque, ampliação, conversão ou geração por IA, com URL de origem, página de produto, dimensões, tamanho e SHA256 em `data/abb-product-photos.json`. Trata-se de fotografias de família: calibre/curva/marcações podem variar, como indicado na interface. Não são apresentadas como fotografias exatas de todas as 500 variantes.

Fontes oficiais: [S201](https://new.abb.com/products/2CDS251001R0164/s201-c16), [S202](https://new.abb.com/products/2CDS252001R0064/s202-c6), [S203](https://new.abb.com/products/2CDS253001R0164/s203-c16), [S204](https://new.abb.com/products/2CDS254001R0164/s204-c16). O formato pedido no CDN chama-se 720×540, mas os ficheiros devolvidos são efetivamente 540×540; o código e o relatório usam as dimensões reais. Versões maiores experimentadas não existiam, pelo que não se fabricou uma imagem HD por ampliação.

`manufacturerPhotos.ts` passa a atualizar apenas caminhos editoriais conhecidos, preservando também fotografias personalizadas locais com nomes parecidos. A legenda apresentada acompanha a imagem efetiva. Imagens grandes carregam imediatamente; miniaturas mantêm lazy loading e descodificação assíncrona. As quatro imagens são reutilizadas pelas variantes da família, permitindo cache no navegador, em vez de descarregar centenas de cópias. As famílias M/P sem correspondência confirmada mantêm o comportamento anterior.

Ficheiros desta revisão: `src/product-dialogs.css`, `src/components/ProductDetails.tsx`, `src/lib/manufacturerPhotos.ts`, `data/reference-details.json`, `data/abb-expanded-components.json`, `data/catalog-images.json`, novo `data/abb-product-photos.json`, quatro novos recursos `public/catalog/abb-s20*-540.*`, novo `scripts/download-abb-product-photos.py`, teste `manufacturer-expansion.test.mjs`, novo `tests/e2e/product_photos_phase30.py` e workflow de qualidade. Os ficheiros antigos não foram eliminados, preservando compatibilidade.

Verificação: typecheck, lint e build passaram; **67 testes frontend passaram**. A nova suite de fotografias verificou as quatro famílias em desktop e telemóvel com DPR2: imagem carregada de ficheiro real, dimensão natural 540×540, caixa integral dentro do contentor e píxeis suficientes para o tamanho de apresentação. A primeira execução precisou de corrigir o seletor do teste móvel para usar os cartões reais em vez da tabela desktop oculta; não foi alterada a aplicação para contornar o teste. A regressão `quote_catalog_design_phase30.py` também passou. Capturas revistas: `.tools.local/abb-photo-1440.png` e `.tools.local/abb-photo-390.png`. Permanecem o aviso preexistente de Browserslist e a necessidade de publicar a versão frontend antes de estas alterações aparecerem num site já publicado.

### As três etapas não estão todas concluídas

- **Etapa 1:** os fluxos corrigidos e os respetivos testes são evidência local de regressão, não prova de ausência de todos os bugs da aplicação.
- **Etapa 2:** a separação de responsabilidades melhorou no código, mas a reorganização e a validação completa da arquitetura de dados remota permanecem incompletas. A migração local de 28 políticas RLS e dois índices foi testada, mas não aplicada remotamente. Continuam por rever funções SECURITY DEFINER, políticas sobrepostas e cobertura de FKs; a pesquisa de notas ainda agrega páginas no cliente. Não se considera a arquitetura pronta para produção apenas porque o build e os testes passam.
- **Etapa 3:** os 500 componentes foram efetivamente registados e confirmados no Supabase na entrega anterior, elevando o catálogo de 64 para 564. Nesta revisão de fotografias não foram executadas escritas remotas nem reaplicados os 500 artigos.

Próximo trabalho recomendado: concluir a revisão de permissões e consultas, validar a migração contra a configuração real e só então aplicar alterações de esquema mediante autorização. A autorização anterior cobriu os artigos, não alterações remotas de RLS/tabelas.

---

## Fecho — registo remoto autorizado e consulta completa em modal

O utilizador autorizou expressamente os 500 componentes. O registo foi **executado no Supabase real do projeto TERCIS**, na organização `tercis-legacy`, passando de **64 para 564 componentes ativos**. A transação inseriu exatamente as primeiras 500 referências novas do ficheiro `data/abb-expanded-components.json`, verificou organização/autor e comparou o conteúdo integral dos registos anteriores antes/depois; qualquer divergência teria provocado rollback. Uma leitura posterior confirmou 500 códigos/referências correspondentes, ativos, com `price_pending=true` e `unit_cost=0`. Zero representa custo ainda não confirmado, não preço comercial gratuito. As restantes organizações continuaram sem artigos neste catálogo. A contagem de migrações remotas permaneceu em 65.

SQL executado, para evidência local: `.tools.local/register-approved-500.sql`. Não voltar a executá-lo: o lote rejeita um número de inserções diferente de 500. Não foram aplicadas migrações, alteradas políticas, publicadas funções, efetuados commits ou pushes. Esta escrita de dados é a exceção agora autorizada à restrição anterior de operações remotas.

### Correção do comportamento de consulta

O pedido foi corrigido: **Consultar orçamento abre um modal de leitura completo**, mesmo para administradores com permissão de edição. A consulta deixou de chamar a função que decidia abrir o editor pelo papel do utilizador. O mesmo componente serve as mensagens, o histórico do cliente e a lista de orçamentos; a ação Editar continua independente.

O modal relê o orçamento e todas as linhas autorizadas no servidor, apresenta valores comerciais, IVA, total, versão, estado, datas, dados fiscais, morada, contactos e notas disponíveis. Mantém consulta dos anexos privados autorizados sem upload. Não permite guardar, alterar estados ou enviar emails. Permite exportar PDF e fechar, sem abandonar a conversa ou a ficha do cliente. Tem estados de carregamento, erro e repetição, rejeita respostas tardias após fecho e preserva contenção/restauro do foco em modais aninhados. O conteúdo adapta-se ao telemóvel e desloca verticalmente documentos longos. Custos de compra e margens não são mostrados na consulta.

Foram criados `src/components/BudgetConsultation.tsx`, `BudgetConsultationDialog.tsx` e `tests/e2e/consultation_modal_phase30.py`. Foram alterados `WorkspaceDialog.tsx` (largura adicional reutilizável), `BudgetAttachments.tsx` (consulta sem upload), `BudgetDetail.tsx` (modo incorporado/só de leitura e contactos), `ChatView.tsx`, `CompaniesView.tsx`, `BudgetList.tsx`, `App.tsx`, `CatalogView.tsx`, fixtures, testes de mensagens e workflow. O modal, o detalhe e o exportador PDF são carregados sob pedido, preservando a divisão de bundles; o aviso de importação estática/dinâmica introduzido na primeira tentativa foi resolvido.

O catálogo recebeu também **Atualizar catálogo**, que consulta novamente lista e indicadores, permitindo visualizar registos feitos fora da página sem terminar a sessão. O teste de integração verifica que o botão atualiza uma contagem alterada no transporte controlado.

### Verificações desta entrega

- Testes frontend: 67 passaram; SQL: 56 passaram sobre 66 migrações locais. Typecheck e lint passaram.
- A nova suite de modal passou com 72 linhas completas, contactos, ausência de ações de edição/upload, leitura fresca, cancelamento, erro/repetição, telemóvel, mudança de organização e foco ao regressar ao modal do cliente.
- As restantes seis suites de integração locais e nove suites anteriores de interface passaram nesta execução. Os testes anteriores foram adaptados para consultar a data dentro do modal e fechá-lo antes de terminar sessão; não foram retiradas verificações de isolamento, privacidade ou formato de datas. Uma repetição do teste principal aguardou explicitamente a abertura efetiva do menu móvel após um timeout de estabilidade.
- Capturas revistas: `.tools.local/complete-quote-modal-desktop.png` e `.tools.local/complete-quote-modal-mobile.png`.
- A primeira tentativa de verificação final foi recusada pela revisão automática devido a limite de utilização, sem juízo de insegurança e sem executar o comando; o utilizador pediu nova tentativa. Os resultados finais do retry estão no fecho Git abaixo.

### Estado objetivo das três etapas

| Etapa | Estado |
| --- | --- |
| 1 — análise e integração | Fluxos acima corrigidos e verificados; não existe certificação de ausência de todos os bugs da aplicação. |
| 2 — organização e otimização | Camada partilhada de consulta, autenticação reutilizável, inventário e migração local de 28 políticas/2 índices preparados e testados. A migração permanece local; a autorização atual foi para os 500 artigos. Revisão completa das funções privilegiadas e avisos remotos continua pendente. |
| 3 — 500 novos componentes | **Registo remoto concluído e confirmado: 64 → 564**, preservando os anteriores. Custos dos novos artigos precisam de confirmação pela empresa. |

As alterações React estão nos ficheiros locais desta branch; não foi publicada automaticamente uma nova versão do site. A persistência dos 500 artigos, ao contrário dos testes de interface com transporte controlado, foi confirmada no Supabase real.

---

## Revisão de 20-11-2026 — mensagens, JWT, organização e 500 novos artigos

Esta revisão implementa correções concretas e um fluxo de registo de 500 artigos. Não certifica a ausência de todos os bugs nem dá por concluídas as três etapas pedidas.

### Bugs reproduzidos e corrigidos

1. Pesquisar pela referência/nome/cliente de uma proposta podia devolver o cabeçalho sem as notas: a consulta filtrava apenas o corpo das mensagens. Agora os cabeçalhos correspondentes recuperam também o histórico autorizado, em páginas de 100 e grupos de até 50 propostas, com deduplicação por ID.
2. A lista de notas transferia todas as colunas de cada orçamento (`select('*')`) para construir o índice. Agora usa apenas os campos necessários e um tipo de cabeçalho próprio, sem obter linhas de custos nem confundir um cabeçalho com um orçamento completo.
3. A consulta a partir de mensagens não preservava o percurso de regresso. Abertura continua a reler o documento autorizado e apresenta página completa; Voltar regressa à página de origem e à proposta selecionada nas mensagens, mantendo o bloqueio de saída com alterações por guardar.
4. A página de mensagens repetia cabeçalhos, subtítulos, aviso antigo de limite de 200 mensagens, Voltar ao painel e paginação desnecessária 1/1. Foram removidos; paginação permanece disponível apenas quando há mais de 25 propostas ou 50 notas. A atualização manual permanece como botão compacto com nome acessível.
5. A ficha de cliente repetia a identificação fiscal no resumo e na grelha; a duplicação foi removida mantendo os dados.
6. O indicador de 64 componentes não refletia as 894 referências da biblioteca: eram conceitos distintos. Agora a biblioteca permite preparar e registar **500 referências novas**, excluindo todos os códigos ativos já existentes na organização, mesmo quando a API reduz o tamanho das páginas. A revisão mostra os 500 códigos antes da escrita. Um INSERT único é atómico, não altera custos existentes e mantém os novos artigos com custo por confirmar. As confirmações verificam IDs e códigos devolvidos.
7. A leitura de Authorization nos endpoints de utilizador estava duplicada e aceitava cabeçalhos malformados até chegar ao Auth; uma falha de transporte de `getUser` podia escapar no provisionamento. A leitura e verificação foram centralizadas em `bearer-auth.ts`; entradas malformadas e erros de verificação são rejeitados. O JWT continua a ser validado pelo Supabase Auth e o AAL2/papel pelo servidor, sem confiar em decodificação local. Os seis endpoints mantêm a autenticação própria configurada; os quatro workers/webhook não foram convertidos para aceitar tokens de utilizador.

### Organização e eficiência implementadas

- `src/lib/manufacturerCatalog.ts`: seleção, validação e persistência do lote separadas da interface. Teste com cliente Supabase real e transporte controlado confirma uma única escrita para 500 artigos, preservação de custos e isolamento de contexto. A verificação dos códigos confirmados usa Set, sem pesquisa quadrática.
- `supabase/functions/_shared/bearer-auth.ts`: contrato de autenticação reutilizado por `create-team-account` e `platform-readiness`.
- Os imports Supabase dos seis endpoints estão fixados em `2.57.4`, evitando resolução flutuante de `@2`. Nenhuma dependência nova foi instalada sem necessidade funcional.
- `supabase/audits/schema_inventory.sql`: inventário SQL só de leitura, organizado por domínio, com colunas, índices, FKs, RLS, políticas, assinaturas e privilégios de funções. Executado sobre as 65 migrações num PostgreSQL local isolado: **23 tabelas públicas, todas com RLS, e 110 funções**. Cinco tabelas não têm políticas diretas; isto não implica acesso aberto, porque RLS sem política nega acesso normal e existem caminhos de RPC controlados. Não foram criadas políticas permissivas nem renomeadas tabelas em produção.
- `scripts/audit-contracts.mjs`: inventário estático dos imports e contratos, agora explicitamente identificado como comparação com snapshot fornecido. Foram encontradas 50 RPCs literais e nenhum desencontro de nomes/argumentos com esse snapshot. Existem 15 ficheiros não alcançados pela entrada principal, incluindo tipos e ficheiros usados por testes; não foram eliminados automaticamente nem classificados todos como código morto.

### Ficheiros desta revisão

Criados: `src/lib/manufacturerCatalog.ts`, `supabase/functions/_shared/bearer-auth.ts`, `supabase/audits/schema_inventory.sql`, `tests/frontend/manufacturer-batch.test.mjs`, `tests/e2e/messages_batch_phase30.py`, `tests/sql/manufacturer_batch_regression.sql`.

Alterados: `src/App.tsx`, `src/views/ChatView.tsx`, `src/views/CompaniesView.tsx`, `src/lib/messageSearch.ts`, `src/components/ManufacturerLibrary.tsx`; os seis `supabase/functions/*/index.ts`; testes `managed-accounts`, `integrations`, `pagination-search` e fixture `notification-backend`; workflow `tercis-quality.yml`, script de auditoria e este relatório. Não foram eliminados ficheiros existentes. O estado Git no fecho inclui trabalho anterior preservado.

### Fecho adicional — inspeção remota só de leitura e otimização SQL local

O conector Supabase confirmou o projeto `tercis` ativo, com 23 tabelas públicas e RLS ativado em todas, 65 migrações e 64 linhas no catálogo. Foram usados apenas `list_projects`, `list_tables`, `list_migrations` e `get_advisors`; nenhuma operação de escrita foi enviada ao serviço.

Avisos reais do projeto, ainda não resolvidos remotamente:

- 28 ocorrências de chamadas de autenticação por linha em RLS: [orientação Supabase sobre initplans](https://supabase.com/docs/guides/database/database-linter?lint=0003_auth_rls_initplan).
- 32 FKs sem índice de cobertura: [orientação sobre índices de FKs](https://supabase.com/docs/guides/database/database-linter?lint=0001_unindexed_foreign_keys). Não se justificou criar todos automaticamente num projeto com poucos dados.
- 14 combinações de políticas permissivas sobrepostas: [orientação sobre políticas múltiplas](https://supabase.com/docs/guides/database/database-linter?lint=0006_multiple_permissive_policies). Não foram fundidas sem demonstrar equivalência das autorizações.
- 52 funções SECURITY DEFINER executáveis por utilizadores autenticados: [revisão dos privilégios de funções](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable). É uma superfície a rever, não prova automática de 52 vulnerabilidades.
- 6 tabelas com RLS sem política direta (inclui esquema privado), 5 índices sem utilização registada e proteção de palavras-passe comprometidas desativada: [RLS sem política](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy), [índices sem uso](https://supabase.com/docs/guides/database/database-linter?lint=0005_unused_index), [proteção de palavras-passe](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). Não foram removidos índices nem ativadas opções de conta/serviços pagos.

Foi criada **apenas localmente**, pela CLI Supabase 3.2.0, a migração `20261120194218_optimize_rls_statement_identity.sql`. Passa a haver 66 ficheiros locais; o remoto permanece com 65. A migração transforma chamadas constantes `auth.uid()`/`auth.jwt()` em subconsultas para initplans em 28 políticas e preserva os contratos das 107 políticas (nomes, papéis, comandos e modo permissivo/restritivo). Não remove predicados nem aumenta privilégios. Acrescenta dois índices para `budget_items(budget_id,sort_order,id)` e `budget_messages(budget_id,id)`, antes sem cobertura dos respetivos acessos por documento.

`EXPLAIN (ANALYZE, FORMAT JSON)` num ensaio PGlite isolado com 10 000 notas sintéticas, consulta executada como proprietário e 50 resultados, mediu **1,071 ms antes / 0,252 ms depois**, mudando de Seq Scan + Sort para `tercis_budget_messages_parent_id`. É uma medição de uma execução local, não um SLA nem uma medição do efeito de RLS com autenticação real. Os planos estão em `.tools.local/note-index-benchmark.json`; o confronto dos contratos das políticas e dos initplans está em `.tools.local/rls-optimization-evidence.json`.

O novo `rls_cached_identity_regression.sql` usa a mesma prepared statement com plano genérico e duas identidades JWT sucessivas, verificando que cada execução vê exclusivamente o próprio orçamento. A suite completa passou com **56 testes SQL e 66 migrações locais**. A migração fica por rever/aplicar no Supabase remoto com autorização explícita.

Evidência remota resumida: `.tools.local/tercis30-remote-readonly.json`. Comandos adicionais: `npx.cmd --offline supabase --version`, `npx.cmd --offline supabase migration --help`, `npx.cmd --offline supabase migration new optimize_rls_statement_identity`, `node .tools.local/prepare-rls-optimization.mjs`, `node .tools.local/benchmark-note-indexes.mjs` e nova execução integral de `verify-permissions.mjs --ci`.

### Testes e evidência

- Typecheck, lint: passaram. Frontend: **67/67**.
- Build: passou; permanece aviso preexistente da base Browserslist.
- SQL final: **56/56** sobre 66 migrações em PGlite, incluindo 500 INSERTs, custo anterior preservado, rollback integral em duplicação concorrente, proibição de escrita noutra empresa e isolamento de identidades em prepared statements.
- Navegador: as seis suites de integração locais e as nove suites de interface anteriores passaram nesta revisão. `system_quality_phase26.py` detetou a identificação fiscal duplicada, corrigida sem enfraquecer o teste. `page_redesign_phase24.py` teve um timeout de navegação na execução agregada e passou isoladamente na repetição; o timeout fica registado, sem atribuir uma causa não demonstrada.
- O novo `messages_batch_phase30.py` verifica a interface simplificada, pesquisa por referência com notas preservadas, consulta em página completa sem modal, regresso à conversa e indicador **64 → 564**, com os 64 custos anteriores intactos.
- As fixtures de navegador são controladas; não são prova de funcionamento no Supabase remoto. Os testes SQL exercitam PostgreSQL real em WASM isolado, sem Auth/Storage/Realtime remotos.
- Deno não está instalado neste ambiente: os handlers Edge foram exercitados por harness Node sobre o código TypeScript, mas não foi feita execução ou publicação no runtime Edge real. Também não foram feitos testes em Safari/Firefox ou carga na infraestrutura remota.

Comandos: `git status --short`, `git branch --show-current`, `git diff --check`, `Get-FileHash`, `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run test:frontend`, `npm.cmd run build`, `node scripts/audit-contracts.mjs --schema .tools.local/tercis30-schema.json --report .tools.local/tercis30-contracts.json`, `node .tools.local/generate-schema-inventory.mjs`, `node .tools.local/verify-permissions.mjs --ci`, builders de fixtures e as quinze suites Python identificadas nos relatórios anteriores e nesta revisão.

### Trabalho ainda necessário

Não houve escrita no Supabase remoto, commit, push, alteração de main ou reordenação de migrações. Os dois ficheiros preexistentes mantêm os hashes originais. O registo dos 500 está pronto em **Catálogo → Biblioteca de fabricantes → Preparar 500 novos componentes → Registar os 500 componentes**, mas não foi executado na base de dados real nesta sessão. Os custos precisam de confirmação antes de entrar em propostas.

A revisão estrutural do Supabase remoto, a verificação de RLS com utilizadores reais, a revisão completa das funções privilegiadas e medições de carga/planos SQL na infraestrutura real continuam pendentes. A pesquisa de notas ainda agrega páginas no cliente; para grandes volumes recomenda-se uma API SQL específica, com testes e autorização para futura migração. A Etapa 1 global e a reorganização física do esquema não são declaradas concluídas.

---

Execução: 19/11/2026. Âmbito: integração e estabilidade, conforme o pedido
completo recebido durante a execução. As etapas 2–12 não estão concluídas.

## Base de trabalho e alterações preservadas

- HEAD inicial: `f1525edd05ee21f2e639fd8afe70dc3c8fbe4590`, igual ao da branch
  `feat/tercis-29-integration-quality`.
- Branch encontrada: `feat/tercis-30-hardening`, com alterações locais em
  `NotificationCenter.tsx`, `requestGuard.ts` e `request-guard.test.mjs`.
- Branch criada conforme o primeiro pedido: `feat/tercis-30-complete-integration`.
  As alterações anteriores foram preservadas e integradas. Não houve reset,
  commit, push, merge, deploy, criação de projeto ou escrita na base remota.
- A versão do pacote continua `0.29.0`: esta execução não representa uma
  publicação da versão 30 completa.

## Arquitetura e inventário

React 18, TypeScript, Vite, Supabase JS 2. O `AuthProvider` obtém sessão/perfil;
`AppRoot` controla acesso/MFA e o ciclo de vida do workspace; `AppInner` gere
navegação, carregamento, gravação atómica e transições. As páginas adicionais
são carregadas por `lazy`. Os contratos de domínio estão em `src/types.ts`.
O frontend usa RLS e RPCs; as ações privilegiadas de criação de contas usam uma
Edge Function com autenticação e autorização próprias.

O inventário automático cobre 95 ficheiros TypeScript: 88 no frontend e 7 nas
Edge Functions, incluindo o módulo partilhado. Foram identificadas 93 chamadas
literais a tabelas/RPCs/Storage e 50 nomes distintos de RPC. Os nomes de tabelas,
RPCs e argumentos literais coincidem com o snapshot do esquema remoto.
Este verificador não certifica colunas, chamadas dinâmicas nem autorização.

| Área | Implementação atual | Observações |
|---|---|---|
| Sessão, MFA e permissões | `src/auth/`, `src/domain/` | Guards locais complementam a autorização no servidor |
| Navegação e cache | `App.tsx`, `Sidebar`, `WorkspaceTopbar` | Abertura e limpeza de contexto corrigidas nesta execução |
| Orçamentos | `BudgetList`, `BudgetEditor`, `BudgetDetail`, `budget-drafts`, `calc`, `decimal`, `pdf` | Gravação atómica, versão otimista e snapshots publicados existentes preservados |
| CRM e relações | `CompaniesView`, `BusinessLinksPanel` | Consentimento por código existe; pedidos comerciais/partilhas limitadas continuam pendentes |
| Administração | `PlatformAdminView`, `PlatformDataPage`, `PlatformOperationsPage`, `TeamView`, `AccessView` | Papéis personalizados por empresa ainda pendentes |
| Chat e notificações | `ChatView`, `chat/DirectChatView`, `CallProvider`, `messaging`, `chatSync`, `rtc` | Notificações integradas; não foi certificado áudio/vídeo entre dispositivos reais |
| Ficheiros | `BudgetAttachments`, `BudgetPhotoGallery`, `uploadProgress` | Quarentena depende de serviço externo realmente configurado |
| Catálogo | `CatalogView`, `commercialCatalog`, `catalogImport`, dados de referência | Variantes comerciais ainda pendentes |
| Relatórios e definições | `ReportsView`, `SettingsView`, `features` | Configurações opcionais não ativadas nesta execução |

Há 15 ficheiros não alcançáveis pelos imports a partir de `src/main.tsx`:
`components/{BudgetList,ComponentSelect,ItemsTable,Modal}.tsx`, `data/suppliers.ts`,
`excel.ts`, `storage.ts`, `views/BudgetViewer.tsx`, `views/chat.tsx`,
`views/chat/{components,data,hooks,types,utils}.tsx/ts` e `vite-env.d.ts`.
São candidatos a análise de duplicação, não uma lista de eliminações seguras:
`excel.ts` e `storage.ts`, por exemplo, são exercitados diretamente nos testes
do CI, e `vite-env.d.ts` contém declarações de tipos. Nada foi eliminado.

## Supabase existente: verificação apenas de leitura

Projeto `tercis`, referência `kgqudzovqtuilabmzxwe`.

- 65 migrações locais e 65 registos remotos, alinhados por nome. Os timestamps
  do histórico remoto diferem dos nomes locais porque parte da instalação foi
  registada com o prefixo `tercis_`. Não se reescreveu o histórico.
- As 65 migrações foram aplicadas numa instância PGlite descartável. As
  definições das 110 funções públicas resultantes foram comparadas com
  `pg_get_functiondef` remoto: nenhuma diferença, ignorando whitespace;
  nenhuma função apenas local/remota nesse esquema.
- Os metadados remotos consultados mostram RLS ativo nas 23 tabelas públicas.
  Nenhuma função pública `SECURITY DEFINER` tem EXECUTE para `anon`; todas têm
  `search_path` explícito. Isto não certifica os predicados de autorização.
- Os advisors assinalam funções definidoras acessíveis a `authenticated`,
  tabelas sem políticas de acesso direto e proteção contra palavras-passe
  comprometidas desativada. Exigem análise individual na Etapa 2; não foram
  convertidas funções indiscriminadamente nem alteradas configurações remotas.
- Existem 6 Edge Functions locais: `attachment-scan-worker`,
  `create-team-account`, `operations-health`, `platform-readiness`,
  `quote-email-webhook`, `quote-email-worker`. Estão publicadas apenas
  `create-team-account` e `platform-readiness`. Email/antivírus não foram
  apresentados como operacionais. Não houve envio de mensagens ou email real.

A igualdade das funções e dos nomes das migrações não certifica igualdade de
políticas, triggers, índices, grants, configurações Auth/Storage ou conteúdo dos
dados. A revisão integral destes pontos pertence à Etapa 2.

## Bugs corrigidos e comportamento implementado

1. A abertura usava um cabeçalho em cache e consultava apenas as linhas atuais.
   `readBudgetForOpen` lê cabeçalho, versão e itens no mesmo SELECT PostgREST,
   ordena os itens e usa o estado atual para decidir entre consulta e editor.
   O portal de cliente usa exclusivamente o feed publicado e redigido.
2. Uma resposta lenta podia substituir um orçamento aberto mais recentemente
   ou voltar a abrir o editor depois de navegar para outra página. O guard de
   pedidos invalida respostas antigas, navegação, criação/duplicação e unmount.
3. A abertura por notificação fazia pedidos separados sem um tratamento comum
   de carregamento/erro. Usa agora o mesmo fluxo, incluindo documentos fora da
   página carregada; uma recusa não abre o cabeçalho antigo.
4. As notificações atualizavam mensagens e contagens antes de saber se as
   consultas seguintes tinham sucesso. `readNotificationFeed` consulta em
   paralelo e só publica o conjunto completo. Uma falha mantém a última leitura
   válida e permite repetir; respostas antigas não substituem resultados novos.
5. As notificações limpam estado ao mudar de conta/empresa ou suspender acesso;
   não iniciam canais em demo/contas inativas. A subscrição inclui contactos,
   mantendo o polling/foco como recuperação. A data limite usa o calendário local.
6. O workspace passa a ser recriado também quando muda o papel, a identidade
   cliente ou as permissões, evitando manter dados do contexto anterior. Os
   carregamentos de empresas/equipa rejeitam respostas antigas e os callbacks
   do carregamento passaram a ter dependências explícitas.
7. O portal de cliente chamava `tercis_company_team`, que rejeita clientes por
   desenho. Deixou de pedir o diretório interno.
8. Os overlays ativos dos diálogos e chamadas tinham blur, contrário ao pedido.
   Foi removido, mantendo os componentes existentes.

## Ficheiros alterados/criados

Alterados: `src/App.tsx`, `src/components/NotificationCenter.tsx`,
`src/product-dialogs.css`, `src/workspace-refresh.css`,
`.github/workflows/tercis-quality.yml`.

Criados: `src/lib/budgetRead.ts`, `src/lib/notifications.ts`,
`scripts/audit-contracts.mjs`, `tests/frontend/notification-flow.test.mjs`,
`tests/e2e/build-notification-fixture.mjs`,
`tests/e2e/fixtures/notification-backend.mjs`,
`tests/e2e/notification_flow_phase30.py` e este relatório.

Preservados desde o início: `src/lib/requestGuard.ts`,
`tests/frontend/request-guard.test.mjs` e o trabalho local anterior no componente
de notificações. Nenhum ficheiro eliminado; nenhuma migração acrescentada.

## Verificação executada

| Verificação | Resultado |
|---|---|
| `npm.cmd run typecheck` | Passou |
| `npm.cmd run lint` | 0 erros, 16 avisos; antes eram 18 |
| `npm.cmd run test:frontend` | 44/44; 6 novos testes de contratos HTTP com o cliente Supabase real e transporte controlado |
| `npm.cmd run build` | Passou; JS principal 298,10 kB, gzip 82,05 kB |
| `npm.cmd audit --omit=dev --audit-level=high` | 0 vulnerabilidades reportadas pelo npm |
| 65 migrações e 54 testes SQL existentes | Passaram em PGlite isolado, com fixtures de duas organizações/papéis/RLS/MFA/Storage |
| `notification_flow_phase30.py` | React real no Edge headless: atualização atómica, erro/repetição, resposta antiga, abertura atual, concorrência, cancelamento por navegação, recusa, troca de contexto e diálogo a 390 px |
| `autosave_phase29.py` | Passou; gravação e confirmação de descarte preservadas |
| `system_quality_phase26.py` | Passou; confirmações, catálogo e fluxo de aplicação |
| `sidebar_navigation_phase27.py` | Passou; navegação, palette e responsividade |
| Restantes 6 suites existentes de navegador | Passaram: `main_smoke`, `workspace_premium_smoke`, `unified_forms_smoke`, `workspace_consistency_phase23`, `page_redesign_phase24`, `chat_clients_phase25` |
| `git diff --check` | Passou |

O build apresenta o aviso existente de dados Browserslist desatualizados.
Os 16 avisos de lint restantes são de Fast Refresh e hooks em ficheiros
preexistentes; não foram suprimidos para obter um resultado verde.

Os testes de navegador novos compilam a aplicação real com substituições
explícitas de transporte, contexto de autenticação e gates de MFA/chamadas.
Testam comportamento React e pedidos; **não são testes de autenticação real**.
Os gates reais continuam exercitados pelos testes frontend/SQL já existentes.

## Comandos e evidências locais

```text
git status --short --branch
git branch -a
git rev-parse feat/tercis-29-integration-quality
git switch -c feat/tercis-30-complete-integration
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run test:frontend
npm.cmd run build
npm.cmd audit --omit=dev --audit-level=high
node .tools.local/verify-permissions.mjs --ci
node .tools.local/compare-schema30.mjs
node scripts/audit-contracts.mjs --schema .tools.local/tercis30-schema.json --report .tools.local/tercis30-contracts.json
node scripts/release-manifest.mjs --remote-migrations .tools.local/tercis30-schema.json
node tests/e2e/build-notification-fixture.mjs
python tests/e2e/notification_flow_phase30.py
python .tools.local/run-browser-suites.py autosave_phase29.py system_quality_phase26.py sidebar_navigation_phase27.py
python .tools.local/run-browser-suites.py main_smoke.py workspace_premium_smoke.py unified_forms_smoke.py workspace_consistency_phase23.py page_redesign_phase24.py chat_clients_phase25.py
git diff --check
git diff --stat
git status --short --branch
```

No Windows foram usados o Playwright já instalado em `.tools.local/py-playwright`,
`PYTHONPATH` para essa pasta e `TERCIS_BROWSER` para o Edge. O servidor demo foi
iniciado em `127.0.0.1:5180` com `.tools.local/vite-demo.config.mjs`.
Os scripts `.tools.local` e os snapshots são artefactos locais ignorados pelo
Git; não são dependências de produção. O novo teste de navegador está integrado
no workflow, incluindo os triggers das duas branches TERCIS 30.

Screenshot local: `.tools.local/phase30/notifications-mobile.png`.
Metadados/DDL: `.tools.local/tercis30-{schema,ddl-comparison,contracts}.json`.
Logs de regressão: `.tools.local/e2e/*.log`.

## Estado Git da primeira execução (histórico)

`git diff --stat` (não inclui ficheiros novos ainda não adicionados):

```text
 .github/workflows/tercis-quality.yml  |   9 ++-
 src/App.tsx                           | 103 ++++++++++++++++++++--------------
 src/components/NotificationCenter.tsx |  53 +++++++++--------
 src/product-dialogs.css               |   2 +-
 src/workspace-refresh.css             |   2 +-
 5 files changed, 97 insertions(+), 72 deletions(-)
```

`git status --short --branch`:

```text
## feat/tercis-30-complete-integration
 M .github/workflows/tercis-quality.yml
 M src/App.tsx
 M src/components/NotificationCenter.tsx
 M src/product-dialogs.css
 M src/workspace-refresh.css
?? docs/TERCIS-30-AUDITORIA.md
?? scripts/audit-contracts.mjs
?? src/lib/budgetRead.ts
?? src/lib/notifications.ts
?? src/lib/requestGuard.ts
?? tests/e2e/build-notification-fixture.mjs
?? tests/e2e/fixtures/
?? tests/e2e/notification_flow_phase30.py
?? tests/frontend/notification-flow.test.mjs
?? tests/frontend/request-guard.test.mjs
```

## Pendências e critérios de aceitação

O fluxo notificações → orçamento está implementado e validado localmente.
A Etapa 1 global continua aberta. Os avisos de lint e o README foram tratados
na continuação abaixo. O inventário e os ensaios locais não certificam todos os
percursos com Supabase Auth/PostgREST/Storage reais.

Não foram executados: PostgreSQL 16 nativo (Docker indisponível; usou-se PGlite),
CI remoto (não houve push), ensaios com identidades reais de duas organizações,
MFA real em navegador, chamadas entre dispositivos, antivírus externo, envio
de email ou pagamentos. Os últimos serviços não estão configurados/ativados.
Não foi escrito qualquer dado de teste na instância Supabase existente.

Continuam para etapas próprias: papéis personalizados aplicados no servidor,
pedidos comerciais e partilha revogável de propostas, templates e comparação
de versões, pesquisa integral de mensagens, variantes e indicadores adicionais.

Próximo trabalho: fechar as pendências de integração desta etapa e então executar
a Etapa 2, com revisão individual de políticas/funções/Storage e testes reais de
isolamento num ambiente de teste autorizado, sem modificar produção.

## Continuação — integração geral e revisão por módulo

Esta secção atualiza o estado da primeira entrega. Não houve escrita remota,
commit, push ou alteração da main. O snapshot remoto usado pelo verificador de
contratos é o recolhido na primeira execução; não foi apresentado como uma
nova consulta ao estado remoto.

### Preservação e inspeção

Os dez ficheiros inicialmente não rastreados foram lidos e inventariados,
com cópia e SHA-256 em `.tools.local/phase30-continuation/untracked-before.json`
e `.tools.local/phase30-continuation/before/`. As funções de leitura, guard,
inventário, fixtures e testes foram revistos quanto a consumidores e finalidade.

Os dois preexistentes permaneceram byte a byte iguais:

```text
src/lib/requestGuard.ts
4d0c16019a5790e4fbf4e7c011b622da4df37619e3332a513eba6252d778e07d
tests/frontend/request-guard.test.mjs
750e4ae0150212ec7aed0dc31a50e4a85dc17b16d5fce84ac5a1ceb3503693a2
```

### Revisão funcional e correções

| Módulo | Verificação e alterações concretas |
|---|---|
| Dashboard | RPC de indicadores e fallback local revistos; rejeição de rede passa a ativar o estado de erro, sem promise não tratada; dependências do hook explícitas |
| Empresas/clientes | Formulários, logótipos, contactos, filtros, contagens e consulta de propostas revistos; `countFor` estabilizado para corrigir o hook de ordenação; fallback continua identificado como orçamentos carregados |
| Fornecedores/relações | O produto atual representa fornecedor através da relação comercial, não de uma página independente; leituras de relações recebem guard contra respostas antigas e limpam erro após recuperação; consentimento/RPCs existentes preservados |
| Catálogo | Histórico A → fechar → B com resposta A atrasada reproduzido em teste; leitura ligada ao artigo selecionado, com cleanup, carregamento e erro próprios; resultados de pesquisa são invalidados ao trocar filtros/unmount; indicadores inválidos não derrubam a página; falhas dos indicadores são separadas da pesquisa; guardar rejeita nova submissão enquanto ocupado |
| Orçamentos | Abertura atómica preservada; editor recebe key por documento e deixa de repor campos por um effect com dependência incompleta; alterações durante autosave continuam preservadas; CSV local/completo partilham escape, proteção contra fórmulas e download |
| Chat | A atualização das notas podia substituir um histórico novo por uma leitura antiga durante refresh de perfil; guard aplicado a dados, erros e carregamento. Erros na consulta de pedidos de contacto deixam de ser ignorados |
| Equipa | Diretório e convites revistos; leitura de convites recebe guard, cleanup e feedback de falha; administração e delegação existentes mantidas no servidor |
| Permissões | Página confirmada como consulta da política de base, sem fingir editar papéis personalizados; teste da matriz de navegação para cliente, colaborador, administrador, conta inativa e proprietário |
| Definições | Perfil, fotografia, palavra-passe, MFA, outras sessões, preferências e dispositivos revistos; consumidores passam a usar o contexto partilhado; operações externas não configuradas continuam desativadas |
| Administração | Resposta nula/inválida de `tercis_platform_data_page` provocava acesso a `data.items` e spinner sem recuperação; agora valida o envelope, limpa contagens/seleção e apresenta erro recuperável. Testada recuperação por nova pesquisa |
| Sessão | Uma leitura de perfil antiga podia retirar o loading enquanto a conta seguinte ainda carregava; estado só confirmado pelo pedido atual. Erros de refresh, bootstrap e logout passam a ter feedback; sessão/perfil não são falsamente declarados terminados quando Auth devolve erro |

O contexto/hook foi movido para `src/auth/context.ts`, mantendo o provider em
`AuthContext.tsx`; os consumidores foram atualizados. A maior parte das alterações
de uma linha em páginas/componentes corresponde a esse import. O teste de sessão
compila o **AuthProvider real**, não uma substituição do provider.

### Lint e redundância

Os **16 avisos foram resolvidos**, sem desligar regras, acrescentar `any`,
`@ts-ignore` ou suprimir os avisos. O lint tem agora zero erros e zero avisos.

- Hook/contexto separados do componente para Fast Refresh.
- Exportação CSV retirada da página e unificada em `src/lib/budgetCsv.ts`.
- Exports de helpers/constantes do editor e de componentes sem consumidores
  foram tornados internos; a moeda continua a usar o motor canónico `calc.ts`.
- Dependências do dashboard, contagens do CRM e relações corrigidas.
- Effect redundante de reposição do editor substituído pelo ciclo de vida por ID.

Os componentes legados paralelos `views/BudgetViewer.tsx`, `views/chat.tsx` e
`components/{BudgetList,ComponentSelect,ItemsTable,Modal}.tsx` continuam fora do
grafo de entrada. Não foram eliminados em bloco: o código atual não depende
deles, mas uma limpeza desses contratos merece uma alteração separada. A
duplicação ativa de CSV foi efetivamente removida. `excel.ts`/`storage.ts`
continuam consumidores dos testes, não foram confundidos com código eliminável.

O README foi reconciliado: reconhece `organization_id` separado de `company_id`,
remove a indicação desatualizada de ausência desse modelo e impede interpretar
a documentação como ordem para reaplicar migrações na base existente.

### Evidência adicional

- `npm.cmd run typecheck`: passou.
- `npm.cmd run lint`: passou, **zero avisos**.
- `npm.cmd run test:frontend`: **47/47**. Três novos testes exercitam navegação
  por papéis e o exportador CSV real, incluindo aspas, delimitadores, quebras de
  linha e prefixos de fórmulas.
- Build final passou: JS principal 298,49 kB, gzip 82,27 kB. O aviso existente
  de Browserslist continua; não foi tratado como erro nem omitido.
- `node .tools.local/verify-permissions.mjs --ci`: as 65 migrações e os **54
  testes SQL** passaram novamente em PGlite isolado, incluindo persistência,
  rollback, papéis, isolamento, snapshots e Storage. Não é Supabase Auth real.
- Inventário: **97 ficheiros TS**, 90 frontend + 7 Edge Functions, 75 alcançáveis
  desde a entrada; 93 chamadas literais e 50 RPCs, sem incompatibilidades de nomes
  ou argumentos com o snapshot existente. As limitações do analisador mantêm-se.
- As nove suites antigas de navegador passaram: main, autosave, premium,
  forms, consistency, redesigned pages, chat, system quality e sidebar.
  A primeira tentativa de main/autosave sofreu timeout ao carregar o Vite.
  O diagnóstico subsequente carregou sem erros de consola; as duas suites
  passaram na repetição, sem remover testes ou aumentar os seus timeouts.
- `notification_flow_phase30.py`: passou após adaptar a fixture à separação do
  contexto; preserva os cenários anteriores.
- `session_phase30.py`: passou com o provider real e transporte controlado;
  eventos A → B e logout durante leitura, loading do pedido atual, falha de
  logout e recuperação.
- `module_integration_phase30.py`: passou com catálogo/histórico fora de ordem,
  notas antigas após refresh, reset de contexto em oito módulos e erro/recuperação
  da administração. As falhas iniciais de seletor foram corrigidas nos testes,
  distinguindo ficha/edição e preview/histórico; as asserções foram mantidas.
- As três suites novas estão integradas no workflow. O CI remoto não foi executado.

Comandos adicionais:

```text
node tests/e2e/build-session-fixture.mjs
python tests/e2e/session_phase30.py
python tests/e2e/module_integration_phase30.py
python .tools.local/run-browser-suites.py main_smoke.py autosave_phase29.py workspace_premium_smoke.py unified_forms_smoke.py workspace_consistency_phase23.py page_redesign_phase24.py chat_clients_phase25.py system_quality_phase26.py sidebar_navigation_phase27.py
```

### Critérios ainda abertos e preparação da Etapa 2

**A Etapa 1 não é declarada concluída com base nestas fixtures.** Foi feita a
revisão local dos módulos principais e executada regressão real de React e SQL,
mas falta validar os percursos integrados com Supabase Auth/PostgREST/Storage
reais num ambiente autorizado. O Docker local não está disponível e não foi
criado um projeto pago nem usado o projeto remoto para escrever dados de teste.

Não foram certificados: mudança real de empresa com Auth/MFA em duas contas,
criação/suspensão de contas reais, upload/download pelo Storage real, media
entre dispositivos e o CI remoto. Os testes controlados não substituem esses
ensaios. A limpeza de componentes legados é pendência de manutenção; pedidos
comerciais, papéis personalizados, templates, variantes e novos indicadores
continuam nas etapas funcionais previstas, não foram inventados nesta revisão.

A Etapa 2 fica **preparada, não executada**: reconciliar novamente o estado real
em leitura; mapear RLS e grants por tabela/operação/papel; rever individualmente
as funções definidoras, search_path, triggers e views; verificar sessão, MFA,
suspensão e revogação; rever buckets e objetos; executar matriz de duas
organizações com SELECT/INSERT/UPDATE/DELETE permitidos e negados. Qualquer
correção de esquema deverá ser uma migração local nova, ensaiada isoladamente,
sem aplicar nada ao Supabase remoto ou à main sem autorização.

## Estado Git final

Sem stage, commit ou push. O diff abaixo omite ficheiros novos ainda não rastreados.
Cinco entradas do status (`CreateAccountDialog`, `DeviceCheck`, `ProductDetails`,
`ProfileImage`, `PlatformOperationsPage`) não têm diferenças no diff normalizado;
foi confirmado que o conteúdo normalizado coincide com HEAD e preservados os
finais de linha CRLF. O status bruto é apresentado sem ocultar essas entradas.

```text
 .github/workflows/tercis-quality.yml  |  14 ++++-
 README.md                             |  11 +++-
 src/App.tsx                           | 113 ++++++++++++++++++++--------------
 src/auth/AuthContext.tsx              |  60 ++++++++++--------
 src/auth/LoginView.tsx                |   2 +-
 src/auth/MFAGate.tsx                  |   2 +-
 src/auth/PendingApprovalView.tsx      |   2 +-
 src/components/BudgetAttachments.tsx  |   2 +-
 src/components/BusinessLinksPanel.tsx |  18 +++---
 src/components/CallProvider.tsx       |   2 +-
 src/components/ChatContactsDialog.tsx |   2 +-
 src/components/NotificationCenter.tsx |  55 ++++++++---------
 src/components/QuoteEmailDelivery.tsx |   2 +-
 src/components/Sidebar.tsx            |   2 +-
 src/components/StatusBadge.tsx        |   3 +-
 src/components/WorkspaceTopbar.tsx    |   2 +-
 src/domain/access.ts                  |   2 +-
 src/product-dialogs.css               |   2 +-
 src/views/AccessView.tsx              |   2 +-
 src/views/BudgetDetail.tsx            |   2 +-
 src/views/BudgetEditor.tsx            |  22 +++----
 src/views/BudgetList.tsx              |  40 +-----------
 src/views/BudgetViewer.tsx            |   2 +-
 src/views/CatalogView.tsx             |  45 ++++++++++----
 src/views/ChatView.tsx                |  15 +++--
 src/views/CompaniesView.tsx           |   8 +--
 src/views/Dashboard.tsx               |  11 ++--
 src/views/PlatformAdminView.tsx       |   2 +-
 src/views/PlatformDataPage.tsx        |  16 ++++-
 src/views/ReportsView.tsx             |   2 +-
 src/views/SettingsView.tsx            |   2 +-
 src/views/TeamView.tsx                |  20 +++---
 src/views/chat.tsx                    |   2 +-
 src/views/chat/DirectChatView.tsx     |   5 +-
 src/workspace-refresh.css             |   2 +-
 35 files changed, 274 insertions(+), 220 deletions(-)
```

```text
## feat/tercis-30-complete-integration
 M .github/workflows/tercis-quality.yml
 M README.md
 M src/App.tsx
 M src/auth/AuthContext.tsx
 M src/auth/LoginView.tsx
 M src/auth/MFAGate.tsx
 M src/auth/PendingApprovalView.tsx
 M src/components/BudgetAttachments.tsx
 M src/components/BusinessLinksPanel.tsx
 M src/components/CallProvider.tsx
 M src/components/ChatContactsDialog.tsx
 M src/components/CreateAccountDialog.tsx
 M src/components/DeviceCheck.tsx
 M src/components/NotificationCenter.tsx
 M src/components/ProductDetails.tsx
 M src/components/ProfileImage.tsx
 M src/components/QuoteEmailDelivery.tsx
 M src/components/Sidebar.tsx
 M src/components/StatusBadge.tsx
 M src/components/WorkspaceTopbar.tsx
 M src/domain/access.ts
 M src/product-dialogs.css
 M src/views/AccessView.tsx
 M src/views/BudgetDetail.tsx
 M src/views/BudgetEditor.tsx
 M src/views/BudgetList.tsx
 M src/views/BudgetViewer.tsx
 M src/views/CatalogView.tsx
 M src/views/ChatView.tsx
 M src/views/CompaniesView.tsx
 M src/views/Dashboard.tsx
 M src/views/PlatformAdminView.tsx
 M src/views/PlatformDataPage.tsx
 M src/views/PlatformOperationsPage.tsx
 M src/views/ReportsView.tsx
 M src/views/SettingsView.tsx
 M src/views/TeamView.tsx
 M src/views/chat.tsx
 M src/views/chat/DirectChatView.tsx
 M src/workspace-refresh.css
?? docs/TERCIS-30-AUDITORIA.md
?? scripts/audit-contracts.mjs
?? src/auth/context.ts
?? src/lib/budgetCsv.ts
?? src/lib/budgetRead.ts
?? src/lib/notifications.ts
?? src/lib/requestGuard.ts
?? tests/e2e/build-notification-fixture.mjs
?? tests/e2e/build-session-fixture.mjs
?? tests/e2e/fixtures/
?? tests/e2e/module_integration_phase30.py
?? tests/e2e/notification_flow_phase30.py
?? tests/e2e/session_phase30.py
?? tests/frontend/navigation-csv.test.mjs
?? tests/frontend/notification-flow.test.mjs
?? tests/frontend/request-guard.test.mjs
```
# Entrega de 20-11-2026 — editor visual, fichas comerciais e expansão ABB

## Alterações reais desta execução

- `src/components/QuotePreview.tsx`, `src/views/BudgetEditor.tsx`, `src/quote-composer.css` e `src/main.tsx`: editor com formulário à esquerda e documento comercial à direita em ecrãs largos; apresentação vertical no telemóvel, totais do motor comercial existente e atualização imediata das linhas. Não mostra custos de compra, margens nem observações internas na pré-visualização. O PDF existente mantém o seu fluxo próprio; esta alteração não substitui o exportador PDF.
- Corrigida a seleção de componentes: antes consultava só a página zero e restringia implicitamente pelo setor do orçamento. Agora consulta o catálogo autorizado da organização, tem páginas de 50 e filtro de setor opcional. Mudanças de utilizador/organização invalidam a seleção. Artigos com custo pendente continuam bloqueados. Esta correção é da ligação ao catálogo da organização emitente; não concede acesso ao catálogo privado de uma empresa cliente/fornecedora.
- `src/views/CompaniesView.tsx`: ficha ampliada com identidade, estado, NIF, número de propostas e completude de sete campos, mantendo contactos, morada, website, notas e histórico persistidos. A apresentação dos modais partilhados recebe tratamento branco/azul. Não foram inventados campos sem suporte no esquema.
- `src/components/ManufacturerLibrary.tsx` e `src/views/CatalogView.tsx`: biblioteca pesquisável por referência/fabricante, páginas de 20, fonte oficial e botão funcional para registar cada artigo na organização atual. A escrita exige administrador ativo na interface e continua sujeita às políticas existentes do servidor. O registo usa `price_pending=true` e não presume um custo confirmado. Não faz importação automática nem altera preços de artigos existentes. A biblioteca é carregada apenas quando aberta (chunk de aproximadamente 24,8 KB gzip).
- `scripts/expand-abb-catalog.py`, `data/abb-expanded-components.json` e `data/abb-expansion-provenance.json`: 830 referências adicionais extraídas de pares modelo/código publicados no catálogo ABB; total da biblioteca **894**, contra 64 anteriormente (13,97 vezes). Seis pares inconsistentes foram excluídos; nenhuma combinação foi gerada por produto cartesiano. Cada referência inclui página de origem. Não representa confirmação de disponibilidade comercial atual.
- `scripts/prepare-abb-photos.py`, `src/lib/manufacturerPhotos.ts`, `src/components/ProductDetails.tsx`, quatro PNG em `public/catalog/`, `data/catalog-images.json` e `data/reference-details.json`: fotografias originais oficiais para famílias S201/S202/S203/S204, separadas por polos, com máscara de transparência original e legenda de família. A resolução é a disponibilizada no PDF; não foi simulada uma fotografia exata de cada calibre. Fotografias personalizadas são preservadas. Não foram geradas fotografias artificiais.

## Evidências e testes

- `npm.cmd run typecheck`, `npm.cmd run lint`: passaram, sem avisos ESLint.
- `npm.cmd run test:frontend`: **63/63**, incluindo `manufacturer-expansion.test.mjs` com unicidade de códigos/referências, expansão superior a dez vezes, proveniência, ausência de custos inventados e seleção de fotografias por polos.
- `npm.cmd run build`: passou. Permanece o aviso preexistente de Browserslist desatualizado.
- `node .tools.local/verify-permissions.mjs --ci`: 65 migrações locais aplicadas em PGlite isolado e **54 testes SQL passaram**. Não foi alterado o esquema SQL nesta entrega.
- `quote_catalog_design_phase30.py`: passou no Edge, com React real e transporte Supabase controlado. Verifica componente da segunda página, cálculo/preview, ausência de custo interno no documento, bloqueio de custo pendente, mobile sem overflow global, imagem ABB carregada por HTTP, registo com organização correta e ficha de cliente completa.
- `recovery_pagination_phase30.py`, `module_integration_phase30.py` e `notification_flow_phase30.py`: passaram. Os seletores de notificações foram limitados à tabela editável, porque a pré-visualização repete legitimamente a linha; as verificações de ausência de duplicação foram preservadas.
- Screenshots locais revistos: `.tools.local/quote-composer-desktop.png`, `quote-composer-mobile.png`, `manufacturer-library.png`, `company-record-desktop.png`. A suite nova foi adicionada ao workflow de qualidade.
- Comandos de extração: `python scripts/expand-abb-catalog.py .catalog-research.local/abb-mcb.pdf` e `python scripts/prepare-abb-photos.py .catalog-research.local/abb-2024.pdf` (PyMuPDF local). Fonte adicional de imagens: https://library.e.abb.com/public/ac7ba9f0b2fe4959848cfa4f6e8a7e2e/A_ELSB_Catalogue_2024_1st_Edition%202%20_MCB.pdf . A origem das referências encontra-se nos JSON com páginas.

## Limites e próximo passo

As **894 referências estão na biblioteca da aplicação, não automaticamente registadas na base de dados remota de cada empresa**. O registo selecionado foi exercitado com transporte controlado; falta certificá-lo com utilizadores reais, RLS e dados do Supabase existente. O catálogo de um cliente externo não deve ser confundido com o catálogo autorizado da organização emitente. Famílias ABB M/P e outros componentes sem fotografia correspondente mantêm a indicação de imagem indisponível, em vez de reutilizar uma variante incorreta.

Não houve commit, push, alteração da main, migração ou escrita no Supabase remoto. Alterações locais anteriores e os dois ficheiros preexistentes foram preservados. A Etapa 1 global mantém-se aberta; recomenda-se validar o fluxo registar referência → confirmar custo → adicionar à proposta → guardar/exportar com uma sessão Supabase real antes da Etapa 2.

# Entrega de 20-11-2026 — recuperação, confirmações e pesquisa

Implementação local na branch `feat/tercis-30-complete-integration`, preservando as alterações anteriores. Sem commit, push, migrações ou alterações no Supabase remoto.

## Problemas corrigidos e comportamento efetivo

- Os rascunhos dependiam da sessão do editor. Agora cada alteração de um orçamento em rascunho gera uma cópia local por utilizador, organização, ambiente e separador. O botão **Recuperar rascunhos** permite recuperar após recarregar a página. A cópia guarda apenas campos editáveis, sem tokens nem objetos associados de clientes/perfis. Falhas de armazenamento são visíveis.
- Uma confirmação de gravação não pode apagar alterações posteriores nem cópias de outro separador. As alterações feitas enquanto uma gravação está pendente recebem a versão efetivamente confirmada. A recuperação consulta primeiro o servidor; um conflito exige criar outro rascunho ou abrir a versão atual. O autosave fica suspenso na recuperação até guardar manualmente.
- Guardar, mudar estado e arquivar exigem respostas com ID, versão e resultado esperados. Respostas vazias, divergentes ou malformadas deixam de produzir sucesso presumido. A leitura de orçamentos e a configuração de serviços também validam os contratos antes de renderizar.
- O diretório deixou de depender dos primeiros 1000 clientes: enumeração por cursor até página vazia, pesquisa e páginas de 25 com contagem, histórico do cliente em páginas de 10. A lista de orçamentos usa contagem exata do RPC para determinar se existem mais resultados, mesmo quando o limite da API elimina a linha sentinela.
- As notas comerciais deixam de depender dos primeiros orçamentos carregados ou das primeiras 200 mensagens. A pesquisa considera mensagens históricas. As conversas diretas têm pesquisa no histórico no servidor, paginação e pré-visualização por contacto autorizado, com concorrência limitada.

## Ficheiros desta entrega

Criados: `src/components/DraftRecovery.tsx`; `src/lib/draftRecovery.ts`, `commercialReceipts.ts`, `directorySearch.ts`, `messageSearch.ts`; `tests/frontend/recovery-receipts.test.mjs`, `pagination-search.test.mjs`; `tests/e2e/recovery_pagination_phase30.py`.

Alterados: `src/App.tsx`, `src/lib/budgetRead.ts`, `src/views/CompaniesView.tsx`, `BudgetList.tsx`, `ChatView.tsx`, `chat/DirectChatView.tsx`, `PlatformOperationsPage.tsx`; testes/fixtures de notificações, seletores de `chat_clients_phase25.py` e workflow `tercis-quality.yml`. O inventário Git abaixo inclui também trabalho anterior preservado.

## Verificação e limites

- `npm.cmd run typecheck`: passou.
- `npm.cmd run lint`: passou, zero avisos.
- `npm.cmd run test:frontend`: 61 testes passaram.
- `npm.cmd run build`: passou; permanece o aviso da base Browserslist desatualizada.
- `node .tools.local/verify-permissions.mjs --ci`: 65 migrações e 54 testes SQL passaram em PostgreSQL PGlite isolado. Não equivale a validar Auth, Storage, Realtime ou políticas no Supabase remoto.
- Nove suites anteriores de navegador passaram nesta execução. Uma execução de consistência do workspace teve timeout e passou na repetição; os seletores ambíguos da suite de clientes foram corrigidos sem retirar as verificações.
- A nova suite exercita React e armazenamento reais com transporte Supabase controlado: reload, dois separadores, quota, edições durante gravação, conflito de versões, resposta inválida, mudança de papel/empresa, 1305 clientes, histórico e mensagens antigas. Os resultados finais das quatro suites de integração constam do fecho abaixo.
- `git diff --check`: passou. Os hashes dos dois ficheiros preexistentes `requestGuard.ts` e `request-guard.test.mjs` mantêm-se inalterados.

As cópias locais não são encriptadas; permanecem até gravação confirmada ou eliminação explícita. A recuperação exige revalidar acesso e versão no servidor. A proteção implementada cobre o editor de orçamentos em estado rascunho, não todos os formulários da aplicação.

A pesquisa de notas dos colaboradores percorre páginas autorizadas e agrega cabeçalhos no cliente; os feeds seguros dos clientes continuam a usar os RPC JSON existentes. A ordenação de empresas por número de orçamentos combina a contagem autorizada com IDs paginados. Estes caminhos eliminam truncamentos conhecidos, mas uma pesquisa totalmente paginada no SQL continua recomendada para grandes volumes. Não foram introduzidos novos RPC nem aplicadas migrações remotas.

Esta entrega não certifica toda a Etapa 1 nem a produção. Permanecem a validação com autenticação real de vários utilizadores/organizações, testes de concorrência na infraestrutura Supabase real e a Etapa 2 de segurança. Pagamentos e email continuam dependentes de configuração real.


## Fecho da verificação desta entrega

As quatro suites finais passaram: recovery_pagination_phase30.py, notification_flow_phase30.py, module_integration_phase30.py e session_phase30.py. Com as nove suites anteriores, passaram 13 suites de navegador locais. Não certificam o Supabase remoto.

Comandos adicionais: node tests/e2e/build-notification-fixture.mjs; node tests/e2e/build-session-fixture.mjs; python tests/e2e/<suite>; git branch --show-current; git status --short; git diff --stat; git diff --check; Get-FileHash.

O diff --stat inclui alterações anteriores e apenas ficheiros rastreados; os novos aparecem no status.

```text
 .github/workflows/tercis-quality.yml  |  16 ++-
 README.md                             |  11 +-
 src/App.tsx                           | 216 +++++++++++++++++++++-------------
 src/auth/AuthContext.tsx              |  60 ++++++----
 src/auth/LoginView.tsx                |   2 +-
 src/auth/MFAGate.tsx                  |   2 +-
 src/auth/PendingApprovalView.tsx      |   2 +-
 src/components/BudgetAttachments.tsx  |   2 +-
 src/components/BusinessLinksPanel.tsx |  18 +--
 src/components/CallProvider.tsx       |   2 +-
 src/components/ChatContactsDialog.tsx |   2 +-
 src/components/NotificationCenter.tsx |  55 +++++----
 src/components/QuoteEmailDelivery.tsx |   2 +-
 src/components/Sidebar.tsx            |   2 +-
 src/components/StatusBadge.tsx        |   3 +-
 src/components/WorkspaceTopbar.tsx    |   2 +-
 src/domain/access.ts                  |   2 +-
 src/product-dialogs.css               |   2 +-
 src/views/AccessView.tsx              |   2 +-
 src/views/BudgetDetail.tsx            |   2 +-
 src/views/BudgetEditor.tsx            |  22 ++--
 src/views/BudgetList.tsx              |  46 +-------
 src/views/BudgetViewer.tsx            |   2 +-
 src/views/CatalogView.tsx             |  45 +++++--
 src/views/ChatView.tsx                |  65 ++++++----
 src/views/CompaniesView.tsx           |  78 +++++++++---
 src/views/Dashboard.tsx               |  11 +-
 src/views/PlatformAdminView.tsx       |   2 +-
 src/views/PlatformDataPage.tsx        |  16 ++-
 src/views/PlatformOperationsPage.tsx  |   7 +-
 src/views/ReportsView.tsx             |   2 +-
 src/views/SettingsView.tsx            |   2 +-
 src/views/TeamView.tsx                |  20 ++--
 src/views/chat.tsx                    |   2 +-
 src/views/chat/DirectChatView.tsx     |  41 ++++---
 src/workspace-refresh.css             |   2 +-
 tests/e2e/chat_clients_phase25.py     |  10 +-
 37 files changed, 467 insertions(+), 311 deletions(-)
 M .github/workflows/tercis-quality.yml
 M README.md
 M src/App.tsx
 M src/auth/AuthContext.tsx
 M src/auth/LoginView.tsx
 M src/auth/MFAGate.tsx
 M src/auth/PendingApprovalView.tsx
 M src/components/BudgetAttachments.tsx
 M src/components/BusinessLinksPanel.tsx
 M src/components/CallProvider.tsx
 M src/components/ChatContactsDialog.tsx
 M src/components/CreateAccountDialog.tsx
 M src/components/DeviceCheck.tsx
 M src/components/NotificationCenter.tsx
 M src/components/ProductDetails.tsx
 M src/components/ProfileImage.tsx
 M src/components/QuoteEmailDelivery.tsx
 M src/components/Sidebar.tsx
 M src/components/StatusBadge.tsx
 M src/components/WorkspaceTopbar.tsx
 M src/domain/access.ts
 M src/product-dialogs.css
 M src/views/AccessView.tsx
 M src/views/BudgetDetail.tsx
 M src/views/BudgetEditor.tsx
 M src/views/BudgetList.tsx
 M src/views/BudgetViewer.tsx
 M src/views/CatalogView.tsx
 M src/views/ChatView.tsx
 M src/views/CompaniesView.tsx
 M src/views/Dashboard.tsx
 M src/views/PlatformAdminView.tsx
 M src/views/PlatformDataPage.tsx
 M src/views/PlatformOperationsPage.tsx
 M src/views/ReportsView.tsx
 M src/views/SettingsView.tsx
 M src/views/TeamView.tsx
 M src/views/chat.tsx
 M src/views/chat/DirectChatView.tsx
 M src/workspace-refresh.css
 M tests/e2e/chat_clients_phase25.py
?? docs/TERCIS-30-AUDITORIA.md
?? scripts/audit-contracts.mjs
?? src/auth/context.ts
?? src/components/DraftRecovery.tsx
?? src/lib/budgetCsv.ts
?? src/lib/budgetRead.ts
?? src/lib/commercialReceipts.ts
?? src/lib/directorySearch.ts
?? src/lib/draftRecovery.ts
?? src/lib/messageSearch.ts
?? src/lib/notifications.ts
?? src/lib/requestGuard.ts
?? tests/e2e/build-notification-fixture.mjs
?? tests/e2e/build-session-fixture.mjs
?? tests/e2e/fixtures/
?? tests/e2e/module_integration_phase30.py
?? tests/e2e/notification_flow_phase30.py
?? tests/e2e/recovery_pagination_phase30.py
?? tests/e2e/session_phase30.py
?? tests/frontend/navigation-csv.test.mjs
?? tests/frontend/notification-flow.test.mjs
?? tests/frontend/pagination-search.test.mjs
?? tests/frontend/recovery-receipts.test.mjs
?? tests/frontend/request-guard.test.mjs
```

## Estado Git após editor visual e expansão ABB

Branch: feat/tercis-30-complete-integration. Inclui alterações de execuções anteriores. O diff --stat não conta ficheiros novos não rastreados.

```text
 .github/workflows/tercis-quality.yml  |  18 +-
 README.md                             |  11 +-
 data/catalog-images.json              | 307 ++++++++++++++++++++++++++++++++++
 data/reference-details.json           |  48 +++---
 src/App.tsx                           | 216 +++++++++++++++---------
 src/auth/AuthContext.tsx              |  60 ++++---
 src/auth/LoginView.tsx                |   2 +-
 src/auth/MFAGate.tsx                  |   2 +-
 src/auth/PendingApprovalView.tsx      |   2 +-
 src/components/BudgetAttachments.tsx  |   2 +-
 src/components/BusinessLinksPanel.tsx |  18 +-
 src/components/CallProvider.tsx       |   2 +-
 src/components/ChatContactsDialog.tsx |   2 +-
 src/components/NotificationCenter.tsx |  55 +++---
 src/components/ProductDetails.tsx     |   6 +-
 src/components/QuoteEmailDelivery.tsx |   2 +-
 src/components/Sidebar.tsx            |   2 +-
 src/components/StatusBadge.tsx        |   3 +-
 src/components/WorkspaceTopbar.tsx    |   2 +-
 src/domain/access.ts                  |   2 +-
 src/main.tsx                          |   1 +
 src/product-dialogs.css               |   2 +-
 src/views/AccessView.tsx              |   2 +-
 src/views/BudgetDetail.tsx            |   2 +-
 src/views/BudgetEditor.tsx            |  57 ++++---
 src/views/BudgetList.tsx              |  46 +----
 src/views/BudgetViewer.tsx            |   2 +-
 src/views/CatalogView.tsx             |  51 ++++--
 src/views/ChatView.tsx                |  65 ++++---
 src/views/CompaniesView.tsx           |  82 +++++++--
 src/views/Dashboard.tsx               |  11 +-
 src/views/PlatformAdminView.tsx       |   2 +-
 src/views/PlatformDataPage.tsx        |  16 +-
 src/views/PlatformOperationsPage.tsx  |   7 +-
 src/views/ReportsView.tsx             |   2 +-
 src/views/SettingsView.tsx            |   2 +-
 src/views/TeamView.tsx                |  20 ++-
 src/views/chat.tsx                    |   2 +-
 src/views/chat/DirectChatView.tsx     |  41 +++--
 src/workspace-refresh.css             |   2 +-
 tests/e2e/chat_clients_phase25.py     |  10 +-
 41 files changed, 837 insertions(+), 350 deletions(-)
 M .github/workflows/tercis-quality.yml
 M README.md
 M data/catalog-images.json
 M data/reference-details.json
 M src/App.tsx
 M src/auth/AuthContext.tsx
 M src/auth/LoginView.tsx
 M src/auth/MFAGate.tsx
 M src/auth/PendingApprovalView.tsx
 M src/components/BudgetAttachments.tsx
 M src/components/BusinessLinksPanel.tsx
 M src/components/CallProvider.tsx
 M src/components/ChatContactsDialog.tsx
 M src/components/CreateAccountDialog.tsx
 M src/components/DeviceCheck.tsx
 M src/components/NotificationCenter.tsx
 M src/components/ProductDetails.tsx
 M src/components/ProfileImage.tsx
 M src/components/QuoteEmailDelivery.tsx
 M src/components/Sidebar.tsx
 M src/components/StatusBadge.tsx
 M src/components/WorkspaceTopbar.tsx
 M src/domain/access.ts
 M src/main.tsx
 M src/product-dialogs.css
 M src/views/AccessView.tsx
 M src/views/BudgetDetail.tsx
 M src/views/BudgetEditor.tsx
 M src/views/BudgetList.tsx
 M src/views/BudgetViewer.tsx
 M src/views/CatalogView.tsx
 M src/views/ChatView.tsx
 M src/views/CompaniesView.tsx
 M src/views/Dashboard.tsx
 M src/views/PlatformAdminView.tsx
 M src/views/PlatformDataPage.tsx
 M src/views/PlatformOperationsPage.tsx
 M src/views/ReportsView.tsx
 M src/views/SettingsView.tsx
 M src/views/TeamView.tsx
 M src/views/chat.tsx
 M src/views/chat/DirectChatView.tsx
 M src/workspace-refresh.css
 M tests/e2e/chat_clients_phase25.py
?? data/abb-expanded-components.json
?? data/abb-expansion-provenance.json
?? docs/TERCIS-30-AUDITORIA.md
?? public/catalog/abb-s201-official.png
?? public/catalog/abb-s202-official.png
?? public/catalog/abb-s203-official.png
?? public/catalog/abb-s204-official.png
?? scripts/audit-contracts.mjs
?? scripts/expand-abb-catalog.py
?? scripts/prepare-abb-photos.py
?? src/auth/context.ts
?? src/components/DraftRecovery.tsx
?? src/components/ManufacturerLibrary.tsx
?? src/components/QuotePreview.tsx
?? src/lib/budgetCsv.ts
?? src/lib/budgetRead.ts
?? src/lib/commercialReceipts.ts
?? src/lib/directorySearch.ts
?? src/lib/draftRecovery.ts
?? src/lib/manufacturerPhotos.ts
?? src/lib/messageSearch.ts
?? src/lib/notifications.ts
?? src/lib/requestGuard.ts
?? src/quote-composer.css
?? tests/e2e/build-notification-fixture.mjs
?? tests/e2e/build-session-fixture.mjs
?? tests/e2e/fixtures/
?? tests/e2e/module_integration_phase30.py
?? tests/e2e/notification_flow_phase30.py
?? tests/e2e/quote_catalog_design_phase30.py
?? tests/e2e/recovery_pagination_phase30.py
?? tests/e2e/session_phase30.py
?? tests/frontend/manufacturer-expansion.test.mjs
?? tests/frontend/navigation-csv.test.mjs
?? tests/frontend/notification-flow.test.mjs
?? tests/frontend/pagination-search.test.mjs
?? tests/frontend/recovery-receipts.test.mjs
?? tests/frontend/request-guard.test.mjs
```

## Estado Git final desta revisão

Branch: feat/tercis-30-complete-integration. O resumo inclui alterações anteriores e exclui os ficheiros novos não rastreados do cálculo de linhas.

```text
 .github/workflows/tercis-quality.yml               |  24 +-
 README.md                                          |  11 +-
 data/catalog-images.json                           | 307 +++++++++++++++++++++
 data/reference-details.json                        |  48 ++--
 src/App.tsx                                        | 227 +++++++++------
 src/auth/AuthContext.tsx                           |  60 ++--
 src/auth/LoginView.tsx                             |   2 +-
 src/auth/MFAGate.tsx                               |   2 +-
 src/auth/PendingApprovalView.tsx                   |   2 +-
 src/components/BudgetAttachments.tsx               |   2 +-
 src/components/BusinessLinksPanel.tsx              |  18 +-
 src/components/CallProvider.tsx                    |   2 +-
 src/components/ChatContactsDialog.tsx              |   2 +-
 src/components/NotificationCenter.tsx              |  55 ++--
 src/components/ProductDetails.tsx                  |   6 +-
 src/components/QuoteEmailDelivery.tsx              |   2 +-
 src/components/Sidebar.tsx                         |   2 +-
 src/components/StatusBadge.tsx                     |   3 +-
 src/components/WorkspaceTopbar.tsx                 |   2 +-
 src/domain/access.ts                               |   2 +-
 src/main.tsx                                       |   1 +
 src/product-dialogs.css                            |   2 +-
 src/views/AccessView.tsx                           |   2 +-
 src/views/BudgetDetail.tsx                         |   2 +-
 src/views/BudgetEditor.tsx                         |  57 ++--
 src/views/BudgetList.tsx                           |  46 +--
 src/views/BudgetViewer.tsx                         |   2 +-
 src/views/CatalogView.tsx                          |  51 +++-
 src/views/ChatView.tsx                             |  95 +++----
 src/views/CompaniesView.tsx                        |  83 ++++--
 src/views/Dashboard.tsx                            |  11 +-
 src/views/PlatformAdminView.tsx                    |   2 +-
 src/views/PlatformDataPage.tsx                     |  16 +-
 src/views/PlatformOperationsPage.tsx               |   7 +-
 src/views/ReportsView.tsx                          |   2 +-
 src/views/SettingsView.tsx                         |   2 +-
 src/views/TeamView.tsx                             |  20 +-
 src/views/chat.tsx                                 |   2 +-
 src/views/chat/DirectChatView.tsx                  |  41 +--
 src/workspace-refresh.css                          |   2 +-
 supabase/functions/attachment-scan-worker/index.ts |   2 +-
 supabase/functions/create-team-account/index.ts    |   9 +-
 supabase/functions/operations-health/index.ts      |   2 +-
 supabase/functions/platform-readiness/index.ts     |   9 +-
 supabase/functions/quote-email-webhook/index.ts    |   2 +-
 supabase/functions/quote-email-worker/index.ts     |   2 +-
 tests/e2e/chat_clients_phase25.py                  |  10 +-
 tests/frontend/integrations.test.mjs               |   6 +-
 tests/frontend/managed-accounts.test.mjs           |  13 +-
 49 files changed, 884 insertions(+), 396 deletions(-)
 M .github/workflows/tercis-quality.yml
 M README.md
 M data/catalog-images.json
 M data/reference-details.json
 M src/App.tsx
 M src/auth/AuthContext.tsx
 M src/auth/LoginView.tsx
 M src/auth/MFAGate.tsx
 M src/auth/PendingApprovalView.tsx
 M src/components/BudgetAttachments.tsx
 M src/components/BusinessLinksPanel.tsx
 M src/components/CallProvider.tsx
 M src/components/ChatContactsDialog.tsx
 M src/components/CreateAccountDialog.tsx
 M src/components/DeviceCheck.tsx
 M src/components/NotificationCenter.tsx
 M src/components/ProductDetails.tsx
 M src/components/ProfileImage.tsx
 M src/components/QuoteEmailDelivery.tsx
 M src/components/Sidebar.tsx
 M src/components/StatusBadge.tsx
 M src/components/WorkspaceTopbar.tsx
 M src/domain/access.ts
 M src/main.tsx
 M src/product-dialogs.css
 M src/views/AccessView.tsx
 M src/views/BudgetDetail.tsx
 M src/views/BudgetEditor.tsx
 M src/views/BudgetList.tsx
 M src/views/BudgetViewer.tsx
 M src/views/CatalogView.tsx
 M src/views/ChatView.tsx
 M src/views/CompaniesView.tsx
 M src/views/Dashboard.tsx
 M src/views/PlatformAdminView.tsx
 M src/views/PlatformDataPage.tsx
 M src/views/PlatformOperationsPage.tsx
 M src/views/ReportsView.tsx
 M src/views/SettingsView.tsx
 M src/views/TeamView.tsx
 M src/views/chat.tsx
 M src/views/chat/DirectChatView.tsx
 M src/workspace-refresh.css
 M supabase/functions/attachment-scan-worker/index.ts
 M supabase/functions/create-team-account/index.ts
 M supabase/functions/operations-health/index.ts
 M supabase/functions/platform-readiness/index.ts
 M supabase/functions/quote-email-webhook/index.ts
 M supabase/functions/quote-email-worker/index.ts
 M tests/e2e/chat_clients_phase25.py
 M tests/frontend/integrations.test.mjs
 M tests/frontend/managed-accounts.test.mjs
?? data/abb-expanded-components.json
?? data/abb-expansion-provenance.json
?? docs/TERCIS-30-AUDITORIA.md
?? public/catalog/abb-s201-official.png
?? public/catalog/abb-s202-official.png
?? public/catalog/abb-s203-official.png
?? public/catalog/abb-s204-official.png
?? scripts/audit-contracts.mjs
?? scripts/expand-abb-catalog.py
?? scripts/prepare-abb-photos.py
?? src/auth/context.ts
?? src/components/DraftRecovery.tsx
?? src/components/ManufacturerLibrary.tsx
?? src/components/QuotePreview.tsx
?? src/lib/budgetCsv.ts
?? src/lib/budgetRead.ts
?? src/lib/commercialReceipts.ts
?? src/lib/directorySearch.ts
?? src/lib/draftRecovery.ts
?? src/lib/manufacturerCatalog.ts
?? src/lib/manufacturerPhotos.ts
?? src/lib/messageSearch.ts
?? src/lib/notifications.ts
?? src/lib/requestGuard.ts
?? src/quote-composer.css
?? supabase/audits/
?? supabase/functions/_shared/bearer-auth.ts
?? supabase/migrations/20261120194218_optimize_rls_statement_identity.sql
?? tests/e2e/build-notification-fixture.mjs
?? tests/e2e/build-session-fixture.mjs
?? tests/e2e/fixtures/
?? tests/e2e/messages_batch_phase30.py
?? tests/e2e/module_integration_phase30.py
?? tests/e2e/notification_flow_phase30.py
?? tests/e2e/quote_catalog_design_phase30.py
?? tests/e2e/recovery_pagination_phase30.py
?? tests/e2e/session_phase30.py
?? tests/frontend/manufacturer-batch.test.mjs
?? tests/frontend/manufacturer-expansion.test.mjs
?? tests/frontend/navigation-csv.test.mjs
?? tests/frontend/notification-flow.test.mjs
?? tests/frontend/pagination-search.test.mjs
?? tests/frontend/recovery-receipts.test.mjs
?? tests/frontend/request-guard.test.mjs
?? tests/sql/manufacturer_batch_regression.sql
?? tests/sql/rls_cached_identity_regression.sql
```

## Resultado final após nova tentativa autorizada

Typecheck, lint, build e as três suites finais de modal/catálogo passaram. Não foram repetidas escritas remotas no retry: os 500 componentes já estavam registados e verificados. O limite de utilização anterior deixou de bloquear esta execução.

Branch: feat/tercis-30-complete-integration. Diff inclui alterações anteriores; ficheiros não rastreados aparecem no status e não no cálculo de linhas.

```text
 .github/workflows/tercis-quality.yml               |  31 ++-
 README.md                                          |  11 +-
 data/catalog-images.json                           | 307 +++++++++++++++++++++
 data/reference-details.json                        |  48 ++--
 src/App.tsx                                        | 227 +++++++++------
 src/auth/AuthContext.tsx                           |  60 ++--
 src/auth/LoginView.tsx                             |   2 +-
 src/auth/MFAGate.tsx                               |   2 +-
 src/auth/PendingApprovalView.tsx                   |   2 +-
 src/components/BudgetAttachments.tsx               |   8 +-
 src/components/BusinessLinksPanel.tsx              |  18 +-
 src/components/CallProvider.tsx                    |   2 +-
 src/components/ChatContactsDialog.tsx              |   2 +-
 src/components/NotificationCenter.tsx              |  55 ++--
 src/components/ProductDetails.tsx                  |   6 +-
 src/components/QuoteEmailDelivery.tsx              |   2 +-
 src/components/Sidebar.tsx                         |   2 +-
 src/components/StatusBadge.tsx                     |   3 +-
 src/components/WorkspaceDialog.tsx                 |   4 +-
 src/components/WorkspaceTopbar.tsx                 |   2 +-
 src/domain/access.ts                               |   2 +-
 src/main.tsx                                       |   1 +
 src/product-dialogs.css                            |   2 +-
 src/views/AccessView.tsx                           |   2 +-
 src/views/BudgetDetail.tsx                         |  23 +-
 src/views/BudgetEditor.tsx                         |  57 ++--
 src/views/BudgetList.tsx                           |  61 ++--
 src/views/BudgetViewer.tsx                         |   2 +-
 src/views/CatalogView.tsx                          |  52 +++-
 src/views/ChatView.tsx                             | 103 ++++---
 src/views/CompaniesView.tsx                        |  94 +++++--
 src/views/Dashboard.tsx                            |  11 +-
 src/views/PlatformAdminView.tsx                    |   2 +-
 src/views/PlatformDataPage.tsx                     |  16 +-
 src/views/PlatformOperationsPage.tsx               |   7 +-
 src/views/ReportsView.tsx                          |   2 +-
 src/views/SettingsView.tsx                         |   2 +-
 src/views/TeamView.tsx                             |  20 +-
 src/views/chat.tsx                                 |   2 +-
 src/views/chat/DirectChatView.tsx                  |  41 +--
 src/workspace-refresh.css                          |   2 +-
 supabase/functions/attachment-scan-worker/index.ts |   2 +-
 supabase/functions/create-team-account/index.ts    |   9 +-
 supabase/functions/operations-health/index.ts      |   2 +-
 supabase/functions/platform-readiness/index.ts     |   9 +-
 supabase/functions/quote-email-webhook/index.ts    |   2 +-
 supabase/functions/quote-email-worker/index.ts     |   2 +-
 tests/e2e/chat_clients_phase25.py                  |  10 +-
 tests/e2e/page_redesign_phase24.py                 |   2 +-
 tests/frontend/integrations.test.mjs               |   6 +-
 tests/frontend/managed-accounts.test.mjs           |  13 +-
 51 files changed, 931 insertions(+), 424 deletions(-)
 M .github/workflows/tercis-quality.yml
 M README.md
 M data/catalog-images.json
 M data/reference-details.json
 M src/App.tsx
 M src/auth/AuthContext.tsx
 M src/auth/LoginView.tsx
 M src/auth/MFAGate.tsx
 M src/auth/PendingApprovalView.tsx
 M src/components/BudgetAttachments.tsx
 M src/components/BusinessLinksPanel.tsx
 M src/components/CallProvider.tsx
 M src/components/ChatContactsDialog.tsx
 M src/components/CreateAccountDialog.tsx
 M src/components/DeviceCheck.tsx
 M src/components/NotificationCenter.tsx
 M src/components/ProductDetails.tsx
 M src/components/ProfileImage.tsx
 M src/components/QuoteEmailDelivery.tsx
 M src/components/Sidebar.tsx
 M src/components/StatusBadge.tsx
 M src/components/WorkspaceDialog.tsx
 M src/components/WorkspaceTopbar.tsx
 M src/domain/access.ts
 M src/main.tsx
 M src/product-dialogs.css
 M src/views/AccessView.tsx
 M src/views/BudgetDetail.tsx
 M src/views/BudgetEditor.tsx
 M src/views/BudgetList.tsx
 M src/views/BudgetViewer.tsx
 M src/views/CatalogView.tsx
 M src/views/ChatView.tsx
 M src/views/CompaniesView.tsx
 M src/views/Dashboard.tsx
 M src/views/PlatformAdminView.tsx
 M src/views/PlatformDataPage.tsx
 M src/views/PlatformOperationsPage.tsx
 M src/views/ReportsView.tsx
 M src/views/SettingsView.tsx
 M src/views/TeamView.tsx
 M src/views/chat.tsx
 M src/views/chat/DirectChatView.tsx
 M src/workspace-refresh.css
 M supabase/functions/attachment-scan-worker/index.ts
 M supabase/functions/create-team-account/index.ts
 M supabase/functions/operations-health/index.ts
 M supabase/functions/platform-readiness/index.ts
 M supabase/functions/quote-email-webhook/index.ts
 M supabase/functions/quote-email-worker/index.ts
 M tests/e2e/chat_clients_phase25.py
 M tests/e2e/page_redesign_phase24.py
 M tests/frontend/integrations.test.mjs
 M tests/frontend/managed-accounts.test.mjs
?? data/abb-expanded-components.json
?? data/abb-expansion-provenance.json
?? docs/TERCIS-30-AUDITORIA.md
?? public/catalog/abb-s201-official.png
?? public/catalog/abb-s202-official.png
?? public/catalog/abb-s203-official.png
?? public/catalog/abb-s204-official.png
?? scripts/audit-contracts.mjs
?? scripts/expand-abb-catalog.py
?? scripts/prepare-abb-photos.py
?? src/auth/context.ts
?? src/components/BudgetConsultation.tsx
?? src/components/BudgetConsultationDialog.tsx
?? src/components/DraftRecovery.tsx
?? src/components/ManufacturerLibrary.tsx
?? src/components/QuotePreview.tsx
?? src/lib/budgetCsv.ts
?? src/lib/budgetRead.ts
?? src/lib/commercialReceipts.ts
?? src/lib/directorySearch.ts
?? src/lib/draftRecovery.ts
?? src/lib/manufacturerCatalog.ts
?? src/lib/manufacturerPhotos.ts
?? src/lib/messageSearch.ts
?? src/lib/notifications.ts
?? src/lib/requestGuard.ts
?? src/quote-composer.css
?? supabase/audits/
?? supabase/functions/_shared/bearer-auth.ts
?? supabase/migrations/20261120194218_optimize_rls_statement_identity.sql
?? tests/e2e/build-notification-fixture.mjs
?? tests/e2e/build-session-fixture.mjs
?? tests/e2e/consultation_modal_phase30.py
?? tests/e2e/fixtures/
?? tests/e2e/messages_batch_phase30.py
?? tests/e2e/module_integration_phase30.py
?? tests/e2e/notification_flow_phase30.py
?? tests/e2e/quote_catalog_design_phase30.py
?? tests/e2e/recovery_pagination_phase30.py
?? tests/e2e/session_phase30.py
?? tests/frontend/manufacturer-batch.test.mjs
?? tests/frontend/manufacturer-expansion.test.mjs
?? tests/frontend/navigation-csv.test.mjs
?? tests/frontend/notification-flow.test.mjs
?? tests/frontend/pagination-search.test.mjs
?? tests/frontend/recovery-receipts.test.mjs
?? tests/frontend/request-guard.test.mjs
?? tests/sql/manufacturer_batch_regression.sql
?? tests/sql/rls_cached_identity_regression.sql
```

## Estado Git após revisão das fotografias

Branch: feat/tercis-30-complete-integration. Inclui trabalho anterior preservado; o diff --stat não contabiliza ficheiros novos não rastreados.

```text
 .github/workflows/tercis-quality.yml               |  33 +-
 README.md                                          |  11 +-
 data/catalog-images.json                           | 614 +++++++++++++++++++++
 data/reference-details.json                        |  48 +-
 src/App.tsx                                        | 227 +++++---
 src/auth/AuthContext.tsx                           |  60 +-
 src/auth/LoginView.tsx                             |   2 +-
 src/auth/MFAGate.tsx                               |   2 +-
 src/auth/PendingApprovalView.tsx                   |   2 +-
 src/components/BudgetAttachments.tsx               |   8 +-
 src/components/BusinessLinksPanel.tsx              |  18 +-
 src/components/CallProvider.tsx                    |   2 +-
 src/components/ChatContactsDialog.tsx              |   2 +-
 src/components/NotificationCenter.tsx              |  55 +-
 src/components/ProductDetails.tsx                  |   8 +-
 src/components/QuoteEmailDelivery.tsx              |   2 +-
 src/components/Sidebar.tsx                         |   2 +-
 src/components/StatusBadge.tsx                     |   3 +-
 src/components/WorkspaceDialog.tsx                 |   4 +-
 src/components/WorkspaceTopbar.tsx                 |   2 +-
 src/domain/access.ts                               |   2 +-
 src/main.tsx                                       |   1 +
 src/product-dialogs.css                            |   6 +-
 src/views/AccessView.tsx                           |   2 +-
 src/views/BudgetDetail.tsx                         |  23 +-
 src/views/BudgetEditor.tsx                         |  57 +-
 src/views/BudgetList.tsx                           |  61 +-
 src/views/BudgetViewer.tsx                         |   2 +-
 src/views/CatalogView.tsx                          |  52 +-
 src/views/ChatView.tsx                             | 103 ++--
 src/views/CompaniesView.tsx                        |  94 +++-
 src/views/Dashboard.tsx                            |  11 +-
 src/views/PlatformAdminView.tsx                    |   2 +-
 src/views/PlatformDataPage.tsx                     |  16 +-
 src/views/PlatformOperationsPage.tsx               |   7 +-
 src/views/ReportsView.tsx                          |   2 +-
 src/views/SettingsView.tsx                         |   2 +-
 src/views/TeamView.tsx                             |  20 +-
 src/views/chat.tsx                                 |   2 +-
 src/views/chat/DirectChatView.tsx                  |  41 +-
 src/workspace-refresh.css                          |   2 +-
 supabase/functions/attachment-scan-worker/index.ts |   2 +-
 supabase/functions/create-team-account/index.ts    |   9 +-
 supabase/functions/operations-health/index.ts      |   2 +-
 supabase/functions/platform-readiness/index.ts     |   9 +-
 supabase/functions/quote-email-webhook/index.ts    |   2 +-
 supabase/functions/quote-email-worker/index.ts     |   2 +-
 tests/e2e/chat_clients_phase25.py                  |  10 +-
 tests/e2e/page_redesign_phase24.py                 |   2 +-
 tests/frontend/integrations.test.mjs               |   6 +-
 tests/frontend/managed-accounts.test.mjs           |  13 +-
 51 files changed, 1243 insertions(+), 427 deletions(-)
 M .github/workflows/tercis-quality.yml
 M README.md
 M data/catalog-images.json
 M data/reference-details.json
 M src/App.tsx
 M src/auth/AuthContext.tsx
 M src/auth/LoginView.tsx
 M src/auth/MFAGate.tsx
 M src/auth/PendingApprovalView.tsx
 M src/components/BudgetAttachments.tsx
 M src/components/BusinessLinksPanel.tsx
 M src/components/CallProvider.tsx
 M src/components/ChatContactsDialog.tsx
 M src/components/CreateAccountDialog.tsx
 M src/components/DeviceCheck.tsx
 M src/components/NotificationCenter.tsx
 M src/components/ProductDetails.tsx
 M src/components/ProfileImage.tsx
 M src/components/QuoteEmailDelivery.tsx
 M src/components/Sidebar.tsx
 M src/components/StatusBadge.tsx
 M src/components/WorkspaceDialog.tsx
 M src/components/WorkspaceTopbar.tsx
 M src/domain/access.ts
 M src/main.tsx
 M src/product-dialogs.css
 M src/views/AccessView.tsx
 M src/views/BudgetDetail.tsx
 M src/views/BudgetEditor.tsx
 M src/views/BudgetList.tsx
 M src/views/BudgetViewer.tsx
 M src/views/CatalogView.tsx
 M src/views/ChatView.tsx
 M src/views/CompaniesView.tsx
 M src/views/Dashboard.tsx
 M src/views/PlatformAdminView.tsx
 M src/views/PlatformDataPage.tsx
 M src/views/PlatformOperationsPage.tsx
 M src/views/ReportsView.tsx
 M src/views/SettingsView.tsx
 M src/views/TeamView.tsx
 M src/views/chat.tsx
 M src/views/chat/DirectChatView.tsx
 M src/workspace-refresh.css
 M supabase/functions/attachment-scan-worker/index.ts
 M supabase/functions/create-team-account/index.ts
 M supabase/functions/operations-health/index.ts
 M supabase/functions/platform-readiness/index.ts
 M supabase/functions/quote-email-webhook/index.ts
 M supabase/functions/quote-email-worker/index.ts
 M tests/e2e/chat_clients_phase25.py
 M tests/e2e/page_redesign_phase24.py
 M tests/frontend/integrations.test.mjs
 M tests/frontend/managed-accounts.test.mjs
?? data/abb-expanded-components.json
?? data/abb-expansion-provenance.json
?? data/abb-product-photos.json
?? docs/TERCIS-30-AUDITORIA.md
?? public/catalog/abb-s201-540.png
?? public/catalog/abb-s201-official.png
?? public/catalog/abb-s202-540.png
?? public/catalog/abb-s202-official.png
?? public/catalog/abb-s203-540.jpg
?? public/catalog/abb-s203-official.png
?? public/catalog/abb-s204-540.jpg
?? public/catalog/abb-s204-official.png
?? scripts/audit-contracts.mjs
?? scripts/download-abb-product-photos.py
?? scripts/expand-abb-catalog.py
?? scripts/prepare-abb-photos.py
?? src/auth/context.ts
?? src/components/BudgetConsultation.tsx
?? src/components/BudgetConsultationDialog.tsx
?? src/components/DraftRecovery.tsx
?? src/components/ManufacturerLibrary.tsx
?? src/components/QuotePreview.tsx
?? src/lib/budgetCsv.ts
?? src/lib/budgetRead.ts
?? src/lib/commercialReceipts.ts
?? src/lib/directorySearch.ts
?? src/lib/draftRecovery.ts
?? src/lib/manufacturerCatalog.ts
?? src/lib/manufacturerPhotos.ts
?? src/lib/messageSearch.ts
?? src/lib/notifications.ts
?? src/lib/requestGuard.ts
?? src/quote-composer.css
?? supabase/audits/
?? supabase/functions/_shared/bearer-auth.ts
?? supabase/migrations/20261120194218_optimize_rls_statement_identity.sql
?? tests/e2e/build-notification-fixture.mjs
?? tests/e2e/build-session-fixture.mjs
?? tests/e2e/consultation_modal_phase30.py
?? tests/e2e/fixtures/
?? tests/e2e/messages_batch_phase30.py
?? tests/e2e/module_integration_phase30.py
?? tests/e2e/notification_flow_phase30.py
?? tests/e2e/product_photos_phase30.py
?? tests/e2e/quote_catalog_design_phase30.py
?? tests/e2e/recovery_pagination_phase30.py
?? tests/e2e/session_phase30.py
?? tests/frontend/manufacturer-batch.test.mjs
?? tests/frontend/manufacturer-expansion.test.mjs
?? tests/frontend/navigation-csv.test.mjs
?? tests/frontend/notification-flow.test.mjs
?? tests/frontend/pagination-search.test.mjs
?? tests/frontend/recovery-receipts.test.mjs
?? tests/frontend/request-guard.test.mjs
?? tests/sql/manufacturer_batch_regression.sql
?? tests/sql/rls_cached_identity_regression.sql
```

## Estado Git após correção das fotografias

Branch: feat/tercis-30-complete-integration. Inclui trabalho anterior preservado; diff --stat não inclui ficheiros não rastreados.

```text
 .github/workflows/tercis-quality.yml               |  33 +-
 README.md                                          |  11 +-
 data/additional-components.json                    |  68 ++--
 data/catalog-images.json                           | 428 +++++++++++++++++++++
 data/reference-details.json                        |  84 ++--
 src/App.tsx                                        | 227 +++++++----
 src/auth/AuthContext.tsx                           |  60 +--
 src/auth/LoginView.tsx                             |   2 +-
 src/auth/MFAGate.tsx                               |   2 +-
 src/auth/PendingApprovalView.tsx                   |   2 +-
 src/components/BudgetAttachments.tsx               |   8 +-
 src/components/BusinessLinksPanel.tsx              |  18 +-
 src/components/CallProvider.tsx                    |   2 +-
 src/components/ChatContactsDialog.tsx              |   2 +-
 src/components/NotificationCenter.tsx              |  55 ++-
 src/components/ProductDetails.tsx                  |   8 +-
 src/components/QuoteEmailDelivery.tsx              |   2 +-
 src/components/Sidebar.tsx                         |   2 +-
 src/components/StatusBadge.tsx                     |   3 +-
 src/components/WorkspaceDialog.tsx                 |   4 +-
 src/components/WorkspaceTopbar.tsx                 |   2 +-
 src/domain/access.ts                               |   2 +-
 src/main.tsx                                       |   1 +
 src/product-dialogs.css                            |   6 +-
 src/views/AccessView.tsx                           |   2 +-
 src/views/BudgetDetail.tsx                         |  23 +-
 src/views/BudgetEditor.tsx                         |  57 +--
 src/views/BudgetList.tsx                           |  61 +--
 src/views/BudgetViewer.tsx                         |   2 +-
 src/views/CatalogView.tsx                          |  52 ++-
 src/views/ChatView.tsx                             | 103 +++--
 src/views/CompaniesView.tsx                        |  94 +++--
 src/views/Dashboard.tsx                            |  11 +-
 src/views/PlatformAdminView.tsx                    |   2 +-
 src/views/PlatformDataPage.tsx                     |  16 +-
 src/views/PlatformOperationsPage.tsx               |   7 +-
 src/views/ReportsView.tsx                          |   2 +-
 src/views/SettingsView.tsx                         |   2 +-
 src/views/TeamView.tsx                             |  20 +-
 src/views/chat.tsx                                 |   2 +-
 src/views/chat/DirectChatView.tsx                  |  41 +-
 src/workspace-refresh.css                          |   2 +-
 supabase/functions/attachment-scan-worker/index.ts |   2 +-
 supabase/functions/create-team-account/index.ts    |   9 +-
 supabase/functions/operations-health/index.ts      |   2 +-
 supabase/functions/platform-readiness/index.ts     |   9 +-
 supabase/functions/quote-email-webhook/index.ts    |   2 +-
 supabase/functions/quote-email-worker/index.ts     |   2 +-
 supabase/seeds/catalog_enrichment.sql              |  56 +--
 supabase/seeds/expanded_catalog.sql                | 312 ++++++++++-----
 tests/e2e/chat_clients_phase25.py                  |  10 +-
 tests/e2e/page_redesign_phase24.py                 |   2 +-
 tests/frontend/integrations.test.mjs               |   6 +-
 tests/frontend/managed-accounts.test.mjs           |  13 +-
 tests/frontend/reference-components.test.mjs       |   4 +-
 55 files changed, 1354 insertions(+), 606 deletions(-)
 M .github/workflows/tercis-quality.yml
 M README.md
 M data/additional-components.json
 M data/catalog-images.json
 M data/reference-details.json
 M src/App.tsx
 M src/auth/AuthContext.tsx
 M src/auth/LoginView.tsx
 M src/auth/MFAGate.tsx
 M src/auth/PendingApprovalView.tsx
 M src/components/BudgetAttachments.tsx
 M src/components/BusinessLinksPanel.tsx
 M src/components/CallProvider.tsx
 M src/components/ChatContactsDialog.tsx
 M src/components/CreateAccountDialog.tsx
 M src/components/DeviceCheck.tsx
 M src/components/NotificationCenter.tsx
 M src/components/ProductDetails.tsx
 M src/components/ProfileImage.tsx
 M src/components/QuoteEmailDelivery.tsx
 M src/components/Sidebar.tsx
 M src/components/StatusBadge.tsx
 M src/components/WorkspaceDialog.tsx
 M src/components/WorkspaceTopbar.tsx
 M src/domain/access.ts
 M src/main.tsx
 M src/product-dialogs.css
 M src/views/AccessView.tsx
 M src/views/BudgetDetail.tsx
 M src/views/BudgetEditor.tsx
 M src/views/BudgetList.tsx
 M src/views/BudgetViewer.tsx
 M src/views/CatalogView.tsx
 M src/views/ChatView.tsx
 M src/views/CompaniesView.tsx
 M src/views/Dashboard.tsx
 M src/views/PlatformAdminView.tsx
 M src/views/PlatformDataPage.tsx
 M src/views/PlatformOperationsPage.tsx
 M src/views/ReportsView.tsx
 M src/views/SettingsView.tsx
 M src/views/TeamView.tsx
 M src/views/chat.tsx
 M src/views/chat/DirectChatView.tsx
 M src/workspace-refresh.css
 M supabase/functions/attachment-scan-worker/index.ts
 M supabase/functions/create-team-account/index.ts
 M supabase/functions/operations-health/index.ts
 M supabase/functions/platform-readiness/index.ts
 M supabase/functions/quote-email-webhook/index.ts
 M supabase/functions/quote-email-worker/index.ts
 M supabase/seeds/catalog_enrichment.sql
 M supabase/seeds/expanded_catalog.sql
 M tests/e2e/chat_clients_phase25.py
 M tests/e2e/page_redesign_phase24.py
 M tests/frontend/integrations.test.mjs
 M tests/frontend/managed-accounts.test.mjs
 M tests/frontend/reference-components.test.mjs
?? data/abb-expanded-components.json
?? data/abb-expansion-provenance.json
?? data/abb-product-photos.json
?? data/unverified-family-photos.json
?? docs/TERCIS-30-AUDITORIA.md
?? public/catalog/abb-2cds251001r0255.jpg
?? public/catalog/abb-s201-540.png
?? public/catalog/abb-s201-official.png
?? public/catalog/abb-s202-540.png
?? public/catalog/abb-s202-official.png
?? public/catalog/abb-s203-540.jpg
?? public/catalog/abb-s203-official.png
?? public/catalog/abb-s204-540.jpg
?? public/catalog/abb-s204-official.png
?? scripts/audit-catalog-images.mjs
?? scripts/audit-contracts.mjs
?? scripts/download-abb-product-photos.py
?? scripts/expand-abb-catalog.py
?? scripts/prepare-abb-photos.py
?? scripts/sync-catalog-seeds.mjs
?? src/auth/context.ts
?? src/components/BudgetConsultation.tsx
?? src/components/BudgetConsultationDialog.tsx
?? src/components/DraftRecovery.tsx
?? src/components/ManufacturerLibrary.tsx
?? src/components/QuotePreview.tsx
?? src/lib/budgetCsv.ts
?? src/lib/budgetRead.ts
?? src/lib/commercialReceipts.ts
?? src/lib/directorySearch.ts
?? src/lib/draftRecovery.ts
?? src/lib/manufacturerCatalog.ts
?? src/lib/manufacturerPhotos.ts
?? src/lib/messageSearch.ts
?? src/lib/notifications.ts
?? src/lib/requestGuard.ts
?? src/quote-composer.css
?? supabase/audits/
?? supabase/functions/_shared/bearer-auth.ts
?? supabase/migrations/20261120194218_optimize_rls_statement_identity.sql
?? tests/e2e/build-notification-fixture.mjs
?? tests/e2e/build-session-fixture.mjs
?? tests/e2e/consultation_modal_phase30.py
?? tests/e2e/fixtures/
?? tests/e2e/messages_batch_phase30.py
?? tests/e2e/module_integration_phase30.py
?? tests/e2e/notification_flow_phase30.py
?? tests/e2e/product_photos_phase30.py
?? tests/e2e/quote_catalog_design_phase30.py
?? tests/e2e/recovery_pagination_phase30.py
?? tests/e2e/session_phase30.py
?? tests/frontend/manufacturer-batch.test.mjs
?? tests/frontend/manufacturer-expansion.test.mjs
?? tests/frontend/navigation-csv.test.mjs
?? tests/frontend/notification-flow.test.mjs
?? tests/frontend/pagination-search.test.mjs
?? tests/frontend/recovery-receipts.test.mjs
?? tests/frontend/request-guard.test.mjs
?? tests/sql/manufacturer_batch_regression.sql
?? tests/sql/rls_cached_identity_regression.sql
```

### Estado Git depois da pesquisa de fotografias

Branch: feat/tercis-30-complete-integration. Inclui alterações anteriores preservadas. O diff --stat exclui ficheiros não rastreados.

```text
 .github/workflows/tercis-quality.yml               |   33 +-
 README.md                                          |   11 +-
 data/additional-components.json                    |   68 +-
 data/catalog-images.json                           | 5000 ++++++++++++++++++++
 data/reference-details.json                        |   88 +-
 src/App.tsx                                        |  227 +-
 src/auth/AuthContext.tsx                           |   60 +-
 src/auth/LoginView.tsx                             |    2 +-
 src/auth/MFAGate.tsx                               |    2 +-
 src/auth/PendingApprovalView.tsx                   |    2 +-
 src/components/BudgetAttachments.tsx               |    8 +-
 src/components/BusinessLinksPanel.tsx              |   18 +-
 src/components/CallProvider.tsx                    |    2 +-
 src/components/ChatContactsDialog.tsx              |    2 +-
 src/components/NotificationCenter.tsx              |   55 +-
 src/components/ProductDetails.tsx                  |    8 +-
 src/components/QuoteEmailDelivery.tsx              |    2 +-
 src/components/Sidebar.tsx                         |    2 +-
 src/components/StatusBadge.tsx                     |    3 +-
 src/components/WorkspaceDialog.tsx                 |    4 +-
 src/components/WorkspaceTopbar.tsx                 |    2 +-
 src/domain/access.ts                               |    2 +-
 src/main.tsx                                       |    1 +
 src/product-dialogs.css                            |    6 +-
 src/views/AccessView.tsx                           |    2 +-
 src/views/BudgetDetail.tsx                         |   23 +-
 src/views/BudgetEditor.tsx                         |   57 +-
 src/views/BudgetList.tsx                           |   61 +-
 src/views/BudgetViewer.tsx                         |    2 +-
 src/views/CatalogView.tsx                          |   52 +-
 src/views/ChatView.tsx                             |  103 +-
 src/views/CompaniesView.tsx                        |   94 +-
 src/views/Dashboard.tsx                            |   11 +-
 src/views/PlatformAdminView.tsx                    |    2 +-
 src/views/PlatformDataPage.tsx                     |   16 +-
 src/views/PlatformOperationsPage.tsx               |    7 +-
 src/views/ReportsView.tsx                          |    2 +-
 src/views/SettingsView.tsx                         |    2 +-
 src/views/TeamView.tsx                             |   20 +-
 src/views/chat.tsx                                 |    2 +-
 src/views/chat/DirectChatView.tsx                  |   41 +-
 src/workspace-refresh.css                          |    2 +-
 supabase/functions/attachment-scan-worker/index.ts |    2 +-
 supabase/functions/create-team-account/index.ts    |    9 +-
 supabase/functions/operations-health/index.ts      |    2 +-
 supabase/functions/platform-readiness/index.ts     |    9 +-
 supabase/functions/quote-email-webhook/index.ts    |    2 +-
 supabase/functions/quote-email-worker/index.ts     |    2 +-
 supabase/seeds/catalog_enrichment.sql              |   60 +-
 supabase/seeds/expanded_catalog.sql                |  316 +-
 tests/e2e/chat_clients_phase25.py                  |   10 +-
 tests/e2e/page_redesign_phase24.py                 |    2 +-
 tests/frontend/integrations.test.mjs               |    6 +-
 tests/frontend/managed-accounts.test.mjs           |   13 +-
 tests/frontend/reference-components.test.mjs       |    4 +-
 55 files changed, 5932 insertions(+), 612 deletions(-)
 M .github/workflows/tercis-quality.yml
 M README.md
 M data/additional-components.json
 M data/catalog-images.json
 M data/reference-details.json
 M src/App.tsx
 M src/auth/AuthContext.tsx
 M src/auth/LoginView.tsx
 M src/auth/MFAGate.tsx
 M src/auth/PendingApprovalView.tsx
 M src/components/BudgetAttachments.tsx
 M src/components/BusinessLinksPanel.tsx
 M src/components/CallProvider.tsx
 M src/components/ChatContactsDialog.tsx
 M src/components/CreateAccountDialog.tsx
 M src/components/DeviceCheck.tsx
 M src/components/NotificationCenter.tsx
 M src/components/ProductDetails.tsx
 M src/components/ProfileImage.tsx
 M src/components/QuoteEmailDelivery.tsx
 M src/components/Sidebar.tsx
 M src/components/StatusBadge.tsx
 M src/components/WorkspaceDialog.tsx
 M src/components/WorkspaceTopbar.tsx
 M src/domain/access.ts
 M src/main.tsx
 M src/product-dialogs.css
 M src/views/AccessView.tsx
 M src/views/BudgetDetail.tsx
 M src/views/BudgetEditor.tsx
 M src/views/BudgetList.tsx
 M src/views/BudgetViewer.tsx
 M src/views/CatalogView.tsx
 M src/views/ChatView.tsx
 M src/views/CompaniesView.tsx
 M src/views/Dashboard.tsx
 M src/views/PlatformAdminView.tsx
 M src/views/PlatformDataPage.tsx
 M src/views/PlatformOperationsPage.tsx
 M src/views/ReportsView.tsx
 M src/views/SettingsView.tsx
 M src/views/TeamView.tsx
 M src/views/chat.tsx
 M src/views/chat/DirectChatView.tsx
 M src/workspace-refresh.css
 M supabase/functions/attachment-scan-worker/index.ts
 M supabase/functions/create-team-account/index.ts
 M supabase/functions/operations-health/index.ts
 M supabase/functions/platform-readiness/index.ts
 M supabase/functions/quote-email-webhook/index.ts
 M supabase/functions/quote-email-worker/index.ts
 M supabase/seeds/catalog_enrichment.sql
 M supabase/seeds/expanded_catalog.sql
 M tests/e2e/chat_clients_phase25.py
 M tests/e2e/page_redesign_phase24.py
 M tests/frontend/integrations.test.mjs
 M tests/frontend/managed-accounts.test.mjs
 M tests/frontend/reference-components.test.mjs
?? data/abb-expanded-components.json
?? data/abb-expansion-provenance.json
?? data/abb-product-photos.json
?? data/catalog-photo-candidates.json
?? data/catalog-photo-missing.json
?? data/catalog-photo-review.json
?? data/catalog-photo-search-results.json
?? data/product-photo-display.json
?? data/unverified-family-photos.json
?? data/vendor-product-photos.json
?? docs/TERCIS-30-AUDITORIA.md
?? public/catalog/abb-2cds251001r0255.jpg
?? public/catalog/abb-s201-540.png
?? public/catalog/abb-s201-official.png
?? public/catalog/abb-s202-540.png
?? public/catalog/abb-s202-official.png
?? public/catalog/abb-s203-540.jpg
?? public/catalog/abb-s203-official.png
?? public/catalog/abb-s204-540.jpg
?? public/catalog/abb-s204-official.png
?? public/catalog/verified/
?? scripts/audit-catalog-images.mjs
?? scripts/audit-contracts.mjs
?? scripts/catalog-photo-review-sheets.py
?? scripts/collect-catalog-photo-candidates.py
?? scripts/download-abb-product-photos.py
?? scripts/expand-abb-catalog.py
?? scripts/import-reviewed-catalog-photos.py
?? scripts/prepare-abb-photos.py
?? scripts/prepare-reviewed-photo-sync.mjs
?? scripts/sync-catalog-photo-display.mjs
?? scripts/sync-catalog-seeds.mjs
?? src/auth/context.ts
?? src/components/BudgetConsultation.tsx
?? src/components/BudgetConsultationDialog.tsx
?? src/components/DraftRecovery.tsx
?? src/components/ManufacturerLibrary.tsx
?? src/components/QuotePreview.tsx
?? src/lib/budgetCsv.ts
?? src/lib/budgetRead.ts
?? src/lib/commercialReceipts.ts
?? src/lib/directorySearch.ts
?? src/lib/draftRecovery.ts
?? src/lib/manufacturerCatalog.ts
?? src/lib/manufacturerPhotos.ts
?? src/lib/messageSearch.ts
?? src/lib/notifications.ts
?? src/lib/requestGuard.ts
?? src/quote-composer.css
?? supabase/audits/
?? supabase/functions/_shared/bearer-auth.ts
?? supabase/migrations/20261120194218_optimize_rls_statement_identity.sql
?? tests/e2e/build-notification-fixture.mjs
?? tests/e2e/build-session-fixture.mjs
?? tests/e2e/consultation_modal_phase30.py
?? tests/e2e/fixtures/
?? tests/e2e/messages_batch_phase30.py
?? tests/e2e/module_integration_phase30.py
?? tests/e2e/notification_flow_phase30.py
?? tests/e2e/product_photos_phase30.py
?? tests/e2e/quote_catalog_design_phase30.py
?? tests/e2e/recovery_pagination_phase30.py
?? tests/e2e/session_phase30.py
?? tests/frontend/manufacturer-batch.test.mjs
?? tests/frontend/manufacturer-expansion.test.mjs
?? tests/frontend/navigation-csv.test.mjs
?? tests/frontend/notification-flow.test.mjs
?? tests/frontend/pagination-search.test.mjs
?? tests/frontend/recovery-receipts.test.mjs
?? tests/frontend/request-guard.test.mjs
?? tests/sql/manufacturer_batch_regression.sql
?? tests/sql/reviewed_photo_sync_regression.mjs
?? tests/sql/rls_cached_identity_regression.sql
```
