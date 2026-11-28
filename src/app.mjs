import './style.css';
import contractSource from '../contracts/invoice_match.py?raw';
import {address,sha256,documentBytes,auditBundle,paymentEligible,EXPLORER,MAX_BYTES} from './core.mjs';
import {connect,readCase,readClient,submit,poll} from './wallet.mjs';

const $=id=>document.getElementById(id);
const keys=['po','invoice','delivery'];
let wallet=null, contract=null, current=null, busy=false, sourceVerified=false, generation=0;
const watchedProviders=new WeakSet();
const pendingKey='invoicematch.pending.v1';
const contractKey='invoicematch.contract.v1';

function status(message,error=false) {
  $('activity-status').textContent=message;
  $('activity-status').classList.toggle('error',error);
}
function link(container,url,label) {
  const a=document.createElement('a');
  a.href=url;a.target='_blank';a.rel='noopener';a.className='inline-link';a.textContent=label;
  $(container).replaceChildren(a);
}
function safeStorage(action,key,value) {
  try {if(action==='get')return localStorage.getItem(key);if(action==='set')localStorage.setItem(key,value);else localStorage.removeItem(key);}
  catch {return null;}
}
function lockUI() {
  const writable=!!wallet&&!!contract&&sourceVerified&&!busy;
  $('connect').disabled=busy;
  $('create').disabled=!writable||!$('public-consent').checked;
  $('verify').disabled=busy;
  $('load').disabled=!contract||!sourceVerified||busy;
  $('resume').disabled=busy||!safeStorage('get',pendingKey);
  const party=current&&wallet ? Object.values(current.parties).includes(wallet.account):false;
  const role=current&&wallet?Object.entries(current.parties).find(([,a])=>a===wallet.account)?.[0]:null;
  $('attest').disabled=!writable||!party||current?.state!=='AWAITING_ATTESTATIONS'||!!current?.attestations?.[role];
  $('reconcile').disabled=!writable||!party||!['SEALED','CHALLENGED'].includes(current?.state);
  $('finalize').disabled=!writable||!party||current?.state!=='REVIEWED'||Date.now()/1000<current.deadline;
  $('challenge').disabled=!writable||!party||current?.state!=='REVIEWED'||current.rounds.length!==1||Date.now()/1000>=current.deadline;
  $('export').disabled=!current||busy;
}
function guard(fn) {
  return async(...args)=>{
    if(busy) return;
    busy=true;lockUI();
    try {await fn(...args);}catch(e){status(e.shortMessage||e.message||String(e),true);}
    finally {busy=false;lockUI();}
  };
}
async function updateDraft() {
  const token=++generation;
  let count=0;
  for(const key of keys) {
    const raw=$(key).value;
    if(!raw.trim()) {$('hash-'+key).textContent='No document loaded';continue;}
    try {
      const bytes=documentBytes(raw);JSON.parse(raw);
      const hash=await sha256(raw);
      if(token!==generation)return;
      $('hash-'+key).textContent=bytes+' bytes · '+hash;
      $('hash-'+key).title=hash;count++;
    }catch(e){$('hash-'+key).textContent=e.message;}
  }
  $('document-count').replaceChildren(document.createTextNode(count+' '),Object.assign(document.createElement('small'),{textContent:'/ 3'}));
  try {
    const doc=JSON.parse($('invoice').value);
    if(!Number.isSafeInteger(doc.total_minor)||!/^[A-Z]{3}$/.test(doc.currency))throw Error();
    $('invoice-total').textContent=new Intl.NumberFormat('en',{style:'currency',currency:doc.currency,maximumFractionDigits:2}).format(doc.total_minor/100);
  }catch{$('invoice-total').textContent='—';}
}
async function samples(over=false) {
  const paths=['po',over?'invoice-overbilling':'invoice','delivery'];
  const contents=await Promise.all(paths.map(async path=>{
    const r=await fetch('/examples/'+path+'.json');
    if(!r.ok)throw Error('Could not load sample documents.');
    return r.text();
  }));
  keys.forEach((key,n)=>$(key).value=contents[n]);
  $('public-consent').checked=false;
  if(!$('case-id').value)$('case-id').value='HOTEL-'+Date.now().toString(36).toUpperCase();
  await updateDraft();
  status('Synthetic sample documents loaded. Review their contents and enter supplier and receiver wallets.');
}
function renderCase() {
  if(!current)return;
  const c=current,eligible=paymentEligible(c);
  $('verdict').textContent=c.effective_verdict;
  $('state-detail').textContent=c.state.replaceAll('_',' ');
  $('gate-badge').textContent=eligible?'ELIGIBLE':'HOLD';
  $('gate-title').textContent=eligible?'Ready for payment review.':'Payment remains on hold.';
  $('gate-symbol').textContent=eligible?'✓':'◇';
  $('gate-description').textContent=eligible?'All parties attested. A matched result is finalized. No payment is sent by InvoiceMatch.':'Resolve outstanding attestations, discrepancies or challenges and wait for finalization.';
  $('step-create').classList.add('done');
  $('step-attest').classList.toggle('done',Object.keys(c.attestations).length===3);
  $('step-review').classList.toggle('done',c.rounds.length>0&&c.state!=='CHALLENGED');
  $('step-finalize').classList.toggle('done',c.state==='FINALIZED');
  const dl=document.createElement('dl');
  const info={
    'Case':c.id,'State':c.state,'Bundle SHA-256':c.bundle_hash,
    'Buyer':c.parties.buyer,'Supplier':c.parties.supplier,'Receiver':c.parties.receiver,
    'Attestations':Object.keys(c.attestations).join(', '),
    'Review deadline':c.deadline?new Date(c.deadline*1000).toLocaleString():'Review has not started'
  };
  for(const [key,value]of Object.entries(info)){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=key;dd.textContent=value;dl.append(dt,dd);}
  $('case-summary').replaceChildren(dl);
  $('case-actions').hidden=false;
  $('locked-documents').textContent=JSON.stringify(c.documents,null,2);
  $('receipt-rows').replaceChildren();
  for(const r of c.rounds) {
    const tr=document.createElement('tr');
    for(const value of [r.round,r.verdict,r.failures.length?r.failures.join(', '):'Arithmetic checks passed',r.hash]){const td=document.createElement('td');td.textContent=value;tr.append(td);}
    $('receipt-rows').append(tr);
  }
  $('semantic-results').replaceChildren();
  const latest=c.rounds.at(-1);
  for(const item of latest?.semantic?.lines||[]) {
    const div=document.createElement('div');div.className='semantic-line';
    const title=document.createElement('strong');title.textContent=item.id+' · Product: '+item.product+' · Pricing exception: '+item.exception;div.append(title);
    for(const quote of item.quotes){const block=document.createElement('blockquote'),cite=document.createElement('cite'),p=document.createElement('p');cite.textContent=quote.source;p.textContent=quote.text;block.append(cite,p);div.append(block);}
    $('semantic-results').append(div);
  }
  lockUI();
}
async function loadCase(id) {
  if(!contract||!sourceVerified)throw Error('Verify a deployed InvoiceMatch contract first.');
  const state=await readCase(contract,id.trim());
  await auditBundle(state);
  current=state;$('lookup-id').value=state.id;
  renderCase();
  status('Loaded finalized state. Document, bundle and receipt hashes verified locally.');
}
async function verifyContract(value) {
  sourceVerified=false;contract=null;current=null;
  $('verdict').textContent='Not reviewed';
  $('state-detail').textContent='No on-chain case loaded';
  $('gate-badge').textContent='HOLD';$('gate-title').textContent='Evidence first.';
  $('gate-symbol').textContent='◇';
  $('gate-description').textContent='Load a case from the verified contract to view its payment gate.';
  $('case-summary').textContent='No on-chain case loaded.';
  $('case-actions').hidden=true;
  $('locked-documents').textContent='No case loaded.';
  $('receipt-rows').replaceChildren();$('semantic-results').replaceChildren();
  for(const id of ['step-create','step-attest','step-review','step-finalize'])$(id).classList.remove('done');
  $('deployment-status').textContent='Contract not verified. Writes are disabled.';
  $('deployment-status').classList.remove('verified');
  $('source-state').textContent='Waiting for source verification.';
  $('contract-link').replaceChildren();lockUI();
  const selected=address(value.trim());
  const remote=await readClient.getContractCode(selected);
  let bytes;
  if(typeof remote!=='string')throw Error('Unexpected contract source response.');
  if(remote.startsWith('0x')) {
    const hex=remote.slice(2);
    if(hex.length%2 || !/^[a-fA-F0-9]+$/.test(hex))throw Error('Invalid source bytes.');
    bytes=new Uint8Array(hex.match(/../g).map(x=>parseInt(x,16)));
  }else bytes=new TextEncoder().encode(remote);
  if(await sha256(bytes)!==await sha256(contractSource))throw Error('Deployed contract source does not match InvoiceMatch. Writes stay disabled.');
  const index=JSON.parse(await readClient.readContract({address:selected,functionName:'get_index',args:[]}));
  if(index.domain!=='InvoiceMatch/v1')throw Error('Unexpected contract domain.');
  sourceVerified=true;contract=selected;
  safeStorage('set',contractKey,selected);
  $('contract-address').value=selected;
  $('source-state').textContent='Deployed source SHA-256 matches this application. Contract methods are enabled.';
  $('deployment-status').textContent='Verified InvoiceMatch contract connected on Studionet. All writes require your wallet signature.';
  $('deployment-status').classList.add('verified');
  link('contract-link',EXPLORER+'/contracts/'+selected,'View verified contract in explorer');
  status('Contract source verified.');
}
async function follow(saved) {
  if(saved.contract!==contract)throw Error('Verify the contract used by the saved transaction before resuming.');
  link('transaction-link',EXPLORER+'/tx/'+saved.hash,'View transaction '+saved.hash.slice(0,12)+'…');
  let receipt;
  try {receipt=await poll(saved.hash,name=>status(saved.action+' · '+name+' · '+saved.hash));}
  catch(e){if(e.terminalFailure)safeStorage('remove',pendingKey);throw e;}
  $('transaction-result').textContent=JSON.stringify(receipt,(_,v)=>typeof v==='bigint'?v.toString():v,2);
  safeStorage('remove',pendingKey);
  if(saved.case_id)await loadCase(saved.case_id);
  status(saved.action+' finalized successfully. Latest contract state loaded.');
}
async function write(action,args,id) {
  if(!wallet||!contract||!sourceVerified)throw Error('Connect a wallet and verify the contract first.');
  if(safeStorage('get',pendingKey))throw Error('A transaction is already saved. Resume its status check before submitting another action.');
  status('Awaiting wallet signature for '+action+'…');
  let saved;
  await submit(wallet,contract,action,args,hash=>{
    saved={hash,contract,case_id:id,action};
    safeStorage('set',pendingKey,JSON.stringify(saved));
    link('transaction-link',EXPLORER+'/tx/'+hash,'View submitted transaction');
  });
  await follow(saved);
}
$('example').onclick=guard(()=>samples());
$('overbilling').onclick=guard(()=>samples(true));
$('clear').onclick=()=>{keys.forEach(k=>$(k).value='');$('public-consent').checked=false;updateDraft();lockUI();};
keys.forEach(key=>{
  $(key).addEventListener('input',()=>{updateDraft().catch(e=>status(e.message,true));});
  $('file-'+key).onchange=guard(async e=>{
    const file=e.target.files[0];if(!file)return;
    if(file.size>MAX_BYTES)throw Error('File exceeds 24,000 bytes.');
    const raw=await file.text();JSON.parse(raw);$(key).value=raw;await updateDraft();
    $('public-consent').checked=false;
  });
});
$('public-consent').onchange=lockUI;
$('connect').onclick=guard(async()=>{
  const provider=window.ethereum;
  const connected=await connect(provider);
  wallet=connected;
  $('connect').textContent=wallet.account.slice(0,6)+'…'+wallet.account.slice(-4);
  $('wallet-state').textContent='Connected: '+wallet.account;
  // Register once per provider. Any account/network change invalidates the session.
  if(!watchedProviders.has(provider)) {
    const invalidate=()=>{wallet=null;$('connect').textContent='Connect wallet';$('wallet-state').textContent='Account or network changed. Reconnect your wallet.';lockUI();};
    provider.on?.('accountsChanged',invalidate);provider.on?.('chainChanged',invalidate);
    watchedProviders.add(provider);
  }
  status('Wallet connected on GenLayer Studionet.');
});
$('verify').onclick=guard(() => verifyContract($('contract-address').value));
$('load').onclick=guard(() => loadCase($('lookup-id').value));
$('resume').onclick=guard(async()=>{const raw=safeStorage('get',pendingKey);if(!raw)throw Error('No saved transaction.');await follow(JSON.parse(raw));});
$('create').onclick=guard(async()=>{
  if(!$('public-consent').checked)throw Error('Consent to public submission is required.');
  const id=$('case-id').value.trim();
  if(!/^[A-Za-z0-9_-]{1,64}$/.test(id))throw Error('Use 1–64 letters, digits, underscores or hyphens in the case ID.');
  const supplier=address($('supplier').value.trim()),receiver=address($('receiver').value.trim());
  if(new Set([wallet.account,supplier,receiver]).size!==3)throw Error('Buyer, supplier and receiver must be different wallets.');
  const raws=keys.map(k=>$(k).value);
  const bytes=raws.reduce((n,raw)=>n+documentBytes(raw),0);
  if(bytes>MAX_BYTES)throw Error('Combined documents exceed 24,000 UTF-8 bytes.');
  raws.forEach(raw=>JSON.parse(raw));
  await write('create',[id,...raws,supplier,receiver,Number($('window').value)],id);
});
$('attest').onclick=guard(()=>write('attest',[current.id,current.bundle_hash],current.id));
$('reconcile').onclick=guard(()=>write('reconcile',[current.id],current.id));
$('finalize').onclick=guard(()=>write('finalize',[current.id],current.id));
$('challenge').onclick=guard(async()=>{
  const reason=$('reason').value.trim();
  if(!reason)throw Error('Enter a challenge reason grounded in the locked documents.');
  await write('challenge',[current.id,reason],current.id);
});
$('export').onclick=()=>{
  const data={exported_at:new Date().toISOString(),network:'studionet',chain_id:61999,contract,case:current};
  const blob=new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='InvoiceMatch-'+current.id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
setInterval(lockUI,1000);
(async()=>{
  try {
    const response=await fetch('/deployment.json'),config=await response.json();
    const selected=config.address||safeStorage('get',contractKey);
    if(selected){$('contract-address').value=selected;await verifyContract(selected);}
  }catch(e){status('Contract connection unavailable: '+e.message,true);}
  lockUI();
})();
