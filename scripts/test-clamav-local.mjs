// Actual ClamAV and production gateway, isolated on loopback. EICAR is harmless.
import {execFileSync,spawn} from 'node:child_process';
import {randomBytes,randomUUID} from 'node:crypto';
import {writeFile,mkdir} from 'node:fs/promises';
import net from 'node:net';
import assert from 'node:assert/strict';
const docker=process.env.TERCIS_DOCKER??'docker',image='clamav/clamav:1.5.5_base@sha256:548d1393f9623108e24867107d0efe13ff29b9bff6a2a52efe7d9541f8d10a2b',name='tercis-av-qa-'+randomUUID().slice(0,8);
const run=(args)=>execFileSync(docker,args,{encoding:'utf8',maxBuffer:4*1024*1024});
const freePort=()=>new Promise(resolve=>{const s=net.createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
const clamdPort=await freePort(),gatewayPort=await freePort(),secret=randomBytes(32).toString('hex'),checks=[],started=Date.now();let gateway;
try{
 run(['run','-d','--name',name,'--memory','2g','--cpus','2','--pids-limit','128','-p',`127.0.0.1:${clamdPort}:3310`,image]);
 let ready=false;
 for(let i=0;i<120;i++){
  try{const state=run(['exec',name,'clamdscan','--ping','1']).trim();if(state){ready=true;break;}}catch{/* freshclam and clamd boot independently */}
  if(i%6===0)console.log('Waiting for real ClamAV signatures and daemon');await new Promise(r=>setTimeout(r,5000));
 }
 if(!ready)throw Error('ClamAV did not become ready; signatures or runtime unavailable');
 const version=run(['exec',name,'clamdscan','--version']).trim(),signatureFiles=run(['exec',name,'sh','-c','ls -l /var/lib/clamav/*.c[lv]d']).trim();
 assert.match(version,/ClamAV 1\.5\.5/);
 gateway=spawn(process.execPath,['scripts/clamav-gateway.mjs'],{env:{...process.env,CLAMAV_GATEWAY_SECRET:secret,CLAMD_HOST:'127.0.0.1',CLAMD_PORT:String(clamdPort),GATEWAY_BIND:'127.0.0.1',GATEWAY_PORT:String(gatewayPort)},stdio:['ignore','pipe','pipe']});
 await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('Gateway startup timeout')),15000);gateway.stdout.once('data',()=>{clearTimeout(timeout);resolve();});gateway.once('error',reject);});
 async function scan(label,bytes,expectedStatus,verdict,token=secret,type='application/octet-stream'){
  const res=await fetch(`http://127.0.0.1:${gatewayPort}/scan`,{method:'POST',headers:{authorization:'Bearer '+token,'content-type':type,'content-length':String(bytes.length)},body:bytes,signal:AbortSignal.timeout(35000)});
  assert.equal(res.status,expectedStatus,label);const data=await res.json();if(verdict){assert.equal(data.engine,'clamav',label);assert.equal(data.status,verdict,label);}checks.push(label);console.log('PASS '+label);
 }
 await scan('Unauthorized request refused',Buffer.from('QA'),401,null,'invalid');
 await scan('Clean text scanned by real daemon',Buffer.from('Harmless TERCIS QA text\n'),200,'clean');
 await scan('Clean PDF bytes scanned by real daemon',Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF'),200,'clean');
 await scan('Clean PNG scanned by real daemon',Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jBz0AAAAASUVORK5CYII=','base64'),200,'clean');
 await scan('Harmless EICAR detected',Buffer.from(String.raw`X5O!P%@AP[4\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*`),200,'infected');
 await scan('Oversize upload refused',Buffer.alloc(10*1024*1024+1),413,null);
 await scan('Unsupported gateway transport refused',Buffer.from('QA'),415,null,secret,'image/png');
 run(['stop','--time','2',name]);await scan('Unavailable daemon fails closed',Buffer.from('QA'),503,null);
 const out=process.env.TERCIS_AV_OUTPUT??'output/production-readiness-20261206/antivirus.json';await mkdir(out.slice(0,out.lastIndexOf('/')),{recursive:true});await writeFile(out,JSON.stringify({scope:'Actual local ClamAV + production loopback HTTP gateway; not hosted Storage/worker integration, not PDF structural validation.',image,version,signatureFiles,checks,durationMs:Date.now()-started},null,2));
}finally{gateway?.kill();try{run(['rm','-f',name]);}catch{/* Already removed. */}}
