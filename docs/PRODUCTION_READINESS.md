# TERCIS — preparação de produção

Revisão de 8 de dezembro de 2026. **Lançamento comercial bloqueado.** Esta entrega melhora e testa o candidato; não aprova a produção.

Base: `fca6ea155fa311d3f8667656a20d12f6aac44eae`, branch isolada `release/production-readiness-20261206`. Foram consultadas branches locais/remotas e PRs abertos. A branch divergente `audit/quotes-20261203` contém três commits; a migração financeira `20261203185815_quote_numeric_input_contract.sql` tem o mesmo blob `74be8adf6fc9aa80211388085084e3de34445034` nas duas revisões. As alterações dessa auditoria não devem ser integradas cegamente sobre o editor mais recente. Main e a base de produção não foram alteradas.

A branch original recebeu depois `935d489`, apenas com evidências históricas em `output/`. Foi verificado que não altera código/configuração/migrações. O checkout original permanece nessa branch; o código desta entrega encontra-se no worktree `.tools.local/worktrees/production-readiness-20261206`, sem substituir o trabalho do proprietário.

## Matriz de entrega

| Área | Estado | Evidência / limite |
| --- | --- | --- |
| Instalação limpa de PostgreSQL, finanças, MFA e RLS | Testado localmente | 91 migrações; 84 regressões, Auth/Storage de suporte sintéticos. `output/production-readiness-20261206/logs/postgres-policy.log` |
| Supabase staging independente | Implementado | `bhmbiyshdhkzqhgbtqkd`, `eu-west-1`; inventário em [STAGING_VALIDATION.md](STAGING_VALIDATION.md) |
| Frontend privado de staging | Validado em staging | Publicação privada separada e capturas reais da landing a 1440/390 px; fluxos Auth e headers HTTP pendentes |
| Auth/MFA real, 3 empresas e 4 perfis | Bloqueado | CLI autenticada recebe 403 ao ler chaves administrativas; não substituído por tokens fictícios |
| Pesquisa exata de referências | Testado localmente | RPC com cursor, fingerprint e RLS; 135 resultados exercitados |
| Configurador SVG e comandos | Testado localmente | Seleção múltipla, grupos, bloqueios, alinhamento, cópias gráficas, rotação e undo/redo; [PANEL_CONFIGURATOR.md](PANEL_CONFIGURATOR.md) |
| Desempenho de carregamento | Testado localmente | JS inicial ~720 → 487 kB; redução ~32%; [PERFORMANCE_REPORT.md](PERFORMANCE_REPORT.md) |
| Carga SQL/RLS | Testado localmente | Ensaio progressivo até 200 ligações; limiar excedido em 200. Não representa capacidade SaaS; [LOAD_TEST_REPORT.md](LOAD_TEST_REPORT.md) |
| Antivírus | Parcial | ClamAV real e gateway local: 8 verificações. Pipeline alojado pendente |
| Email | Bloqueado | Sem conta Resend/domínio/remetente configurados. Destinatário autorizado recebido; entrega não comprovada |
| EPLAN | Bloqueado | Proprietário indicou não ter instalação nem ficheiro real exportado |
| StockControl | Parcial | Contrato versão 1 e testes locais; sem ligação externa nem reservas reais |
| Backups/restauro alojados | Pendente | Restauro local com ACL/RLS comprovado; ambiente alojado independente por validar. [BACKUP_RESTORE_REPORT.md](BACKUP_RESTORE_REPORT.md) |
| Monitorização/alertas alojados | Parcial | Funções protegidas instaladas; agendamento, destinatário e entrega de alertas pendentes |
| CI do candidato | Pendente | Só uma execução no SHA exato pode validar esta coluna |
| Auditoria independente e produção | Pendente | Esta revisão não teve revisor independente; nenhuma categoria marcada «Pronto para produção» |

Os estados distinguem implementação de validação: **Implementado**, **Testado localmente**, **Validado em CI**, **Validado em staging**, **Pronto para produção**, **Bloqueado**, **Parcial**, **Pendente**. Um teste com transporte sintético nunca recebe «Validado em staging».

## Problemas confirmados e corrigidos nesta revisão

