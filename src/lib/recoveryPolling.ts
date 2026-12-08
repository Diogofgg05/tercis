/** Keep active calls responsive; idle recovery complements Realtime without 2s polling. */
export function callRecoveryDelay(active:boolean,realtime:boolean,visible:boolean,failures=0):number {
  if(active)return 2000;
  const base=realtime?(visible?15000:30000):5000;
  return Math.min(30000,base*2**Math.min(3,Math.max(0,failures)));
}
