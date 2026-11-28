"""Deterministic and state-machine tests using a small GenLayer host double.
These tests do not establish GenVM compatibility or real validator consensus.
"""
import copy
import importlib.util
import json
from pathlib import Path
import sys
import types
import unittest

class Return:
    def __init__(self, value):
        self.calldata = value

public = types.SimpleNamespace(write=lambda fn: fn, view=lambda fn: fn)
host = types.SimpleNamespace(Contract=object, public=public,
                            message=types.SimpleNamespace(sender_address=""),
                            vm=types.SimpleNamespace(Return=Return),
                            nondet=types.SimpleNamespace())
fake = types.ModuleType("genlayer")
fake.gl, fake.TreeMap, fake.u256 = host, dict, int
sys.modules["genlayer"] = fake
ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("invoice_match", ROOT / "contracts/invoice_match.py")
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

BUYER = "0x" + "1" * 40
SUPPLIER = "0x" + "2" * 40
RECEIVER = "0x" + "3" * 40
OUTSIDER = "0x" + "4" * 40

def example(name):
    return json.loads((ROOT / "public/examples" / (name + ".json")).read_text())

class ContractTests(unittest.TestCase):
    def setUp(self):
        self.po, self.inv, self.dlv = example("po"), example("invoice"), example("delivery")
        self.clock = 1000
        m.now = lambda: self.clock
        self.c = m.InvoiceMatch()
        self.c.cases, self.c.reservations, self.c.events = {}, {}, {}
        self.caller(BUYER)
        self.responses = []
        self.prompts = []
        def exec_prompt(prompt):
            self.prompts.append(prompt)
            return self.responses.pop(0) if self.responses else json.dumps(self.semantic())
        def consensus(leader, validator):
            proposal = leader()
            if not validator(Return(proposal)):
                raise ValueError("consensus disagreement")
            return proposal
        host.nondet.exec_prompt = exec_prompt
        host.vm.run_nondet_unsafe = consensus

    def caller(self, who):
        host.message.sender_address = who

    def semantic(self, product="SAME", exception="NOT_NEEDED"):
        line_id = self.po["lines"][0]["id"]
        return {"lines": [{"id": line_id, "product": product, "exception": exception,
                          "quotes": [{"source": kind + ":" + line_id, "text": doc["lines"][0]["description"]}
                                     for kind, doc in (("po", self.po), ("invoice", self.inv), ("delivery", self.dlv))]}]}

    def create(self, case_id="CASE-1"):
        self.caller(BUYER)
        self.c.create(case_id, json.dumps(self.po), json.dumps(self.inv), json.dumps(self.dlv),
                      SUPPLIER, RECEIVER, 60)

    def sealed(self):
        self.create()
        bundle = self.state()["bundle_hash"]
        for who in (SUPPLIER, RECEIVER):
            self.caller(who)
            self.c.attest("CASE-1", bundle)
        self.caller(BUYER)

    def state(self):
        return json.loads(self.c.get_case("CASE-1"))

    def test_valid_arithmetic(self):
        self.assertEqual(m.deterministic(self.po, self.inv, self.dlv), [])

    def test_overbilling_with_self_consistent_totals(self):
        self.inv = example("invoice-overbilling")
        self.assertIn("TOWEL-01:quantity", m.deterministic(self.po, self.inv, self.dlv))

    def test_forged_totals(self):
        for key in ("subtotal_minor", "tax_minor", "total_minor"):
            inv = copy.deepcopy(self.inv)
            inv[key] += 1
            self.assertTrue(m.deterministic(self.po, inv, self.dlv))

    def test_tax_rate_cannot_be_overridden(self):
        self.inv["lines"][0]["tax_bps"] = 0
        self.assertIn("TOWEL-01:tax_rate", m.deterministic(self.po, self.inv, self.dlv))

    def test_integer_half_up_tax(self):
        self.inv["lines"][0].update(quantity=1, unit_price_minor=1, tax_bps=5000, line_subtotal_minor=1)
        self.inv.update(subtotal_minor=1, tax_minor=1, total_minor=2)
        result = m.deterministic(self.po, self.inv, self.dlv)
        self.assertNotIn("tax", result)
        self.assertNotIn("total", result)

    def test_price_ceiling(self):
        self.po["lines"][0]["exception"] = {"max_unit_price_minor": 260000, "condition": "Expedited delivery."}
        self.inv["lines"][0]["unit_price_minor"] = 260001
        self.assertIn("TOWEL-01:unit_price", m.deterministic(self.po, self.inv, self.dlv))

    def test_currency_reference_and_coverage(self):
        self.inv.update(currency="USD", po_id="OTHER")
        self.dlv["lines"][0]["po_line_id"] = "OTHER"
        result = m.deterministic(self.po, self.inv, self.dlv)
        for expected in ("currency", "invoice:po_id", "line_reference_coverage"):
            self.assertIn(expected, result)

    def test_duplicate_json_keys_rejected(self):
        with self.assertRaises(ValueError):
            m.parse('{"quantity":1,"quantity":2}')

    def test_boolean_number_rejected(self):
        self.po["lines"][0]["quantity"] = True
        with self.assertRaises(ValueError):
            self.create()

    def test_combined_utf8_limit(self):
        self.po["terms"] = "界" * 10000
        with self.assertRaises(ValueError):
            self.create()

    def test_unknown_fields_rejected(self):
        self.inv["approved"] = True
        with self.assertRaises(ValueError):
            self.create()

    def test_distinct_parties_required(self):
        with self.assertRaises(ValueError):
            self.c.create("CASE-1", json.dumps(self.po), json.dumps(self.inv), json.dumps(self.dlv), BUYER, RECEIVER, 60)

    def test_unauthorized_attestation(self):
        self.create()
        self.caller(OUTSIDER)
        with self.assertRaises(ValueError):
            self.c.attest("CASE-1", self.state()["bundle_hash"])

    def test_wrong_hash_attestation(self):
        self.create()
        self.caller(SUPPLIER)
        with self.assertRaises(ValueError):
            self.c.attest("CASE-1", "0" * 64)

    def test_cannot_review_without_all_attestations(self):
        self.create()
        with self.assertRaises(ValueError):
            self.c.reconcile("CASE-1")

    def test_duplicate_invoice_or_po_reserved(self):
        self.create()
        with self.assertRaises(ValueError):
            self.create("CASE-2")

    def test_exact_raw_bytes_bound(self):
        self.create()
        state = self.state()
        raw = json.dumps(self.po)
        self.assertEqual(state["hashes"]["po"], m.digest(raw))
        self.assertNotEqual(m.digest(raw), m.digest(m.canonical(self.po)))

    def test_quote_fabrication_rejected(self):
        sem = self.semantic()
        sem["lines"][0]["quotes"][0]["text"] = "approved by the auditor"
        with self.assertRaises(ValueError):
            m.validate_semantics(json.dumps(sem), self.po, self.inv, self.dlv)

    def test_positive_match_requires_three_sources(self):
        sem = self.semantic()
        sem["lines"][0]["quotes"].pop()
        with self.assertRaises(ValueError):
            m.validate_semantics(json.dumps(sem), self.po, self.inv, self.dlv)

    def test_semantic_coverage_and_exception_applicability(self):
        for sem in ({"lines": []}, self.semantic(exception="SUPPORTED")):
            with self.assertRaises(ValueError):
                m.validate_semantics(json.dumps(sem), self.po, self.inv, self.dlv)

    def test_independent_validators_and_immutable_receipts(self):
        self.sealed()
        self.c.reconcile("CASE-1")
        self.assertEqual(len(self.prompts), 2)
        state = self.state()
        self.assertEqual(state["effective_verdict"], "MATCHED")
        self.assertFalse(state["payment_eligible"])
        receipt = state["rounds"][0]
        claimed = receipt.pop("hash")
        self.assertEqual(claimed, m.digest(m.canonical(receipt)))
        with self.assertRaises(ValueError):
            self.c.finalize("CASE-1")
        self.clock += 60
        self.c.finalize("CASE-1")
        self.assertTrue(self.state()["payment_eligible"])

    def test_disagreeing_independent_decisions_do_not_write(self):
        self.sealed()
        self.responses = [json.dumps(self.semantic()), json.dumps(self.semantic(product="DIFFERENT"))]
        with self.assertRaises(ValueError):
            self.c.reconcile("CASE-1")
        self.assertEqual(self.state()["state"], "SEALED")
        self.assertEqual(self.state()["rounds"], [])

    def test_model_error_does_not_create_a_receipt(self):
        self.sealed()
        self.responses = ["not JSON"]
        with self.assertRaises(ValueError):
            self.c.reconcile("CASE-1")
        self.assertEqual(self.state()["rounds"], [])

    def test_uncertainty_keeps_payment_on_hold(self):
        self.sealed()
        sem = json.dumps(self.semantic(product="UNCERTAIN"))
        self.responses = [sem, sem]
        self.c.reconcile("CASE-1")
        self.clock += 60
        self.c.finalize("CASE-1")
        self.assertEqual(self.state()["effective_verdict"], "INCONCLUSIVE")
        self.assertFalse(self.state()["payment_eligible"])

    def test_deterministic_discrepancy_never_calls_model(self):
        self.inv = example("invoice-overbilling")
        self.sealed()
        self.c.reconcile("CASE-1")
        self.assertEqual(self.prompts, [])
        self.assertEqual(self.state()["effective_verdict"], "DISCREPANCY")

    def test_challenge_reopens_payment_gate_and_has_bounded_review(self):
        self.sealed()
        self.c.reconcile("CASE-1")
        original = self.state()["rounds"][0]
        self.caller(SUPPLIER)
        self.c.challenge("CASE-1", "Recheck the locked towel descriptions.")
        self.assertEqual(self.state()["effective_verdict"], "INCONCLUSIVE")
        self.assertFalse(self.state()["payment_eligible"])
        self.c.reconcile("CASE-1")
        state = self.state()
        self.assertEqual(state["rounds"][0], original)
        self.assertEqual(state["rounds"][1]["previous_receipt"], original["hash"])
        with self.assertRaises(ValueError):
            self.c.challenge("CASE-1", "A second challenge.")
        with self.assertRaises(ValueError):
            self.c.finalize("CASE-1")

    def test_challenge_closed_at_exact_deadline(self):
        self.sealed()
        self.c.reconcile("CASE-1")
        self.clock += 60
        with self.assertRaises(ValueError):
            self.c.challenge("CASE-1", "Too late.")

    def test_outsider_cannot_finalize(self):
        self.sealed()
        self.c.reconcile("CASE-1")
        self.clock += 60
        self.caller(OUTSIDER)
        with self.assertRaises(ValueError):
            self.c.finalize("CASE-1")

    def test_hash_linked_event_chain(self):
        self.sealed()
        self.c.reconcile("CASE-1")
        previous = "0" * 64
        for n in range(1, int(self.c.event_count) + 1):
            event = json.loads(self.c.get_event(n))
            claimed = event.pop("hash")
            self.assertEqual(event["previous"], previous)
            self.assertEqual(claimed, m.digest(m.canonical(event)))
            previous = claimed
        self.assertEqual(previous, self.c.head)

if __name__ == "__main__":
    unittest.main()
