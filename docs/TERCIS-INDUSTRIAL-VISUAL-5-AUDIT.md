# TERCIS Industrial Visual Experience 5 — auditoria inicial

## Arquitetura encontrada

O percurso ativo é `BudgetEditor → PanelSpecifications → PanelCadWorkspace → PanelBabylonWorkspace → PanelBabylonViewport`. `PanelCadWorkspace` reexporta o workspace Babylon; não há necessidade de outro configurador. O documento físico em milímetros é `CadDocument`, com histórico Zustand, validação, RBush e gravação no contrato industrial existente. As quantidades físicas são independentes das quantidades e preços da BOM.

`PanelCadCanvas`/Konva, `PanelCadThree`/Three.js, `PanelPerspective`, `panelVisual`, `panelDeviceArtwork` e `panelLayout` mantêm funções anteriores, migração de layouts e documentação. O importador STEP usa OCCT num worker dedicado; GLB é convertido de Three.js para Babylon com limites de complexidade e bloqueio de recursos externos. Os modelos importados são temporários na versão inicial. Não se elimina nenhum destes percursos sem preservar os seus contratos.

## Causas visuais e de interação

- As cores hexadecimais sRGB eram passadas diretamente ao `albedoColor` linear do PBR. Os tons escuros tornavam-se cinzentos e o contraste dos equipamentos perdia-se.
- O ambiente procedural de 32 px e a iluminação direta não tinham sombras de contacto, rugosidade ou microtextura. Os metais e plásticos partilhavam uma resposta visual demasiado próxima.
- Os materiais de etiquetas misturavam difusão e emissão. Há margem para melhorar a nitidez, a escala tipográfica e a separação entre impressão e ecrã.
- O armário já tinha chapa dobrada, porta, vedantes e dobradiças, mas faltavam pormenores de instalação, bases, placas de cabos e acabamentos reconhecíveis.
- A chave da porta incluía o ângulo: o grafo da porta era destruído e reconstruído durante a abertura. A animação deve atualizar apenas os pivôs.
- A biblioteca tinha 29 modelos e miniaturas reais preparadas, mas faltavam categorias, favoritos, recentes e várias famílias industriais.
- O UI ativo era orientado à equipa: quatro etapas, parâmetros dimensionais e nenhuma preservação formal de pedido original versus proposta.
- Os clientes não podiam editar orçamentos internos, corretamente. Um modo visual de cliente precisa de um contrato próprio autorizado por RLS/RPC, reutilizando o mesmo motor, sem abrir o editor financeiro.

## Persistência e segurança

O servidor valida estritamente as chaves de `panel_specs`, do armário e de cada entidade. Novos tipos, opções e metadados precisam de migrações locais e testes do contrato, não apenas tipos TypeScript. O pedido original do cliente deve ser preservado pelo servidor, com revisões e autoria, e não por uma cópia editável no navegador. Modelos e fotografias devem permanecer privados. A troca de modelos deve preservar a posição e rever dimensões/interferências, sem alterar artigos ou valores comerciais.

## Investigação de renderização

O PBR, texturas locais e instancing já estão disponíveis no Babylon.js 8 instalado. Serão reutilizados. O [ambiente PBR](https://doc.babylonjs.com/features/featuresDeepDive/materials/using/HDREnvironment/) e o [pipeline de imagem](https://doc.babylonjs.com/features/featuresDeepDive/postProcesses/defaultRenderingPipeline) permitem melhorar materiais, tone mapping e antialiasing sem outro motor.

As [sombras direcionais](https://doc.babylonjs.com/features/introductionToFeatures/chap7/shadows/) são adequadas à porta e às peças móveis. O [IBL Shadows](https://doc.babylonjs.com/features/featuresDeepDive/postProcesses/IBLShadowsRenderingPipeline) exige voxelização e é orientado a cenas estáticas; não é a primeira opção para este editor articulado. [SSAO](https://doc.babylonjs.com/features/featuresDeepDive/postProcesses/SSAORenderPipeline) deve ser opcional e ter resolução reduzida, conforme o perfil de qualidade.

## Validação de referência

As capturas de referência são produzidas pelo Edge/Playwright em `output/industrial-visual-5/before/`, a partir da aplicação real com transporte de dados sintético. Não são imagens conceptuais. Os testes de dados e permissões são verificados separadamente no PostgreSQL local. Nenhuma migração é aplicada à produção sem autorização.
