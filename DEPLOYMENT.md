# Deployment and live acceptance

Website: https://invoicematch-one.vercel.app — production dashboard published and HTTP-checked. No deployed contract address has been verified yet. The connected execution/browser environment became unavailable during implementation. Do not replace null configuration with a fabricated address.

## Local checks

~~~sh
npm ci
npm test
npm run build
node scripts/schema.mjs
~~~

The verified package-lock.json was generated during CI run 3 and is committed. Use npm ci for reproducible dependency resolution.

The schema request uses the public Studionet RPC. It succeeded in CI run 2; the exact response and provenance are saved under evidence/. A schema response proves method extraction only, not successful deployment or model execution.

## Deploy with the Studio built-in wallet

1. Open https://studio.genlayer.com/contracts.
2. Import contracts/invoice_match.py as a new file. Preserve its exact bytes and dependency header.
3. Select a built-in Studio account and use the Studio faucet if needed.
4. Deploy InvoiceMatch with no constructor arguments. Use full consensus, not leader-only.
5. Inspect the deployment transaction until FINALIZED and execution success. Record the returned contract address and transaction hash. Retrieve the deployed source and compare it to the repository source.
6. Record the real address, deployment transaction and verification time in public/deployment.json. Keep chain_id=61999 and network=studionet.

The dashboard does not share Studio's signer. Do not export Studio keys into the website. The built-in wallet is used within Studio's run/debug interface.

## Live cases

Use three distinct Studio accounts for buyer, supplier and receiver. Redact real data; sample records are synthetic. Use the exact same documents for all three attestations.

| Actor | Method | Arguments |
| --- | --- | --- |
| Buyer | create | case_id, po_raw, invoice_raw, delivery_raw, supplier_address, receiver_address, challenge_seconds |
| Supplier | attest | case_id, bundle_hash returned by get_case |
| Receiver | attest | case_id, same bundle_hash |
| Any party | reconcile | case_id |
| Any party | challenge | case_id, bounded reason; before first review deadline |
| Any party | reconcile | case_id; after challenge |
| Any party | finalize | case_id; after applicable review deadline |
| Anyone | get_case | case_id |
| Anyone | get_index | No arguments |
| Anyone | get_event | Integer event sequence |

Create a MATCHED case with the three sample documents. After all attestations, the initial reconciliation should call real models on the leader and independent validators. Record vote data; do not label a leader-only run as consensus.

Create a separate DISCREPANCY case using changed PO/invoice IDs and the overbilling quantities. The arithmetic failure should produce a receipt without calling the model.

Create an INCONCLUSIVE case with genuinely missing essential specifications. Do not manufacture an INCONCLUSIVE success receipt by catching a provider failure.

Exercise challenge, second review and finalization. Do not shorten a case's locked deadline. For testing, choose 60 seconds at creation, wait until the contract timestamp permits finalization, then send the transaction.

## Configure and verify

Add the actual transaction hashes to public/deployment.json:

~~~json
{
  "network": "studionet",
  "chain_id": 61999,
  "address": "ACTUAL_DEPLOYED_ADDRESS",
  "deploy_transaction": "ACTUAL_DEPLOY_HASH",
  "verified_at": "ACTUAL_ISO_TIMESTAMP",
  "status": "DEPLOYED",
  "transactions": [
    {"action": "create", "hash": "ACTUAL_HASH"},
    {"action": "attest_supplier", "hash": "ACTUAL_HASH"},
    {"action": "attest_receiver", "hash": "ACTUAL_HASH"},
    {"action": "reconcile", "hash": "ACTUAL_HASH"}
  ]
}
~~~

The example is a schema description, not deployable evidence.

~~~sh
npm run verify:live
~~~

Read and review evidence/live-verification.json. Exact source bytes, document hashes, bundle/receipt hashes, event continuity and successful finalized transaction status must pass. Include real semantic validator decisions and votes in the evidence ledger.

## Website

The repository includes Netlify and Vercel configuration. The dashboard is currently published on Vercel from source files matching GitHub commit 5eb445154981f91686e9cc46ada95966775425d6. The build uses Node 22, npm ci and npm run build. Production URL: https://invoicematch-one.vercel.app.

Vercel's GitHub integration could not access the repository. This publication used a direct source upload through the authenticated hosting connector, so future Git pushes do not automatically deploy. Publish the verified updated source again after completing contract deployment. The exact hosting project and deployment IDs are in evidence/website-deployment.json. Connect ANZA24k/InvoiceMatch with production branch main, build command npm ci && npm run build, and publish directory dist. No environment secrets are needed.

The .netlify directory is ignored. Build output contains a source hash and the public deployment identity.

Do not create a site with a placeholder address and call the integration complete. Deploy only the verified configuration and test the published URL.

## Browser acceptance

- Open the published website and check desktop and narrow mobile layouts.
- Load each sample and verify document byte counts/hashes, invoice preview and JSON upload.
- Connect MetaMask; reject a request once and check the error. Check account and network changes.
- Use the three actual party wallets to run the complete lifecycle through the dashboard, or use Studio built-in accounts for writes and load the finalized cases in the dashboard.
- Confirm provisional MATCHED does not show payment eligibility.
- Refresh during a pending write and resume tracking its hash.
- Verify an accepted transaction remains provisional and a finalized execution failure does not pass.
- Test unauthorized calls, wrong attestation hashes, duplicate invoice/PO reservations and ungrounded model output.
- Export audit JSON and independently recompute hashes.
- Replace this pending ledger with exact tested outcomes, real transaction/explorer URLs and any unresolved limits.

A passing mocked test suite is insufficient to satisfy these live acceptance steps.
