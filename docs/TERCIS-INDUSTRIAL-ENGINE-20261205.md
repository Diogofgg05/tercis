# Motor industrial — implementação e evidências

Branch: `feat/advanced-industrial-engine-20261205`. Baseline: `031a84d`.
Auditoria inicial: fetch de origin; 686 commits à frente e nenhum atrás de
origin/main. A branch de design contém a auditoria e o editor mais recentes.
Não foram alterados recursos alojados ou bases de dados de produção.

## Inventário antes das alterações

| Área | Código real / responsabilidade | Estado inicial e lacuna |
| --- | --- | --- |
| Composição | `CommercialComposition.tsx`, `_shared/commercial.ts` | Grupos, suborçamentos, opcionais, alternativas internas e ajustes globais existentes. Falta autorização de escolha pelo cliente. |
| Editor | `BudgetEditor.tsx`, `StudioItems.tsx` | Edição inline, pesquisa, seleção, duplicação, atalhos, paginação visual; limite de 5000 linhas. |
| Quadros | `panelWorkspace.ts`, `PanelSpecifications.tsx` | Múltiplos quadros, modelos, zonas, custos, anexos privados e rastreabilidade existentes. |
| Gravação | `save_budget_atomic`, `save_quotation_composition`, `App.tsx` | Transação, lock, versão esperada e releitura após commit existentes. |
| Templates | `DocumentTemplates.tsx`, `templateContent.ts` | Pessoais; conteúdo integral. Falta partilha por empresa, tipo de projeto e escolha do conteúdo. |
| Duplicação | `budget-drafts.ts` | Copiava cliente para gestores e condições antigas; precisa de defaults seguros e reconfirmação. |
| Financeiro | `_shared/decimal.ts`, `studio.ts`, SQL comercial | Decimal e arredondamentos existentes. Falta preço para margem alvo e separação explícita direto/indireto. |
| Fornecedores | catálogo comercial, ligações interempresa | Não existe comparação de ofertas com escalões, validade, frete e snapshot de custo na linha. |
| Serviços | linhas e grupos de mão de obra/programação/montagem | Falta catálogo de taxas horárias, especialidade e proveniência; engenharia, instalação e ensaios sem categorias próprias. |
| Aprovações | `tercis_transition_quote`, estado e auditoria SQL | Fluxo existente, mas sem limites por âmbito nem revisões técnicas/financeiras independentes. |
| Publicação | `tercis_portal.quote_records`, snapshots de envio | Projeção explícita sem custos; cópias imutáveis existentes. Falta configuração aceite de alternativas autorizadas. |
| Documentos | `quoteDocument.ts`, `pdf.ts`, composer e worker | PDF, preview, exportação, fila idempotente e callbacks existentes. Falta biblioteca de apresentação; envio real depende de fornecedor/domínio configurado. |
| Segurança | RLS, `tercis_studio_assurance`, MFA e Storage privado | Preservar fronteira empresa/cliente e verificar todas as novas superfícies. |

## Baseline executada

- Typecheck: passou.
- Frontend: 171/171 passaram.
- Regressões SQL existentes: passaram na base descartável PostgreSQL.
- Resultados brutos temporários: `.tools.local/industrial-baseline-*.log`.

## Regras de implementação

- Os novos custos são dados fornecidos pela empresa, nunca disponibilidade ou
  preços inventados. Histórico append-only; snapshots privados por versão.
- Frete é uma linha explícita, no máximo uma por oferta e orçamento; nunca
  acrescido simultaneamente ao custo unitário.
- Horas são a quantidade de uma única linha; não somar novamente horas dos quadros.
- Aprovação vinculada ao conteúdo e às regras comerciais correntes; mudança de
  conteúdo exige nova aprovação. O backend é a autoridade.
- Reutilização não transporta cliente, identidade, série, anexos ou datas antigas.
- Testes locais com dados sintéticos não equivalem a validação alojada ou entrega
  real de email. Nenhum requisito fica marcado como concluído sem evidência.

