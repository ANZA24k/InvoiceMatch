export const CHAIN_ID = 61999;
export const RPC = 'https://studio.genlayer.com/api';
export const EXPLORER = 'https://explorer-studio.genlayer.com';
export const DOMAIN = 'InvoiceMatch/v1';
export const MAX_BYTES = 24000;

export function address(value) {
  if (typeof value !== 'string' || !/^0x[0-9a-fA-F]{40}$/.test(value) || /^0x0{40}$/i.test(value)) {
    throw new Error('Enter a nonzero 0x address with 40 hexadecimal characters.');
  }
  return value.toLowerCase();
}
export function canonical(value) {
  // Match Python ensure_ascii=True, including UTF-16 surrogate pairs.
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value).replace(/[\u007f-\uffff]/g, c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
  }
  if (Array.isArray(value)) return '['+value.map(canonical).join(',')+']';
  return '{'+Object.keys(value).sort().map(k=>canonical(k)+':'+canonical(value[k])).join(',')+'}';
}
export async function sha256(value) {
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value;
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
}
export function transactionState(tx) {
  const name = String(tx?.statusName || tx?.status || '').toUpperCase();
  const successEvidence = tx?.result_name === 'SUCCESS' || tx?.txExecutionResultName === 'FINISHED_WITH_RETURN';
  const failureEvidence = (tx?.result_name && tx.result_name !== 'SUCCESS') ||
    (tx?.txExecutionResultName && tx.txExecutionResultName !== 'FINISHED_WITH_RETURN');
  const finalized = name === 'FINALIZED';
  const terminal = finalized || ['CANCELED','CANCELLED'].includes(name);
  return {name:name || 'UNKNOWN', terminal, finalized, success:finalized && !!successEvidence && !failureEvidence};
}
export function paymentEligible(caseData) {
  return caseData?.state === 'FINALIZED' && caseData.effective_verdict === 'MATCHED' &&
    caseData.payment_eligible === true && Object.keys(caseData.attestations || {}).length === 3;
}
export function documentBytes(raw) {
  const count = new TextEncoder().encode(raw).length;
  if (count > MAX_BYTES) throw new Error('Document exceeds 24,000 UTF-8 bytes.');
  return count;
}
export async function auditReceipt(receipt) {
  const {hash,...body}=receipt;
  return hash === await sha256(canonical(body));
}
export async function auditBundle(state) {
  const hashes={};
  for(const key of ['po','invoice','delivery']) {
    hashes[key]=await sha256(state.documents[key]);
    if(hashes[key]!==state.hashes[key]) throw new Error('Document hash mismatch: '+key);
  }
  const expected=await sha256(canonical({domain:DOMAIN,parties:state.parties,hashes,challenge_seconds:state.challenge_seconds}));
  if(expected!==state.bundle_hash) throw new Error('Bundle hash mismatch.');
  if(Object.entries(state.attestations).some(([role,h])=>!Object.hasOwn(state.parties,role)||h!==expected)) {
    throw new Error('Invalid attestation.');
  }
  let previous='0'.repeat(64);
  for(const receipt of state.rounds) {
    if(receipt.bundle_hash!==expected || receipt.previous_receipt!==previous || !await auditReceipt(receipt)) {
      throw new Error('Receipt hash or sequence mismatch.');
    }
    previous=receipt.hash;
  }
  return true;
}
export function txHash(value) {
  if(!/^0x[0-9a-fA-F]{64}$/.test(value)) throw new Error('Invalid transaction hash.');
  return value;
}

export function formatMinor(amount,currency,locale='en') {
  if(!Number.isSafeInteger(amount)||!/^[A-Z]{3}$/.test(currency))throw new Error('Invalid monetary value.');
  const formatter=new Intl.NumberFormat(locale,{style:'currency',currency});
  const digits=formatter.resolvedOptions().maximumFractionDigits;
  return formatter.format(amount/(10**digits));
}
