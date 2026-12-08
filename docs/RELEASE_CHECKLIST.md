# Gate de release

**Não aprovado para produção.** Todas as evidências devem referir-se ao mesmo candidato e ter data, método e limites.

- [x] Branch isolada e inventário de divergências; produção/main preservadas.
- [x] Melhorias implementadas de pesquisa exata, carregamento e comandos SVG.
- [x] Testes locais de finanças/RLS e carga SQL com limiares.
- [x] ClamAV real local com assinaturas atuais e EICAR inofensivo.
- [ ] Quality CI aprovada no SHA final e artefactos retidos.
- [x] Staging privado publicado e capturas reais da landing alojada registadas.
- [ ] CSP/HSTS por headers HTTP confirmados no alojamento final.
- [ ] Três empresas e todos os perfis com Auth/MFA reais.
- [ ] REST/RPC/Storage/Realtime e concorrência alojados validados.
- [ ] Identidade, convites e recuperação de conta comprovados por email real.
- [ ] Entrega comercial, webhook, retry e PDF publicado idêntico comprovados.
- [ ] Pipeline antivírus alojado, ficheiros corrompidos/MIME falso e quarentena testados.
- [ ] EPLAN real e presets/importação reconciliada ou requisito formalmente adiado.
- [ ] StockControl homologado se for ativado; contratos simulados não contam como homologação.
- [ ] Restauro independente de DB/Auth/Storage e RPO/RTO comprovados.
- [ ] Alertas ativos e falhas deliberadas com receção confirmada.
- [ ] CWV, acessibilidade manual, dispositivos e carga alojada representativa.
- [ ] Avisos Supabase classificados e auditoria independente concluída.
- [ ] Proteções de environments GitHub configuradas e verificadas.
- [ ] Backup pré-migração e rollback revisados; autorização explícita de produção.

Nenhum merge automático. Nenhum deploy/migração de produção nesta entrega. Não assinalar itens pela simples existência de scripts ou de uma variável `enabled`.
