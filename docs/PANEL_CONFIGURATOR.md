# Configurador de quadros — comandos e contratos

Preserva o módulo descrito em [TERCIS-PANEL-CONFIGURATOR-20261206.md](TERCIS-PANEL-CONFIGURATOR-20261206.md). Extensão do layout privado schema 1; não altera automaticamente preços, quantidades, séries, responsabilidade ou documentos.

`PanelLayoutEditor` mantém verificação dimensional e formulários. `PanelCanvasWorkspace` organiza biblioteca/pesquisa/categoria/fabricante, SVG e propriedades em painéis responsivos. `panelCommands.ts` contém transformações puras; `usePanelCommands.ts` controla snapshots, undo/redo e invalidação por versão/alteração externa. SQL valida novamente cada operação persistida.

| Ação | Comportamento |
| --- | --- |
| Clique / Shift + clique | Seleção simples / múltipla; grupos expandem seleção |
| Arrastar no fundo | Seleção por área dos elementos apresentados |
| Setas / Shift + seta | Deslocação 1 / 10 mm |
| Espaço / «Deslocar vista» | Alterna pan; arrastar desloca a área com scroll |
| Ctrl/Cmd+A | Seleciona o conjunto apresentado, não os 5 000 elementos invisíveis |
| Ctrl/Cmd+D | Duplica exclusivamente gráficos; mantém ligação à mesma linha BOM |
| Ctrl/Cmd+Z / Shift+Z / Y | Undo/redo de comandos visuais; também há botões |
| Delete | Retira gráficos desbloqueados; não elimina artigos comerciais |
| Grupos / locks | Movimento conjunto; lock impede alterações parciais |
| Alinhamento/distribuição | Usa dimensões/caixas; grupos mantêm distâncias internas |
| Rotação 90° | Só com dimensões verificadas; símbolos desconhecidos não declaram escala |

Grelha configurável 1–100 mm e snap de translação por âncora; guias visuais de posição. Guias magnéticas avançadas, redimensionamento direto por handles e pan/zoom gestual avançado não estão declarados completos.

`copies` associa cada UUID gráfico a uma linha própria do quadro; `editor` guarda grelha, grupos, locks e rotações. Limites: 100 estruturas, 5 000 posições de linhas, 1 000 cópias gráficas, 100 grupos; o limite JSON global anterior mantém-se. Cópias de modelos remapeiam linhas/estruturas/grupos/locks/rotação e eliminam ligações órfãs. Nenhum custo entra no total através de um gráfico.

O histórico compara o layout atual antes de replay; muda de versão, limpa histórico. O backend continua a controlar a versão do documento completo. Isto não é colaboração CRDT nem merge automático de edições concorrentes.

Dimensões precisam de fonte/confirmacão; representação ilustrativa quando desconhecidas. Não verifica encaixe físico, compatibilidade, térmica, proteção, normas ou certificação. Custo nas propriedades só aparece quando a permissão financeira é passada pelo consumidor.

Evidência local: testes frontend, `panel_editor_commands.sql`, 19 verificações de navegador e 12 auditorias axe, incluindo seleção por área. Auth/API do browser são sintéticos; PostgreSQL/RLS é exercitado separadamente. Capturas: `output/production-readiness-20261206/browser/panels/`.
