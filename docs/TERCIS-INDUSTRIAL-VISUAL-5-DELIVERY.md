# TERCIS Industrial Visual Experience 5 — entrega

13 de dezembro de 2026 · `Diogofgg05/tercis` · branch `feat/electrical-panel-configurator-20261206`.

A implementação evolui o configurador Babylon existente. O cliente pode iniciar um pedido sem medidas exatas, representar o exterior/interior e comunicar requisitos. A empresa reutiliza essa montagem para analisar, apresentar revisões e preparar um orçamento. O pedido original fica preservado no servidor. Nenhuma migração foi aplicada à base de dados de produção e não foi feito deployment do website nesta entrega.

## Funcionalidades implementadas

### Motor visual e equipamentos

- Correção sRGB → linear nos materiais PBR, ambiente IBL procedural local de maior resolução, tone mapping ACES, exposição, microtexturas e materiais distintos para plástico, pintura, metal e borracha.
- Perfis Performance, Equilibrado, Alta qualidade e Apresentação. FXAA, MSAA nos perfis mais exigentes, sombras direcionais suaves e SSAO opcional com resolução reduzida. A geometria usa protótipos/instâncias; montagens acima de 250 elementos reduzem detalhe e efeitos. Montagens já existentes com mais de 80 elementos abrem em Performance.
- Armário com chapa dobrada, montantes, suportes, fixações, vedantes, chapa de montagem, fechadura, nervuras interiores, placas de passagem de cabos, prensa-cabos, ventilação lateral, rodapé/pés e olhais opcionais. Acabamentos RAL 7035/7032, branco, preto e inoxidável.
- A abertura da porta anima o pivô das dobradiças, sem reconstruir o grafo a cada alteração do ângulo. As peças da porta acompanham a folha. Câmara com transições suaves, vistas frontal/traseira/laterais/superior/inferior, porta interior e rotação de apresentação.
- Biblioteca com **48 modelos predefinidos e 33 tipos físicos**, com miniaturas PNG produzidas pelo próprio gerador Babylon, pesquisa por finalidade, categorias recolhíveis, favoritos e recentes.
- Disjuntores 1P/2P/3P/4P e proteção térmica de motor 3F, contactores, variadores de vários tamanhos, fontes, PLC, relés, bornes, HMI, botões e ventiladores mantêm geometrias próprias e recebem os materiais/iluminação atualizados.
- Novas famílias: fusível, porta-fusível, transformador, seccionador, barramento, switch, soft starter, temporizador, comunicação, I/O, emergência, seletor, sinalizador, sirene, tomada, prensa-cabos, filtro, resistência anticondensação e termóstato.
- HMI com oito representações demonstrativas: máquina, motores, temperatura, alarmes, produção, indicadores, processo e ecrã desligado. As vistas demonstrativas não são software operacional de um fabricante.
- Carris DIN perfurados e calhas com base, paredes ranhuradas, espessura e tampa independente. Mantêm arrastamento, rotação, alongamento por puxadores, duplicação, alinhamento e associação DIN.

### Cliente, empresa e persistência

