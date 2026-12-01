import type {Profile} from '../types';
export function accountState(profile:Pick<Profile,'active'|'access_state'>){
 return profile.active?'active':profile.access_state==='pending'?'pending':profile.access_state==='disabled'?'disabled':'inactive';
}
export const ACCOUNT_STATE_LABELS={active:'Ativo',pending:'Aprovação pendente',disabled:'Desativado',inactive:'Inativo · estado anterior desconhecido'};
