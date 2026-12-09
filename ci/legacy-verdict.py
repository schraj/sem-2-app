#!/usr/bin/env python3
# /// script
# requires-python = ">=3.10"
# dependencies = ["pyyaml>=6"]
# ///
"""The legacy job's verdict on one shard's report.

On legacy every test must run (a skipped test fails the shard), and a test may fail only where an approved exception says legacy behaves otherwise: `legacy-bug` (the spec
asserts the corrected behaviour), `approved-change` (the spec asserts the decided new behaviour) or `new-only` (the
behaviour exists on the new application alone). Every other failure, and every set-up failure, fails the shard. A report
with no test fails. The comparison (parity.py compare) still classifies every test; this only decides whether the legacy
run itself is sound, so that "every legacy shard reported success" means it.

  uv run ci/legacy-verdict.py <legacy junit.xml> [<parity-exceptions.yaml>]
"""
import importlib.util
import pathlib
import sys

EXPECTED_ON_LEGACY = {"legacy-bug", "approved-change", "new-only"}


def load_parity():
    path = pathlib.Path(__file__).resolve().parent.parent / ".agentic/skills/parity-e2e/scripts/parity.py"
    spec = importlib.util.spec_from_file_location("parity", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def verdict(results: dict[str, str], exceptions: list[dict], match) -> list[str]:
    if not results:
        return ["the report holds no test"]
    why = []
    ran = 0
    for key, status in sorted(results.items()):
        if status == "passed":
            ran += 1
            continue
        # A skipped test was not run on legacy: it shows nothing, so it is not excused (a skip would otherwise turn a
        # suite that ran nothing green).
        if status == "skipped":
            why.append(f"skipped: {key}")
            continue
        ran += 1
        ex = match(exceptions, key)
        if status == "failed" and ex and ex.get("kind") in EXPECTED_ON_LEGACY:
            continue
        why.append(f"{status}: {key}" + (f" (exception kind {ex.get('kind')} does not excuse a legacy failure)" if ex else ""))
    if ran == 0:
        why.append("no test ran")
    return why


def main(argv: list[str]) -> int:
    if len(argv) not in (1, 2):
        print(__doc__, file=sys.stderr)
        return 2
    parity = load_parity()
    report = pathlib.Path(argv[0])
    if not report.exists():
        print(f"legacy-verdict: no report at {report}", file=sys.stderr)
        return 1
    exceptions, errs = parity.load_exceptions(argv[1] if len(argv) == 2 else None)
    # Approvals are checked by ci/check-exception-approvals.py and the merge check, not here: an entry waits for its
    # approval while its pull request is reviewed, and the legacy run is judged on what the entry says.
    errs = [e for e in errs if "missing approval" not in e]
    if errs:
        print("legacy-verdict: the exceptions file is not valid:\n  " + "\n  ".join(errs), file=sys.stderr)
        return 1
    results = parity.read_junit(str(report))
    why = verdict(results, exceptions, parity.match_exception)
    passed = sum(1 for s in results.values() if s == "passed")
    excused = sum(1 for k, s in results.items() if s == "failed" and not any(w.endswith(k) or f": {k} (" in w for w in why))
    print(f"legacy-verdict: {len(results)} test(s): {passed} passed, {excused} failed as an approved exception expects")
    for w in why:
        print(f"  not excused: {w}", file=sys.stderr)
    return 1 if why else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