- Nova entrada **Pedidos visuais**, acessível a clientes autenticados e equipa autorizada, reutilizando `PanelBabylonWorkspace` e `CadDocument`.
- Seis etapas: Caixa, Porta, Interior, Requisitos, Vista final e Pedido. O modo Cliente apresenta linguagem simples e não exige coordenadas ou referências comerciais. A empresa conserva as ferramentas avançadas e o acesso ao catálogo/BOM do orçamento existente.
- Dimensões a definir pela empresa, aproximadas ou indicadas pelo cliente; requisitos obrigatórios/preferências, instalação, alimentação, fabricante, motores, expansão, notas, fotografias privadas e logótipo na porta.
- Histórico de desfazer/refazer, menus contextuais, seleção múltipla, atalhos, painéis redimensionáveis e ecrã inteiro. A organização assistida é uma sugestão geométrica reversível e mantém peças bloqueadas e associações DIN.
- Autosave serializado, recibos confirmados e versão otimista. Um conflito mantém o rascunho local; a recuperação explícita permite descarregar uma cópia antes de recarregar a versão do servidor. O estado da gravação permanece visível no rodapé.
- Primeiro envio congela o documento original. O trabalho da empresa permanece privado até publicar uma proposta. Publicações seguintes exigem justificação. Há comparação lado a lado, dimensões, contagens/destaque de peças adicionadas, removidas e alteradas, e seleção de revisões com autor/data/nota.
- Estados distintos: rascunho, demonstração conceptual, enviado, análise, proposta, aprovação visual e registo técnico. Aprovação visual não altera a geometria publicada. O registo técnico exige administrador da empresa, MFA e justificação; não aceita uma proposta de trabalho diferente da que foi aprovada visualmente.
- Anotações em componentes ou zonas, marcadores na vista 3D, respostas, notas internas/partilhadas e resolução. Respostas conservam a âncora histórica mesmo quando o componente foi removido numa revisão.
- Notificações internas integradas no centro existente, sem alterar os feeds financeiros/mensagens. Ligação privada exige autenticação e autorização para o pedido.
- **Preparar orçamento** cria um rascunho no editor comercial existente com a mesma montagem, cliente e ligação ao pedido. Não inventa artigos, custos ou preços. A associação persistente é confirmada quando o orçamento é gravado pelo contrato industrial existente.
- Cópias para novos orçamentos e modelos reutilizáveis removem referências privadas, fotografias, notas do pedido, logótipo e ligação ao pedido de origem. A duplicação de peças na mesma montagem mantém a sua relação física e cria novas identidades.

### Modelos, apresentação e exportações

- Quatro níveis explícitos: conceptual, genérico detalhado, específico e CAD do fabricante. Níveis 3/4 exigem ficheiro privado, referência, fonte HTTPS, licença e confirmação da empresa. Uma pré-visualização local sem associação não herda a indicação oficial de um ficheiro anterior.
- STEP/STP, GLB/glTF autónomo, STL e OBJ. STEP usa o worker OCCT/WASM local. Recursos externos do glTF são bloqueados. Aplicar medidas do ficheiro é explícito e volta a verificar limites/interferências, preservando a identidade e posição da peça.
- Modelos associados são recuperados do armazenamento privado ao reabrir. Falhas mostram representação genérica e indicação de fidelidade reduzida.
- Apresentação sem ferramentas de edição, ambiente neutro, rotação 360°, porta articulada e vistas exterior/interior/porta aberta.
- PNG/JPEG de alta resolução, PNG transparente, PDF através da impressão do navegador com cinco capturas reais, lista física CSV e GLB da geometria genérica TERCIS. Grelha, seleção e puxadores são retirados das capturas. GLB de CAD importado ou com logótipo privado é bloqueado.
- O PDF inclui identificação, revisão, dimensões e respetivo grau de confirmação, equipamentos físicos, requisitos, observações e anotações partilhadas. Não inclui custos, margens nem notas internas.

## Capturas e ficheiros reais

As imagens seguintes foram capturadas no Edge a executar o código da aplicação com transporte de dados sintético. Não foram geradas por IA. Os testes SQL verificam separadamente as políticas e os contratos do servidor.

| Antes | Depois |
|---|---|
| [Montagem interior](../output/industrial-visual-5/before/assembly-front.png) | [Montagem interior](../output/industrial-visual-5/after/assembly-front.png) |
| [Conjunto 3D](../output/industrial-visual-5/before/assembly-3d.png) | [Conjunto 3D](../output/industrial-visual-5/after/assembly-3d.png) |
| [Proteção térmica 3F](../output/industrial-visual-5/before/motor_breaker-front.png) | [Proteção térmica 3F](../output/industrial-visual-5/after/motor_breaker-front.png) |
| [Variador 3D](../output/industrial-visual-5/before/vfd-3d.png) | [Variador 3D](../output/industrial-visual-5/after/vfd-3d.png) |

Percurso novo: [pedido do cliente](../output/industrial-visual-5/workflow/client-request.png), [comparação da empresa](../output/industrial-visual-5/workflow/company-comparison.png), [apresentação exterior](../output/industrial-visual-5/workflow/presentation-exterior.png), [porta aberta](../output/industrial-visual-5/workflow/presentation-open.png), [porta interior](../output/industrial-visual-5/workflow/door-interior.png), [montagem reutilizada no orçamento](../output/industrial-visual-5/workflow/quotation-reused-assembly.png).

