# Quadros industriais — auditoria e implementação de 5 de dezembro de 2026

Branch independente: `feat/panel-workspace-20261204`, criada a partir de `ebc8087`. O trabalho anterior de composição comercial permanece nesta branch. Não houve instalação em produção nem envio de emails nesta intervenção.

## Baseline e problemas estruturais

Antes de editar passaram 161 testes frontend, TypeScript e o percurso existente do Studio no Edge: 12 verificações funcionais e 62 auditorias de acessibilidade em oito resoluções. As capturas de quadros anteriores estão em [before](assets/panel-workspace-20261204/before/).

| Origem | Problema e impacto | Implementação |
| --- | --- | --- |
| `components/QuotePanels.tsx` | Cartões limitados a designação/série; sem ligação direta ao quadro em configuração ou ordenação. | Cartões de dimensões consistentes, seleção sincronizada com os detalhes, referência/tipo/quantidade e ordenação. Nome e série mantêm a validação anterior. |
| `quotation/PanelSpecifications.tsx` | Um único grupo por quadro impedia separar materiais, trabalho e programação. Duplicar copiava dimensões e perdia a BOM. | Vários grupos por configuração, categorias de custo existentes, duplicação integral com novas identidades e limpeza de série/anexos. |
| `quotation/studio.ts` e validador SQL | Era possível ligar o mesmo grupo a vários quadros, tornando ambígua a contribuição por quadro. | Um grupo contribui para um único quadro; frontend e backend recusam partilhas duplicadas. O orçamento mantém cada artigo uma única vez. |
| Validação JSON do workspace | A comparação SQL antiga de `schema` com texto deixava passar a ausência da chave, devido a `NULL`, e não distinguia número de string. | A validação exige o número JSON `1`; uma regressão verifica rejeição e rollback quando o esquema está ausente. |
| Configuração de quadro | Faltavam referência, quantidade e organização por zonas. | Contrato `PanelSpecification`, até 50 zonas e atribuições validadas contra os artigos do próprio quadro. Pesquisa, filtros por categoria/zona e ordenação da consulta. |
| Cálculos do quadro | Existia apenas venda de um grupo; não havia reconciliação de categorias de custo e composição comercial. | `panelWorkspace.ts` usa o motor financeiro existente e a projeção de opcionais, alternativas e ajustes globais. Custo agregado e decomposição seguem a permissão `view_reports`. |
| Modelos | Modelos completos de propostas e conjuntos de artigos não preservavam isoladamente uma configuração de quadro. | Modelos pessoais de quadro, com snapshot canónico no servidor, controlo de versão, isolamento por proprietário/empresa e reconfirmação de custos ao aplicar. |
| `components/BudgetAttachments.tsx` | Ficheiros privados existiam só ao nível da proposta. | Associações por quadro guardadas na versão do workspace. Uploads mantêm caminhos privados, quarentena e leitura autenticada após análise. |
| Duplicação e histórico | Novas ligações a artigos/zonas poderiam ficar presas às identidades originais. | Remapeamento em cópias completas e de quadro, pruning após alterações de linhas/grupos, captura das associações e indicação de alterações de organização na comparação de versões. |
| Teste visual | A fixture carregava só o CSS principal e omitia CSS extraído dos módulos, ao contrário do Vite real. | A fixture inclui também `app.css`. A tabela horizontal ganhou região acessível por teclado, incluindo quando está vazia ou só tem controlos desativados. |

## Responsabilidades e contrato

- `panelContracts.ts`: tipos efetivos, limites, exclusividade de grupos e referências de zonas/anexos.
- `panelWorkspace.ts`: seleção de artigos, contribuição financeira, snapshots, duplicação e aplicação de modelos. Não gere rede ou permissões por conta própria.
- `PanelSpecifications.tsx`: detalhes expansíveis, filtros, custos/venda, zonas, representação dimensional e acesso aos documentos/modelos.
- `PanelTemplates.tsx`: listagem paginada, criação idempotente, consulta, aplicação confirmada e remoção de modelos pessoais.
- `BudgetEditor.tsx`: integração com o catálogo autorizado, conjuntos existentes, gravação e modo de consulta. O backend anuncia `panel_workspace` antes de ativar a nova configuração.
- `20261204160734_industrial_panel_workspace.sql`: validação transacional dos metadados e tabela privada `quote_panel_templates` com RLS, MFA e captura canónica sob lock da proposta de origem.

Não foi acrescentada uma dependência de runtime. O catálogo continua a usar a pesquisa autorizada da organização, confirmação de custos e snapshots de referência/marca/categoria existentes. As fotografias de família mantêm a identificação explícita. Não se inventam especificações de um produto a partir da imagem.

## Comportamento financeiro e de reutilização

A quantidade da configuração identifica quantos quadros iguais o conjunto representa. **As quantidades da BOM são totais para esse conjunto**; não voltam a ser multiplicadas pela quantidade de quadros. Alterar apenas essa indicação não altera custos ou quantidades dos artigos. O texto da interface explicita este contrato. Para quantidades ou números de série individuais, usam-se entradas de quadro separadas.

Mão de obra, programação, montagem, transporte, deslocações, consumíveis e indiretos usam as classificações já existentes. Só as linhas de orçamento têm valor financeiro; horas planeadas não acrescentam custos implícitos. Linhas opcionais/excluídas continuam visíveis e identificadas, mas não entram no subtotal contratado.

