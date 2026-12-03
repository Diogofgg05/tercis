# Auditoria do módulo de orçamentos TERCIS

Data: 3 de dezembro de 2026. Trabalho local, sem alterações a produção, envio de emails ou utilização de contas reais.

## Resultado e âmbito

Foram confirmadas e corrigidas falhas de precisão financeira, aceitação de `NaN` pela API e apresentação incompleta do preço unitário. A gravação atómica, o controlo de versões, o isolamento entre organizações, a publicação de snapshots e a ocultação de custos ao cliente foram preservados. Não foi demonstrada uma nova vulnerabilidade explorável de permissões nas fronteiras revistas; isto não certifica a configuração alojada.

Há dois estados de código distintos:

| Estado | Identificação | O que foi revisto |
| --- | --- | --- |
| Baseline reproduzível | `4e86f5e7666ae73204748eb26a287672d50273d7` | Módulo existente, anterior ao Studio 3.0 e à migração visual local |
| Branch independente | `audit/quotes-20261203`; baseline `8b9d70c`, correções `6d24b1f` | Baseline guardada antes de editar código de produto; correções financeiras, regressões, capturas comparáveis e esta auditoria |
| Trabalho local preservado | `design/quotation-studio-3-20261202`, alterações ainda não entregues | Seis separadores Studio, BOM, conjuntos, simulação, configurações de quadros, histórico e Design System em curso |

A branch de auditoria encontra-se em `.tools.local/worktrees/quotes-audit-20261203/`. O checkout principal conservou as alterações de design e recebeu também as correções financeiras. As proteções específicas de catálogo/conflito Studio estão no checkout principal, pois esses componentes ainda não existem na baseline da branch independente.

Para revisão dessas alterações adicionais, foi conservado um [patch das correções sobre o snapshot Studio](assets/quote-audit-20261203/studio-wip/audit-fixes.patch), com [hashes dos ficheiros anteriores e posteriores](assets/quote-audit-20261203/studio-wip/audit-fixes.json). O patch refere-se ao WIP capturado, não à revisão `4e86f5e`; a cópia local já contém essas correções.

Não foi iniciado outro redesign nesta auditoria. As alterações visuais limitam-se à precisão dos valores e à correção do contraste do documento comercial. O Design System local ainda tem regressões e não deve ser apresentado como concluído.

## Baseline e evidência

A [baseline anterior às correções](auditoria-orcamentos-baseline-2026-12-03.md) contém comandos, resultados, imagens originais e limitações. O [manifesto final](assets/quote-audit-20261203/verification.json) inclui os hashes SHA-256 dos artefactos conservados.

| Verificação | Antes | Branch corrigida | Studio local preservado |
| --- | --- | --- | --- |
| Testes frontend | 131 passaram | 135 passaram | 149 passaram |
| TypeScript, lint e build | Passaram | Passaram | Passaram |
| Migrações e regressões SQL | 79 / 69 | 80 / 70 | 81 / 71 |
| Navegador | 50 capturas, 6 resoluções | Mesmas 50 capturas | 62 auditorias, 8 resoluções |
| Erros JavaScript observados | Zero | Zero | Zero |
| Overflow horizontal da página nos cenários medidos | Zero | Zero | Zero |
| Acessibilidade automática | Contraste falhou em 2 estados de pré-visualização | Zero violações nesses 50 estados | Contraste falha em 4 estados; suite global **não passou** |

Os testes de navegador renderizam componentes React e CSS compilado reais, mas substituem Auth e transporte por fixtures sintéticas. A matriz Studio percorre CSV e XLSX reais, confirmação de custos, grupos, duplicação/ordem de linhas, conjuntos, simulação com confirmação, quadros, histórico, pré-visualização, submissão e preparação de email. As asserções funcionais chegaram à verificação final de acessibilidade; a falha nessa verificação é conservada no [resultado Studio](assets/quote-audit-20261203/studio-wip/result.json).