Exportações efetivas: [PDF de três páginas](../output/industrial-visual-5/workflow/visual-presentation.pdf), [PNG com transparência](../output/industrial-visual-5/workflow/transparent.png), [JPEG](../output/industrial-visual-5/workflow/presentation.jpg), [GLB genérico](../output/industrial-visual-5/workflow/generic-assembly.glb). As três páginas foram renderizadas e inspecionadas; a transparência foi verificada nos canais alfa. PNG/JPEG deste teste: **2035 × 1800 px**.

## Validação executada

| Verificação | Resultado |
|---|---|
| `npm.cmd ci` | Passou: 396 pacotes, auditoria sem vulnerabilidades reportadas; sem alteração de dependências/lockfile. |
| `npm.cmd run typecheck` | Passou. |
| `npm.cmd run lint` | Passou, sem avisos. |
| `npm.cmd run test:frontend` | **232/232** passaram. Inclui contratos, fidelidade, cópias privadas, comparação, sugestão geométrica, recibos, CSV e escape de HTML. |
| `npm.cmd run build` | Passou. Mantém os avisos de dimensão de alguns chunks; OCCT/WASM e importadores continuam carregados quando necessários. |
| SQL local | **92 migrações e seis suites** passaram no PostgreSQL/PGlite: onboarding, visibilidade do portal, workspace, configurador, montagem CAD e experiência visual. Sem escritas remotas. |
| Interação Babylon | **16 grupos** passaram: colocação, drag-and-drop, redimensionamento, rotação, histórico, DIN, cópia, seleção, GLB, porta, reabertura e layout estreito. |
| Percurso visual | **Oito grupos** passaram: recuperação de conflito, cliente/envio, empresa/comparação, modelo privado/reabertura, exportações, aprovação, registo técnico/orçamento e porta interior. |
| Biblioteca | 17 peças de referência capturadas; **48 miniaturas** renderizadas pelo motor e verificadas contra os hashes das fontes. |
| Importadores reais | STEP, STP, GLB, glTF, STL e OBJ passaram, com unidades/bounds verificados e bloqueio de recursos externos. STEP passou no worker real servido pelo Vite. |
| GLB | O ficheiro genérico foi reimportado: 104 partes, 4 998 triângulos, dimensões compatíveis com o conjunto e a porta aberta. |

Evidência legível por máquina: [SQL](../output/industrial-visual-5/sql/sql-results.json), [interação](../output/industrial-visual-5/functional/results.json), [biblioteca](../output/industrial-visual-5/after/results.json), [percurso](../output/industrial-visual-5/workflow/results.json), [importadores](../output/industrial-visual-5/imports/results.json), [exportações](../output/industrial-visual-5/workflow/export-validation.json) e [round-trip GLB](../output/industrial-visual-5/imports/glb-roundtrip.json).

As suites SQL exercitam utilizadores/organizações distintos, MFA, negação de acesso direto às propostas internas, versões concorrentes, imutabilidade do original, publicações, aprovações separadas, anotações internas, ficheiros ainda não publicados, Storage privado, associação a orçamento sem artigos comerciais e limpeza de dados privados nos modelos reutilizáveis. Não substituem um ensaio com autenticação/Storage da instalação de produção.

## Desempenho observado

Edge headless **159.0.4402.55**, WebGL 2, montagem sintética de 6000 × 8000 mm. Duas amostras consecutivas de três segundos após preparação; a tabela apresenta a segunda. São valores deste ambiente e destas geometrias, não uma garantia para qualquer GPU ou modelo CAD. A amostra inicial está preservada nos JSONs.

| Perfil / elementos | Carregamento inicial | FPS | Frame p95 | Seleção |
|---|---:|---:|---:|---:|
| Performance / 100 | 1274 ms | 138,6 | 10,2 ms | 221 ms |
| Equilibrado / 100 | 1399 ms | **2,7** | 539,6 ms | 73 ms |
| Equilibrado / 250 | 1340 ms | 54,8 | 28,2 ms | 273 ms |
| Equilibrado / 500 | 1608 ms | 89,8 | 16,8 ms | 381 ms |
| Equilibrado / 1000 | 1977 ms | 61,2 | 22,6 ms | 515 ms |
| Alta qualidade / 100 | 1413 ms | **2,7** | 421,6 ms | 182 ms |
| Apresentação / 100 | 1341 ms | **3,3** | 435,1 ms | 162 ms |

