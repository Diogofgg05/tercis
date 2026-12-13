# TERCIS Industrial Electrical CAD — Fases 0 e 1

Atualização final: 2026-12-12.

## Entrega e limites

Implementação na branch `feat/electrical-panel-configurator-20261206`. A montagem mecânica básica está ligada à aplicação: caixa paramétrica, porta/chapa independentes, biblioteca permanente, colocação pelo rato, carris e calhas redimensionáveis, snap, colisões, histórico e visualização final. Não representa a conclusão das Fases 2–5 nem de todos os requisitos avançados do prompt.

A base local era `d7c6a02`. Durante o trabalho, foram obtidos e integrados por fast-forward os commits remotos até `953a638`, incluindo Babylon, o shell dedicado, o botão dos cartões, geometria diferenciada e a ponte de importação CAD. Os manifests locais iniciais eram iguais aos manifests remotos; foram preservados sem introduzir novos packages. A implementação consolida os módulos Babylon recebidos. Não cria um terceiro configurador nem altera `main`.

## Auditoria e decisões

| Área examinada | Evidência / decisão |
| --- | --- |
| Entrada do orçamento | `BudgetEditor` → `PanelSpecifications` → entrada compatível `PanelCadWorkspace` → `PanelBabylonWorkspace`. O botão `Montar em 3D` de cada `QuotePanels` foi efetivamente ligado ao mesmo destino. |
| Babylon remoto | Revistos `PanelBabylonWorkspace`, `PanelBabylonViewport`, `panelBabylonGeometry` e `panelCadSteps`. A versão remota guardava uma posição por linha BOM e dependia de artigos comerciais. Consolidada num documento independente por instância. |
| Three/Konva | `PanelCadThree`, `PanelCadCanvas`, `PanelLayoutEditor`, `PanelPerspective` e `panelDeviceArtwork` foram inspecionados. Os motores anteriores e `PanelCadShell` ficam preservados no histórico e no código para compatibilidade; não são carregados na rota ativa. Não houve remoção automática de packages ou ficheiros classificados como não alcançáveis. |
| Layout legado | `panelLayout`, `panelVisual` e `PanelAutoLayout` mantêm os seus contratos e testes. A abertura importa estruturas e posições existentes para o documento novo sem modificar o original. |
| Importação CAD | `panelCadImport` já possui GLB autónomo e STEP em Worker, limites de tamanho/complexidade e bloqueio de recursos externos. Devolvia objetos Three e mantinha modelos apenas em memória. A ponte remota panelBabylonImport foi preservada e ligada como pré-visualização local com carregamento lazy; GLB foi testado com triângulos reais. STEP mantém o Worker existente, mas a conversão STEP não foi executada no cenário browser novo. Proveniência e persistência completa pertencem à Fase 3. |
| Catálogo / importação de materiais | Mantidos os fluxos de importação e associação ao catálogo. Instâncias genéricas nunca criam artigos, preços ou margens. A classificação por aparência/referência não autoriza snap DIN de um artigo comercial. |
| Estado / revisões | `panelWorkspace`, `studio`, `budget-drafts`, validação do orçamento e histórico existentes foram revistos. Cópias remapeiam IDs físicos, associações a carris e IDs comerciais. A remoção de artigos desassocia a referência comercial e preserva o planeamento físico. |
| Supabase / multiempresa | Reutilizadas as transações, autenticação, controlo de versão, MFA e RLS de `quote_studio_documents`. A migração acrescenta validação ao contrato existente. Não cria um endpoint paralelo nem um bucket público. |
| Testes / CI / packages | Inspecionados `package.json`, lockfile e workflows. `npm ci` passou após reiniciar o Vite local que mantinha esbuild bloqueado. Testes CAD de browser e SQL foram acrescentados ao workflow de qualidade. |

O inventário estático em `output/panel-babylon-20261210/architecture.json` cobre imports dos ficheiros de aplicação e código partilhado: sem ciclos, imports relativos por resolver ou duplicados exatos. É inventário estático, não certificação de toda a aplicação nem auditoria de segurança completa.

## Arquitetura implementada

