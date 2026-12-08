# Process changes in this run

Changes to the process skills and tools (`.claude/` of the launch directory), each with its reason. The changed files
are copied here so the change is reviewable; the run's final report lists them under "Process changes".

| # | Date | File | Change | Reason |
|---|---|---|---|---|
| 1 | 2026-12-08 | `.claude/tools/req-view.py` | Reads `docs/criteria-classes.tsv` when it exists and shows each criterion's class as a chip beside it (hover for the reason; split criteria show their sub-key). | The requirements page is how the operator reads the requirements at each gate, and the briefing asks him to mark a sample of classes; without the classes on the page he would have to cross-read a TSV file. |
