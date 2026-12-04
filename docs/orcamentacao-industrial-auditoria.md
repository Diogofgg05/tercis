# Orçamentação industrial — auditoria e trabalho em curso

Base auditada: `94779f0`, branch de trabalho `feat/industrial-quoting-20261203`.
Esta entrega **não implementa ainda todos os requisitos industriais**. A matriz distingue o código existente, as melhorias desta passagem e as lacunas que continuam abertas.

## Inventário e lacunas

| Requisito | Situação comprovada |
| --- | --- |
| Templates reutilizáveis | `MaterialSets.tsx` e `quote_material_templates`: conjuntos pessoais de artigos, com RLS/MFA e reconfirmação de custos. Acrescentado modelo completo em `DocumentTemplates.tsx`, com snapshot canónico no servidor e aplicação confirmada no editor. |
| Duplicação de orçamentos | `duplicateBudgetDraft` e ações do App: nova identidade, versão, datas, linhas/quadros; limpa publicação/arquivo e números de série. Preservado. |
| Grupos de artigos | `StudioItems`, `QuoteStudio`, `tercis_validate_studio`: criação, ordenação, renomeação, classificação, subtotais e atribuições persistentes. Preservado. |
| Conjuntos de materiais | Biblioteca pessoal e por organização existente; até 500 linhas por conjunto. Não confundir o tamanho de um conjunto com a capacidade total do orçamento. |
| Suborçamentos | Não existe composição hierárquica de documentos com consolidação, revisões e prevenção de dupla contagem. Continua em falta. |
| Secções personalizadas | Grupos com nomes e subtotais internos existentes. Falta representação de secções comerciais personalizadas no PDF/portal. |
| Materiais opcionais | Não existe contrato persistente de inclusão/exclusão e apresentação comercial. Continua em falta. |
| Alternativas comerciais | Simulação de condições existente; não equivale a propostas alternativas persistentes e mutuamente exclusivas. Continua em falta. |
| Descontos/acréscimos por artigo | Existentes, até quatro casas decimais; validação numérica e cálculo partilhados. |
| Descontos/acréscimos globais | Simulação e aplicação em lote existentes substituem as condições por linha. Falta ajuste global independente que preserve os descontos específicos. Não se alterou silenciosamente a sequência de arredondamento. |
| Mão de obra/programação/montagem/transporte/deslocações/consumíveis/indiretos | Todos podem ser linhas de custo/quantidade/venda. Nesta passagem foram acrescentadas classificações distintas para os tipos industriais à UI, análise e validação SQL. Não existem calculadores específicos de salários, produtividade ou quilometragem. |
| Validade e pagamento | Campos e validação de submissão existentes, com documento comercial próprio. Preservados. |
| Revisões/versões/comparação/histórico | `StudioHistory`, recibos de gravação e snapshots privados persistentes, com controlo de versão. Preservados. |
| Aprovação interna | RPC de transições, permissões e MFA existentes; orçamento submetido não é livremente editável. Preservado. |
| Pré-visualização e PDF | `QuotePreview`, `quoteDocument`: projeção comercial separada, com preços de venda. Preservados. |
| Email | Composição revista, fila idempotente e worker existentes. Entrega real depende de fornecedor/remetente/chaves; não foi configurada nem simulada como sucesso. |
| Resposta do cliente | Publicação versionada e respostas aceitar/rejeitar/pedir alterações existentes. Preservadas. |
| Inline, pesquisa, atalhos, duplicação, multisseleção | Existentes. Nesta passagem a seleção mantém-se entre páginas e continua a abranger todas as linhas filtradas. |
| Perda de alterações/concorrência/autorização | Cópias locais por utilizador/empresa, confirmação de gravação, comparação de conflito, locks/versões e RLS existentes. Preservados. |

## Correções implementadas nesta passagem