Os testes SQL executam PostgreSQL e RLS reais com stand-ins de Auth/Storage. Não constituem teste de Supabase Auth/MFA nem de Storage alojado. Duas ligações PostgreSQL concorrentes foram ensaiadas: a segunda aguardou o bloqueio e recebeu `40001`, mantendo o cabeçalho, linhas e incremento único da primeira: [resultado](assets/quote-audit-20261203/after/concurrent-save.json).

O restauro local entre dois clusters preservou dados, políticas, funções, proprietários e permissões. Após as correções, 30 leitores executaram 38 156 transações sem falhas: [resultado SQL](assets/quote-audit-20261203/after/sql.json). Estes números descrevem este ensaio local, não a capacidade do alojamento.

## Componentes e responsabilidades

| Ficheiro / componente | Responsabilidade e fronteira |
| --- | --- |
| `src/App.tsx` / `handleSave`, `handleTransition` | Orquestra documento ativo, gravação, releitura, navegação, recuperação, conflito, arquivo e transições |
| `src/hooks/useBudgetFeed.ts` | Feed por conta/organização, cursores, filtros, invalidação de respostas antigas e recuperação de erros |
| `src/views/BudgetList.tsx` | Tabela, cartões, agrupamento por estado, filtros, seleção, CSV, menus e abertura da consulta |
| `src/views/BudgetEditor.tsx` | Estado do editor, catálogo, validação, atalhos, secções, resumo e confirmação de transições |
| `src/components/budget-editor/EditorFields.tsx` | Seleção de catálogo e compromisso da quantidade decimal; na baseline também tabela de linhas |
| `src/components/budget-editor/FinancialSummary.tsx` | Resumo, IVA e métricas internas; usa cálculo partilhado no Studio |
| `src/views/BudgetDetail.tsx` | Consulta interna e cliente; ações autorizadas, anexos privados internos, histórico e preparação de email |
| `src/components/BudgetConsultationDialog.tsx` | Drawer/modal reutilizado em orçamentos, clientes, relatórios e mensagens; protege contexto e respostas assíncronas |
| `src/components/QuotePanels.tsx` | Identificadores, nomes, séries, duplicados e navegação entre quadros |
| `src/components/BudgetAttachments.tsx` | Seleção, upload, progresso, paginação, quarentena, descarga e visualização privada |
| `src/components/BudgetPhotoGallery.tsx` | Galeria das imagens autorizadas da proposta |
| `src/components/QuotePreview.tsx`, `src/lib/quoteDocument.ts`, `src/pdf.ts` | Um documento comercial escapado para pré-visualização e impressão/PDF |
| `src/components/QuoteHistory.tsx` | Publicações e transições confirmadas, com paginação por cursor |
| `src/components/QuoteEmailDelivery.tsx` | Destinatário da empresa, confirmação e estado da fila; entrega depende de webhook |
| `src/lib/budgetRead.ts`, `budgetSave.ts`, `commercialReceipts.ts` | Leitura coerente, contratos RPC compatíveis e confirmação exata de ID/versão/estado |
| `src/lib/budgetValidation.ts`, `budgetItems.ts`, `budgetNumbers.ts` | Regras de submissão, inserção de linhas e contrato numérico partilhado do frontend |
| `src/lib/budgetConflict.ts`, `draftRecovery.ts` | Escolhas explícitas de conflito e cópias locais por conta/organização/separador |
| `src/domain/budget-actions.ts`, `workflow.ts` | Capacidades da interface e transições permitidas; a autoridade final continua no servidor |
| `src/calc.ts`, `_shared/decimal.ts` | Motor decimal comum ao editor, consulta, PDF e worker; arredondamentos de unidade, linha e IVA |
| Migrações Supabase de gravação, workflow, portal, MFA, anexos e outbox | Transações, bloqueio otimista, RLS, snapshots, privacidade, quarentena e idempotência |
| Edge Functions `quote-email-worker`, `quote-email-webhook`, `attachment-scan-worker` | Operações de serviço com segredos e contratos específicos; não foram ativadas nem invocadas em produção |

