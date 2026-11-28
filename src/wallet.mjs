import {createClient} from 'genlayer-js';
import {studionet} from 'genlayer-js/chains';
import {TransactionHashVariant} from 'genlayer-js/types';
import {CHAIN_ID, RPC, EXPLORER, address, transactionState, txHash} from './core.mjs';

export const readClient=createClient({chain:studionet});
export async function readCase(contract,id) {
  return JSON.parse(await readClient.readContract({
    address:address(contract),functionName:'get_case',args:[id],
    transactionHashVariant:TransactionHashVariant.LATEST_FINAL
  }));
}
export async function connect(provider) {
  if(!provider?.request) throw new Error('No browser wallet found. Use MetaMask, or open GenLayer Studio to use its built-in wallet.');
  const accounts=await provider.request({method:'eth_requestAccounts'});
  const account=address(accounts[0]);
  await enforceChain(provider);
  return {account,provider,client:createClient({chain:studionet,account,provider})};
}
export async function enforceChain(provider) {
  const expected='0x'+CHAIN_ID.toString(16);
  const current=await provider.request({method:'eth_chainId'});
  if(current.toLowerCase()!==expected) {
    try {await provider.request({method:'wallet_switchEthereumChain',params:[{chainId:expected}]});}
    catch(error) {
      if(error.code!==4902 && error.data?.originalError?.code!==4902) throw error;
      await provider.request({method:'wallet_addEthereumChain',params:[{
        chainId:expected,chainName:'GenLayer Studionet',nativeCurrency:{name:'GEN',symbol:'GEN',decimals:18},
        rpcUrls:[RPC],blockExplorerUrls:[EXPLORER]
      }]});
      await provider.request({method:'wallet_switchEthereumChain',params:[{chainId:expected}]});
    }
  }
  if((await provider.request({method:'eth_chainId'})).toLowerCase()!==expected) throw new Error('Switch your wallet to GenLayer Studionet (61999).');
}
export async function submit(wallet, contract, functionName, args, onHash) {
  await enforceChain(wallet.provider);
  const current=await wallet.provider.request({method:'eth_accounts'});
  if(!current[0] || address(current[0])!==wallet.account) throw new Error('Wallet account changed. Reconnect before submitting.');
  const hash=await wallet.client.writeContract({address:address(contract),functionName,args,leaderOnly:false});
  txHash(hash);
  onHash(hash);
  return hash;
}
export async function poll(hash,onStatus,{client=readClient,attempts=90,delay=4000,sleep=ms=>new Promise(r=>setTimeout(r,ms))}={}) {
  txHash(hash);
  let errors=0;
  for(let n=0;n<attempts;n++) {
    let tx;
    try {tx=await client.getTransaction({hash}); errors=0;}
    catch(e) {
      onStatus('RPC unavailable: '+e.message);
      if(++errors>=3) throw new Error('Status checking interrupted. The transaction may still complete. Resume checking its saved hash.');
      await sleep(delay);continue;
    }
    const status=transactionState(tx); onStatus(status.name);
    if(status.terminal) {
      if(!status.success) throw Object.assign(new Error('Transaction ended without confirmed successful execution: '+status.name+'. Inspect the explorer before retrying.'),{terminalFailure:true});
      return tx;
    }
    await sleep(delay);
  }
  throw new Error('Still pending. Resume checking the saved hash; do not resubmit the same action.');
}
