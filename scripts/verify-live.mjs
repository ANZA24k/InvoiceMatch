// Read-only verification of a real deployment and finalized transaction evidence.
// No keys are accepted, no wallets are created and no transactions are submitted.
import fs from 'node:fs';
import {createClient} from 'genlayer-js';
import {studionet} from 'genlayer-js/chains';
import {TransactionHashVariant} from 'genlayer-js/types';
import {address,canonical,sha256,transactionState,auditBundle} from '../src/core.mjs';
const config=JSON.parse(fs.readFileSync('public/deployment.json','utf8'));
const contract=address(config.address);
if(config.chain_id!==61999)throw Error('Unexpected network');
const client=createClient({chain:studionet});
const remote=await client.getContractCode(contract);
const code=remote.startsWith('0x')?new Uint8Array(Buffer.from(remote.slice(2),'hex')):new TextEncoder().encode(remote);
if(await sha256(code)!==await sha256(fs.readFileSync('contracts/invoice_match.py')))throw Error('Source mismatch');
const read=async(method,args=[])=>JSON.parse(await client.readContract({address:contract,functionName:method,args,transactionHashVariant:TransactionHashVariant.LATEST_FINAL}));
const index=await read('get_index');
let head='0'.repeat(64);const events=[];
for(let seq=1;seq<=index.events;seq++){
  const e=await read('get_event',[seq]);const{hash,...body}=e;
  if(body.previous!==head||hash!==await sha256(canonical(body)))throw Error('Broken event chain');
  head=hash;events.push(e);
}
if(head!==index.head)throw Error('Chain head mismatch');
const ids=[...new Set(events.map(e=>e.case_id))],cases={};
for(const id of ids){cases[id]=await read('get_case',[id]);await auditBundle(cases[id]);}
const transactions=[];
for(const hash of [config.deploy_transaction,...(config.transactions||[]).map(t=>t.hash)].filter(Boolean)){
  const tx=await client.getTransaction({hash});
  if(!transactionState(tx).success||tx.leader_only!==false)throw Error('Transaction did not finalize successfully under full consensus: '+hash);
  transactions.push({hash,status:tx.statusName,result:tx.result_name,leader_only:tx.leader_only,
    consensus_data:tx.consensus_data});
}
const result={verified_at:new Date().toISOString(),contract,source_sha256:await sha256(code),index,events,cases,transactions};
fs.mkdirSync('evidence',{recursive:true});
fs.writeFileSync('evidence/live-verification.json',JSON.stringify(result,(_,v)=>typeof v==='bigint'?v.toString():v,2)+'\n');
console.log('Verified exact source, event and receipt hashes, finalized full-consensus transactions and '+ids.length+' cases.');
