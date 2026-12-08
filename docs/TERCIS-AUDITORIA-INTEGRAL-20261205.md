# TERCIS — auditoria integral de engenharia

Data: 5 de dezembro de 2026. Destino: SaaS B2B industrial.

## Resultado e âmbito

Foram corrigidos onze problemas confirmados nesta revisão: um P1, sete P2 e três P3. Não foi demonstrado um P0. A ausência de um achado P0 não constitui garantia de ausência de vulnerabilidades.

A revisão incidiu no código efetivo, contratos RPC, políticas finais resultantes das migrações e fluxos executáveis. Foram executados testes em PostgreSQL descartável, serviços Supabase locais reais e navegador Edge via Playwright. Produção e `main` não foram alteradas. Não houve publicação, push, criação de recursos pagos, envio de email externo ou consulta de dados reais de clientes nesta auditoria.

**A aplicação não está certificada como pronta para produção.** Os resultados locais são positivos, mas faltam aceitação no alojamento final, verificação operacional externa e configuração dos serviços necessários à comercialização.

### Revisão de referência

- Branch de trabalho: `audit/full-software-20261205`, criada a partir de `6cace00f4b2139e04b31f21e69c219089f705f8a`.
- Correções e regressões guardadas no commit local `6e258be`.
- `git fetch origin` foi executado. Na baseline, HEAD estava 681 commits à frente e zero atrás de `origin/main`; as branches remotas examinadas eram antepassados da revisão local.
- A branch local `audit/quotes-20261203` tinha três commits exclusivos; a revisão atual tinha nove. Os auxiliares numéricos e a migração de precisão dessa branch já estavam incorporados; a validação atual contém também composição comercial, Studio e o limite de 5000 linhas. A branch antiga não foi integrada indiscriminadamente.
- A referência inclui `1fa7fcf`/`6cace00` de quadros industriais e `2a05106`/`ebc8087` de composição comercial, além do Design System anterior.
- O diretório `output/` preexistente foi preservado. Apenas a subpasta desta auditoria faz parte da presente entrega.

Evidência: [branches e baseline](../output/full-audit-20261205/branches-before.txt), [commit inicial](../output/full-audit-20261205/baseline-commit.txt).

## Critérios de prioridade

| Prioridade | Critério utilizado |
| --- | --- |
| P0 | Exposição ampla, operação destrutiva ou compromisso crítico demonstrado, exigindo contenção imediata. |
| P1 | Alteração financeira ou perda de dados num fluxo normal, com impacto direto e reprodução. |
| P2 | Falha funcional ou de autorização delimitada, recuperação de sessão, exportação incorreta ou lacuna relevante de validação. |
| P3 | Dívida de manutenção, incompatibilidade de interface limitada ou risco baixo de dependência. |

As duas falhas de segurança são de severidade **média** na análise de segurança. A prioridade de produto P2 não equivale automaticamente a uma classificação CVSS.

## Problemas confirmados e correções

### F01 — P1: duplicar uma linha podia alterar a seleção comercial e o total

**Origem:** `StudioItems.duplicate` copiava o artigo e a atribuição de grupo, mas não `commercial_config.assignments`, `optionals` nem as zonas dos quadros. Ao normalizar o novo ID, a linha passava a estar incluída e podia perder a secção/alternativa.

**Reprodução:** base de 100 €, opção excluída de 200 €, duplicação da opção → total de 300 €, quando deveria continuar em 100 €. A reprodução usou componentes React reais com transporte sintético; não corresponde a um orçamento de um cliente.

**Correção:** [lineOperations.ts](../src/quotation/lineOperations.ts:6) centraliza a cópia e preserva grupo, secção, seleção opcional, alternativa, zona e estado de confirmação de custo. O limite de 5000 usa apenas IDs efetivamente existentes. IDs repetidos são recusados. A grelha identifica explicitamente as linhas não incluídas no total.

**Validação:** testes de opcionais aceites/excluídos, alternativa não escolhida, secção, grupo, zona, ordenação, imutabilidade e limite; Playwright confirmou 100 € antes e depois. [Antes](../output/full-audit-20261205/before-optional-duplicate.json), [depois](../output/full-audit-20261205/after-optional-duplicate.json), [captura final](../output/full-audit-20261205/after-optional-duplicate.png).

### F02 — P2: uma permissão legada expunha nomes de outras organizações

