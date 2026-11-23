/** Parse transport only. Signature, expiry and identity are verified by Supabase Auth. */
export function bearerAuthorization(headers:Headers):string|null{
  const value=headers.get('authorization');
  if(!value)return null;
  const match=/^Bearer ([A-Za-z0-9._~+/-]+=*)$/i.exec(value);
  return match?'Bearer '+match[1]:null;
}
type UserVerifier={getUser:()=>Promise<{data:{user:{id:string}|null};error:unknown}>};
export async function verifiedBearerUser(auth:UserVerifier){
  try{
    const {data,error}=await auth.getUser();
    return !error&&data?.user?.id?data.user:null;
  }catch{return null;}
}
