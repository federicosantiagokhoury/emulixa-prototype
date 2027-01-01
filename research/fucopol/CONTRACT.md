# Data contract proposal for FSK + YA
## The workflow we are building

Upload three CSVs → validate and preserve provenance → open formulation library →
choose reference and comparator → compare → generate traceable report.

Each layer has one responsibility:

1. **Ingestion** parses supplied text and creates a stable dataset revision.
2. **Validation** rejects unsafe or incomplete structure, retains missing optional
   measurements as null, and surfaces genuine scientific uncertainty.
3. **Scientific comparison** describes differences rather than claiming cause.
4. **Reporting** packages references, source, calculations and limitations so a
   conclusion remains inspectable after sharing.

## Model

```
Dataset (dataset_id + revision_sha256)
 ├─ Formulation (record_id, phase, composition)
 │   ├─ Ordinary storage outcome
 │   ├─ Centrifugation outcome + test conditions + reported day
 │   └─ Measurement (measurement_id, day, method, units, value)
 ├─ Screening runs (separate stage, distinct conditions)
 ├─ Validation issues
 └─ Evidence catalog (raw CSV fields, filename, row, file hash)
```

All numeric observations in the canonical model have value, unit, basis and
evidence_refs; a null value means unknown/not reported, never zero. Every
evidence ref identifies a raw row and the exact fields relied upon. A raw
row is not an independent batch or an experimental replicate by default.

## Local endpoints

Start `python3 server.py` (Windows: `py -3 server.py`).
Base URL: `http://127.0.0.1:8765`. Default dev CORS supports ports 3000 and 5173
on localhost/127.0.0.1; set EMULIXA_DEV_ORIGINS to additional local development
origins if needed. The backend retains the current valid dataset in memory. A new import attempt
clears it; after rejection the old dataset ID cannot be used.

| Request | Body | Response |
| --- | --- | --- |
| GET /health | none | status |
| GET /sample-files | none | {files: {filename: CSV text}} |
| POST /ingest | {files: {filename: CSV text}} | status, issues, dataset, raw_evidence |
| POST /compare | {dataset_id, reference_id, comparator_id} | comparison object |
| POST /report | same as compare | report object, evidence catalog and source |

For upload, React reads actual files with File.text() and sends the contents.
Do not just show a pre-generated validation result. Render errors before continuing.

```js
const BASE = "http://127.0.0.1:8765";

async function post(path, body) {
  const response = await fetch(BASE + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  return { ok: response.ok, status: response.status, data };
}

async function ingestFiles(fileList) {
  const files = Object.fromEntries(await Promise.all(
    Array.from(fileList).map(async f => [f.name, await f.text()])
  ));
  return post("/ingest", { files });
}

// After successful ingestion:
const request = {
  dataset_id: dataset.dataset_id,
  reference_id: "D",
  comparator_id: "F",
};
const comparisonResponse = await post("/compare", request);
const reportResponse = await post("/report", request);
```

## Screen-by-screen handoff

- **Upload**: require formulations.csv, rheology.csv, screening_runs.csv. Show
  actual uploaded filenames. Arbitrary files are not accepted in this sprint.
- **Validation**: display `issues` in severity groups. `error` requires revision
  and re-upload (HTTP 422); `review` is visible scientific uncertainty, not an
  automatic approval or correction; `info` records normal interpretation.
  Display `accepted_with_review` as "Checked, with review notes", not "fully validated."
  On a new upload, do not let a rejected import silently fall back to the previous dataset in the UI or service.
  Value-equivalent reformats retain published attribution, but each distinct
  normalised input text retains its own revision and row references. Actual changed
  values are unverified, and review notes remain attached.
- **Library**: `dataset.formulations` supplies characterised records; use
  `screening_runs` separately. Distinguish ordinary storage from centrifugation.
- **Compare**: `comparability`, `warnings`, `composition_differences`,
  `longitudinal_comparisons`, `reference_outcomes`, `comparator_outcomes`.
  Deltas = comparator minus reference. Do not use a universal green stable badge.
- **Report**: render `comparison`, `passing_history`, `historical_context`, `decision_prompt`,
  `limitations`, `source`; any evidence link resolves through
  `report.evidence[ref.evidence_id]`, with `ref.fields` highlighting relevant
  raw fields. For the comparison screen use `dataset.evidence` similarly.
  `historical_context` covers every characterised formulation with evidence. The
  integrated report renders the selected pair, offers JSON and standalone HTML,
  and provides source inspection. Preserve citations and warnings; no hosted
  collaboration or PDF export is implemented.

Example evidence shape (IDs below are schematic; use the actual returned IDs):
```json
{
  "value": -3.5,
  "unit": "percentage points",
  "basis": "calculated_difference",
  "evidence_refs": [
    {"evidence_id": "<row D>", "fields": ["stearic_acid_wt_pct"]},
    {"evidence_id": "<row F>", "fields": ["stearic_acid_wt_pct"]}
  ]
}
```

## Acceptance test for Sunday
1. Upload the actual files. Expect 6 characterised formulations, 11 screening
   runs and 30 timepoint rows, with review notes and 4 missing screening viscosities.
2. Change one viscosity to -1 in a **copy** of a CSV; re-upload the three files.
   Expect a rejection, raw value visible, no usable new dataset. Return to originals.
3. Compare D with A. Initial viscosity difference (A minus D) is -0.03 Pa·s.
   Cross-phase warning must be visible; no causal claim.
4. Compare D with F. Both reported W/O; stearic acid -3.5 percentage points,
   balancing water +3.5; the stress outcomes are fail at day 30 and pass through
   day 60, while both remain homogeneous in ordinary storage through day 60.
5. Generate the D/F report; verify claims link to correct CSV row and field; retain
   study conditions, limitations and the source citation. The 3.25 wt% intermediate
   condition must be described as a proposed experiment, not a predicted result.
6. Test the existing shampoo workflow/build separately after reviewing the repo.

This contract is a starting point for agreement, not proof of lab-ready generalisation.

### Integration update — 1 January
The React application (`frontend/src/fucopol/`) follows YA's supplied initial design
and connects to this contract. See YA_INTEGRATION.md for screen mapping and scope.