**Origem:** [migração anterior](../supabase/migrations/20261120194218_optimize_rls_statement_identity.sql:161), política `Tercis read own organization`. A condição `profiles.role='app_admin'` continuava a permitir leitura global, embora a autoridade atual pertença a `tercis_platform.administrators` e os RPCs globais exijam AAL2.

**Impacto demonstrado:** um perfil legado ativo, sem registo como administrador da plataforma e em AAL1, lia uma organização estrangeira. O teste não demonstrou acesso global a orçamentos, custos ou anexos. A existência de um perfil destes em produção não foi verificada. O registo normal não atribui esse perfil.

**Correção:** [nova migração](../supabase/migrations/20261205140153_audit_organization_read_authority.sql:1) restringe SELECT direto à organização atual. A listagem global continua nos RPCs existentes para administradores registados com MFA.

**Validação:** [regressão SQL](../tests/sql/organization_read_authority_regression.sql:1) testa administrador da plataforma, administrador da empresa, colaborador, cliente, perfil legado e anónimo; testa AAL1/AAL2, diretório global autorizado, empresa própria e suspensão. [Reprodução inicial](../output/full-audit-20261205/before-legacy-organization.json). Migração aplicada apenas nos ambientes locais de teste.

### F03 — P2: downloads assíncronos sobreviviam à mudança de contexto

**Origem:** [App.tsx](../src/App.tsx:289), [ReportsView.tsx](../src/views/ReportsView.tsx:63), [messaging.ts](../src/lib/messaging.ts:12) e [BudgetAttachments.tsx](../src/components/BudgetAttachments.tsx:232). O componente podia ser desmontado durante o `await`, mas a função ainda criava um Blob/URL e iniciava um download global.

**Impacto:** um pedido anteriormente autorizado entregava dados da empresa anterior depois de mudar de empresa ou de identidade no mesmo navegador. Exige um pedido legítimo já em curso; não permite iniciar leituras arbitrárias no servidor nem contornar RLS.

**Correção:** [operationScope.ts](../src/lib/operationScope.ts:1) e [useOperationScope.ts](../src/hooks/useOperationScope.ts:1) invalidam operações pendentes no fim do âmbito. Os quatro caminhos verificam o âmbito antes de entregar dados. A pré-visualização de fotografias verifica-o antes de criar o URL. Operações paralelas legítimas não se anulam entre si.

**Validação:** teste unitário do ciclo de vida e Playwright com RPC atrasado: um download legítimo continua a funcionar; após mudança de empresa, a entrega passou de um download indevido para zero. [Antes](../output/full-audit-20261205/before-async-download.json), [depois](../output/full-audit-20261205/after-async-download.json). O ensaio de timing no navegador cobre o CSV; os caminhos irmãos foram revistos no código e usam a mesma proteção, sem alegar reprodução individual de todas as combinações.

### F04 — P2: valores ausentes eram convertidos em zero no CSV

**Origem:** `App.exportAllBudgets`, expressão `Number(row.amount || 0)`. Uma resposta malformada podia produzir um documento financeiro aparentemente válido com total zero.

**Correção:** [parseWorkspaceExport](../src/lib/budgetCsv.ts:13) valida tipos, estado, datas e valores finitos não negativos. Valores ausentes, strings numéricas e valores não finitos são recusados. `null` nos campos opcionais previstos pelo SQL é normalizado explicitamente; zero financeiro real continua válido. A proteção contra fórmulas CSV foi preservada.

**Validação:** [navigation-csv.test.mjs](../tests/frontend/navigation-csv.test.mjs:1), incluindo `null`, `undefined`, vazio, string, `NaN`, infinito, negativo, estado e data inválidos.

### F05 — P2: MFA não era reavaliado quando só mudava o token

**Origem:** [MFAGate](../src/auth/MFAGate.tsx:60), dependências do efeito sem `session.access_token`. A mesma identidade com sessão despromovida para AAL1 podia conservar a interface desbloqueada.

**Limite do impacto:** as verificações AAL2 do backend continuavam a recusar operações protegidas. Não foi demonstrado um bypass dessas políticas.

**Correção e validação:** reavaliação por token; [Playwright de MFA](../tests/e2e/resilience_mfa.py:1) confirma o fecho do gate, novo desafio, segundo fator de reserva, cancelamento de inscrição, múltiplos fatores e recuperação de renderização. [Log](../output/full-audit-20261205/final-mfa-browser.log).

