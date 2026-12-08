# Auditoria de segurança — estado e limites

Revisão da baseline `fca6ea1`, com candidato isolado. **Não houve revisor independente; não é uma certificação nem um pen-test integral.** Scan Codex Security `7ccb109b-3dbd-4e13-8fa0-71924cede2d1`, finalizado em 8 de dezembro: [relatório gerado e selado](../output/production-readiness-20261206/security/report.md). Zero achados reportáveis nas fronteiras inspecionadas; as limitações permanecem. Cópias dos artefactos canónicos e digest de selagem acompanham o relatório.

Durante a análise surgiu `935d489` na branch original. O inventário confirmou que acrescenta apenas evidências em `output/`, sem alterar código, configuração ou migrações. O scan conserva a revisão original `fca6ea1` e o aviso de mudança de HEAD. O checkout original foi preservado; não se apresenta o scan da baseline como auditoria independente das novas alterações.

Foram inspecionadas fronteiras concretas: `MFAGate.tsx`, autoridade da plataforma/empresa em SQL, criação de contas em `create-team-account`, verificação `getUser` em `bearer-auth.ts`, worker de anexos, gateway ClamAV, worker de email, webhook assinado, redirecionamentos de documentação e cálculo/publicação de propostas. A ausência de achados confirmados nestas inspeções não cobre todos os ficheiros do repositório.

| Prioridade | Risco/questão | Evidência e tratamento |
| --- | --- | --- |
| P1 — gate | Falta de validação alojada de Auth/MFA/Storage e recuperação | Bloqueia lançamento; não desligar RLS/MFA para ultrapassar 403 |
| P1 — gate | Auditoria independente e fronteiras restantes não concluídas | Revisão externa/segundo revisor continua obrigatória |
| P2 | 59 funções SECURITY DEFINER executáveis por autenticados | Aviso do Supabase. Muitas são RPCs deliberadas; cada corpo/grant precisa de classificação, não revogação cega |
| P2 | 16 combinações de políticas permissivas sobrepostas | Aviso de performance. As condições de segurança foram preservadas; otimização de helpers sem entrada de linha testada separadamente |
| P2 | Proteção de tamanho/carga de endpoints públicos e retenção de logs | Requer revisão dedicada e ensaio alojado; não confundir testes locais com mitigação comprovada |
| P2 | Contas geridas com confirmação manual de propriedade de email | Rever a política de identidade e convites com o fluxo real de email; o código existente usa confirmação administrativa, não prova SMTP do destinatário |
| P3 | CSS histórico e controlador Workspace extensos | Manutenção e superfície de regressão; não são por si só vulnerabilidades |

## Controlos exercitados

As regressões PostgreSQL incluem concessões imediatamente após migração, papéis, contas suspensas, tenants, MFA, feeds públicos sem custos, versões e anexos. Executam PostgreSQL real com Auth/Storage de suporte sintéticos. Não utilizam JWTs de produção.

O novo RPC de catálogo é SECURITY INVOKER, usa igualdade literal, autorização interna e RLS; não aceita SQL, tenant ou ordenação arbitrários. As novas posições/cópias só referenciam artigos do quadro; metadados visuais permanecem privados e não alteram a BOM.

O webhook existente verifica HMAC, timestamp e persistência idempotente. O worker de scan exige segredo próprio, MIME/tamanho e veredito explícito ClamAV; falhas preservam quarentena. Estes controlos necessitam confirmação com Storage e fornecedores alojados.

Auditoria npm guardada em `output/production-readiness-20261206/npm-audit.json`: zero alertas conhecidos na consulta realizada. Isto não prova ausência de vulnerabilidades de aplicação.

Fontes: [RLS e desempenho](https://supabase.com/docs/guides/database/postgres/row-level-security), [aviso SECURITY DEFINER](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable), [políticas permissivas](https://supabase.com/docs/guides/database/database-linter?lint=0006_multiple_permissive_policies).
