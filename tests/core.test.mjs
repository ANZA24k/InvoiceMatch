import {test} from 'node:test';
import assert from 'node:assert/strict';
import {canonical,sha256,address,transactionState,paymentEligible,documentBytes,auditReceipt,txHash,formatMinor} from '../src/core.mjs';

test('canonical JSON matches Python ASCII escaping and recursively sorts objects',()=>{
  assert.equal(canonical({z:'é',a:{z:1,a:'😀'}}),'{"a":{"a":"\\ud83d\\ude00","z":1},"z":"\\u00e9"}');
});
test('SHA-256 uses UTF-8 bytes',async()=>{
  assert.equal(await sha256('abc'),'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});
test('address rejects zero and malformed values',()=>{
  assert.throws(()=>address('0x'+'0'.repeat(40)));
  assert.throws(()=>address('not an address'));
  assert.equal(address('0x'+'A'.repeat(40)),'0x'+'a'.repeat(40));
});
test('UTF-8 limits count bytes, not characters',()=>{
  assert.equal(documentBytes('é'),2);
  assert.throws(()=>documentBytes('é'.repeat(12001)));
});
test('accepted execution is not finalized',()=>{
  assert.equal(transactionState({statusName:'ACCEPTED',result_name:'SUCCESS'}).success,false);
});
test('finalized reverts, missing results and disagreement fail closed',()=>{
  for(const tx of [
    {statusName:'FINALIZED',result_name:'ERROR'},
    {statusName:'FINALIZED'},
    {statusName:'UNDETERMINED',result_name:'SUCCESS'},
    {statusName:'FINALIZED',result_name:'SUCCESS',txExecutionResultName:'FINISHED_WITH_ERROR'}
  ]) assert.equal(transactionState(tx).success,false);
});
test('finalized explicit success passes',()=>{
  assert.equal(transactionState({statusName:'FINALIZED',result_name:'SUCCESS'}).success,true);
  assert.equal(transactionState({statusName:'FINALIZED',txExecutionResultName:'FINISHED_WITH_RETURN'}).success,true);
});
test('payment requires finalized match and all attestations',()=>{
  const c={state:'FINALIZED',effective_verdict:'MATCHED',payment_eligible:true,attestations:{buyer:'h',supplier:'h',receiver:'h'}};
  assert.equal(paymentEligible(c),true);
  for(const patch of [{state:'CHALLENGED'},{state:'REVIEWED'},{effective_verdict:'INCONCLUSIVE'},{payment_eligible:false},{attestations:{buyer:'h'}}]){
    assert.equal(paymentEligible({...c,...patch}),false);
  }
});
test('receipt detects tampering',async()=>{
  const r={domain:'InvoiceMatch/v1',verdict:'MATCHED'};
  const hash=await sha256(canonical(r));
  assert.equal(await auditReceipt({...r,hash}),true);
  assert.equal(await auditReceipt({...r,hash,verdict:'DISCREPANCY'}),false);
});
test('transaction hash validation',()=>{
  assert.equal(txHash('0x'+'a'.repeat(64)),'0x'+'a'.repeat(64));
  assert.throws(()=>txHash('javascript:alert(1)'));
});

test('undetermined decision stays tracked until final status',()=>{
  assert.equal(transactionState({statusName:'UNDETERMINED'}).terminal,false);
});
test('invoice display respects currency minor-unit precision',()=>{
  assert.equal(formatMinor(1234,'USD','en-US'),'$12.34');
  assert.equal(formatMinor(1234,'JPY','en-US'),'¥1,234');
  assert.match(formatMinor(1234,'KWD','en-US'),/1\.234/);
});