### F06 — P2: exportador SpreadsheetML com células aninhadas e seleção desatualizada

**Origem:** [excel.ts](../src/excel.ts:38). Os totais continham `<Cell><Cell>…</Cell></Cell>`; XML bem formado não significa SpreadsheetML válido. A listagem/resumo por setor também não projetava a composição comercial atual. Percentagens internas eram truncadas visualmente a duas casas.

**Correção:** geração separada em `excelDocumentXml`, células diretas com índice, projeção da composição, apenas conteúdo incluído, soma por setor pelo motor comum e quatro casas nas percentagens. A exportação comercial mantém ocultos custos e notas internas.

**Âmbito:** esta utilidade continua a existir para compatibilidade e é importada diretamente pelo CI. Não é um botão XLSX novo na interface principal; o ficheiro exportado é SpreadsheetML `.xls`. Foi preservada após encontrar esse consumidor, apesar de não ser alcançada por `src/main.tsx`.

**Validação:** [testes de composição](../tests/frontend/commercial-composition.test.mjs:1), estrutura sem células aninhadas, exclusões, valores 144,21 €/177,38 €, escape XML e privacidade. Não foi executado Microsoft Excel real.

### F07 — P2: o fixture SQL alargava permissões e podia mascarar falhas

**Origem:** [onboarding_smoke.sql](../tests/sql/onboarding_smoke.sql:3), `GRANT … ON ALL TABLES … TO authenticated`, executado antes das restantes regressões.

**Correção:** retirada a concessão global. O bootstrap simula as permissões por omissão de Supabase; cada migração mantém as suas revogações/concessões efetivas.

**Validação:** 86 migrações e 76 ficheiros de regressão passaram com as ACL das migrações, incluindo RPCs de serviço, anexos privados e isolamento multiempresa.

### F08 — P2: o CI não acompanhava automaticamente novas branches

**Origem:** [.github/workflows/tercis-quality.yml](../.github/workflows/tercis-quality.yml:4), lista fechada de branches antigas. A branch de auditoria ficava de fora do trigger `push`.

**Correção:** padrões `main`, `audit/**`, `feat/**`, `fix/**`, `release/**`; mantido o trigger de PR para main. Regressões SQL e Playwright novas integradas no workflow. A seleção de Chrome/Chromium passa a ser exportada para todos os scripts, incluindo os que tinham Edge para Windows como fallback num runner Linux.

**Validação:** revisão do diff e execução local dos checks correspondentes. Não houve push e não é alegado um workflow remoto verde.

### F09 — P3: o formulário oferecia guardar conjuntos que o backend recusava

**Origem:** [MaterialSets](../src/quotation/MaterialSets.tsx:18) permitia tentar guardar mais de 500 linhas, apesar do contrato de conjuntos e parser terem esse limite. O editor geral aceita até 5000.

**Correção:** ação bloqueada acima de 500 e instrução para selecionar um subconjunto. O limite do editor e a confirmação de custos ao inserir conjuntos foram preservados.

### F10 — P3: alerta baixo numa dependência de desenvolvimento

**Origem:** `package-lock.json`, cadeia `typescript-eslint → @typescript-eslint/typescript-estree → minimatch`, versão 11.0.9. O alerta GHSA-3924-r96c-gp9w refere envenenamento de cache por opções não confiáveis; não foi demonstrada exploração no runtime TERCIS.

