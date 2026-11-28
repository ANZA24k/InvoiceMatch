# Security and trust model

## Integrity and attribution

Each raw JSON document is hash-locked at creation using SHA-256 over its submitted UTF-8 text. The domain-separated bundle additionally binds all three hashes, all three party addresses and the challenge period. The buyer, supplier and receiver attest to the exact same bundle. Documents, parties and periods cannot subsequently change.

Parsing rejects duplicate JSON keys, unknown object fields, nonfinite JSON values, boolean-as-integer values, invalid identifiers, duplicate line references and oversized documents. Monetary multiplication uses arbitrary-precision integer arithmetic inside fixed input bounds. Taxes round half up per line; this must be agreed by the parties.

Permanent buyer/supplier-scoped reservations bind a PO and invoice identifier to one case. This prevents duplicate full-order approvals within that pair, but does not globally deduplicate physical goods or detect wallet aliases.

## Consensus boundaries

GenLayer is necessary for differently described products and conditional contractual exceptions. Each validator runs the evidence task independently, validates its own response and the leader's grounded response, and compares every line's decision fields. Validators do not merely check JSON format.

Positive matches require exact quotations from all three product descriptions. Supported exceptions require quotations from the negotiated condition and both invoice/delivery notes. A valid substring does not by itself prove entailment: independently reproduced semantic decisions provide that check. Validators may disagree; disagreement must not become approval.

All records and challenge text are marked as untrusted data in the prompt. They cannot change the task, the allowed schema or the deterministic monetary checks. Prompt injection remains an LLM-system risk. Use adversarial real-model testing before production use; unit tests do not prove model robustness.

## Lifecycle and authorization

Only the named parties can attest, reconcile, challenge or finalize. Each role attests once. Evidence is immutable. Review requires three attestations. One challenge is allowed before the first review deadline; an additional review starts a new waiting period. No action can finalize an unresolved challenge, and MATCHED alone never creates payment eligibility.

Receipt hashes bind the exact bundle, deterministic findings, semantic decisions, challenge hash, preceding receipt and transaction time. Global event hashes bind action payloads, actor, sequence, timestamp and preceding event. GenLayer transaction finality is separate from application finalization; consumers must check both.

## Frontend

The browser checks deployed source equality before writes. Dynamic document text, findings and quotes are inserted using textContent. No raw record becomes HTML. Saved browser state contains only public contract addresses and transaction tracking metadata, not document contents or private keys. Wallet account/chain changes invalidate the active session.

The Content Security Policy allows the deployed site and the Studionet RPC. The website uses no external fonts, scripts, tracking pixels or frontend AI service.

## Assumptions and limitations

- A signature or transaction from a wallet does not authenticate a real-world company.
- Three distinct addresses can collude or be controlled by one person.
- Jointly attested records may be false. The contract cannot inspect physical goods.
- This release does not verify legal tax obligations, bank account details or external payment execution.
- All submitted data is public; hashing does not provide confidentiality.
- Network failures leave a review unresolved. They must never be presented as a successful reconciliation.
- A malicious party can refuse to attest, challenge once or decline finalization. The contract does not impose deadlines on unsealed cases or recover reserved IDs.
- This contract has passed live GenVM schema extraction but has not undergone an independent security audit or completed deployed runtime, validator-consensus or wallet verification.

Report vulnerabilities privately to the repository owner. Never post real invoice data, wallet keys or authentication tokens in public issues.
