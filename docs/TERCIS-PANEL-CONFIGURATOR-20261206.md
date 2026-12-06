# TERCIS — Industrial Electrical Panel Configurator

Branch `feat/electrical-panel-configurator-20261206`, a partir de `b9097e5e9582d3d4f68777daf9b1151e4d30d78a`. A revisão integra o centro comercial e o motor industrial anteriores. Não altera a main ou bases de dados alojadas.

## Auditoria e matriz de funcionalidades

| Área | Estado anterior / causa | Implementação e evidência |
| --- | --- | --- |
| Vários quadros | Já existiam UUID, nome, série única, seleção, reordenação e cartões. | Preservados em `QuotePanels`; estado operacional acrescentado aos cartões. Duplicações continuam sem série. |
| Identificação | Referência, tipo, quantidade e dimensões já existiam. | Identificação única na proposta, fabricante declarado, características, observações, estado e responsável interno ativo. Validação no frontend e servidor. |
| Zonas | Nomes configuráveis e associação de artigos existentes. | Nove categorias organizacionais, ordenação, regiões posicionáveis, contagem de linhas e quantidades por unidade. Custos e subtotais reconciliados; horas não se somam a unidades de componentes. |
| Grupos | Exclusividade por quadro já implementada, evitando contribuição duplicada. | Ordenação persistida dos grupos associados; preserva a exclusividade, a pesquisa e os filtros de materiais. |
| Catálogo | Pesquisa autorizada e fotografias identificadas já existentes. | Mantidos. A seleção visual abre a ficha exata por referência/marca; não propõe equivalentes nem deriva dimensões de imagens. |
| Visualização | Apenas contorno dimensional com faixas ilustrativas. | SVG interativo, chapa de montagem, trilhos DIN, calhas, zonas e componentes. Formulário de coordenadas, rato, teclado, zoom, seleção e remoção apenas da posição. |
| Proveniência | Dimensões declaradas sem confirmação distinguida. | Dimensões físicas exigem confirmação e fonte. Componentes sem medidas permanecem símbolos. A alteração das dimensões do armário invalida a confirmação, preserva a organização e assinala elementos fora dos limites. |
| Custos | Cálculo por quadro e classificação por grupos já existiam. A tabela de materiais podia mostrar o preço horário de venda na coluna de custo. | Corrigida a apresentação do custo quando `unit_sale` é independente. Totais de aquisição, venda, lucro e margem; horas incluídas por especialidade; quantidades/custos por zona. Rentabilidade segue a permissão de relatórios. |
| Quantidade de quadros | A BOM já guardava quantidades totais para a configuração. | Contrato preservado e explicado na interface. Quantidade de quadros e horas planeadas não multiplicam ou acrescentam custos implicitamente. |
| Modelos | Snapshots pessoais canónicos e reutilização já existentes. | Preservam layout, zonas e características. Novos IDs para artigos, grupos, zonas, trilhos/calhas; limpam identificação, responsabilidade, série, estado operacional e anexos ao aplicar. Custos/referências exigem reconfirmação antes de submeter. |
| Documentos | Storage privado, quarentena, análise e ligações por quadro existentes. | Classificação individual: fotografia, esquema, documentação, BOM, desenho, ficha técnica, ensaio ou entrega. Classificações fazem parte da versão privada e só podem referir anexos do próprio quadro/proposta. |
| Intercâmbio | Importador CSV/XLSX com revisão já existente. | Entrada direta de importação para o quadro selecionado e exportação CSV da BOM. Mapeamento de colunas e confirmação explícita de referências/custos preservados. |
| StockControl | Sem dependência. | Contrato `PanelStockAdapter` separado, sem chamadas ou credenciais. Exportação de necessidades apenas de materiais/consumíveis incluídos, excluindo horas e serviços. Não inventa stock, faltas ou reservas. |
| Escala | Tabela paginada a 100 linhas já existente. | Preservada. Desenho mostra no máximo 200 posições e seletor no máximo 100 correspondências; pesquisa permite chegar às restantes. Ensaio real de UI com 5 000 linhas e posições. |
| Versões e permissões | Gravação atómica, versão otimista, snapshots internos, MFA e RLS existentes. | Novos campos sujeitos à mesma transação e isolamento. Projeção pública continua sem layout, zonas, responsabilidades privadas, custos, margens ou documentos internos. |