| Módulo | Responsabilidade |
| --- | --- |
| `panelCadModel.ts` | Documento schema 1, unidade mm, instâncias físicas, modelos nominais, validação, importação do desenho legado e remapeamento de cópias. |
| `panelCadConstraints.ts` | Índice RBush por superfície, retângulos orientados em 0/90°, profundidade, limites, alinhamento, snap DIN explícito, movimento conjunto e procura de espaço para cópias. |
| `panelCadHistory.ts` | Store Zustand por workspace, transações imutáveis e 50 operações de undo/redo. Um drag confirma uma operação ao terminar. |
| `panelBabylonGeometry.ts` | Chapa dobrada por extrusão de perfis, suportes, parafusos, vedantes, portas articuladas, perfis TS35, calhas com ranhuras/tampa e dispositivos paramétricos ilustrativos. Cache por geometria/material, fusão de peças por protótipo e instâncias Babylon. |
| `PanelBabylonViewport.tsx` | WebGL, PBR, luzes, picking/raycasting, PointerDragBehavior, puxadores, ghost, seleção, caixa de seleção, ViewCube, ortográfica/perspetiva, pan e zoom no cursor. Atualiza as entidades alteradas; selecionar não recria a cena. |
| `PanelBabylonWorkspace.tsx` | Biblioteca, etapas, propriedades contextuais, teclado, clipboard, bloqueio, alinhamento, validação e integração com o rascunho do orçamento. Sidebar da plataforma permanece disponível. |
| `20261210214010_panel_cad_assembly.sql` | Validação de documentos, limites de tamanho, campos permitidos, identidade física, integridade de pais e pertença de referências comerciais. Reutiliza a revisão do orçamento e o controlo de concorrência. |

O documento é a fonte de verdade; meshes nunca são o único registo das posições. `assembly.cabinet` e dimensões do quadro são atualizados juntos. Alterar dimensões invalida a confirmação documental existente. As vistas partilham as instâncias; abrir/fechar portas não elimina os seus equipamentos. Portas duplas usam pivôs separados.

### Funcionalidades ligadas

- Presets de armário; dimensões, material, cor, chapa e orientação de abertura automáticos.
- TS35 × 7,5 / TS35 × 15 e nove secções de calha, incluindo 40 × 80; comprimento e secção editáveis.
- Drag-and-drop HTML, click-to-place e ghost; movimento e puxadores por PointerDragBehavior.
- Superfícies de porta e chapa independentes; modelos genéricos permanentes mesmo com BOM vazia.
- Snap de 1 / 2,5 / 5 / 10 / 20 mm, com opção desligada; tolerância visual dependente do zoom e snap DIN apenas para templates explicitamente declarados.
- Seleção individual, Shift+clique, caixa de seleção, rotação de 90°, bloqueio, alinhamento X/Y, copiar/colar, duplicação, remoção, undo/redo.
- Atalhos V/H/R/G/F/Delete/Escape/Ctrl+D/C/V/Z/Shift+Z; preservam a edição em inputs.
- Vistas frente/trás/lados/topo/3D, fit de cena/seleção, ortográfica nas superfícies, perspetiva final, pan e zoom no cursor.
- Enquadramento global inclui a porta aberta. Uma montagem copiada remapeia filhos; um carril não pode ser reduzido por baixo de componentes ou mover filhos bloqueados.

### Limitações ainda abertas

Agrupamento persistente, distribuição, transformação coletiva pelo rato, rotação livre, vista explodida e ocultação individual ainda não estão concluídos. As linhas de alinhamento são calculadas no motor; falta a sua apresentação visual completa durante o drag. O grid visual adapta a densidade, mantendo o snap técnico escolhido.

Os perfis e dispositivos são ilustrativos; não são modelos oficiais. Recortes/furos técnicos, peças autorizadas de fabricantes, thumbnails renderizadas, pipeline completo e persistência de modelos, cablagem, BOM técnica completa, exportações CAD/PDF, IBL/AO/sombras avançadas, WebGPU e LOD automático continuam nas fases seguintes. Não há botões ativos a simular essas funções. A lista de comprimentos é de corte, sem conversão automática em barras comerciais.

Não foi aplicado SQL a staging ou produção. A migração tem de ser validada no staging real antes de publicar o frontend. Os testes locais não certificam Supabase Auth/Storage alojados. Não foi feito scraping, download ou redistribuição de modelos comerciais.

## Investigação open source