Componentes adicionais do Studio local:

| Componente | Responsabilidade |
| --- | --- |
| `src/quotation/StudioItems.tsx` | Grelha de linhas, grupos, seleção, alterações em lote, colunas e menus |
| `BomImport.tsx`, `bom.ts`, `catalogLookup.ts` | CSV/XLSX, mapeamento, correspondência, limites e confirmação explícita de referência/custo |
| `MaterialSets.tsx` | Conjuntos pessoais na organização, inseridos com custos por reconfirmar |
| `Profitability.tsx`, `studio.ts` | Custos classificados, margem ponderada e simulação isolada antes de aplicar |
| `PanelSpecifications.tsx` | Dimensões declaradas, horas, ligação à BOM e representação 2D sem certificação técnica |
| `StudioHistory.tsx` | Revisões persistidas e comparação entre duas versões |
| `ItemTechnicalDetails.tsx`, `QuotationPhoto.tsx` | Identificação técnica e fotografia verificada/de família, identificada como tal |
| `useStudio.ts` | Deteção de capacidades da instalação; ausência da migração não confirma funcionalidades novas |

## Problemas confirmados e corrigidos

| ID / prioridade | Origem estrutural | Impacto demonstrado | Correção e evidência |
| --- | --- | --- | --- |
| F01 — Alta | `validateBudget` verificava precisão das percentagens, mas não do custo; inputs `step=0.0001` não impedem digitar mais casas. SQL convertia diretamente para `numeric(14,4)` | Custo 1,23445, acréscimo 20%, quantidade 10 000: **14 813,00 € → 14 814,00 €** após gravação | Validação de quatro casas no editor, inserção e RPC **antes** do cast. [Antes](assets/quote-audit-20261203/baseline/financial-client.json), [PostgreSQL](assets/quote-audit-20261203/baseline/financial-postgres.json) |
| F02 — Alta | O contrato de gravação aceitava quantidades com precisão superior a `numeric(10,3)`; podia receber valores de recuperação, cliente antigo ou chamada direta | Quantidade 0,5015 a 1000 €: **501,50 € → 502,00 €**. O campo normal da UI já comprometia a quantidade a três casas; esta reprodução é do contrato/validação, não de uma quantidade de quatro casas persistida por esse campo | Rejeição explícita de precisão/limites no frontend e SQL; regressão confirma rollback de cabeçalho, versão, quadros e linhas |
| F03 — Alta | Taxa de IVA sem validação de escala; `numeric(5,2)` arredondava no servidor | 23,005% sobre 10 000 €: **12 300,50 € → 12 301,00 €** | Contrato de duas casas, `step=0.01`, erro associado ao campo e foco para correção; [teste de browser](assets/quote-audit-20261203/after/financial-inputs.json) |
| F04 — Alta | `QuantityField` usava `Math.round(valor*1000)/1000` fora do motor decimal | Digitar `0,5015` comprometia **0,501**; PostgreSQL/motor comum arredondam para **0,502** | `commitBudgetQuantity` usa o motor decimal comum; teste real do input confirmou 0,502 |
| F05 — Alta | Comparações SQL `>=0` não excluem `numeric NaN`; a RPC e as constraints anteriores aceitavam o valor especial | Uma chamada autorizada com custo `"NaN"` foi gravada e a consulta financeira devolveu total `"NaN"` | RPC rejeita números não finitos; constraint protege também escrita direta na tabela. [Reprodução anterior](assets/quote-audit-20261203/after/before-nonfinite-postgres.json), [regressão SQL](../tests/sql/quote_numeric_contract_regression.sql) |
| F06 — Média | `formatCurrency` de duas casas era usado tanto para totais como para preços unitários de quatro casas, em editor, consulta e documento | 1000 × preço calculado 0,1234 apresentava unitário **0,12 €**, com total **123,40 €**; a conta visível não era reproduzível pelo cliente | `formatUnitPrice` mantém até quatro casas; totais continuam a cêntimos. [Captura](assets/quote-audit-20261203/after/unit-price.png) e impressão real A4 verificadas |
| F07 — Média, Studio | `BudgetEditor.searchCatalog` descartava `total` de uma página de 50 resultados; BOM/ficha interpretavam a lista como completa | Não era possível garantir unicidade: uma segunda correspondência podia estar numa página omitida | `completeCatalogCandidates` recusa conjuntos incompletos. É uma proteção que pode pedir identificação mais específica; a pesquisa exata paginada continua proposta, não implementada |
| F08 — Média, Studio | `ItemTechnicalDetails` aceitava referência **ou** código, mesmo existindo referência de fabricante na linha | Um código interno reutilizado podia abrir ficha com referência diferente | Referência do fabricante passa a ter precedência; código só é usado quando não existe referência. Teste cobre código igual com referência errada |
| F09 — Média, Studio | `mergeBudgetConflict` permitia escolher itens, quadros e metadados independentemente, conservando ligações da versão descartada | O resultado podia falhar `validateStudio` e bloquear a gravação/recuperação coerente | Mantém escolhas válidas e elimina apenas ligações a itens/quadros retirados. Teste confirma versão remota, ausência de mutação da cópia local e metadados válidos |
| V01 — Média | `QUOTE_DOCUMENT_STYLES` usava `#777` e `#888` para texto pequeno sobre branco | Contraste 4,47:1 e 3,54:1; falhas em pré-visualização desktop e móvel | Texto secundário corrigido para `#5f5f5f`. Mesmas 50 capturas passaram sem violações automáticas |

