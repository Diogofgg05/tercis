# TERCIS — Commercial Operations Center

Implementação local na branch `feat/commercial-operations-center-20261206`, a partir de `20942b38883e039127eabfef9e94ac528eb0eb06`. A baseline inclui 184 testes de frontend e quatro capturas anteriores às alterações. Não foram alteradas a main nem bases de dados alojadas.

## Auditoria e alterações

| Área | Situação encontrada e origem | Resultado |
| --- | --- | --- |
| Consulta | `BudgetList`, `useBudgetFeed`, `budgetWorkspace` já implementavam pesquisa, filtros combinados, oito ordenações, paginação por cursor, seleção e CSV completo. | Funcionalidades preservadas; emissão, versão e margem autorizada integradas na tabela. |
| Indicadores | `QuoteMetrics` juntava aprovação e aceitação e incluía execução sem prova de aceitação na conversão. Podia calcular totais locais fora do modo demo. | RPC `tercis_commercial_operations` agrega todo o conjunto filtrado sob RLS. Não existe fallback de totais para uma página parcial. Aprovação, aceitação e rejeição separadas. |
| Rentabilidade | Não existia resumo autorizado na lista. O indicador de custo por confirmar existia no editor, mas desaparecia da gravação (`App` e `save_budget_atomic`). | Persistência de `budget_items.price_pending`; gravação sem fallback destrutivo; submissão/aprovação/envio recusados no servidor enquanto houver custos incluídos por confirmar. Propostas incompletas excluídas do lucro estimado, com contagem explícita. |
| Layout | Larguras por `nth-child` pressupunham um número fixo de colunas; colunas adicionais comprimiam os valores. | Classes por responsabilidade, largura mínima financeira, tabela com distribuição automática e textos extensos limitados. Testes verificam largura e altura reais. |
| Vistas | Tabela, cartões, Kanban e segmented control já existiam. | Preservados. Preferências por utilizador, empresa e papel; sessão de UI reiniciada quando muda a identidade. Kanban continua sem arrastar estados; indica o número de documentos carregados. |
| Drawer | Leitura atual, documentos, artigos, PDF e histórico já existiam; sem entrada para edição nem workflow interno. | Botão de editor apenas quando editável; responsável; rentabilidade autorizada; próximas transições por papel/estado, com confirmação e validação efetiva no backend. Preserva proteção de versão e anexos em consulta. |
| Avisos | Apenas aprovação e validade eram consultadas diretamente. Contagem limitada à lista recebida. | Seis motivos, uma entrada por orçamento, total completo e lista limitada identificada. Rascunhos continuam nas notificações. Uma entrega a outro destinatário não esconde uma falha ainda não recuperada da versão atual. |
| Atualização | Feed, sincronização e eventos de confirmação já existiam. | Mantidos. Indicadores seguem os filtros e os resultados confirmados; respostas antigas são descartadas. Falhas mostram valores indisponíveis e ação explícita de recuperação. |
| Menus | O seletor de filtros guardados permanecia aberto após guardar/aplicar e sobrepunha outros controlos. | Fecha nessas ações e suporta Escape. A consulta repetida foi removida do menu secundário; o nome continua a abrir o drawer. |

## Contrato dos indicadores

Todos aplicam os mesmos filtros de emissão (intervalo inclusivo), pesquisa literal, estado, cliente, responsável, validade e arquivo. Exemplos excluídos. O servidor aplica RLS e exige perfil interno ativo; administradores exigem MFA. A página parcial só limita os documentos apresentados e as margens pedidas por ID.