Consulta dos repositórios oficiais e documentação em 2026-12-10. As versões abaixo são as fixadas no projeto ou a decisão explícita de não selecionar uma dependência para estas fases. Não se afirma que sejam as versões mais recentes.

| Projeto oficial | Versão / licença | Aproveitamento, dependências e compatibilidade | Bundle / risco / decisão |
| --- | --- | --- | --- |
| [Babylon.js](https://github.com/BabylonJS/Babylon.js), [documentação](https://github.com/BabylonJS/Documentation) e [behaviors](https://doc.babylonjs.com/features/featuresDeepDive/behaviors/meshBehaviors/) | core 8.0.0, Apache-2.0 | Rendering WebGL, PBR, ArcRotateCamera, TransformNode, picking, PointerDragBehavior, HighlightLayer/contornos e InstancedMesh. Gizmos/AssetContainer/Thin Instances foram considerados para etapas posteriores. Sem novo runtime externo. | Imports específicos e registos explícitos dos componentes necessários. Imports por módulo reduziram o conjunto base para aproximadamente 1240 KB nesta medição, dividido entre viewport e material PBR; shaders são chunks adicionais. A ponte CAD acrescenta um chunk lazy de cerca de 227 KB e os assets STEP/WASM existentes. Não ativa downloads de codecs nem assume WebGPU. |
| [RBush](https://github.com/mourner/rbush), [código v4.0.1](https://github.com/mourner/rbush/blob/v4.0.1/index.js) | 4.0.1, MIT; quickselect 3.0.0 ISC | Índice R-tree 2D; narrow phase por footprints. ESM compatível com Vite. | Pequeno, incluído no chunk do workspace; sem rede ou avaliação dinâmica. Limite de 5000 instâncias e histórico limitado. |
| [Zustand](https://github.com/pmndrs/zustand), [store vanilla](https://github.com/pmndrs/zustand/blob/v5.0.0/src/vanilla.ts) | 5.1.0, MIT | Store isolado por montagem e hook React. React já existente. | Incluído no workspace lazy. Sem estado global partilhado entre empresas e sem middleware de persistência global. |
| [Immer](https://github.com/immerjs/immer) | 10.2.0 existente, MIT | Avaliado para atualizações imutáveis; não necessário para estas transações simples. | Não importado pela rota CAD; sem impacto adicional. Não instalar substitutos redundantes. |
| [JSCAD](https://github.com/jscad/OpenJSCAD.org) | modeling 2.13.0 existente, MIT | Conceitos de extrusão/booleanas. O sweep nativo Babylon basta para os perfis desta fase. | Não importado; zero impacto adicional. Booleanas com entradas grandes exigem Worker e limites antes de futura adoção. |
| [Maker.js](https://github.com/microsoft/maker.js) | 0.19.2 existente, MIT | Possível desenho cotado/DXF. Não é necessário ao viewport. | Não importado; exportações diferidas. Não acrescentar parser/exportador sem fluxo real de utilização. |
| [FreeCAD](https://github.com/FreeCAD/FreeCAD), [licença](https://github.com/FreeCAD/FreeCAD/blob/main/LICENSE) | Sem versão incorporada; LGPL e licenças de componentes | Referência de modelação paramétrica e separação documento/geometria. Aplicação desktop/C++/Qt não incorporada no frontend. | Zero bundle; nenhum código copiado. Dependências desktop não são dependências TERCIS. |
| [occt-import-js](https://github.com/kovacsv/occt-import-js), [API](https://github.com/kovacsv/occt-import-js/blob/main/README.md) | 0.0.23 existente, LGPL-2.1 segundo package; OCCT com condições próprias | Avaliado o conversor STEP/WASM já existente em Worker. A ponte de triângulos remota foi integrada como pré-visualização temporária por instância; dimensões oficiais não são inferidas da bounding box. | Carregado apenas ao importar ficheiros; o build inclui os assets STEP/WASM existentes. Kernel pesado, parser e obrigações LGPL requerem proveniência e entrega de fontes/relinking antes de distribuição comercial. |
| [glTF Transform](https://github.com/donmccurdy/glTF-Transform) | Sem versão selecionada, MIT | SDK modular para normalização/otimização futura; depende dos módulos e codecs escolhidos. | Não instalado/importado. Fase 3 deve medir redução de geometria antes de acrescentar codecs/WASM. |
| [Meshoptimizer](https://github.com/zeux/meshoptimizer) | Sem versão selecionada, MIT | Otimização/compactação futura; JS/WASM ou ferramentas nativas consoante pipeline. | Não instalado; zero bundle. Decodificação/complexidade e cancelamento devem ser limitados. |
| [glTF](https://github.com/KhronosGroup/glTF), [Sample Assets](https://github.com/KhronosGroup/glTF-Sample-Assets) | Especificação glTF 2.0; sem assets incorporados | Formato de intercâmbio. A licença de cada documento, ferramenta e asset tem de ser verificada separadamente. | Não implica autorização para redistribuir modelos; não foram copiados samples nem aplicada uma licença única à coleção. |
| [QElectroTech](https://github.com/qelectrotech/qelectrotech-source-mirror), [licença](https://github.com/qelectrotech/qelectrotech-source-mirror/blob/master/LICENSE) | Sem versão incorporada, GPL conforme upstream | Referência para terminais, identificação e bibliotecas; cablagem não pertence a esta fase. | Nenhum código, símbolo ou biblioteca copiados; zero bundle e sem dependência Qt. |
| [Playwright](https://github.com/microsoft/playwright) | Python 1.56.0, Apache-2.0 | Automação do Edge real com API sintética e verificações de modelo/cena; sem writes remotos. | Apenas desenvolvimento; zero runtime. Browser e scripts executam localmente. |

Os repositórios foram usados para documentação e decisões, sem importar aplicações inteiras. A pesquisa por fabricante/portal, licenças de cada modelo e mecanismo de resolução exata continuam na Fase 3, sem presumir que APIs públicas existam.

## Validação reproduzível

```powershell
npm.cmd ci
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run test:frontend
npm.cmd run build
node tests/e2e/build-notification-fixture.mjs
$env:PYTHONPATH = Join-Path $PWD '.tools.local/cad-python'
$env:TERCIS_BROWSER = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
python tests/e2e/panel_babylon.py
python tests/e2e/panel_babylon_benchmark.py
node scripts/benchmark-panel-cad.mjs
node scripts/test-panel-cad-sql.mjs
```

O Python Playwright pode ser instalado separadamente com `python -m pip install --target .tools.local/cad-python playwright==1.56.0`. O runner SQL usa a instalação PGlite 0.5.17 já disponível em `.tools.local/pg`; em outra máquina instalar isoladamente com `npm.cmd install --prefix .tools.local/pg --no-save @electric-sql/pglite@0.5.17`, ou definir `TERCIS_PGLITE_MODULE` para o módulo ESM. O CI usa PostgreSQL com `psql`; não depende do WASM local. O runner local separa statements SQL como `psql`, preservando corpos dollar-quoted.

Resultados: instalação limpa, typecheck, lint e build passaram; 215 testes frontend; 16 grupos de cenários browser, sem erros JavaScript; 90 migrações e cinco suites SQL passaram (onboarding, portal, panel workspace, panel configurator, CAD assembly). A captura e os JSON encontram-se em `output/panel-babylon-20261210/`. A gravação/reabertura browser usa transporte sintético; autorização, integridade e concorrência são exercitadas separadamente no PostgreSQL WASM.

## Benchmarks medidos

Edge 158.0.4370.61, WebGL 2, headless, viewport 1600 × 1000, quatro categorias sintéticas, gabinete de planeamento 6000 × 8000 mm. Janela de medição de 3 segundos após 500 ms de aquecimento. São resultados locais, não uma promessa para outro equipamento.

| Peças | Abertura / 3 frames (ms) | FPS | Frame p95 (ms) | Seleção (ms) | Heap JS aproximado (MB) | Meshes |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 815,26 | 28,51 | 40,7 | 49,81 | 47,15 | 251 |
| 250 | 822,88 | 28,56 | 38,2 | 64,48 | 81,23 | 551 |
| 500 | 1083,68 | 28,87 | 40,2 | 55,93 | 103,80 | 1051 |
| 1000 | 1435,66 | 28,75 | 41,8 | 93,28 | 149,37 | 2051 |

Na primeira medição, 1000 peças produziam 32422 meshes, 11,27 FPS e aproximadamente 307 MB de heap. Fusão das peças por protótipo e instancing reduziram esse custo. Memória GPU não foi medida. O p95 de 500 consultas espaciais foi de 0,0198 ms para 1000 peças; trata-se apenas da consulta ao índice já construído. Os JSON contêm os valores sem arredondamento.

`THIRD_PARTY_NOTICES.md`, licenças e NOTICE Babylon acompanham o build. A migração está preparada para revisão/staging e não foi aplicada remotamente.


## Design dos componentes ? 12 de dezembro de 2026

A geometria gen?rica passou a ter silhuetas pr?prias para disjuntores de 1?4 polos, contactores, rel?s auxiliares e de seguran?a, bornes, fontes, PLCs, variadores, HMI, bot?es e ventiladores. Foram acrescentados chanfros, po?os de liga??o, parafusos circulares, manetes por polo, indicadores, ventila??o, conectores e identifica??o frontal. O ecr? HMI e o visor do variador s?o ilustra??es est?ticas, sem telemetria nem comandos. Os modelos s?o originais e ilustrativos; n?o representam especifica??es oficiais de fabricantes.

A biblioteca apresenta 25 miniaturas renderizadas a partir da mesma geometria da montagem. Carregam quando entram na ?rea vis?vel, usam cache limitado e um contexto WebGL tempor?rio partilhado, libertado no fim da fila. As pe?as continuam fundidas por prot?tipo e instanciadas. Acima de 250 inst?ncias, as pe?as n?o selecionadas usam geometria compacta; a sele??o recupera o detalhe completo sem recriar a cena. A focagem de pe?as preserva agora a orienta??o da c?mara.

Ficheiros principais: `panelDeviceGeometry.ts`, `panelDeviceMesh.ts`, `panelBabylonGeometry.ts`, `PanelBabylonViewport.tsx`, `PanelBabylonWorkspace.tsx`, `PanelComponentThumbnail.tsx`, `panelComponentThumbnails.ts` e `panel-babylon.css`, em `src/quotation/`. Usam Babylon.js 8.0.0, React 18 e Canvas 2D existentes; nenhuma depend?ncia adicionada. Os testes usam Node/esbuild, Babylon NullEngine e Playwright/Edge.

Valida??o: typecheck, lint e build de produ??o passaram; 217 testes frontend (incluindo polos, propor??es dos parafusos, normais e fus?o de geometria); os 16 grupos de cen?rios browser de montagem passaram. A inspe??o adicional verificou as 25 miniaturas, texturas frontais, focagem repetida, HMI e variador 3D, sem erros JavaScript. O benchmark confirmou a recupera??o de detalhe na sele??o para 500/1000 pe?as e a preserva??o da cena.

| Pe?as | Abertura / 3 frames (ms) | FPS | Frame p95 (ms) | Sele??o (ms) | Heap JS (MB) |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 1016.58 | 114.88 | 20.50 | 112.51 | 70.31 |
| 250 | 961.99 | 100.76 | 20.90 | 148.73 | 86.93 |
| 500 | 1198.94 | 79.99 | 28.90 | 156.49 | 125.45 |
| 1000 | 1481.63 | 53.38 | 36.70 | 217.76 | 193.95 |

Medi??o isolada em Edge headless/WebGL 2, viewport 1600 ? 1000, quatro categorias sint?ticas, janela de 3 segundos ap?s 500 ms de aquecimento. Os n?meros dependem do equipamento e n?o devem ser interpretados como compara??o controlada com a medi??o de 10 de dezembro. Heap exclui mem?ria GPU; n?o foi realizado ensaio remoto. O build mant?m o aviso de chunks superiores a 500 kB.

Evidências: `output/panel-component-design-20261212/`, incluindo detalhes de contactor, PLC, HMI e variador, biblioteca, montagem, resultados browser e `performance/browser-benchmarks.json`. Reproduzir com a fixture e os comandos anteriores, definindo `TERCIS_PANEL_E2E_OUT` e `TERCIS_PANEL_BENCHMARK_OUT` para uma pasta de saída distinta; a inspeção adicional executa-se com `python tests/e2e/panel_component_design.py`.

## Refinamento e novas famílias — 13 de dezembro de 2026

Os disjuntores modulares de 2/3/4 polos têm separação física dos polos, manetes solidárias, terminais numerados e parafusos com fenda cruzada. A biblioteca inclui um disjuntor térmico de motor trifásico com seletor rotativo, ajustes ilustrativos e seis terminais. Usa o tipo explícito `motor_breaker`, preservado na gravação, duplicação, renomeação e associação ao carril. Acrescentaram-se variadores compacto e de maior formato, além do formato anterior. Não foram inventadas correntes, potências ou especificações de fabricantes.

As calhas têm base, paredes ranhuradas, dentes e encaixes da tampa; existe uma opção aberta na biblioteca. Os carris têm rasgos de fixação efetivamente abertos na alma. Foi corrigido o deslocamento duplicado de peças internas quando a geometria das calhas era fundida fora da origem. As faces planas têm normais separadas dos chanfros, evitando reflexos triangulares. O conjunto usa iluminação de estúdio e um cubemap procedural local de 32 × 32 por face, sem descarregar HDRs. Os painéis frontais têm inscrições, ventilação e um novo grafismo HMI estático.

As 29 miniaturas maiores são PNGs preparados a partir da geometria e iluminação de produção. A biblioteca carrega-as com lazy loading nativo, sem criar um segundo contexto WebGL. `public/cad-components/manifest.json` regista hashes normalizados das seis fontes do desenho; os testes obrigam a regenerar imagens quando essas fontes mudam. O gerador usa o renderer Babylon existente e Edge/Playwright:

```powershell
$env:PYTHONPATH = Join-Path $PWD '.tools.local/cad-python'
python tests/e2e/generate_panel_component_thumbnails.py
node tests/e2e/build-notification-fixture.mjs
python tests/e2e/panel_component_design.py
$env:TERCIS_PANEL_E2E_OUT = 'output/panel-component-design-20261213/assembly-tests'
python tests/e2e/panel_babylon.py
$env:TERCIS_PANEL_BENCHMARK_OUT = 'output/panel-component-design-20261213/performance'
python tests/e2e/panel_babylon_benchmark.py
$env:TERCIS_PANEL_SQL_OUT = 'output/panel-component-design-20261213'
node scripts/test-panel-cad-sql.mjs
```

Ficheiros principais: os módulos de geometria, workspace, miniaturas e CSS já descritos, mais `panelCadLighting.ts`, `panelCadModel.ts`, o gerador Python e `public/cad-components/`. Usam Babylon.js 8.0.0, React 18 e Canvas 2D existentes; não foram adicionadas dependências à aplicação. A CLI Supabase foi usada temporariamente para criar `20261213131645_panel_motor_breaker_kind.sql`. Esta migração apenas amplia a lista de tipos físicos e mantém o contrato, SECURITY INVOKER, MFA, isolamento por organização e permissões existentes. Foi testada no PostgreSQL WASM local; não foi aplicada remotamente. O backend de destino precisa dela para aceitar a gravação do novo tipo.

Validação final: typecheck, lint e build de produção passaram; 222 testes frontend, 16 grupos browser de montagem e cinco suites SQL passaram com 91 migrações locais. A inspeção adicional renderizou 17 instâncias, verificou 29 miniaturas, focagem repetida, disjuntores de 2/3/4 polos, térmico de motor, variador, carril e calha aberta, sem erros JavaScript. As capturas e JSON finais estão em `output/panel-component-design-20261213/`.

| Peças | Abertura / 3 frames (ms) | FPS | Frame p95 (ms) | Seleção (ms) | Heap JS (MB) |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 2220,80 | 3,66 | 342,70 | 125,30 | 90,88 |
| 250 | 2456,04 | 34,51 | 39,00 | 307,24 | 96,35 |
| 500 | 2680,46 | 40,69 | 31,70 | 578,31 | 124,28 |
| 1000 | 3827,90 | 24,12 | 60,50 | 864,34 | 179,74 |

Medição local Edge headless/WebGL 2, janela de três segundos após 500 ms de aquecimento; heap não inclui GPU. A preparação das miniaturas eliminou o renderizador adicional da biblioteca, mas não eliminou as interrupções da primeira amostra. Esta medição não atinge 60 FPS e revela uma limitação de fluidez no arranque e em montagens grandes. Não constitui comparação controlada com medições anteriores. O build mantém os avisos de chunks acima de 500 kB. Os modelos, inscrições e ecrãs continuam genéricos e ilustrativos, sem telemetria nem certificação dimensional ou elétrica.
