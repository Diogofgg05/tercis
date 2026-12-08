# Operação e monitorização

Existem `tercis_operational_health`, painel de administração e a função `operations-health`. As métricas autorizadas incluem filas de email, workers presos, scans pendentes/erro, malware, bounces e órfãos com mais de 48 horas. Respostas inválidas são «desconhecido», não «saudável».

No staging a função foi instalada. Agendamento, `OPS_HEALTH_WORKER_SECRET`, receptor HTTPS e prova de entrega de alertas continuam pendentes. Não criar mensagens para canais de terceiros sem destinatário autorizado.

| Sinal | Verificação e resposta |
| --- | --- |
| Fila de email sem progresso | Consultar job/version/attempt/provider ID; validar configuração; não reenviar cegamente |
| Scans pendentes/erro | Verificar gateway, assinaturas, limites e attempts; preservar quarentena |
| Aumento de 401/403 | Confirmar sessão, AAL e permissões; não relaxar RLS |
| Conflitos 40001 | Manter documento local e reconciliar versão; não sobrescrever automaticamente |
| Crescimento de latência | Comparar p95, plano SQL, recursos e volume; reduzir carga conforme limiares |
| Alertas sem confirmação | Tratar entrega como não comprovada; testar o receptor autorizado |

Correlacionar budget ID/version e job/attempt/provider ID quando autorizado. Falta padronizar um request/correlation ID transversal e testar retenção, mascaramento e alertas de indisponibilidade externa. Não registar passwords, tokens, conteúdo de anexos ou custos privados em telemetria pública.
