# TERCIS UI 1.1.1 — menor luminosidade

Ajuste após o feedback «acho muito claro», na mesma branch de design.

- Navegação em verde profundo `#172D23`, com texto claro e papéis específicos para hover, seleção, contagens e perfil.
- Fundo geral cinza-esverdeado `#E1E6E0`; cartões em `#F7F9F5`, sem branco puro; superfícies secundárias `#D9E1D8`.
- Bordas mais definidas e texto secundário mais escuro. Verde secundário `#365F46` para manter contraste nos novos fundos.
- Foco de teclado em acento claro na navegação escura.
- Aplicação global por tokens, incluindo editor, portal, formulários e landing. As imagens ilustrativas da interface na landing foram atualizadas.

O resultado usa navegação escura e conteúdo de leitura neutro, com menor luminosidade; não é um tema escuro completo. Não foram alteradas funcionalidades, regras financeiras, permissões ou backend.

[Comparação visual](../output/tonal-refinement-20261205/index.html). As capturas anteriores de dashboard, orçamentos e relatórios provêm da revisão `0d1f4a4`. As restantes vistas documentam o estado atual, sem inventar uma comparação anterior.

Validação: 49 cores semânticas e 22 pares de contraste declarados; build, lint e typecheck; navegador Edge com transporte sintético em desktop e telemóvel. Os resultados concretos estão nos JSON e logs da pasta de evidência. Não se trata de nova aceitação do ambiente de produção.