A migração nova é `supabase/migrations/20261203185815_quote_numeric_input_contract.sql`, criada pela CLI e testada localmente. Mantém a assinatura e a autorização `SECURITY INVOKER`, o bloqueio `FOR UPDATE`, o controlo de versão e a transação de substituição de linhas. A alteração ao corpo da gravação existente é uma chamada de preflight numérico. Não muda a fórmula de cálculo nem migra preços históricos.

A migração **não foi aplicada ao Supabase alojado**. Se existirem valores `NaN` históricos, a constraint interrompe a instalação para diagnóstico; não os transforma silenciosamente em zero. Antes de instalar, o operador deve identificar/corrigir com base documental linhas cujo `quantity`, `unit_cost`, `margin` ou `discount`, convertido a texto, seja `NaN`, `Infinity` ou `-Infinity`.

## Problemas estruturais e funcionais por resolver

| Prioridade | Ficheiro / componente | Causa, impacto e solução proposta |
| --- | --- | --- |
| Alta para entrega visual | `src/design/tercis-ui.css:104,174`, `src/quotation/studio.css:42`, `src/design/tercis-ui.tokens.json` | O remapeamento global de cores aplica `subtle` em fundo escuro e `on-primary-muted` sobre `secondary`. Onze pares de tokens validados não cobrem todas as combinações renderizadas. Há quatro estados com `color-contrast`: lista, resumo, consulta submetida e compositor de email. Definir tokens por superfície e estados reais, retirar `!important` conflituosos e repetir a matriz. **Não corrigido nesta auditoria.** |
| Média | `src/quotation/MaterialSets.tsx:17` | Paginação por offset (`range(sets.length,...)`) sobre uma coleção que admite inserção/eliminação. Eliminar um conjunto já carregado noutra sessão pode deslocar a página e omitir uma linha; a deduplicação não recupera o salto. Migrar para cursor estável `(created_at,id)`. Não foi reproduzido em contas alojadas |
| Média | `src/quotation/StudioHistory.tsx:26` | A comparação mostra cinco campos de cabeçalho e diferenças de linhas; não apresenta diferenças de cliente, IVA, documento comercial, grupos ou configurações de quadros. O snapshot existe, mas a vista não fornece uma comparação completa. Construir diff explícito dos campos públicos/internos autorizados |
| Média | `src/views/BudgetEditor.tsx` / catálogo | O seletor continua limitado à primeira página de 50 resultados por pesquisa. O novo bloqueio evita falsas correspondências em BOM/ficha, mas não torna a seleção paginada. Criar pesquisa exata por código/referência e uma seleção paginada com total e estado de erro |
| Média | `src/lib/budgetRead.ts` / `readClientQuoteFeed` | O portal passou a ler todas as páginas antes de aplicar filtros localmente. Isso recupera o histórico para além de 500 documentos, mas faz o custo de cada atualização crescer com o histórico. Paginar também a UI do cliente e calcular agregados no servidor; preservar acesso às versões publicadas |
| Média | `src/components/QuoteEmailDelivery.tsx` | Apenas cinco envios são carregados e não há navegação para anteriores. A entrega real continua desativada. Indicar que são os últimos cinco e disponibilizar histórico paginado quando o serviço for ativado |
| Média | `src/App.tsx` | A baseline concentra 970 linhas com dados, recuperação, operações, permissões e navegação; a validação de itens é parcialmente repetida em `handleSave`. Extrair um controlador de documento e hooks de gravação/transição sem remover a confirmação do servidor nem os guards de revisão |
| Média | `src/lib/budgetItems.ts` | Importa tipos de uma view (`views/BudgetEditor`). É acoplamento inverso de domínio à interface, embora o import seja apagado na compilação. Referenciar os tipos canónicos em `src/types.ts` |
| Média | CSS global importado em `src/main.tsx` | A baseline importa 19 folhas globais, com tokens, utilitários e várias redefinições das mesmas classes; o WIP acrescenta outras camadas. A baseline de `design/tercis-ui.css` tem 4205 linhas. A ordem/especificidade é parte implícita do comportamento. Consolidar componentes por responsabilidade e uma camada de tokens; evitar acrescentar mais overrides |
| Baixa | `src/components/BudgetList.tsx`, `ItemsTable.tsx`, `ComponentSelect.tsx`; `SummaryCard` da baseline | Implementações antigas sem consumidores encontrados no grafo de imports da aplicação. Coexistem com versões ativas em `src/views` e `budget-editor`. Remover após confirmar os pontos de entrada, preservando a implementação ativa. `SummaryCard` já foi retirado no WIP; não é uma tarefa restante nessa versão |
| Baixa | `package.json` | `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities` e `recharts` não têm imports encontrados em `src`; ordenação e gráficos atuais usam outras implementações. Candidatos a remoção com atualização do lockfile e build. Radix, cmdk, framer-motion e read-excel-file têm consumidores e não foram classificados como desnecessários |
| Baixa | `tercis_catalog_page_v4`, migração `20261126194736...`, linha de pesquisa | `ILIKE '%'||v_query||'%'` interpreta `%` e `_` como padrões; a pesquisa de orçamentos/diretório já trata estes símbolos literalmente. Uniformizar o contrato de pesquisa do catálogo. É comportamento estático confirmado no SQL; não é injeção SQL |
| Baixa | `_shared/decimal.ts` / limites monetários | O motor faz operações racionais, mas devolve `number`. Combinações extremas dos limites dos campos podem exceder a representação exata de cêntimos. Definir um limite monetário global justificado ou transportar valores decimais/cêntimos como strings/inteiros até apresentação. Não foi medida uma falha num orçamento real de dimensão habitual |
| Baixa | `.github/workflows/tercis-quality.yml` | O disparo automático enumera branches antigas e PRs para `main`; as branches de design/auditoria não são abrangidas por padrão. Rever os triggers. Os checks desta auditoria foram executados localmente; não se declara CI remoto aprovado |