A variação entre as primeiras cenas e as seguintes é substancial: o cenário Equilibrado/100 foi lento nas duas amostras, enquanto cenas posteriores com materiais semelhantes e redução de detalhe foram mais rápidas. Não se atribui toda essa diferença à contagem de peças nem se apresenta uma promessa de 60 FPS. **Performance é o perfil adequado para montar conjuntos maiores neste ambiente**; os perfis mais exigentes destinam-se à revisão visual/captura conforme a capacidade do equipamento. O perfil inicial de montagens existentes com mais de 80 elementos foi definido como Performance.

Resultados completos, incluindo heap JavaScript, geometria e amostra inicial: [Performance](../output/industrial-visual-5/performance/performance/browser-benchmarks.json), [Equilibrado](../output/industrial-visual-5/performance/balanced/browser-benchmarks.json), [Alta qualidade](../output/industrial-visual-5/performance/high/browser-benchmarks.json), [Apresentação](../output/industrial-visual-5/performance/presentation/browser-benchmarks.json). O heap reportado não inclui memória da GPU.

## Ficheiros e dependências

Os principais pontos alterados são `App`, navegação/notificações, `PanelSpecifications`, `PanelBabylonWorkspace`/`Viewport`, `panelCadModel`, geometria, materiais, iluminação, importação, cópias/modelos e contratos. Foram acrescentados módulos separados para biblioteca, inspetor, fidelidade/requisitos, perfis gráficos, organização, exportações, comentários, referências, logótipo e serviços/página dos pedidos. A [lista completa de ficheiros](../output/industrial-visual-5/files-changed.txt) inclui fontes, migração, testes e artefactos.

Nenhuma nova dependência de execução. Reutilizados Babylon.js 8.0.0, Three.js 0.170.0, OCCT Import JS 0.0.23, RBush e Zustand; ver [avisos de terceiros](../THIRD_PARTY_NOTICES.md). Testes locais usam Playwright e PGlite; a inspeção do PDF usou PyMuPDF. O levantamento de fornecedores, formatos e condições de integração está em [Fontes CAD e licenças](TERCIS-INDUSTRIAL-CAD-SOURCES.md). A [auditoria inicial](TERCIS-INDUSTRIAL-VISUAL-5-AUDIT.md) descreve as causas e o percurso de código preservado.

## Limites e ativação

- Migração preparada: [`20261213150333_industrial_visual_experience.sql`](../supabase/migrations/20261213150333_industrial_visual_experience.sql). **Ainda não aplicada em produção.** Os novos pedidos, comentários e ficheiros privados exigem esta migração antes de utilização nessa instalação.
- Os modelos incluídos são genéricos e indicativos. Não há certificação dimensional, validação elétrica, térmica, de cablagem ou normativa. O registo técnico documenta a declaração do responsável da empresa; não é uma certificação automática do motor.
- Nenhum catálogo oficial foi copiado. A confirmação de referência/fonte/licença é feita pela empresa; não há verificação automática de direitos, scraping ou integração comercial TraceParts/CADENAS/EPLAN ativada.
- CAD privado: até 20 MB e 500 000 triângulos por modelo; 300 partes. STL/OBJ assumem milímetros. Confirmar escala/orientação. Até 60 ficheiros / 200 MB por escopo; fotografias do documento limitadas a 20. Ficheiros retirados da versão atual são conservados para não destruir revisões anteriores.
- Exportação GLB de modelos importados/logótipo privado permanece bloqueada. PDF usa a impressão do navegador; não é um documento financeiro nem um serviço de PDF do servidor. As ligações de apresentação são autenticadas, sem partilha pública anónima.
- A origem do pedido pertence ao utilizador que o cria. Um conceito iniciado internamente pela empresa não atribui automaticamente a autoria a um cliente; a preparação comercial continua disponível no editor de orçamento.
- Vista explodida opcional não implementada. Não existe deteção automática da autenticidade de CAD do fabricante, processamento antivírus dedicado para estes modelos, ou limpeza automática de ficheiros históricos. Modelos CAD pesados podem ter desempenho inferior aos cenários genéricos medidos.

O aviso indicativo solicitado está presente no editor, apresentação e documento exportado. `main` não foi alterada. O commit da entrega é publicado na branch indicada e identificado na resposta final; a publicação de código não aplica a migração nem faz deployment da aplicação.
