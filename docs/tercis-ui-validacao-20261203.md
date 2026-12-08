# TERCIS UI — implementação e validação local

Revisão de 3 de dezembro de 2026. Branch independente: `design/tercis-ui-global-20261203`, criada sobre `4e86f5e7666ae73204748eb26a287672d50273d7`.

A revisão implementa o sistema visual no código existente, conserva o Quotation Studio e as correções financeiras da cópia de trabalho anterior. Não é uma declaração de prontidão comercial do ambiente alojado.

## Entrega e evidências

- [Comparação interativa antes/depois de nove módulos, desktop e mobile](assets/tercis-ui-20261203/index.html).
- [Arquitetura, tokens, variantes, componentes e bibliotecas](tercis-ui-design-system.md).
- [Auditoria funcional/financeira e responsabilidades dos componentes](auditoria-orcamentos-2026-12-03.md).
- [Baseline anterior e método de preservação](auditoria-orcamentos-baseline-2026-12-03.md).
- [Manifesto SHA-256 das capturas e resultados preservados](assets/tercis-ui-20261203/manifest.json).
- [Lista dos ficheiros de implementação alterados](assets/tercis-ui-20261203/changed-files.txt).

O “antes” global foi reconstruído numa worktree independente a partir da cópia de `src` preservada antes desta revisão, sobre a base `4e86f5e`, com os ficheiros de suporte necessários ao build. **Inclui trabalho anterior ainda não commitado: não é o commit limpo `4e86f5e`.** As capturas usam componentes reais, CSS compilado e Edge, com transporte e identidades sintéticos. Não são mockups nem provam permissões do Supabase alojado.

Os resultados completos e capturas adicionais de tablet/estados encontram-se em `output/design-review/global-system-*` e `output/design-review/quotation-studio-3`. O repositório conserva uma seleção limitada, acompanhada dos relatórios estruturados, para evitar versionar todas as capturas repetidas.

## Problemas estruturais encontrados e corrigidos

| Origem | Impacto | Correção e evidência |
| --- | --- | --- |
| `design/tercis-components.css` e `design/cards.css` definiam a mesma anatomia | Padding acumulado em cabeçalho/corpo e cartões maiores que o conteúdo exigia | Uma definição de anatomia; variantes de superfície separadas. Medições de altura e alinhamento de rodapés em oito resoluções. |
| `design/tercis-ui.css`, regra `.budget-editor .quote-data-stack` | A regra antiga ganhava à grelha nova da área Quadros, deixando um cartão largo quase vazio | Regra específica `.budget-editor .qs-panel-workspace`, com coluna de identificação limitada e coluna de configuração flexível; asserção de geometria no teste do Studio. |
| Spans dos formulários gerais reutilizados numa grelha de duas colunas | Campos dimensionais saltavam de linha e alargavam a configuração | Spans reiniciados dentro da área de configuração; duas colunas proporcionais e diagrama com largura limitada. |
| Regras concorrentes do carrossel | A lista vertical anulava os botões de navegação horizontal | Uma direção horizontal coerente com scroll, botões e teclado existentes. |
| Foregrounds de superfície clara usados na sidebar escura | Contraste insuficiente repetido em vários módulos | Tokens `on-primary`/`on-primary-muted`. Baseline: 36 ocorrências de regras axe por ecrã/resolução; revisão: zero nas mesmas 72 capturas. Não são 36 tipos distintos de erro. |
| Valores de duração como `.var(...)` após uma migração anterior | Transições CSS inválidas | Corrigidas 80 expressões para `var(...)`; movimento reduzido preservado. |
| Cartões de produto/cliente e métricas com estruturas divergentes | Rodapés e dimensões inconsistentes, referências cortadas | Anatomia comum, stretch por linha, ações no fundo, nomes/referências completos nos cartões migrados. |
| Preferência booleana de compactação | Sem escolha intermédia ou espaçosa | Densidade compacta/confortável/espaçosa, migração da preferência antiga e aplicação antes do primeiro render; persistência ensaiada. |
| `components/ItemsTable.tsx`, `components/BudgetList.tsx`, `components/ComponentSelect.tsx` sem consumidores | Implementações antigas paralelas | Removidas após pesquisa de imports; os componentes atuais do editor e a view de listagem foram conservados. TypeScript e 149 testes passaram. |
| Dependências sem imports | Instalação e manutenção desnecessárias | Removidos três pacotes dnd-kit e Recharts, com 44 pacotes diretos/transitivos retirados pelo npm. Não se atribui a esta remoção uma redução de bundle que não foi medida. |
| Casos de precisão e valores não finitos, identificados na auditoria anterior | Gravações com perda de precisão ou valores financeiros inválidos | Contrato numérico, validação antes de conversões SQL e preço unitário com até quatro casas. Migração local `20261203185815_quote_numeric_input_contract.sql`; detalhes e ensaios PostgreSQL na auditoria ligada acima. |