## Evidências finais

Concluído localmente em 06/12/2026. Não equivale a uma publicação ou certificação
de prontidão para produção. Evidências em `output/industrial-engine-20261205/`.

| Verificação | Resultado | Evidência |
| --- | --- | --- |
| Typecheck, lint e tokens | Passaram | `logs/types.log`, `logs/lint.log`, `logs/ui.log` |
| Frontend | 184 testes passaram | `logs/tests.log` |
| Migrações e SQL/RLS | 87 migrações numa base limpa; 80 suites passaram | `logs/sql.log` |
| Edge Functions | 6 funções verificadas por Deno 2.9.6, saída 0 | `logs/deno.log` |
| Build | Passou; aviso de dimensão de chunks mantido | `logs/build.log` |
| Concorrência | Duas gravações e duas aceitações em sessões PostgreSQL independentes; segundo pedido rejeitado com `40001` | `concurrent-save.json` |
| Navegador industrial | 7 verificações funcionais e 6 auditorias axe, sem violações nos estados inspecionados | `browser/results.json` |
| Regressões do editor | 12 verificações funcionais, 62 auditorias axe e 8 viewports | `quotation-regressions/results.json` |
| Escala | 5000 linhas com snapshots de taxas, gravação e leitura integrais, totais reconciliados | `tests/sql/industrial_source_scale.sql` |
| CPU local | Mediana de aproximadamente 57 ms para análise de 5000 linhas, 5 amostras após aquecimento | `performance.json` |

Os testes de navegador usam componentes de produção, Edge real e transporte
sintético. Os testes SQL usam PostgreSQL real descartável, as migrações e ACL/RLS
reais, com substitutos locais de Auth/Storage. Não são testes de disponibilidade,
latência ou entrega num serviço alojado. O benchmark mede CPU, sem rede.

## Matriz completa de funcionalidades

“Preservado” identifica implementação já existente, verificada nas regressões.
“Acrescentado” identifica código desta branch. Os testes indicados estão em
`tests/frontend/` ou `tests/sql/`, salvo indicação de navegador.

