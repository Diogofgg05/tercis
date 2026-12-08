# Carga — PostgreSQL local

Ensaio `scripts/load-test-local.mjs`: PostgreSQL Supabase 17.12, Unix socket sem portas publicadas, 2 CPU / 2 GiB, 1 000 rascunhos sintéticos, RLS real e identidade JWT de suporte sintética. Cada transação lê contagem e página ordenada de 25 orçamentos. Cinco segundos por patamar: duração curta de diagnóstico, não dimensionamento de produção.

Limiar de paragem: mais de 1% de erros ou p95 superior a 2 000 ms. A preparação inicial falhou por fixtures incompletas; esses logs foram conservados. A medição válida antes da otimização é `load.json`; depois, `load-after.json`, incluindo plano e amostras de recursos.

Antes: com 10 ligações, 30 transações, 0 erros, p50 1 921 ms, **p95 2 597 ms**; interrompido. Não foram inventados patamares superiores para essa versão.

| Ligações após otimização | Transações | Erros | p50 ms | p95 ms | p99 ms | TPS |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 1 158 | 0 | 12,39 | 92,94 | 96,63 | 228,64 |
| 25 | 1 105 | 0 | 101,87 | 198,09 | 283,08 | 214,96 |
| 50 | 1 220 | 0 | 196,82 | 395,17 | 629,29 | 233,15 |
| 100 | 1 446 | 0 | 300,60 | 681,63 | 1 284,28 | 268,10 |
| 200 | 887 | 0 | 996,44 | **3 188,70** | 3 489,09 | 150,20 |

O último patamar excedeu o limiar e terminou o ensaio. A comparação é de laboratório, com instrumentação e possível carga de outros testes no mesmo computador. Não converter ligações SQL em «utilizadores simultâneos suportados». Faltam carga HTTP/Auth/Storage/Realtime alojada, múltiplos perfis/empresas, escritas, duração prolongada e limites do fornecedor. Não foi aplicada carga à produção.
