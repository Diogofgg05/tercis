/** Supabase errors are often plain objects, rather than Error instances. */
export function dataErrorMessage(reason:unknown,fallback:string):string{
  const value=reason&&typeof reason==='object'?reason as {code?:unknown;message?:unknown}:null;
  const code=typeof value?.code==='string'?value.code:'';
  const message=typeof value?.message==='string'?value.message.trim():'';
  if(['PGRST200','PGRST201'].includes(code))
    return 'Não foi possível relacionar os dados desta consulta. Contacte a administração para verificar o serviço.';
  if(['42703','42P01','42883','PGRST202','PGRST204','PGRST205'].includes(code))
    return 'O serviço precisa de uma atualização da base de dados. Tente novamente após a atualização.';
  if(['PGRST301','PGRST302','PGRST303'].includes(code)||/jwt expired|invalid jwt|session.*expired/i.test(message))
    return 'A sessão expirou. Inicie sessão novamente para consultar os dados.';
  if(code==='42501')return 'A sua conta não tem acesso a estes dados. Confirme as permissões com a administração.';
  if(code==='57014')return 'A consulta demorou demasiado. Tente novamente ou reduza os filtros.';
  if(/failed to fetch|fetch failed|networkerror|network request failed|load failed/i.test(message))
    return 'Não foi possível contactar o servidor. Verifique a ligação e tente novamente.';
  return message||fallback;
}

/** Keep API diagnostics available without logging sessions or request headers. */
export function dataErrorDiagnostic(reason:unknown){
  const value=reason&&typeof reason==='object'?reason as Record<string,unknown>:{};
  return Object.fromEntries(['code','message','details','hint'].filter(key=>typeof value[key]==='string').map(key=>[key,value[key]]));
}