| Requisito | Estado | Implementação e evidência |
| --- | --- | --- |
| Templates completos | Preservado e melhorado | `DocumentTemplates.tsx`; captura canónica pelo servidor; `full_quote_templates.sql` |
| Templates por empresa | Acrescentado | `scope=company`, escrita por gestor com MFA, leitura interna da mesma empresa; RLS na migração industrial |
| Templates por tipo de projeto | Acrescentado | `project_type`, pesquisa no servidor e paginação; `DocumentTemplates.tsx` |
| Escolha dos dados reutilizados | Acrescentado | Artigos/estrutura, quadros, condições e notas selecionáveis; `QuoteReuseDialog.tsx`, `templateContent.ts`, navegador |
| Duplicação de propostas | Melhorado | Cliente, contactos, IDs, séries, datas e publicação limpos; preços por confirmar; `budget-drafts.test.mjs`, `industrial-engine.test.mjs` |
| Grupos reutilizáveis | Acrescentado | Conjuntos inseridos como grupos com nome e classificação; `MaterialSets.tsx`, `BudgetEditor.tsx`, coluna `group_kind` |
| Conjuntos de materiais | Preservado e melhorado | Biblioteca pessoal da empresa, até 500 linhas por conjunto; nova confirmação de custos e reposição das condições antigas |
| Configurações reutilizáveis de quadros | Preservado e melhorado | Modelos privados; novos IDs, sem séries/anexos herdados e sem duplicar o frete de uma oferta; `panel-workspace.test.mjs` |
| Orçamento principal e suborçamentos | Preservado | Hierarquia de secções; `CommercialComposition.tsx`, `commercial_composition.sql` |
| Grupos e materiais | Preservado | `StudioItems.tsx`, atribuições persistidas e subtotais; regressões do editor |
| Serviços e mão de obra | Melhorado | Catálogo de taxas e linha única por horas; custos e venda independentes; `industrial.ts` |
| Engenharia, programação, montagem, instalação e ensaios | Acrescentado/completado | Classificações explícitas no frontend e validador SQL; testes financeiros e de escala |
| Transporte e deslocações | Preservado e melhorado | Grupos próprios; frete explícito por oferta com índice único por orçamento; nenhum frete distribuído implicitamente |
| Consumíveis e custos indiretos | Preservado e melhorado | Classificações e separação explícita direto/indireto; `quotationAnalysis`, `tercis_industrial_financials` |
| Subtotais por grupo, quadro e suborçamento | Preservado | Mesma inclusão comercial e arredondamentos; testes de composição e quadros |
| Materiais opcionais | Preservado | Identificados fora do total principal quando não selecionados; PDF/email respeitam inclusão |
| Alternativas comerciais internas | Preservado | Uma escolha por alternativa, validação de hierarquia e atribuições |
| Escolha autorizada pelo cliente | Acrescentado | `client_selectable`, preview privado no servidor, CAS e revalidação das políticas/autoridade sobre o total escolhido |
| Configuração efetivamente aceite | Acrescentado | Configuração persistida e snapshot `accepted_quote`; proposta `sent_quote` anterior preservada; `industrial_customer_configuration.sql` |
| Vários fornecedores por componente | Acrescentado | Ofertas por referência e marca; ligação opcional validada ao catálogo privado da empresa |
| Aquisição, descontos, mínimos e escalões | Acrescentado | `industrial_cost_records`, quatro casas decimais, mínimos e escalões ordenados; `advanced_industrial_engine.sql` |
| Prazo de entrega e validade | Acrescentado | Prazo desconhecido permanece desconhecido; datas obrigatórias e bloqueio de preços expirados em novas gravações/submissões/envios |
| Histórico de custos | Acrescentado | Registos sem UPDATE/DELETE concedidos ao utilizador; nova revisão pode indicar `supersedes`, validado na mesma empresa/componente |
| Comparação de fornecedores | Acrescentado | Valores registados, custo líquido pela quantidade, frete separado, filtros e paginação; cartões mobile e tabela desktop |
| Snapshots de custos | Acrescentado | `cost_source` canónico carimbado no servidor e preservado nas versões; snapshot enviado pelo cliente não é aceite como autoridade |
| Custo e venda horária | Acrescentado | `unit_cost` e `unit_sale` independentes; suporta custo zero e venda positiva; quantidade em horas |
| Categoria, especialidade e responsável | Acrescentado | Metadados privados da taxa; classificação na proposta e no histórico da fonte |
| Acréscimo, desconto e margem dos serviços | Completado | Condições inline existentes aplicadas à base de venda, lucro sempre contra custo; cálculo comum ao documento e email |
| Proteção contra dupla contagem | Melhorado | Horas não somadas novamente aos custos do quadro; frete único e proteção na duplicação de linhas/quadros |
| Diretos, indiretos e custo total | Completado | Apenas linhas incluídas; arredondamento de custo por linha e soma decimal |
| Venda líquida, lucro e margem | Preservado e melhorado | Aritmética decimal comum e validação no servidor; preços horários independentes incorporados |
| Acréscimo sobre custo e descontos | Preservado | Percentagens distintas da margem sobre venda; desconto efetivo combina ajustes por artigo e globais |
| IVA e total comercial | Preservado | IVA arredondado sobre a soma líquida; consistência em editor, SQL, portal, PDF e email |
| Precisão e valores extremos | Melhorado | Operações globais sem conversões intermédias para float; rejeição atómica quando JSON/Number perderia cêntimos ou precisão unitária |
| Simulador de rentabilidade | Preservado | Cenário independente, confirmação antes de aplicar; regressão do editor |
| Preço para margem alvo | Acrescentado | Divisão decimal e subida ao cêntimo; custo zero usa mínimo de 0,01 € para margem definida; frontend e função SQL |
| Limites por empresa/categoria/produto/projeto | Acrescentado | Políticas com histórico; categoria e produto exatos, marca distinguida; `industrial_rules_regression.sql` |
| Revisão comercial, técnica e financeira | Acrescentado | Pareceres imutáveis vinculados a conteúdo, regras e ronda de submissão; MFA obrigatório |
| Limites de autorização | Acrescentado | Etapas e teto por responsável; limiares da proposta exigem revisão financeira; alternativa mais cara revalida o teto do revisor |
| Envio ao cliente | Preservado | Fluxo existente e snapshot de publicação, sem transformar um envio de frontend num estado de entrega de email |
| Aceitação e rejeição | Preservado e melhorado | Resposta por cliente autorizado, versão publicada e motivo de rejeição; aceitação com configuração autorizada |
| Pedido de alterações | Preservado | Motivo obrigatório e histórico; `quote_response_history_regression.sql` |
| Revisão e reenvio | Preservado e melhorado | Nova ronda invalida pareceres antigos mesmo com conteúdo igual; snapshot enviado anterior intacto |
| Expiração | Preservado | Datas verificadas no servidor; não aceita/envia proposta expirada; `commercial_integrity_regression.sql` |
| Arquivo | Preservado | Arquivo reversível e autorizado; `reversible_quote_archive_regression.sql` |
| Versões enviadas e aceites imutáveis | Completado | Registos distintos de envio/aceitação; acesso público pela projeção explícita, nunca pela tabela privada |
| Documentos configuráveis | Melhorado | Título, âmbito, exclusões, entrega, garantia, emitente, pagamento e notas públicas; textos escapados e capturados na publicação |
| Pré-visualização e PDF | Preservado e melhorado | Renderizador comum `quoteDocumentHtml`, incluindo a base horária; testes de escape e privacidade |
| CSV e Excel | Preservado | Exportações existentes, permissões e proteção de fórmulas; regressões de exportação mantidas |
| Email | Código preservado e atualizado | Mesma aritmética dos serviços; testes de conteúdo e Deno. Configuração e entrega real externas continuam pendentes |
| Estado real da entrega | Preservado | Fila/worker e callbacks verificados do fornecedor; `quote_email_delivery_regression.sql`, `delivery_webhook_race_regression.sql` |
| Isolamento multiempresa | Preservado e estendido | RLS/ACL de todas as novas tabelas; fontes, catálogo, regras, revisores e clientes verificados no servidor |
| Gravação concorrente e repetição de pedidos | Melhorado | CAS e locks, IDs estáveis com confirmação de conteúdo para registos e regras; repetição idempotente do mesmo parecer |
| Alteração durante confirmação aberta | Corrigido | O ID/versão revistos ficam presos à confirmação; atualização em segundo plano obriga a rever antes de aceitar; navegador |
| Centenas/milhares de artigos | Verificado localmente | 5000 linhas completas com fontes; UI paginada; análise CPU medida sem alegações sobre serviço alojado |