Não foram adicionadas dependências nesta passagem global. A pesquisa de alternativas e licenças está em [dependencies.json](assets/tercis-ui-20261203/dependencies.json). Mantiveram-se as bibliotecas já em uso, em vez de introduzir outra camada de componentes.

## Cobertura por área

| Área | Alteração e verificação |
| --- | --- |
| Dashboard, orçamentos, clientes, catálogo, equipa, relatórios, acessos, definições e mensagens | Tokens globais, cabeçalhos, controlos comuns e cartões aplicáveis; 72 capturas com dados, 72 sem dados e 72 com nomes/valores extensos. |
| Editor de orçamentos | Seis áreas, métricas comuns, quadros em duas colunas no desktop, campos proporcionais, configuração por quadro, histórico, importação, conjuntos, simulação e documentos preservados. 12 verificações funcionais e 62 auditorias/capturas. |
| Administração | Sete secções: resumo, empresas, utilizadores, orçamentos, catálogo, atividade e serviços; 56 capturas com dados sintéticos vazios/controlados. Recuperação de resposta inválida e consulta de utilizador verificadas separadamente. |
| Portal do cliente | Listagem e consulta publicada: 16 capturas. PDF e aceitar/rejeitar/pedir alterações exercitados com transporte isolado; sem leituras diretas internas no teste do cliente. |
| Login, recuperação, aprovação pendente e MFA | 32 capturas. A validação é visual e de acessibilidade dos componentes; não é login/MFA real no ambiente alojado. |
| Página pública | Dez resoluções, incluindo as oito exigidas; navegação login/registo/recuperação/voltar, imagens reais do produto e medições de colisões. Pré-visualizações atualizadas com dados ilustrativos. |
| Laboratório TERCIS UI | Oito resoluções, alturas equivalentes e rodapés alinhados por linha, foco/Escape/retorno em modal e drawer, três preferências de densidade persistentes. Import ausente do JavaScript de produção. |
| Controlos e sobreposições | 20 capturas: teclado, pesquisa e grupos de opções, change nativo, disabled/erro, Escape/Tab/clique exterior e diálogo sobreposto. |

Viewports globais: **1920×1080, 1440×900, 1366×768, 1024×768, 768×1024, 430×932, 390×844 e 360×800**. A suite histórica do Studio inclui ainda 1280 px; a cobertura de 430 px está nas suites globais, autenticação, papéis e laboratório.

Rascunhos em recuperação e o documento em edição continuam no sino. Não foi reintroduzido um painel superior de rascunhos ou atualização manual redundante. O estado “Rascunho” de um orçamento continua visível na sua linha/documento, pois faz parte do fluxo de aprovação.

## Resultados reproduzíveis

| Verificação | Resultado local |
| --- | --- |
| `npm run typecheck`, `npm run lint`, `npm run ui:check` | Passaram; 43 cores semânticas e 14 pares de contraste declarados. |
| `npm run test:frontend` | 149 passaram, zero falhas. |
| `npm run build` | Passou; aviso de chunk grande conservado e documentado abaixo. |
| `redesign_review.py` | Três cenários × nove módulos × oito resoluções; zero erros JavaScript, overflow de página e violações axe nos relatórios finais. |
| `quotation_studio3.py` | 12 verificações funcionais, 62 auditorias, zero erros de página e violações axe; inclui asserção das duas colunas dos quadros. |
| `tercis_ui_system.py`, `auth_design_review.py`, `role_design_review.py` | Passaram; geometria, densidade persistente, foco, acesso visual e nove páginas de administração/cliente. |
| `premium_controls.py`, `public_ui.py` | Passaram; verificação por teclado, diálogos e colisões da página pública. |
| `quote_experience.py` | Passou: custo inválido, cópia local no sino, conflito/reconciliação de versões, recuperação como novo rascunho, PDF publicado e três respostas do cliente. |
| `module_integration_phase30.py` | Passou: respostas antigas descartadas, mudança de organização/perfil em oito módulos e recuperação da administração. |

Os testes de acessibilidade são automáticos com axe e incluem navegação por teclado nos fluxos indicados. Elementos que exigem revisão manual continuam assinalados como `incomplete` nos relatórios; zero violações detetadas não equivale a certificação WCAG nem validação com leitores de ecrã.

As 81 migrações e 71 verificações SQL pertencem à auditoria funcional anterior e estão documentadas nos seus artefactos. Não foram reaplicadas a produção nesta revisão visual. O worker de email não foi instalado nem foi enviado email real.