## Responsabilidades do código

- `PanelLayoutEditor.tsx`: interação SVG e edição geométrica; não cria linhas financeiras.
- `panelLayout.ts`: estados, classificações, contrato geométrico e remapeamento de identidades.
- `panelContracts.ts`: validação integrada com grupos, artigos e anexos existentes.
- `panelWorkspace.ts`: contribuição por quadro/zona, horas incluídas, aplicação de modelos e snapshots.
- `PanelOperations.tsx`: identidade operacional, responsabilidade, subtotais e intercâmbio.
- `panelExchange.ts`: projeção sem custos para CSV e fronteira opcional de stock.
- `PanelSpecifications.tsx`: integra estes componentes com catálogo, grupos, materiais e anexos existentes.
- `20261206202356_industrial_panel_configurator.sql`: validação dos novos metadados privados e sanitização de snapshots de modelos.

Não foi acrescentada uma dependência de runtime, um motor 3D ou um SDK de fornecedor de stock.

## Contrato geométrico e segurança técnica

O desenho usa milímetros introduzidos pelo utilizador, com valores finitos entre 0 e 1 000 000. Há até 100 trilhos/calhas e 5 000 posições por configuração; o limite existente do documento privado continua a aplicar-se. A representação interativa do armário exige largura, altura, fonte e confirmação.

Chapa, trilhos/calhas e retângulos de componentes exigem dimensões positivas e fonte confirmada. Um componente sem dimensões usa um símbolo identificado, cuja dimensão gráfica não representa ocupação física. Uma posição representa a linha completa da BOM, incluindo a sua quantidade; não instancia automaticamente várias cópias físicas.

Zonas sem limites explícitos usam faixas ilustrativas iguais, pela ordem configurada. É possível introduzir as suas regiões comerciais. Estas não afirmam segregação elétrica, distâncias regulamentares ou encaixe validado.

Mover uma peça ou mudar o zoom não altera quantidades, preços ou custos. Apagar uma posição não apaga o artigo. Reduzir dimensões não desloca silenciosamente elementos; exige nova confirmação e permite rever os limites. Setas movem 1 mm e Shift + seta 10 mm.

A interface não verifica dimensionamento elétrico, seletividade/proteção, dissipação térmica, compatibilidade, conformidade, certificação ou aptidão do armário. «Preparado» é um estado operacional. A validação técnica permanece com profissionais qualificados. A confirmação de uma fonte é uma declaração do utilizador, não uma verificação automática do fabricante.

## Finanças, cópias e documentos

Os custos continuam a resultar apenas de linhas incluídas na proposta. Materiais opcionais e alternativas seguem a projeção comercial existente. O custo de um serviço por hora usa `unit_cost`; a venda pode usar `unit_sale`. Consumíveis, engenharia, montagem, programação, ensaios, transporte e indiretos usam grupos distintos. Horas planeadas são informação de planeamento, sem lançamento financeiro implícito.

No cenário de regressão, duas unidades a custo 100 e oito horas a custo 30/venda 55 resultam em custo 440 e venda sem IVA 680. Indicar três quadros ou 500 horas planeadas não altera esses valores. A decomposição por zonas reconcilia com o subtotal do quadro. Custos por confirmar apresentam-se como tal na rentabilidade.

Os modelos são capturados pelo servidor a partir da versão gravada e acessível da proposta. Não confia num snapshot fornecido pelo navegador. A duplicação dentro da mesma proposta preserva as condições comerciais; reutilizar um modelo requer reconfirmar os custos, referências e fonte das dimensões do armário, sem transportar anexos, responsabilidade ou números de série.

Documentos continuam no bucket privado existente, com os controlos de MIME/tamanho, quarentena e estados de análise já implementados. A classificação «desenho» ou «ensaio» não valida o conteúdo nem concede acesso de download. Só ficheiros no estado `clean` podem ser descarregados. São preservados os formatos suportados pelo pipeline existente: PDF, PNG, JPEG, WebP e TXT. Os testes verificam classificação, versão e bloqueio em quarentena; não executam um antivírus externo real.

