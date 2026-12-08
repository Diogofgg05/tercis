# Publicação do candidato

Trabalhar em branch de release, nunca diretamente em main. O pacote deve identificar o SHA/digest de código e os hashes das migrações (`scripts/release-manifest.mjs`). O manifesto distingue inventário por nomes de validação real da base.

Local: `npm.cmd ci`, `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run test:frontend`, `npm.cmd run build`. No PowerShell usar `.cmd`; não é necessário reduzir ExecutionPolicy.

Staging: frontend numa publicação privada separada; apenas `VITE_SUPABASE_URL` e chave **publishable/anon** do staging podem entrar no bundle. Nunca incluir service-role, chaves Resend, segredos de workers ou tokens de autenticação. O build `scripts/build-staging-site.mjs` restringe destino/ref e recusa chaves service-role. `.openai/hosting.json` pertence só ao checkout separado do Site de staging.

Configurar URLs Auth permitidas para a origem HTTPS de staging e recuperação; confirmar CSP/headers, cache de HTML e assets com hashes, rotas diretas e página de erro no alojamento real. Não foi comprovada configuração de CSP customizada só por gerar um ficheiro local.

A inspeção HTTP real do primeiro staging devolveu HTML 200 e `Cache-Control: public, max-age=0, must-revalidate`, sem headers CSP ou HSTS. O build de staging passa a incluir CSP por meta, limitada ao seu Supabase, scripts próprios, sem object/base externos e com estilos inline necessários ao React. Isso não configura `frame-ancestors` nem HSTS: os headers dependem de configuração suportada pelo alojamento/proxy e continuam gate aberto. Não declarar HSTS aplicado através de HTML.

As funções de utilizadores mantêm JWT verificado; workers/webhook usam a autenticação própria já declarada em `supabase/config.toml`. Os segredos são configurados no ambiente protegido, não no Git. Configuração ausente deve falhar fechada.

GitHub: a quality pipeline verifica código/SQL/browser. O workflow manual de staging precisa de contas e segredos próprios. Configurar revisores obrigatórios e branches permitidas nos environments `staging` e `production`; declarar `environment:` num YAML não prova que essa proteção já está ativa.

Produção exige autorização explícita do proprietário, resultados do SHA exato, backup/restauro comprovado, validação staging e revisão independente. Esta entrega não faz merge nem deploy de produção. Uma publicação «production» na API do provedor Sites refere-se à versão live do **Site privado de staging**, não ao ambiente de produção TERCIS.