## Desempenho medido e limites

[Bundle de produção](assets/tercis-ui-20261203/bundle.json), bytes medidos com Node gzip:

| Recurso | Antes | Depois |
| --- | ---: | ---: |
| CSS gzip | 78 458 B | 79 530 B |
| Todos os chunks JavaScript gzip | 449 951 B | 451 375 B |

A soma de todos os chunks **não** é o carregamento inicial. O aumento é pequeno, mas o CSS continua extenso e a biblioteca de fabricantes emite um chunk de cerca de 507 kB minificado, aproximadamente 31 kB gzip. O aviso do Vite não foi escondido. Consolidar a cascata CSS antiga e reduzir dados empacotados é trabalho de desempenho ainda válido.

[Benchmark do dashboard isolado](assets/tercis-ui-20261203/performance.json): cinco contextos de navegador novos por versão, ordem alternada, mesma máquina, 1440×900, CSS de produção e transporte sintético. Medianas observadas:

| Métrica | Antes | Depois |
| --- | ---: | ---: |
| FCP | 972 ms | 932 ms |
| Dashboard e fonte prontos | 1 219,5 ms | 1 131,4 ms |
| CLS observado | 0,07930 | 0,07931 |

São tempos de JavaScript de QA não minificado e de um dashboard vazio; não representam desempenho de produção, API real, rede móvel ou Lighthouse. Cinco execuções não sustentam uma promessa de melhoria estatística. A tentativa de comparar as páginas públicas dos builds foi descartada porque a worktree anterior não tinha a mesma configuração de serviço; não se apresentou esse ensaio como bem-sucedido.

## Avaliação fundamentada, 0–20

Avaliação interna e provisória, baseada nesta cobertura local; não é classificação dos utilizadores ou auditoria independente.

| Categoria | Nota | Fundamentação e limite |
| --- | ---: | --- |
| Identidade e cores | 18 | Papéis semânticos comuns e contraste corrigido; ainda existem aliases de compatibilidade. |
| Cartões e densidade | 17 | Anatomia única, testes de alturas/rodapés e escolha persistente; listas especializadas conservam estruturas próprias. |
| Inputs e formulários | 18 | Campos proporcionais, eventos nativos, erros associados e teclado; falta avaliação com tecnologias de apoio reais. |
| Layout e responsividade | 18 | Oito resoluções e cenários extensos sem overflow; sem ensaio em dispositivos físicos. |
| Navegação e produtividade | 17 | Seis áreas do editor, pesquisa, ações contextuais e rascunhos no sino; aprovação subjetiva da utilização diária pendente. |
| Consistência global | 17 | Operação, administração, portal e autenticação partilham fundamentos; nem todas as primitivas novas substituem componentes especializados. |
| Acessibilidade | 17 | Axe, contraste e teclado passaram no escopo descrito; leitura de ecrã manual pendente. |
| Movimento | 16 | Durações corrigidas e reduced motion; não se mediu 60 FPS em hardware de baixo desempenho. |
| Desempenho | 15 | Medições comparáveis e carregamento diferido existente; CSS grande e avaliação alojada pendente. |
| Integridade financeira/gravação | 18 | Contrato numérico e regressões de conflitos; implantação/validação da migração mais recente pendentes no ambiente alojado. |
| Segurança multiempresa | 16 | Regressões locais de mudança de perfil/organização passaram; não substituem RLS/MFA ensaiados com contas reais em staging. |
| Manutenção e documentação | 17 | Tokens gerados, componentes, auditoria, evidências e remoção de duplicados; migração da cascata histórica ainda gradual. |

## Pendências explícitas

1. Staging com contas reais: login/MFA, RLS, operações simultâneas e gravação com as migrações finais.
2. Avaliação manual com leitor de ecrã, zoom e dispositivos físicos. A passagem atual não reexecutou toda a matriz histórica de zoom.
3. Medição de desempenho alojado com dados representativos, CPU/rede limitadas e revisão da cascata CSS extensa.
4. Configuração e ensaio real de email, alojamento/domínio/acesso final e recuperação operacional do ambiente alojado.
5. Validação de produto pelo utilizador, especialmente densidade, nomes extensos e operações diárias. As notas não substituem esta aprovação.

A falha temporária de revisão automática na remoção das dependências foi resolvida: o comando foi posteriormente revisto, autorizado e executado. Nenhuma operação foi contornada por uma via alternativa.

Não se declara concluída a preparação comercial ou a validação de infraestrutura. A entrega local é revisão de código e interface com os limites acima, sem publicação do frontend, migração remota ou envio de mensagens.
