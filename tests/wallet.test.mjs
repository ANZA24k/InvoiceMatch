import {test} from 'node:test';
import assert from 'node:assert/strict';
import {enforceChain,poll} from '../src/wallet.mjs';
const hash='0x'+'a'.repeat(64);
test('wallet switches to the expected Studionet chain',async()=>{
  let chain='0x1';const calls=[];
  const provider={request:async({method,params})=>{
    calls.push(method);
    if(method==='eth_chainId')return chain;
    if(method==='wallet_switchEthereumChain')chain=params[0].chainId;
  }};
  await enforceChain(provider);
  assert.equal(chain,'0xf22f');
  assert.equal(calls.includes('wallet_switchEthereumChain'),true);
});
test('a rejected chain switch remains an error',async()=>{
  const provider={request:async({method})=>{
    if(method==='eth_chainId')return '0x1';
    throw Object.assign(Error('User rejected request'),{code:4001});
  }};
  await assert.rejects(()=>enforceChain(provider),/rejected/);
});
test('unknown chain is added then switched',async()=>{
  let chain='0x1',added=false;
  const provider={request:async({method,params})=>{
    if(method==='eth_chainId')return chain;
    if(method==='wallet_addEthereumChain'){added=true;return;}
    if(method==='wallet_switchEthereumChain'){
      if(!added)throw Object.assign(Error('Unknown chain'),{code:4902});
      chain=params[0].chainId;
    }
  }};
  await enforceChain(provider);assert.equal(added,true);
});
test('transaction polling waits through accepted to finalized',async()=>{
  const names=['PENDING','ACCEPTED','FINALIZED'],seen=[];
  const client={getTransaction:async()=>({statusName:names.shift(),result_name:'SUCCESS'})};
  const tx=await poll(hash,name=>seen.push(name),{client,sleep:async()=>{},attempts:3});
  assert.equal(tx.statusName,'FINALIZED');
  assert.deepEqual(seen,['PENDING','ACCEPTED','FINALIZED']);
});
test('polling never reports a finalized execution failure as success',async()=>{
  const client={getTransaction:async()=>({statusName:'FINALIZED',result_name:'ERROR'})};
  await assert.rejects(()=>poll(hash,()=>{},{client,sleep:async()=>{}}),/without confirmed successful/);
});
test('timeout does not imply transaction failure',async()=>{
  const client={getTransaction:async()=>({statusName:'PENDING'})};
  await assert.rejects(()=>poll(hash,()=>{},{client,sleep:async()=>{},attempts:1}),/Still pending/);
});