| Prioridade | Causa e impacto | Correção e evidência |
| --- | --- | --- |
| P1 | `BudgetConsultationDialog.tsx` comparava `responsible?.id` com `assigned_to`. Quando ambos estavam ausentes, tentava ler `.name` de undefined e impedia consultar a proposta, incluindo no portal | Exige objeto responsável antes da comparação; o teste global que reproduziu a falha passou depois da correção |
| P2 | Pesquisa técnica/BOM dependia de uma página fuzzy de 50 resultados e recusava consultas extensas | RPC de identificação exata com cursor e fingerprint; 135 resultados, alterações entre páginas e isolamento testados |
| P2 | RLS repetia identidade/assurance por linha; p95 de leitura excedeu 2 s com 10 ligações no laboratório | InitPlans para seis helpers STABLE sem argumentos, mantendo condições e grants; 84 regressões e nova carga |
| P2 | O ensaio CI de restauro removia proprietários/ACLs e comparava apenas parte dos dados | Dump preserva essas propriedades; comparações de segurança adicionadas. Resultado efetivo em [BACKUP_RESTORE_REPORT.md](BACKUP_RESTORE_REPORT.md) |
| P2 | Carregamento inicial incluía a área interna antes de ser necessária; fabricantes tinham chunk >500 kB | Área autenticada e dados de fabricantes diferidos; medição por grafo de imports, sem aumentar o limiar Vite |

## Classificação técnica preliminar (0–20)

Notas de engenharia baseadas apenas na evidência disponível, sem certificação independente nem classificação final de produção.

| Categoria | Nota | Fundamentação |
| --- | ---: | --- |
| Arquitetura | 14 | Área autenticada diferida, comandos isolados e contratos tipados; Workspace continua extenso e migrações têm substituições dinâmicas guardadas |
| Segurança | 12 | Regressões de autorização, MFA, upload e fornecedores; faltam revisão independente, revisão integral dos avisos e pen-test alojado |
| Isolamento multiempresa | 15 | RLS real e testes cruzados, incluindo alterações de identidade; Auth/Storage/Realtime alojados com 3 empresas por validar |
| Autenticação | 12 | Gate MFA preservado e controlo no servidor; recuperação, convites e sessões reais pendentes neste staging |
| Integridade financeira | 16 | Motor decimal e testes SQL/frontend preservados, cópias gráficas sem duplicar custos; falta fechar PDF/email real e fluxos alojados |
| Funcionalidades industriais | 15 | Estrutura comercial, quadros, BOM e modelos existentes preservados; EPLAN e integração de stock não validados externamente |
| Design | 15 | TERCIS UI e configurador compacto; aprovação estética e dispositivos físicos pendentes |
| Consistência visual | 14 | Tokens partilhados e três painéis responsivos; CSS histórico continua extenso |
| Acessibilidade | 14 | Navegação por teclado e auditorias axe; não substitui leitor de ecrã nem avaliação manual integral |
| Performance | 14 | Redução de JS inicial e RLS medida; CSS inicial ~620 kB e Core Web Vitals alojados pendentes |
| Escalabilidade | 12 | BOM de 5 000 linhas e carga SQL medida; 200 ligações excederam o limiar e não há ensaio HTTP/Auth representativo |
| Estabilidade | 15 | Build/tipos/lint, regressões de gravação e comandos; faltam ensaios prolongados em staging |
| Integrações | 8 | ClamAV local real; email, EPLAN e StockControl externo incompletos |
| Backups e recuperação | 8 | Ferramentas de verificação existentes; RPO/RTO alojados e restauro independente não comprovados nesta entrega |
| Monitorização | 9 | Métricas operacionais e função protegida; faltam alertas ativos, retenção e prova de receção |
| Preparação comercial | 8 | Candidato testável; acesso final, recuperação, entrega de email e gate independente bloqueiam lançamento |

## Resultados reproduzíveis

209 testes frontend passaram, assim como TypeScript, lint e build. PostgreSQL limpo: 91 migrações e 84 regressões, com restauro de dados, proprietários, ACLs, RLS e funções. Edge Functions: seis typechecks Deno. Navegador real com transporte sintético: 19 verificações do configurador/12 auditorias axe, 12 fluxos do editor/62 auditorias axe e revisão global com 28 capturas/5 verificações. Os resultados alojados têm âmbito próprio: landing privada em dois tamanhos e quatro recusas HTTP 401 de endpoints não autorizados. ClamAV real local: oito verificações, incluindo EICAR inofensivo.

Logs, capturas, resultados estruturados e SHA-256 estão em `output/production-readiness-20261206/`; a [comparação visual](../output/production-readiness-20261206/comparison/index.html) distingue baseline e candidato. Falhas intermédias de preparação de fixtures/ambiente foram preservadas com nomes próprios; os resumos referem as execuções finais aprovadas. A espera explícita da sincronização no teste evita abrir o editor antes da leitura da equipa sintética.

O fecho de cada bloqueio exige evidência associada ao candidato, não a alteração manual de uma célula. Ver [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md).