## Contratos e regras financeiras

- Custo unitário e base de venda: quatro casas; quantidade: três; percentagens
  de preço: quatro; totais: cêntimos. Arredondamento decimal half-away-from-zero,
  igual ao PostgreSQL numeric. Acréscimo/desconto por artigo são aplicados antes
  dos globais; cada etapa unitária arredonda a quatro casas.
- `unit_sale` é a base de venda independente, sobretudo para serviços. O custo
  continua em `unit_cost`; o lucro não é calculado a partir da base de venda.
- Custo, líquido e descontos são somados por linha. IVA é aplicado no fim.
  Opcionais excluídos não contribuem para custos/lucro/total contratados.
- Margem = lucro / venda; acréscimo sobre custo = lucro / custo. Denominadores
  zero produzem uma razão indefinida, nunca uma percentagem inventada.
- Margem mínima de categoria/produto usa o custo e venda totais da linha já
  arredondados. Empresa/projeto usa o total das linhas incluídas.
- Desconto máximo usa a combinação efetiva do desconto da linha e global.
  Os limites acumulam-se; não há uma regra mais permissiva a anular outra.
- Para empresa/categoria/produto/projeto, `maximum_net` é um limiar para exigir
  revisão financeira. Para `authority`, é o teto de autorização do responsável.