Não foi feita uma nova pesquisa de advisories ou um `npm audit` em rede. A antiga lista de 21 avisos não foi reutilizada como diagnóstico desta revisão.

## Layout, controlos, cartões e responsividade

| Superfície | Observação confirmada / origem | Proposta |
| --- | --- | --- |
| Lista de orçamentos | Tabela, cartões e agrupamento funcionam; filtros, menus e drawer não excederam o viewport. No WIP há contraste insuficiente na navegação escura | Preservar os três modos, a seleção e os filtros por ID. Corrigir papéis cromáticos antes de alterar densidade |
| Visão geral | Campos têm larguras definidas, mas, quando a rail é fechada, a informação de cliente em duas colunas e os cartões comerciais ocupam uma superfície muito larga com zonas pouco usadas | Definir largura útil por tarefa; agrupar identidade/contacto em linhas compactas, mantendo campos longos legíveis |
| Quadros elétricos | `BudgetEditor` empilha `QuotePanels` horizontal e `PanelSpecifications` em cartões de largura total. Com um quadro, a tarjeta ocupa cerca de 272 px e o resto do primeiro cartão fica vazio | Lista de quadros numa coluna e configuração do selecionado na outra; formulário e representação dimensional em grelha. [Captura real](assets/quote-audit-20261203/studio-wip/panels-1440.png) |
| Artigos | Há duas implementações de tabela na baseline; a ativa mantém a edição financeira dentro de um disclosure. O Studio oferece grelha editável, colunas opcionais e grupos | Manter uma tabela reutilizável e um contrato comum de editores de célula, precisão, foco e erro. Preservar scroll localizado; não comprimir descrições até ficarem ilegíveis |
| Resumo financeiro | Baseline mistura cartão escuro, ações azuis e total verde. WIP usa cores de marca, mas texto secundário do total falha contraste sobre `secondary` | Variantes explícitas de superfície clara/escura, texto correspondente e uma ação principal por tarefa. Não acrescentar um segundo resumo independente |
| Cartões e notas | `FormSection`, `.tercis-card` e `.quote-editor-card` têm definições/sobrescritas diferentes; notas podem ficar dentro de outro cartão e repetir cabeçalhos/padding | API única de Card com header/body/footer e variante compacta; notas como secção discreta, sem cartões aninhados |
| BOM e conjuntos | As janelas têm limites, erro e confirmação; não foi observado overflow de página nos cenários percorridos. A pesquisa incompleta agora interrompe a correspondência | Mensagem contextual com referência e solução; pesquisa exata completa em vez de contornar o bloqueio |
| Pré-visualização | Mesmo HTML do PDF e custos internos excluídos. Contraste da baseline corrigido e preço unitário agora reproduzível | Preservar template comum. Melhorar leitura/zoom sem apresentar um HTML estático como se fosse uma paginação PDF interativa |
| PDF | Impressão real de 1 e 60 linhas produziu 1 e 3 páginas A4; todas foram renderizadas e revistas, com cabeçalhos repetidos, paginação, referências e totais intactos | A página final de 60 linhas contém totais/condições e bastante área livre; avaliar compactação do bloco de conclusão sem separar valores nem cortar linhas |
| Móvel/tablet | 360/390/768/1024 px na baseline e 360 a 1920 px no Studio não apresentaram overflow horizontal de página. Isso não prova toda a combinação de conteúdo/zoom | Testar textos extremos, teclado virtual e aparelhos reais; manter alvos de toque confortáveis e ordem de foco. Não atribuir ao código sobreposições que não foram reproduzidas |
| Aspeto default | Não foi confirmado um ecrã principal inteiramente sem CSS. A fragilidade observada é a aplicação inconsistente de classes/tokens e a coexistência de componentes antigos | Normalizar Button, Input, Select, Table, Badge, Tabs, Menu, Modal, Drawer e Notification por variantes; conservar semântica nativa e acessibilidade |