**Correção:** atualização compatível do lockfile para 11.0.10, sem atualização indiscriminada das dependências diretas. A árvore instalada foi atualizada; lint, testes e build passaram. `npm audit` final: **zero alertas conhecidos**, incluindo desenvolvimento. Isto não garante ausência de vulnerabilidades desconhecidas. [Aviso primário](https://github.com/advisories/GHSA-3924-r96c-gp9w), [auditoria inicial](../output/full-audit-20261205/baseline-npm-audit.json), [final](../output/full-audit-20261205/final-npm-audit.json).

### F11 — P3: protótipos obsoletos e documentação incorreta

**Origem:** oito ficheiros sem consumidores na aplicação, testes, scripts ou workflow atuais: `components/Modal.tsx`, `data/suppliers.ts`, `views/chat.tsx` e `views/chat/{components,data,hooks,types,utils}`. O chat antigo tinha contactos simulados e estado local divergente. O README descrevia essa implementação antiga.

**Correção:** remoção desses oito ficheiros e atualização do [README do chat](../src/views/chat/README.md:1). Foram preservados `ChatView`, `DirectChatView` e os módulos `direct/`, assim como `excel.ts`/`storage.ts`, que têm consumidores no CI, e `vite-env.d.ts`, necessário para tipos.

**Validação:** grafo de imports, pesquisa de consumidores, typecheck, lint, testes e build. A identificação de ficheiros fora do grafo nunca foi tratada, isoladamente, como autorização suficiente para apagar.

## Mapa de arquitetura e cobertura por área

| Área | Responsabilidade e evidência examinada | Resultado / limite |
| --- | --- | --- |
| Frontend | `App.tsx`, `domain/`, `hooks/`, `views/`, `quotation/` | Contratos e regras separados; App continua a coordenar muitos fluxos. F01/F03/F04 corrigidos. |
| Backend | 86 migrações e seis Edge Functions | Instalação limpa, typecheck Deno e testes SQL. Não foi alterado o backend alojado. |
| Hooks/estado | AuthContext, MFAGate, guards, autosave e polling | F03/F05 corrigidos; caches remontam por identidade/empresa/perfil. |
| Organizações/equipa | registo privado de administradores, provisioning, convites e RPCs de gestão | Empresa atual e criação de colaboradores testadas; F02 corrigido. |
| Orçamentos | `BudgetEditor`, `StudioItems`, composição, quadros, templates, revisões e histórico | Funcionalidades existentes preservadas. F01/F06 corrigidos. |
| Gravação/concorrência | save RPCs, expected version, row locks, recuperação local | Transação atómica e conflito real entre duas sessões confirmados. |
| Clientes/fornecedores/catálogo | `CompaniesView`, catálogo, importação e ligações interempresa | Contratos SQL/isolamento e testes de importação. Não há demonstração de integração automática com qualquer fornecedor externo. |
| Portal | feed/snapshot comercial e resposta do cliente | Publicação, respostas, paginação e exclusão de custos internos cobertas por SQL e UI. |
| Chat/notificações | `ChatView`, `DirectChatView`, diretórios/RPCs e polling | Chat atual preservado; F03/F11 corrigidos. WebRTC e entrega externa não foram ensaiados ponta a ponta. |
| Fotografias/documentos | BudgetAttachments, Storage privado e vínculos de quadros | Quarentena/RLS verificadas em SQL; upload privado real e restauro por hash local. |
| Uploads | políticas Storage e `attachment-scan-worker` | Controlo de tipos/tamanho e fencing de tentativas revistos. Gateway antivírus externo não validado. Chat e fotografias de perfil não equivalem ao circuito de quarentena dos anexos dos orçamentos. |
| PDF/CSV/Excel | documento comercial, exportadores e importação XLSX | Pré-visualização e testes de privacidade; F04/F06 corrigidos. Impressoras e Microsoft Excel não foram usados. |
| Performance | paginação de artigos, queries agrupadas, teste de concorrência | 30 leitores, 49 494 transações, zero falhas no ensaio local. Não é capacidade prometida para produção. |
| Responsividade | editor, sete secções de plataforma, portal e colaborador | Oito viewports nos ensaios principais; três no colaborador. Não representa todos os dispositivos ou todos os drawers possíveis. |
| Dependências | lockfile npm e Deno congelado | F10 corrigido; zero alertas npm conhecidos no momento do teste. |
| Recuperação | dois clusters separados, dump/restore, ACL e ficheiros | Restauro local confirmado; falha inicial de Docker retida. Não houve desastre simulado no fornecedor alojado. |

O inventário final conta **196 ficheiros TypeScript**, 186 de frontend, seis Edge Functions e **69 nomes RPC literais**, sem discrepâncias detetadas entre esses nomes/argumentos literais e o schema efetivo. A ferramenta não certifica colunas, chamadas dinâmicas, ACL ou RLS. A revisão não constitui leitura linha a linha de todos os ficheiros; houve revisão das fronteiras e fluxos de cada área, pesquisa transversal, comparação de contratos e execução dos testes. [Inventário e limites](../output/full-audit-20261205/final-source-contracts.json).

## Resultados dos testes

| Verificação | Resultado observado | Evidência |
| --- | --- | --- |
| Baseline frontend | 166 testes passaram; lint, typecheck e build passaram | `baseline-*.log` na pasta de evidência |
| Frontend final | **171 testes passaram**, zero falhas | [log](../output/full-audit-20261205/final-frontend.log) |
| Lint / TypeScript | Passaram | [lint](../output/full-audit-20261205/final-lint.log), [typecheck](../output/full-audit-20261205/final-typecheck.log) |
| Edge Functions | **Seis** passaram `deno check` 2.9.6, lockfile congelado | [log](../output/full-audit-20261205/final-edge-typecheck.log) |
| Build Vite | Passou; aviso de chunk grande mantido | [log](../output/full-audit-20261205/final-build.log) |
| PostgreSQL / RLS | **86 migrações + 76 regressões** no ensaio final de recuperação | [log completo](../output/full-audit-20261205/final-recovery-retry.log) |
| Concorrência de gravação | Segunda sessão esperou pelo lock e recebeu conflito de versão; cabeçalho/artigos vencedores mantidos; incremento único | [log](../output/full-audit-20261205/final-concurrent-save.log) |
| Supabase real local | Cinco grupos de aceitação: login/MFA, convites/permissões, PostgREST/suspensão, Storage/restauro, recuperação por email local | [log](../output/full-audit-20261205/final-real-local-acceptance.log), [resultado](../output/full-audit-20261205/real-local-acceptance.json) |
| Playwright Studio | 12 verificações funcionais e 62 auditorias automáticas de acessibilidade, oito viewports | [log](../output/full-audit-20261205/final-playwright.log), [detalhe](../output/full-audit-20261205/quotation-accessibility.json) |
| Playwright perfis | Sete secções da plataforma + lista/detalhe do cliente em oito viewports; colaborador validado separadamente | [perfis](../output/full-audit-20261205/final-roles-browser.log), [regressões](../output/full-audit-20261205/final-regressions-browser.log) |
| MFA/renderização | Fator de reserva, rotação de token, gestão de fatores e recuperação passaram | [log](../output/full-audit-20261205/final-mfa-browser.log) |
| Restauro | Dois clusters, 34 tabelas, dados/políticas/funções/owners/ACL coincidentes; corrupção de grant e ficheiro detetada | [resultado](../output/full-audit-20261205/recovery.json) |
| Carga local | 30 leitores RLS, 49 494 transações, zero falhas; 200 previews/10 000 mensagens: 316,047 ms SQL | [carga](../output/full-audit-20261205/concurrent-readers.json), [plano](../output/full-audit-20261205/conversation-performance.json) |
| Verificador de pacote | Seis testes de fault injection passaram | [log](../output/full-audit-20261205/final-package-tests.log) |
| Dependências | Zero alertas npm conhecidos | [JSON](../output/full-audit-20261205/final-npm-audit.json) |

### Falhas e tentativas preservadas

O primeiro restauro falhou com erro HTTP 500 da API Docker; a repetição completa passou. A primeira regressão nova de organizações tentou associar um perfil legado `app_admin` a uma empresa, e o guard existente recusou corretamente esse fixture; o fixture foi corrigido para o modelo real e passou no ensaio completo. A criação inicial de alguns seletores de teste também precisou de correção antes da execução final. Os logs intermédios não foram apagados nem convertidos em sucessos.

Uma revisão automática recusou persistir chaves do Supabase local num ficheiro de status. A alternativa implementada passa a configuração por stdin/memória, sem guardar nem imprimir as chaves. Não foram utilizadas credenciais de produção. O script de aceitação recusa endereços fora de `127.0.0.1:54321`.

### Matriz de perfis

| Perfil | PostgreSQL/RLS | Navegador | Auth/API real local |
| --- | --- | --- | --- |
| Administrador da plataforma | Registo privado, AAL2, diretório global, mudança auditada de empresa; AAL1 recusado | Sete páginas administrativas, oito viewports | O teste real de Auth desta auditoria não inscreveu um proprietário de plataforma; sem alegação de aceitação real desse perfil. |
| Administrador da empresa | Empresa própria; gestão limitada; empresa estrangeira recusada | Workspace e editor completos | Login, TOTP real, convites, API e Storage privados. |
| Colaborador | Atribuição/permissões, isolamento e suspensão | Navegação sem relatórios/clientes; criação e lista em três larguras | Convite, aprovação, leitura atribuída e suspensão com JWT existente. |
| Cliente | Snapshot público, resposta autorizada, sem leitura de custos brutos | Lista e detalhe comercial, oito viewports | Validado por SQL e UI sintética; autenticação real de cliente continua por validar em staging. |

As verificações de RLS usam o motor PostgreSQL real com claims controladas. Os ensaios UI usam identidades sintéticas. Os testes Supabase reais usam serviços locais de Auth/PostgREST/Storage/Mailpit. Estes três níveis não são intercambiáveis.

## Pendências fundamentadas para comercialização

| Prioridade | Pendência e evidência | Próximo passo e aceitação |
| --- | --- | --- |
| P2 | Aceitação do ambiente alojado não executada; não existe resultado desta auditoria com os quatro perfis reais em staging. | Repetir criação/edição/aprovação/revisão/resposta/arquivo e MFA no alojamento final, com contas controladas dos quatro perfis; guardar resultados sem dados sensíveis. |
| P2 | Email requer Resend/remetente/domínio/webhook e configuração; o worker existir não comprova entrega. `features.ts` controla disponibilidade UI; `_shared/integration-config.ts` declara requisitos. | Configurar conta/domínio/remetente e segredos por mecanismo seguro; testar destinatário autorizado, entrega, webhook, repetição e erro. Não foi enviado email externo. |
| P2 | Antivírus externo e monitorização de produção não ensaiados. | Validar gateway, timeout, scanner indisponível, EICAR, retries e alertas no ambiente destinado a operar. Rever também o circuito próprio dos ficheiros de chat. |
| P2 | `_shared/integration-config.ts:19` declara billing desativado e provider nulo. Não há operação SaaS de cobrança demonstrada. | Definir o modelo comercial e implementar/validar a integração escolhida, se o serviço for cobrado automaticamente. Não criar cobrança ou subscrições fictícias. |
| P2 | Restauro comprovado em clusters locais separados, mas no mesmo computador; PITR, retenção, cópias externas e RTO/RPO alojados não foram comprovados. | Ensaiar restauro independente no fornecedor, comparar conteúdo/ACL/Storage e medir RTO/RPO; aprovar retenção e alertas. |
| P3 | `App.tsx` continua extenso; existem módulos densos e longa cadeia histórica de migrações. | Extração gradual de coordenação de exports/edição para hooks/domínios, com manutenção dos contratos e regressões. Não reescrever módulos funcionais sem necessidade. |
| P3 | Build: `ManufacturerLibrary` ~506,87 kB minificado / 30,78 kB gzip; entrada principal ~493 kB / 150 kB gzip. O primeiro é lazy. | Medir em rede/equipamento representativos; dividir dados por fabricante se o custo observado justificar. O aviso não prova lentidão no utilizador. |

Não foi feita certificação elétrica, regulatória, legal ou fiscal. Não houve medição de todos os limites monetários máximos combinados, de todos os dispositivos, de chamadas WebRTC reais nem de todas as combinações possíveis de modais/drawers. Não foi demonstrado um botão sem ação nos caminhos exercitados; isso não significa que cada controlo de toda a aplicação tenha sido clicado.

## Classificação por categoria: 0 a 20

Notas atribuídas ao estado local após as correções, e não ao deployment de produção. Cada dimensão vale 0–5: **C** correção/estrutura, **S** segurança e isolamento, **T** evidência de testes, **O** operação/completude. A soma é a nota. O=3 reconhece que há implementação local sem aceitação alojada; O=2 indica dependência externa ou experiência incompleta. Não é uma certificação nem uma percentagem de funcionalidades concluídas.

| Categoria | C | S | T | O | Nota | Fundamentação principal |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Arquitetura frontend/backend | 3 | 4 | 4 | 3 | 14/20 | Domínios e backend transacional; coordenação central ainda extensa. |
| Organização de ficheiros | 3 | 4 | 4 | 3 | 14/20 | Protótipos removidos, organização ainda desigual. |
| Duplicação e código obsoleto | 4 | 4 | 4 | 3 | 15/20 | Oito ficheiros removidos com consumidores verificados; compatibilidade preservada. |
| React Hooks e estado | 4 | 4 | 4 | 3 | 15/20 | Guards/MFA corrigidos, testes de concorrência UI; combinações não exaustivas. |
| Supabase/PostgreSQL/migrações | 4 | 4 | 5 | 3 | 16/20 | Instalação limpa e 76 regressões; rollout alojado pendente. |
| RLS e multiempresa | 4 | 4 | 5 | 3 | 16/20 | Correção da autoridade legada e matriz de acessos negativa/positiva. |
| Autenticação/MFA/sessões | 4 | 4 | 4 | 3 | 15/20 | TOTP real e recuperação local; quatro perfis reais alojados pendentes. |
| Permissões dos perfis | 4 | 4 | 5 | 3 | 16/20 | Backend real e UI por perfil; diferenças de nível de teste documentadas. |
| Empresas e colaboradores | 4 | 4 | 4 | 3 | 15/20 | Convites e suspensão reais locais, sem aceitação comercial alojada. |
| Orçamentos e cálculos | 4 | 4 | 5 | 3 | 16/20 | Exclusões corrigidas e regressões monetárias; extremos combinados não esgotados. |
| Gravação e concorrência | 4 | 4 | 5 | 3 | 16/20 | Lock e conflito entre sessões comprovados, recuperação local existente. |
| Clientes/fornecedores/catálogo | 4 | 4 | 4 | 2 | 14/20 | CRUD/importações/isolamento; integrações externas não demonstradas. |
| Portal do cliente | 4 | 4 | 4 | 3 | 15/20 | Snapshot e resposta protegidos; Auth real de cliente alojado pendente. |
| Chat e notificações | 4 | 4 | 4 | 2 | 14/20 | Chat atual, paginação e desempenho local; WebRTC externo não ensaiado. |
| Documentos/fotografias/anexos | 4 | 4 | 4 | 3 | 15/20 | Storage privado, vínculos e restauro real local. |
| PDF/CSV/Excel | 4 | 4 | 4 | 2 | 14/20 | Contratos e privacidade corrigidos; Excel real e impressão não testados. |
| Segurança de uploads | 4 | 4 | 4 | 2 | 14/20 | Quarentena/RLS existentes; scanner externo sem aceitação. |
| Performance | 4 | 4 | 4 | 2 | 14/20 | Carga local e queries medidas; SLOs alojados não medidos. |
| Responsividade/acessibilidade | 4 | 4 | 4 | 3 | 15/20 | Viewports e axe sem violações nos estados testados; teste manual assistivo pendente. |
| Dependências/vulnerabilidades | 4 | 4 | 5 | 3 | 16/20 | Alerta conhecido corrigido; npm/Deno e lockfiles verificados. |
| Backups/recuperação | 4 | 4 | 4 | 2 | 14/20 | Restauro independente local comprovado; retenção/PITR alojados pendentes. |
| Completude para SaaS comercial | 3 | 4 | 3 | 2 | 12/20 | Núcleo funcional testado; billing, email e operação externa por concluir. |

Não se atribui uma única nota global que oculte estas diferenças.

## Entrega, reprodução e segurança dos artefactos

Código corrigido nesta branch; migração local nova; regressões frontend, SQL e Playwright; logs, JSON e capturas em [output/full-audit-20261205](../output/full-audit-20261205). O manifesto SHA-256 da pasta permite verificar os bytes retidos. Os resultados de segurança originais correspondem à baseline, permanecem imutáveis e não são uma segunda auditoria pós-correção. Não houve revisor humano ou agente independente; foi usada revisão própria e testes.

Comandos principais:

```text
npm run lint
npm run typecheck
npm run test:frontend
npm run build
deno check --no-config --frozen --lock=supabase/functions/deno.lock --node-modules-dir=none supabase/functions/*/index.ts
node scripts/test-quotation-studio-sql.mjs
node scripts/test-quote-concurrent-save.mjs
node scripts/local-independent-recovery.mjs
node tests/e2e/build-notification-fixture.mjs
python tests/e2e/full_audit_regressions.py
python tests/e2e/quotation_studio3.py
python tests/e2e/role_design_review.py
node tests/e2e/build-resilience-fixture.mjs
python tests/e2e/resilience_mfa.py
python tests/package_release_test.py
```

Os scripts de navegador precisam de Playwright, Edge/Chrome e da fixture construída. No Windows desta auditoria foi usado Edge local e Python 3.12. O novo teste grava capturas em `.tools.local/full-audit-current` por omissão; `TERCIS_AUDIT_OUTPUT` permite escolher outro destino, sem sobrescrever automaticamente a evidência histórica. A ferramenta de testes SQL aceita `TERCIS_DOCKER`; o restauro precisa de `docker` no PATH. O ensaio Auth/API/Storage real usa a CLI Supabase 3.5.0, um workdir local e `scripts/local-supabase-acceptance.mjs --stdin --workdir …`, com status JSON passado diretamente por pipe. Não guardar esse status num ficheiro nem colocá-lo nos artefactos.