1. **Capacidade de 5 000 linhas**, anteriormente 500. O limite foi alterado nas entradas do editor e na validação dos dois caminhos SQL, mantendo autenticação, controlo de versão, locks e validação financeira. Importações BOM continuam limitadas a 500 por lote e 2 MB; podem acumular vários lotes no mesmo documento.
2. **DOM limitado a 100 linhas por página**, pesquisa diferida e seleção transversal às páginas. O payload de gravação, os grupos e os totais conservam todas as linhas. Não se exporta apenas a página visível.
3. **Classificações industriais**: materiais, mão de obra, programação, montagem, transporte, deslocações, consumíveis, custos indiretos, serviços e não classificado. A migração atualiza a validação do servidor; novos valores não dependem apenas de TypeScript.
4. **Pruning de atribuições com Sets** em vez de procurar cada linha em todos os artigos; classificação de custos com Map. Reduz trabalho repetido em documentos extensos.

Migração gerada com Supabase CLI: `20261203233214_industrial_quote_scale.sql`. **Apenas local; não aplicada ao projeto alojado.** Enquanto a migração não estiver instalada, o servidor anterior conserva o limite de 500 e rejeita as novas classificações. A interface não contorna essa rejeição nem transforma uma falha de gravação em sucesso.

## Evidência e verificações

- `tests/e2e/industrial_scale.py`: editor real no Edge com transporte isolado; 5 000 artigos, no máximo 100 linhas montadas, pesquisa da última referência, seleção entre páginas, seleção global de 5 000 e gravação com desconto de quatro casas em todas as linhas.
- Ensaio local observado: abertura da área de artigos aproximadamente 2 070 ms; pesquisa aproximadamente 333 ms. São medições de uma execução com bundle de QA e transporte sintético, não comparação estatística nem SLA de produção.
- Capturas/resultados: `output/design-review/industrial-scale/`.
- `tests/sql/industrial_quote_scale.sql`: persistência/leitura integral, rejeição de 5 001 linhas, versão antiga e classificação inválida, sem alteração parcial da versão/dados.
- A suite SQL existente abrange criação, gravação, revisão, aprovação, publicação, privacidade do cliente, fila de email, arquivo reversível e isolamento. Enviar para a fila não demonstra entrega real de email.
- Os novos testes de análise verificam a reconciliação de todas as classificações sem duplicar receita/custo e a conservação de 4 999 atribuições após eliminar uma de 5 000 linhas.

Na validação conjunta de 4 de dezembro passaram **83 migrações, 73 ficheiros de regressão SQL, 154 testes frontend, TypeScript, ESLint e build**. Os testes de modelos completos e de 5 000 linhas também passaram no Edge. A gravação SQL passou a inserir as linhas num único statement, conservando validação prévia, RLS, triggers e transação atómica. Resultados e capturas foram preservados em `docs/assets/quote-operations-20261204/`, ligados no [relatório do centro de operações](centro-operacoes-orcamentos-20261204.md). Não se deve interpretar a existência de um ficheiro de teste como prova da sua execução.

## Próximo contrato necessário

Opcionais, alternativas, suborçamentos e ajustes globais precisam de um contrato financeiro e de publicação comum ao SQL, editor, revisões, PDF, portal e worker. Acrescentar apenas switches no frontend criaria totais divergentes e poderia publicar informação interna. Estes requisitos permanecem explicitamente abertos, assim como secções comerciais. O trabalho atual não deve ser apresentado como conclusão dessa parte do pedido.

Referências consultadas: [changelog Supabase](https://supabase.com/changelog.md) e [RLS, políticas e permissões](https://supabase.com/docs/guides/database/postgres/row-level-security). A nova migração não introduz tabelas expostas nem funções SECURITY DEFINER; conserva os contratos existentes.

## Modelos completos acrescentados
`20261203234033_full_quote_templates.sql` cria modelos pessoais com RLS por utilizador e organização. O trigger copia a versão gravada sob lock e substitui qualquer snapshot fornecido pelo cliente. Uma versão entretanto alterada é recusada; a identidade do pedido impede duplicação por repetição. Não há edição de snapshots. Ao aplicar, o editor conserva cliente, referência, datas, autor, estado e versão de destino, gera novas identidades de artigos/quadros, limpa números de série e pede reconfirmação dos custos. A aplicação requer confirmação e não grava/publica automaticamente.
Testes: `full_quote_templates.py`, `full_quote_templates.sql` e o contrato frontend de aplicação. Modelos são guardados no servidor; a demonstração informa que esta função exige sessão real, sem inventar persistência.