No exemplo validado, o quadro tem **230,00 € de custo e 257,07 € de venda sem IVA**. Um artigo de programação opcional é excluído; transporte fora do quadro pertence apenas ao total geral. Duplicar a configuração acrescenta exatamente 257,07 € à venda geral. Copiam-se as condições comerciais dentro da mesma proposta, sem reutilizar as identidades dos artigos/grupos/zonas.

Ao reutilizar um modelo noutra proposta, os custos ficam por confirmar e aplicam-se os ajustes globais da proposta de destino. Não se transportam inclusão/opcionais, preços derivados ou ajustes globais privados da origem. Modelos e duplicações não copiam anexos ou números de série.

## Privacidade e versões

O servidor valida que cada anexo existe, pertence à mesma proposta e tem visibilidade interna. Associar um anexo não o publica nem altera o resultado da análise antivírus. É possível associar metadados em quarentena; ver/descarregar continua bloqueado até ao estado `clean`. Os documentos/fotografias da proposta são consultados com paginação; a interface permite escolher quais ficam associados ao quadro.

Os IDs de anexos, zonas e grupos ficam no workspace privado e nos snapshots internos. A projeção pública mantém os identificadores comerciais de quadros já existentes, sem devolver configurações privadas, custos, zonas ou ligações a ficheiros. Os testes SQL verificam esta separação. O documento público não recebeu uma nova ficha técnica do quadro nesta entrega.

Gravação e histórico continuam a usar os locks, controlo de versão, transação atómica, aprovação e isolamento existentes. O modo de consulta bloqueia alterações; a consulta/seleção de detalhes continua disponível. Um modelo é construído a partir da versão gravada lida pelo servidor, não do snapshot fornecido pelo navegador. Tentativas com versão desatualizada, fonte inacessível, cliente, outra empresa ou MFA insuficiente são recusadas.

Remover a identificação de um quadro preserva os artigos na proposta. Não se elimina automaticamente custo ou receita; a remoção de artigos é feita no editor de artigos. O controlo de remoção identifica este comportamento.

## Representação 2D

O SVG é apresentado quando largura e altura positivas foram declaradas, com proporção dimensional e zonas ilustrativas. Não determina posição física de componentes, espaço útil, dissipação, capacidade de corte, compatibilidade, conformidade ou certificação. As categorias e produtos do catálogo ajudam a preparar a proposta; a validação técnica cabe a profissionais qualificados.

## Evidência e estado de instalação

- **166 testes frontend passaram**, incluindo reconciliação de custos/venda, opcionais, ajustes globais, duplicação, modelos, limites e remapeamento de zonas.
- **85 migrações e 75 ficheiros de regressão SQL passaram** no PostgreSQL isolado. O novo teste cobre anexos da mesma proposta, snapshots canónicos, exclusividade de grupos, versão desatualizada, esquema ausente, RLS/ACL, cliente, outra empresa, MFA, aprovação e privacidade da publicação.
- TypeScript, ESLint e build passaram. Mantém-se o aviso de chunk grande já existente.
- O Studio existente voltou a passar 12 verificações funcionais e 62 auditorias em oito resoluções. Passaram também composição comercial/PDF, conflitos/recuperação, respostas do cliente, modelos completos e gravação integral de 5 000 linhas.
- O novo percurso de quadros verifica valores de 230,00 €/257,07 €, associação de anexos, gravação/reutilização de modelos, duplicação, ordenação, filtros, catálogo, conjuntos, permissão de custos e um quadro com 5 000 artigos, com apenas 100 linhas montadas e pesquisa da última referência.
- A página foi verificada nas oito resoluções, incluindo larguras de campos e sobreposições. Os diálogos de modelos e anexos foram captados e auditados a 1440 e 390 px. A inspeção visual detetou ações de ficheiros cortadas no telemóvel; passaram a mudar de linha, com verificação dos seus limites horizontais.

As 12 auditorias axe deste novo percurso terminaram sem violações detetadas, sem erros JavaScript ou overflow da página. As tabelas extensas podem ter scroll horizontal próprio. Os logs de texto preservados têm espaços/linhas finais normalizados; os ficheiros de evidência conservam bytes entre plataformas para verificação dos hashes.

Os resultados, capturas e logs finais estão na [galeria](assets/panel-workspace-20261204/index.html), com [manifesto SHA-256](assets/panel-workspace-20261204/manifest.json). Dados e transporte de browser são sintéticos; as regressões SQL usam PostgreSQL real descartável. Estes ensaios não demonstram Auth/MFA/Storage através da API alojada.

Esta entrega acrescenta uma migração local às sete anteriormente identificadas como não instaladas no histórico alojado. Não foi feita uma nova comparação integral do esquema de produção. A criação do staging pago continua dependente da aceitação do custo já apresentado; não foi criada uma branch Supabase. O envio real de email continua dependente de fornecedor/conta, domínio verificado, segredo por canal seguro e destinatário de teste autorizado. Ver [estado da composição comercial anterior](composicao-comercial-20261204.md).

Documentação consultada: [changelog Supabase](https://supabase.com/changelog.md) e [controlo de acesso a Storage](https://supabase.com/docs/guides/storage/security/access-control). A implementação conserva as políticas privadas de Storage existentes e não ativa versionamento de objetos ou publicação automática.
