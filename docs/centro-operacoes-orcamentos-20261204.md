# Centro de operações comerciais — 4 de dezembro de 2026

Branch local: `feat/industrial-quoting-20261203`. Continuação da [auditoria industrial](orcamentacao-industrial-auditoria.md).

A auditoria confirmou funcionalidades existentes que foram preservadas: paginação no servidor, pesquisa com debounce e rejeição de respostas antigas, filtros combinados, ordenação, multisseleção, exportação completa e da seleção, colunas configuráveis, vistas tabela/cartões/estados, segmented control, drawer de consulta e invalidação/atualização automática. O agrupamento por estados mantém as transições no fluxo de aprovação autorizado; não foi acrescentado drag-and-drop que contorne esse fluxo.

## Alterações implementadas

- Cabeçalho mais compacto e pesquisa/filtros imediatamente abaixo das ações, antes dos indicadores. Valores alinhados, estado, cliente, responsável, emissão e validade mantidos.
- Restauro automático dos filtros atuais e ordenação. Até 20 filtros com nome, aplicação e remoção. Preferências guardadas **neste navegador**, por utilizador, organização, papel, tipo de colaborador e empresa associada ao cliente; não são sincronizadas entre dispositivos.
- Preferência de vista com o mesmo isolamento, substituindo a chave global anterior. Colunas continuam guardadas por utilizador/organização e contexto de portal.
- Critérios e período dos seis indicadores disponíveis num painel expansível, fechado por defeito. A consulta continua no RPC autenticado `tercis_quote_studio_metrics`, sem somar apenas a página visível.
- Validação estrita das respostas: todos os campos financeiros/contagens obrigatórios, números finitos, contagens inteiras e coerentes e conversão de 0 a 100 ou null. Uma resposta vazia/incompleta passa a erro explícito.

## Critérios financeiros

O período corresponde à **data de emissão**, inclusivo; sem datas, não se impõe um limite temporal. Aplicam-se pesquisa, estado, cliente, responsável, validade e escolha entre arquivo/não arquivados. Exemplos são excluídos dos indicadores reais. O portal do cliente não apresenta estes indicadores internos.

| Indicador | Critério existente, agora explícito na interface |
| --- | --- |
| Valor total | Soma dos valores comerciais autorizados do conjunto filtrado; IVA conforme cada documento. |
| Negociação | Enviado ou pedido de alterações. |
| Aprovado | Aprovado, aceite, em execução ou concluído. |
| Pendente | Pendente de aprovação ou em análise técnica. |
| Expirado | Estado expirado, ou validade ultrapassada num estado ainda acionável. |
| Conversão | Aceites/em execução/concluídos divididos por todos os documentos filtrados; sem documentos, indisponível. Filtrar um único estado também restringe este denominador. |

Nos cartões/Kanban, contagens por coluna dizem respeito aos documentos carregados e a interface mantém a indicação de paginação. Os seis indicadores abrangem todos os resultados autorizados. São valores de propostas, não receita faturada. Não foram criadas métricas de vendas históricas que o backend não forneça.

## Validação local

- Build, TypeScript e ESLint passaram. O aviso existente de chunk grande continua visível.
- **154 testes frontend passaram**, incluindo respostas financeiras incompletas e isolamento/normalização de preferências.
- **83 migrações e 73 ficheiros de regressão SQL passaram** no PostgreSQL descartável local; incluem 5 000 linhas, conflitos, modelos canónicos, cliente/outra empresa, aprovação, publicação, arquivo e fila de email.
- `quote_operations.py`: restauro após reload, aplicação de filtro guardado, isolamento entre identidades, vista persistida e drawer. Oito resoluções: 1920×1080, 1440×900, 1366×768, 1024×768, 768×1024, 430×932, 390×844 e 360×800, sem overflow de página e sem violações axe detetadas.
- `quotes_workspace.py`: paginação, erro recuperável da página seguinte, filtros combinados, menus, exportação e resposta inválida do portal passaram.
- Modelos completos e editor com 5 000 linhas revalidados com os componentes reais e transporte isolado; a seleção global e a gravação incluem todas as linhas.

[Galeria de capturas](assets/quote-operations-20261204/index.html) e [manifesto SHA-256](assets/quote-operations-20261204/manifest.json). Capturas e resultados completos em `output/design-review/quote-operations/`; seleção preservada em `docs/assets/quote-operations-20261204/`. Dados e perfis dos testes são sintéticos. Não constituem validação de contas reais, Auth/RLS alojados ou entrega real de email.

## Instalação e validação externa pendentes

As migrações industriais estão preparadas e testadas localmente, sem aplicação ao projeto alojado. Modelos completos, capacidade de 5 000 linhas e composição comercial dependem dessa instalação. A configuração de envio real de email continua pendente.

Na continuação desta entrega foram implementados suborçamentos consolidados, opcionais, alternativas persistentes, secções comerciais e ajustes globais independentes. O [relatório de composição comercial](composicao-comercial-20261204.md) contém os contratos e a evidência posterior: 161 testes frontend, 84 migrações e 74 ficheiros de regressão SQL. Faltam staging pago autorizado, instalação e testes através da API alojada com contas reais.
