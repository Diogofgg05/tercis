# Baseline dos orçamentos — 3 de dezembro de 2026

Branch independente: `audit/quotes-20261203`. Código de produto avaliado: `4e86f5e7666ae73204748eb26a287672d50273d7`.

O checkout principal já continha alterações não entregues de Quotation Studio e Design System. Essas alterações foram preservadas na branch `design/quotation-studio-3-20261202`. Esta baseline foi executada num worktree limpo da revisão anterior, antes de qualquer correção nesta branch. Não representa a interface publicada nem valida o redesign em curso.

## Resultados observados antes das correções

| Verificação | Resultado | Evidência |
| --- | --- | --- |
| Testes frontend | 131 passaram, zero falhas | [Log](assets/quote-audit-20261203/baseline/frontend.txt) |
| TypeScript / ESLint | Passaram | [TypeScript](assets/quote-audit-20261203/baseline/typecheck.txt), [lint](assets/quote-audit-20261203/baseline/lint.txt) |
| Build de produção | Passou; aviso existente de chunk superior a 500 kB | [Log](assets/quote-audit-20261203/baseline/build.txt) |
| PostgreSQL / RLS | 79 migrações e 69 regressões passaram | [Log](assets/quote-audit-20261203/baseline/sql.txt) |
| Concorrência de leitura | 30 clientes, 35 427 transações, zero falhas | [Resultado](assets/quote-audit-20261203/baseline/sql-baseline.json) |
| Restauro local | Dados, políticas, funções, proprietários e permissões coincidiram entre dois clusters descartáveis | Mesmo resultado SQL |
| Lista, filtros, cursores, menus e recuperação de erro | Passaram no Edge | [Log](assets/quote-audit-20261203/baseline/workspace.txt) |
| Interações, rascunhos no sino, drawer, CSV, atalhos, duplicação/ordem de linhas e geometria dos campos | Passaram | [Log](assets/quote-audit-20261203/baseline/interactions.txt) |
| Capturas dedicadas | 50 capturas em 1920, 1440, 1024, 768, 390 e 360 px; zero erros JavaScript e zero overflow horizontal nos estados medidos | [Medições completas](assets/quote-audit-20261203/baseline/captures.json) |
| Acessibilidade automática | Falha de contraste na pré-visualização em desktop e telemóvel | Mesmo ficheiro; `#777` sobre branco = 4,47:1 e `#888` = 3,54:1 |
| Teste antigo de conflito | Parou na linha 41 por procurar no editor uma mensagem de recuperação movida para notificações; passos posteriores não executados | [Falha integral](assets/quote-audit-20261203/baseline/experience.txt) |

O navegador executa os componentes React e o CSS compilado reais, com dados e transporte simulados. MFA é substituído nessa fixture. Os testes SQL usam PostgreSQL e RLS reais, mas as funções de Auth e as tabelas de Storage são stand-ins. Nenhum destes resultados comprova login, MFA, API, scanner, emails, carga ou restauro no ambiente alojado.

## Reproduções financeiras anteriores à correção

| Entrada aceite pela validação | Cálculo antes de persistir | Valor confirmado no PostgreSQL |
| --- | --- | --- |
| Custo 1,23445; acréscimo 20%; quantidade 10 000 | 14 813,00 € | 14 814,00 €; custo armazenado 1,2345 |
| Quantidade 0,5015; custo 1000 | 501,50 € | 502,00 €; quantidade armazenada 0,502 |
| IVA 23,005%; líquido 10 000 | 12 300,50 € | 12 301,00 €; taxa armazenada 23,01 |

A validação devolveu uma lista vazia nos três casos: [execução do código cliente](assets/quote-audit-20261203/baseline/financial-client.json). A mesma informação foi gravada através de `save_budget_with_panels` e lida pela consulta financeira: [resultado PostgreSQL](assets/quote-audit-20261203/baseline/financial-postgres.json).

Adicionalmente, `Math.round(0.5015 * 1000) / 1000` devolve `0.501`, enquanto o motor decimal comum e o PostgreSQL devolvem `0.502`. A origem é o arredondamento binário no `QuantityField`, separado do motor financeiro.

## Capturas preservadas

![Editor antes das correções, 1920 px](assets/quote-audit-20261203/baseline/editor-info-1920.png)

![Itens antes das correções](assets/quote-audit-20261203/baseline/editor-items-1440.png)

![Pré-visualização antes das correções](assets/quote-audit-20261203/baseline/preview-desktop.png)

O [manifesto](assets/quote-audit-20261203/baseline/manifest.json) regista SHA-256 das 14 capturas selecionadas para Git. As 50 imagens originais continuam em `output/quote-audit-20261203/baseline/` no checkout principal, sem recorte nem reconstrução. O script [quote_audit.py](../.tools.local/worktrees/quotes-audit-20261203/tests/e2e/quote_audit.py) permite repetir a captura após `npm run build` e `node tests/e2e/build-notification-fixture.mjs`, com Playwright/Edge e axe-core locais.

As correções e a análise estrutural serão documentadas separadamente para manter esta baseline imutável.