- Categorias correspondem ao campo da linha. Produto pode ser uma referência
  ou `marca|referência`; a interface usa esta última identificação.
- Transporte não preenchido é desconhecido (`null`), não um preço de 0 €.
  Preços de fornecedores são euros sem IVA. Não há conversões cambiais,
  inferência de stock nem promessa automática de prazo/disponibilidade.

## Problemas confirmados e respetiva correção

| Prioridade | Causa estrutural / ficheiro | Impacto | Correção e teste |
| --- | --- | --- | --- |
| P1 | `budget-drafts.ts` copiava cliente/condições a gestores | Nova proposta podia herdar destinatário e condições antigas | DTO novo, escolhas explícitas e preços pendentes; testes de duplicação/templates |
| P1 | Taxa de venda representável apenas por acréscimo sobre custo | Serviços a custo zero ou com venda independente não eram representáveis | `unit_sale`, motor comum e persistência; frontend/SQL/email |
| P1 | Aprovação baseada apenas no estado | Alternativa podia ficar acima da autoridade do revisor | Políticas verificadas no trigger e no preview/aceitação; teste com teto de 50 € e alternativa de 80 € |
| P1 | Conversão decimal → Number sem prova de transporte exato | Valores extremos podiam perder precisão | Aritmética sem conversão intermédia e guards de linha/agregado; rollback testado |
| P1 | Fonte privada de transporte usada na descrição comercial durante a implementação | Nome do fornecedor poderia sair no documento público | Descrição pública neutra; identidade só no snapshot privado; regressão no HTML |
| P2 | Confirmação aberta não prendia ID/versão | Refresh automático podia substituir o documento a confirmar | Confirmação vinculada e bloqueio após alteração; teste real de navegador |
| P1 | APIs antigas ignoram propriedades JSON novas em `p_items` | Um frontend novo podia perder a venda independente ou a fonte de custo | RPC `save_quotation_industrial` específica, sem fallback destrutivo; regressão com servidor sem a migração |
| P2 | `quoteWorkflow.ts` relia a versão do objeto depois do await | Um objeto entretanto alterado podia transformar uma aceitação gravada num erro de confirmação | ID/versão capturados no envio; teste de mutação durante a resposta e modal fechado sem erro no navegador |
| P2 | Registo append-only sem receipt de pedido | Repetir após resposta incerta podia criar outra revisão | UUID de pedido estável e releitura canónica; teste de falha de ligação/repetição |
| P2 | Modelo de quadro/conjunto carregava condições antigas | Reutilização podia manter preço/desconto não revistos | Limpeza por defeito, custos pendentes; termos só por escolha explícita no template completo |

## Instalação e limites da validação

A migração `20261205210101_advanced_industrial_engine.sql` é transacional,
acrescenta tabelas/colunas, aplica ACL e RLS e notifica o schema cache no fim.
Não altera preços históricos nem foi aplicada à produção. Deve ser instalada
primeiro no ambiente de validação, com o frontend desta branch. O índice parcial
de frete impõe unicidade por oferta e orçamento.

Faltam passos externos para concluir a operação alojada:

1. Aplicar a migração e publicar o frontend num ambiente de validação, com contas
   reais da empresa e cliente, verificando também os limites HTTP do alojamento.
2. Configurar fornecedor, domínio/remetente e segredos de email, instalar/ativar
   o worker e testar uma entrega real e respetivo callback. Não existe conta
   Resend configurada neste trabalho; nenhum email real foi enviado.
3. Só depois dessa validação decidir a promoção para produção. Os resultados
   locais não demonstram por si só disponibilidade ou desempenho alojados.
