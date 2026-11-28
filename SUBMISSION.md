# Project submission draft

Status: NOT READY TO SUBMIT. Complete and verify the pending deployment/live evidence in EVIDENCE.md first.

## Name

InvoiceMatch

## Short description

GenLayer-powered purchase order, invoice and delivery reconciliation with jointly attested evidence, deterministic monetary checks and independent AI review.

## Project description

InvoiceMatch helps businesses hold payment when an invoice disagrees with the purchase order or delivered goods. A buyer locks three structured records, then the supplier and receiver attest to the same hash-bound bundle. The Intelligent Contract checks quantities, prices, tax rates and totals deterministically. When the arithmetic passes, independent GenLayer validators reconcile differently worded product descriptions and negotiated pricing exceptions against exact source quotations. Discrepancies and missing evidence remain on hold. A bounded challenge process and hash-linked receipts preserve a reviewable history; payment eligibility requires a finalized match.

## How to use

Connect a wallet on Studionet, load redacted JSON records, create a case and obtain supplier/receiver attestations. Run reconciliation, inspect grounded findings, resolve a challenge if raised, wait for the locked review window, and finalize. Export the audit record before any external payment approval.

Studio's built-in wallet can call the contract within Studio; the dashboard reads those finalized cases.

## Evidence fields to complete

- Website: https://invoicematch-one.vercel.app — frontend published; contract integration still pending.
- GitHub: https://github.com/ANZA24k/InvoiceMatch
- Contract explorer: pending real contract address.
- Transaction evidence: pending real finalized full-consensus transaction URLs.
- Tests: https://github.com/ANZA24k/InvoiceMatch/actions/runs/46131525560 — 47 tests, production build and GenVM schema passed.
- Walkthrough video: pending; omit if none was produced.

Do not submit the pending fields as evidence. This is a full application and belongs under Projects after live verification.