| Indicador | Fórmula / estados |
| --- | --- |
| Valor total | Soma comercial de todas as propostas filtradas, com IVA quando definido em cada documento. |
| Em negociação | Enviado ou pedido de alterações, sem validade ultrapassada. |
| Aprovado | Aprovado; execução/conclusão quando não existe prova de aceitação. |
| Aceite | Aceite; execução/conclusão apenas com `accepted_at` registado. |
| Rejeitado | Estado rejeitado. |
| Pendentes | Pendente de aprovação ou análise técnica. |
| Expirados | Estado expirado ou validade ultrapassada num estado acionável; inclui rascunhos nesses critérios. |
| Conversão | Número de aceites ÷ (aceites + rejeitados) × 100. Sem decisões apresenta «—». |
| Evolução | Meses de emissão, incluindo meses sem propostas; no máximo os últimos 24 meses da seleção. O limite e os documentos sem data são identificados. Não equivale a recebimentos ou faturação. |
| Rentabilidade | Venda sem IVA − custos das linhas incluídas; margem = lucro ÷ venda sem IVA × 100. Exclui rejeitados, expirados e propostas com custos explicitamente por confirmar. Só perfis autorizados a relatórios recebem custos, lucro e margens. |

As quantias usam os preços comerciais persistidos e as regras decimais existentes. A agregação SQL recusa valores que percam precisão no transporte JSON para JavaScript. As propostas antigas sem indicador explícito de confirmação mantêm o significado anterior; não se presume que um custo zero seja desconhecido.

## Acompanhamento

Avisos: validade nos próximos sete dias; enviado sem resposta há pelo menos 14 dias; aprovação pendente; pedido de alterações; outbox atual com estado `failed`/`bounced`; margem inferior à referência analítica de 20% ou prejuízo. A referência analítica é apresentada e não altera as regras de aprovação industrial. Margens desconhecidas não geram avisos financeiros.

A lista agrupa os motivos por ID e apresenta o total completo. O centro mostra até 20 propostas e convida a refinar os filtros; notificações mostram até dez. Resultados são substituídos, não acrescentados a cada refresh. A troca de papel/permissões reinicia as notificações para não conservar avisos financeiros antigos. Instalações antigas mantêm apenas os avisos legados quando a nova RPC não existe; o centro indica a migração em falta, sem inventar métricas.

## Validação e evidências

- `npm run typecheck`, `npm run lint`, `npm run build`, `npm run ui:check`.
- 190 testes de frontend: contratos, privacidade, precisão, decisões, 1 250 propostas sintéticas e custos por confirmar.
- PostgreSQL descartável sem rede/portas publicadas: 88 migrações e 81 suites; 270 propostas no cenário novo, filtros combinados, valores elevados, todas as categorias de aviso, perfis, tenant, MFA e recusa de transições com custos incompletos.
- Duas sessões PostgreSQL reais em concorrência: gravação e aceitação; mantém a primeira confirmação e rejeita a versão antiga com `40001`.
- Edge real com componentes de produção e transporte sintético: três vistas, 390/1440 px, 275 propostas, paginação de 17/34 linhas, nomes extensos, valores de mil milhões, colunas opcionais, resposta atrasada, filtros guardados, perfis e recuperação de erros.
- A regressão anterior do editor é executada separadamente; os resultados finais e totais de auditorias de acessibilidade constam de `output/commercial-operations-20261206/validation.json`.

Capturas antes/depois, resultados JSON e logs estão em `output/commercial-operations-20261206`. `SHA256SUMS.txt` liga as evidências aos respetivos ficheiros; `validation.json` contém hashes do código desta entrega.

## Instalação e limites

A migração `20261206143922_commercial_operations_center.sql` adiciona o estado de confirmação de custo e as RPCs de operações/avisos. Foi testada numa instalação limpa local, juntamente com as migrações existentes. Deve acompanhar a publicação do frontend. Não foi aplicada em produção nesta tarefa.

O bundle continua com o aviso existente de chunks acima de 500 kB. Não foram comprovados staging com contas reais, desempenho do ambiente alojado, entrega real de email ou configuração do remetente. Os testes SQL usam os grants e RLS reais das migrações com um substituto local de Auth; os testes de navegador usam um transporte sintético. A passagem desses testes não declara prontidão de produção.