![Quadros: espaço estrutural excessivo no WIP](assets/quote-audit-20261203/studio-wip/panels-1440.png)

![Preço unitário corrigido no documento público](assets/quote-audit-20261203/after/unit-price.png)

## Segurança, concorrência e comportamentos preservados

A revisão de segurança usou a skill `codex-security:security-scan`, num scan local Standard `67a22eb1-85a7-4390-98f1-dcb49308b502`, concluído para a revisão `4e86f5e`. O [relatório gerado](<C:/Users/Diogo/.codex/state/plugins/codex-security/scans/quotes-audit-20261203/4e86f5e7666ae73204748eb26a287672d50273d7_20261203T175857Z_59773016/report.md>) e os [resultados canónicos](<C:/Users/Diogo/.codex/state/plugins/codex-security/scans/quotes-audit-20261203/4e86f5e7666ae73204748eb26a287672d50273d7_20261203T175857Z_59773016/findings.json>) registam o âmbito e as limitações. O scan não teve revisor independente. A contagem final de tokens não está disponível: a observação do plugin era parcial e assinalava o turno ainda em curso.

Foram seguidas as fronteiras de conta/organização/MFA, feed publicado, gravação/transições, documento/CSV, Storage/quarentena, outbox/webhook, recuperação local e segredos no código. Não foram usadas credenciais descobertas nem contactados serviços para as testar. O aviso do scan sobre alteração do working tree corresponde a artefactos de QA gerados; os ficheiros de produto mantiveram-se sem diff durante a revisão de segurança, que terminou antes das correções.

