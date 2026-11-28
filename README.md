# InvoiceMatch

**Purchase order, supplier invoice and delivery reconciliation using GenLayer Intelligent Contracts.**

Dashboard: https://invoicematch-one.vercel.app — published frontend; contract deployment and real wallet verification are still pending.

InvoiceMatch addresses a practical trust problem in accounts payable: matching totals do not prove that a supplier billed the agreed product, or that the delivered item satisfies a substitution or pricing exception. It locks the records before review, requires buyer/supplier/receiver attestations, checks arithmetic deterministically, and uses independently reproduced AI decisions for product semantics.

## Current verification status

| Item | Status |
| --- | --- |
| Contract and dashboard source | Implemented in this repository |
| Adversarial unit tests and CI | 47 tests, production build and GenVM schema passed with npm ci in [CI run 4](https://github.com/ANZA24k/InvoiceMatch/actions/runs/46131525560) |
| Real GenVM schema validation | Passed through public Studionet RPC in [CI run 2](https://github.com/ANZA24k/InvoiceMatch/actions/runs/46131278711); response saved in evidence/schema.json |
| Contract deployment | Not yet performed; deployment address is deliberately null |
| Live validator consensus | Not yet verified |
| Real MetaMask / Studio wallet test | Not yet performed |
| Website publication | [Dashboard live on Vercel](https://invoicematch-one.vercel.app); HTML, JS, CSS, configuration and sample data returned HTTP 200 |
| Interactive browser/mobile QA | Pending; browser environment unavailable |

The dashboard is published, but the end-to-end product is not yet live-verified. Complete the pending contract and wallet checks in [DEPLOYMENT.md](DEPLOYMENT.md). This status reflects an unavailable execution/browser environment during implementation, not a successful network test.

## What the application does

1. The buyer loads three structured JSON records, names two distinct counterparty wallet addresses, chooses a challenge window, and creates a hash-locked case.
2. The buyer implicitly attests at creation. The supplier and receiver independently attest to the same bundle hash. Every party must inspect the complete bundle.
3. Any party runs reconciliation after all attestations are present.
4. Deterministic checks validate quantities, reference coverage, negotiated unit prices and ceilings, agreed tax rates, per-line subtotals, half-up per-line tax rounding, and invoice totals.
5. If arithmetic passes, the leader and independent validators each evaluate product descriptions and exception conditions using the same immutable documents. Decision fields must agree. Exact source quotations are validated.
6. A party may challenge the first result within the locked window. One further consensus review considers the argument without replacing evidence. Both receipts remain available.
7. A party finalizes after the applicable challenge window. Only a finalized MATCHED case becomes payment eligible.

The application never transfers funds. Payment eligibility is an advisory signal for an external approval process.

## Outcomes

| Outcome | Meaning |
| --- | --- |
| MATCHED | Arithmetic passes and all products and applicable exceptions are supported |
| DISCREPANCY | Arithmetic fails or semantic evidence establishes a contradiction |
| INCONCLUSIVE | Essential product specifications or exception evidence are missing |

A review is provisional until finalization. A challenge resets the effective result to INCONCLUSIVE. Model errors, malformed outputs and consensus disagreements abort the transaction; they do **not** create a successful review or invent an INCONCLUSIVE receipt. The case remains at its previous state and requires another successful call.

## Run locally

Prerequisites: Node.js 22+ and Python 3.12+.

~~~sh
npm ci
npm test
npm run build
npm run dev
~~~

The dashboard uses Vite and the pinned GenLayer JS SDK. No wallet keys, database, backend account or paid AI API key are needed by the website. AI calls execute inside GenLayer.

The Python tests use a GenLayer host double to exercise contract logic and authorization. Wallet tests use mocked EIP-1193 providers. Neither establishes real GenVM execution, validator consensus or a successful wallet connection.

## Evidence and data authority

The submitted PO terms and jointly attested records are the authority **for this agreement**. InvoiceMatch does not infer current tax law, exchange rates or physical delivery from an LLM. It compares the invoice's tax rate to the locked PO rate. It does not fetch arbitrary user URLs.

Use redacted synthetic records for public testing. Every submitted record, quotation and challenge is public to the chain and validators. Hashes provide integrity, not encryption or proof of physical truth. Wallet attestations prove address participation, not a company's legal identity.

The sample [purchase order](public/examples/po.json), [invoice](public/examples/invoice.json), [delivery record](public/examples/delivery.json) and [overbilling invoice](public/examples/invoice-overbilling.json) are synthetic hotel linen procurement records. The 18% sample tax is an agreed fixture, not tax guidance.

## Wallets and transaction lifecycle

The dashboard connects to an injected MetaMask-compatible EIP-1193 wallet, explicitly switches/adds Studionet (61999), and invalidates its wallet session on account/network changes. It submits writes with leaderOnly=false.

Transaction hashes are saved locally before polling. ACCEPTED is provisional; the UI requires FINALIZED plus explicit successful execution. Errors, reverts, disagreement, timeouts and RPC interruption are distinct from success. Resume status checking after a refresh instead of blindly resubmitting.

GenLayer Studio's built-in wallet can call the same deployed contract through Studio. Its signer is isolated to Studio's origin; the dashboard never asks for, extracts or imports its private key. After using Studio, load the case here to inspect finalized state.

Before enabling writes, the dashboard fetches the deployed contract source and verifies its SHA-256 against the exact contract source bundled with this build.

## V1 scope and limits

- One full-delivery invoice per PO for each buyer/supplier pair. PO and invoice IDs are permanently reserved at creation to prevent repeated reconciliation claims within that pair. Partial delivery, split invoices, credit notes and foreign exchange are unsupported.
- Up to 12 lines and 24,000 combined UTF-8 bytes across all three records.
- Quantities are whole units. Monetary values are integer minor units. No floating-point money.
- Line references must explicitly identify PO line IDs; AI cannot remap unrelated lines.
- Optional negotiated price exceptions require a deterministic ceiling and semantic support from both invoice and delivery notes.
- Three distinct wallet addresses are required; one person can still control several wallets.
- One application challenge and at most two successful review rounds. GenLayer protocol appeals are separate.
- A challenge can only argue about locked evidence. A correction needs a new PO/invoice identifier; history cannot be edited.
- Abandoned cases reserve their identifiers permanently in this release.
- Studionet is a development network and can reset. This is not a mainnet payment service.

## Repository guide

| Path | Purpose |
| --- | --- |
| contracts/invoice_match.py | Self-contained GenLayer contract, validation and consensus logic |
| src/core.mjs | Canonical JSON, hash auditing and conservative transaction/payment gates |
| src/wallet.mjs | Network enforcement, SDK writes and transaction tracking |
| src/app.mjs | Dashboard lifecycle and evidence inspection |
| tests/ | Deterministic, adversarial, state-machine and wallet-provider tests |
| scripts/schema.mjs | Read-only GenVM schema request |
| scripts/verify-live.mjs | Read-only source, event, receipt and transaction verification |
| public/deployment.json | Deployment identity; intentionally null until verified |
| DEPLOYMENT.md | Exact deployment and live acceptance procedure |
| SECURITY.md | Trust assumptions and security boundaries |
| EVIDENCE.md | Verification ledger and evidence requirements |
| SUBMISSION.md | Accurate draft for a Project submission |

## Official references

- [GenLayer equivalence principles](https://docs.genlayer.com/developers/intelligent-contracts/equivalence-principle)
- [Contract transaction context](https://docs.genlayer.com/developers/intelligent-contracts/features/transaction-context)
- [GenLayer JS contract methods](https://docs.genlayer.com/api-references/genlayer-js/contracts)
- [Studionet network configuration](https://docs.genlayer.com/developers/networks)

## License

MIT. See [LICENSE](LICENSE).