## CSV, EPLAN e futura ligação de stock

CSV: UTF-8 com BOM, separador `;`, decimal com ponto. Colunas: quadro, referência, fabricante, descrição, quantidade, unidade, zona, inclusão e tipo de custo. Exporta referências reais da BOM e exclui custos, margens e metadados privados. Usa o escape de fórmulas já existente no produto: células com prefixos perigosos recebem apóstrofo de proteção; um sistema recetor deve considerar essa convenção no mapeamento. O contrato de integração em memória mantém a referência original.

O importador aceita CSV/XLSX nos limites já existentes, permite mapear campos e compara identificadores exatos do catálogo. Requer revisão e confirmação antes de inserir as linhas no quadro escolhido. Não importa projetos elétricos nativos, macros ou layouts EPLAN.

A documentação EPLAN descreve importação/exportação de listas em CSV e esquemas de associação de campos. A preparação desta entrega é um intercâmbio neutro sujeito a esse mapeamento; não foi validada numa instalação EPLAN. Referências: [ação partslist 2026](https://www.eplan.help/en-us/Infoportal/Content/Plattform/2026/Content/htm/availableactions_o_partslist.htm), [importação com associação de campos](https://eplan.help/en-us/infoportal/content/plattform/2022/content/htm/articlesgui_h_artikelimportieren.htm).

`PanelStockAdapter` define consulta de disponibilidade e pedido de reserva com ID de organização, proposta, versão e chave de idempotência. Não existe implementação ligada ao StockControl. Uma futura implementação deverá derivar a empresa e autoridade da sessão no backend, reler a versão/BOM e validar permissões, quantidades e reservas; não deve confiar nos IDs fornecidos pelo navegador. Sem integração, o TERCIS apresenta apenas necessidades de materiais/consumíveis classificados, sem estimar disponibilidade ou efetuar reservas.

## Verificação e limites

Baseline: 190 testes frontend e duas capturas anteriores às alterações, em Edge real. Novos testes cobrem proveniência, posições, identidades, custos, horas, zonas, cópias, pruning e exportação sem informação financeira.

- TypeScript, ESLint, build e tokens/contrastes TERCIS UI.
- 198 testes frontend.
- PostgreSQL descartável sem rede e sem portas publicadas: 89 migrações e 82 suites, incluindo dados visuais, responsabilidade, classificação documental, rollback, versões, MFA, multiempresa e privacidade pública.
- Edge real: configuração, seleção exata do catálogo, regiões comerciais, posições por rato/teclado, zoom, resize, CSV, anexos, modelos, cópias, perfil sem margens e 5 000 posições.
- Regressão do Studio anterior: 12 verificações funcionais e 62 auditorias de acessibilidade em oito resoluções. Os totais finais do novo percurso e os resultados estão em `output/panel-configurator-20261206/validation.json`.

O comando `supabase db advisors` foi tentado apenas com destino local. Não conseguiu ligar a `127.0.0.1:54322`, porque a stack CLI não estava iniciada. Os testes PostgreSQL usam um cluster descartável independente e verificam os grants/RLS reais das migrações; não se declara que os advisors passaram. Não foi iniciada uma stack nem consultado um projeto remoto para contornar essa limitação.

Permanece o aviso anterior de chunks de build acima de 500 kB. A migração e o frontend não foram publicados. Não foram comprovados Auth/Storage/MFA no ambiente alojado, um antivírus externo real, EPLAN nativo ou StockControl. A passagem dos testes locais não declara prontidão de produção.

Capturas antes/depois, resultados, logs e hashes estão em `output/panel-configurator-20261206`. Dados e transporte de browser são sintéticos; as operações SQL usam PostgreSQL real com um substituto local de Auth. Referências de segurança: [Storage/RLS Supabase](https://supabase.com/docs/guides/storage/security/access-control) e [changelog consultado](https://supabase.com/changelog.md).
