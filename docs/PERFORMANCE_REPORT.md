# Performance — medidas e limites

Baseline `fca6ea1`, mesmo projeto/lockfile e build Vite local; medição por `scripts/measure-bundle.mjs`. Gzip Node padrão, soma do grafo estático inicial, excluindo imports dinâmicos. Não é uma medição de rede nem de utilizadores reais.

| Medida | Antes | Depois medido |
| --- | ---: | ---: |
| JavaScript inicial, sem compressão | 719 943 B | 486 634 B |
| JavaScript inicial, gzip | 225 668 B | 149 150 B |
| Redução inicial | — | 32,4% sem compressão; 33,9% gzip |
| Chunk ManufacturerLibrary | 506 868 B | Dados carregados por packs sob pedido; maior pack ~461 kB |
| CSS global inicial | 620 280 B | Mantido; redução estrutural ainda pendente |

Após a medição ocorreram pequenas alterações de controlos/manifesto; o inventário final fica nos JSON de evidência. Não aumentar `chunkSizeWarningLimit`: o limite Vite original de 500 kB foi preservado.

Mudanças: área autenticada/carregador de chamadas diferidos depois dos gates de sessão/perfil/MFA; packs de fabricantes com loading/retry e invalidação correta de filtros; SVG limita apresentação a 200 elementos e lista a 100 por pesquisa; histórico limitado a 30 comandos/8 MiB de snapshots.

As melhorias SQL/RLS estão em [LOAD_TEST_REPORT.md](LOAD_TEST_REPORT.md). A otimização preserva condições dependentes das linhas e faz InitPlans apenas para helpers STABLE sem argumentos.

LCP ≤2,5 s, INP ≤200 ms e CLS ≤0,1 são objetivos, **não resultados comprovados**. Faltam medições alojadas com rede/CPU limitadas, dispositivos físicos, memória/render e dados de campo. Capturas e testes funcionais não substituem Core Web Vitals.