Comportamentos verificados a preservar:

- PostgreSQL aplica RLS por organização e pai; funções privilegiadas verificam ator, estado, organização e AAL2 onde exigido. Guards da UI não substituem isto.
- Gravação de cabeçalho/linhas numa transação com `FOR UPDATE` e versão esperada; falhas não apagam as linhas anteriores.
- Confirmação de ID/versão, releitura dos valores persistidos e conservação de alterações feitas durante uma gravação. [Teste de workflow](assets/quote-audit-20261203/after/workflow-browser.txt).
- Após submeter, consulta sem campos comerciais editáveis nem botão Guardar; voltar a um estado editável repõe o editor.
- Cópias locais por utilizador, organização, demo e separador; apagar uma confirmação não elimina uma cópia posterior.
- Cliente lê snapshots publicados por RPC própria, com preços finais e sem custo, acréscimo ou notas internas; resposta histórica deixa de estar disponível quando a versão deixa de poder responder.
- Diretório histórico com clientes inativos e atalho por ID; portal sem o antigo corte silencioso de 500 propostas; pesquisa literal de orçamentos e diagnóstico distinto para `PGRST200`.
- Anexos privados, caminhos imutáveis, quarentena e leitura condicionada a scan limpo; o ensaio local não confirma que o scanner alojado esteja operacional.
- Destinatário confirmado na ficha da empresa, snapshot imutável, fila idempotente, worker de serviço e webhook assinado; colocar na fila não significa entrega.
- Rascunhos no sino de notificações e ausência de um botão normal de atualização manual. Retentar um erro e carregar a página seguinte continuam ações necessárias.

## Instalação e trabalho seguinte

1. Rever/instalar a migração financeira num ambiente autorizado, depois de verificar possíveis dados não finitos. Nesta tarefa só foi aplicada em bases descartáveis locais.
2. Corrigir os quatro estados de contraste do Studio e consolidar os papéis de superfície do TERCIS UI antes de voltar a alterar layouts.
3. Reestruturar a página de quadros e os cartões/formulários com os problemas de espaço comprovados. Preservar ficheiros, cálculos, permissões e confirmação do servidor.
4. Completar pesquisa exata/paginação do catálogo, cursor de conjuntos e comparação integral de versões.
5. Validar em staging com contas reais: login/MFA, permissões, gravação concorrente, portal e Storage. Só depois configurar/ensaiar emails com remetente e destinatário autorizados.

O resultado desta auditoria é uma baseline verificável, correções locais testadas e um backlog concreto. A versão publicada, o staging e os serviços externos não foram validados nem alterados.
