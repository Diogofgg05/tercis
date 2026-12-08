# Validação de staging

Projeto criado na organização do TERCIS `nppjzgxsdmyuupfgysce`, com cotação devolvida de 0 por mês no momento da criação. Ref **`bhmbiyshdhkzqhgbtqkd`**, região `eu-west-1`, PostgreSQL `17.12.0.002`. Produção: `kgqudzovqtuilabmzxwe` — não é um alvo destes ensaios.

O projeto estava vazio antes da instalação. Foram aplicadas as 89 migrações da baseline em dois lotes ordenados, seguidas da migração de preparação. O histórico foi reconciliado com as 90 versões/SQL originais, sem fingir equivalência apenas por nomes. A otimização RLS foi aplicada depois de passarem as 91 migrações e 84 regressões locais. O servidor criou a versão `20261208140606`; o ficheiro local foi alinhado com ela, preservando o histórico remoto.

Seis funções existentes foram instaladas: `attachment-scan-worker`, `create-team-account`, `operations-health`, `platform-readiness`, `quote-email-webhook`, `quote-email-worker`. Configuração ausente mantém workers fechados; instalar uma função não comprova serviço operacional.

Site **`appgprj_6b17fa1ab02881918e8f1c0b1db8141a`**, publicado em [staging privado](https://tercis-staging-20261208.muddy-coin-0489.chatgpt.site). A política observada é `custom`, com o proprietário como único utilizador e zero grupos. Primeiro deployment `appgdep_6b181414869c819198b421c97b3616af`, resultado `succeeded`. Versões posteriores mantêm a mesma audiência e podem ser verificadas na metadata do Site.

Playwright sobre o frontend realmente alojado confirmou HTTP 200, HTTPS, ausência de overflow/erros JavaScript a 1440 e 390 px. Capturas, headers e identificação da versão publicada em `output/production-readiness-20261206/hosted/`. O acesso de serviço oficial foi mantido em memória e enviado exclusivamente à origem do Site. Não cria identidade de visitante nem comprova login Supabase. A CSP por meta foi confirmada na versão alojada; headers HTTP CSP/HSTS continuam ausentes e a sua configuração permanece aberta. A inspeção móvel identificou e corrigiu palavras coladas na landing.

## Bloqueios e contas

O login CLI foi concluído pelo proprietário; `projects api-keys --remote=bhmbiyshdhkzqhgbtqkd` devolveu **403**. Não foram lidas chaves de produção. A alternativa temporária de bootstrap foi rejeitada pela revisão automática por expor uma função com autoridade service-role e devolver credenciais. O ficheiro foi removido; a função não foi instalada. Não contornar esta rejeição.

Para concluir a validação, um administrador da organização deve disponibilizar acesso oficial ao staging (API de administração Auth ou criação de utilizadores no dashboard). Não enviar chaves por chat. Utilizar credenciais apenas em memória/variáveis protegidas de CI.

Criar três empresas A/B/C e contas descartáveis: proprietário da plataforma, administrador por empresa, colaborador A/B, cliente A/B/C. Os emails sintéticos e passwords geradas servem apenas para testes; confirmação por seed não é prova de entrega SMTP. Manter pelo menos um proprietário real com MFA e recuperação testada.

| Ensaio alojado obrigatório | Resultado atual |
| --- | --- |
| Login/password/refresh/logout e recuperação real | Pendente |
| AAL1 recusado; TOTP real produz AAL2 | Pendente |
| Proprietário, admin empresa, colaborador, cliente | Pendente |
| Cruzamento A↔B↔C via REST/RPC/Storage/Realtime | Pendente |
| Gravação, concorrência, retry e perda de rede | Pendente |
| Ficheiros em quarentena, scanner e download privado | Pendente |
| Fluxo de envio/aceitação com versão publicada imutável | Pendente |
| Capturas reais do frontend alojado | Validado para landing privada a 1440/390 px; fluxos autenticados pendentes |

`scripts/staging-smoke.mjs`, `staging-write-smoke.mjs`, `staging-service-preflight.mjs` e o workflow `tercis-staging.yml` são pontos de partida existentes. O runner atual cobre apenas parte da matriz de empresas/perfis e não deve ser apresentado como auditoria alojada completa.
