# YA + FSK: integrated demonstration — 1 January 2027

Purpose: one working case-study journey for the 3 January review, not general lab software.

## From design to implementation

| Screen | Live behaviour |
| --- | --- |
| Home | Open FucoPol or original shampoo workspace; counts only after import |
| Add records | Send actual three CSVs to /ingest, or select the exact study samples |
| Review | Group blocking errors, scientific questions and deterministic handling; inspect original fields |
| Ready / Library | Select the reference and comparator explicitly; explore outcomes, rheology and recipe; screening kept separate |
| Compare | Request /compare for that pair; show phase, protocol, outcomes, composition and matched-day data |
| Report | Request /report for that pair; show warnings, experimental question, all characterised formulations, candidate ranking and source |
| Trace | Follow markers to original rows/fields, method notes and calculation inputs; return keyboard focus after closing |
| Export | Standalone HTML with row anchors and field names, or full evidence JSON pinned to the dataset revision |

Uses the supplied visual direction (including logo and embedded Inter font from YA's
HTML). Verify branding/font distribution permissions before public deployment.
The demo is not a pixel-identical port of the mock: static content was replaced
with live responses. Labels are reported/calculated/unverified, not “validated”
experimental outcomes. The D/F shortcut is explicit and optional.

## Four service changes requested by YA

- Compare parsed values with the bundled transcription, ignoring row ordering and
  equivalent numeric formatting while retaining input-specific evidence IDs and
  revision hashes. This is equivalence to the transcription, not experimental verification.
- Reject an invalid new import and invalidate the previous server dataset and UI results.
- Include all six characterised formulations in the report evidence and historical context.
- Retain temperature and repeat-batch review notes for changed input values; the
  study's method cannot be assumed to describe edited data. Withhold rheology
  differences and charts if protocols are unverified.

## Acceptance checks

- Original study: 6 characterised, 11 screening, 30 timepoint observations;
  two scientific review notes and four missing screening viscosities.
- Negative viscosity in a copy: reject, show original value; no stale dataset.
- Formatting-only change (8.72 to 8.7200): preserve study attribution and comparability.
- Real value edit: preserve entered data and review notes; withhold rheology deltas/chart.
- D/A: cross-phase warning, initial viscosity difference −0.03 Pa·s.
- D/F: stearic acid −3.5 pp and balancing water +3.5 pp; stress outcomes
  reported at different days, both homogeneous in ordinary storage.
- Report: 3.25 wt% only a proposed experiment; E marker opens source row and
  relevant fields; every downloaded reference resolves; includes all six creams.
- B/C: compare, report and trace use B/C, not D/F.
- Original shampoo workflow remains accessible.

Run the Python tests from research/fucopol, lint/build from frontend, and
optional Playwright smoke test from repository root against both running servers.

## Deliberately outside this sprint

Arbitrary laboratory file formats; scientific sign-off and persistent decisions;
changed-cell diff; dedicated P/C publication marker system; independent
closest-passing search before a pair is chosen; author/date/interpretation editing;
PDF or hosted sharing and user accounts; ML/causal predictions. The downloaded
report is a snapshot and is not rewritten by subsequent imports. The local
interface keeps only the active report, not an archive of past reports. No
scientist usability testing has yet been established. Validate with scientists
before treating this as a laboratory-ready workflow.
