"""Scoped FucoPol CSV ingestion, validation and traceable historical comparisons.

Python 3.9+ standard library. No ML, no cross-study equivalence assumptions.
"""
from pathlib import Path
import csv
import hashlib
import io
import json
import math
from decimal import Decimal, InvalidOperation

ROOT = Path(__file__).resolve().parent
INGREDIENTS = ("fucopol", "sepigel_305", "glycerin", "methyl_paraben", "tea",
               "cetyl_alcohol", "stearic_acid", "olive_oil", "alpha_tocopherol")
COMPOSITION_FIELDS = tuple(i + "_wt_pct" for i in INGREDIENTS)
SCHEMAS = {
    "formulations.csv": ("formulation_id", "emulsion_type", *COMPOSITION_FIELDS,
                         "water_qs", "ordinary_storage_60d", "centrifugation_endpoint",
                         "endpoint_day", "source"),
    "rheology.csv": ("formulation_id", "day", "viscosity_pa_s", "g_prime_pa",
                     "g_double_prime_pa", "source"),
    "screening_runs.csv": ("run_id", "fucopol_wt_pct", "cetyl_alcohol_wt_pct",
                           "glycerin_wt_pct", "e24_pct", "viscosity_pa_s",
                           "centrifugation_result", "source"),
}
SOURCE = {
    "title": "Formulation of the Polysaccharide FucoPol into Novel Emulsified Creams with Improved Physicochemical Properties",
    "authors": ["Sílvia Baptista", "Filomena Freitas"],
    "journal": "Molecules 2022, 27(22), 7759",
    "doi": "10.3390/molecules27227759",
    "url": "https://doi.org/10.3390/molecules27227759",
    "license": "CC BY 4.0",
    "license_url": "https://creativecommons.org/licenses/by/4.0/",
    "adaptation": "Numerical values transcribed from published Tables 1, 2, 6 and section 2.2.1 in Sunday's case study; water calculated as balance, not measured. Primary raw replicate files not supplied."
}
TEMPERATURE_NOTE = "Table 2 says room temperature (~20 °C); section 3.4.2 describes rheometer at 25 °C. Exact measurement/storage temperature needs clarification."
DAYS = (1, 3, 7, 30, 60)
METHOD = {"kind": "rheology", "viscosity_shear_rate_s_inv": 2.30,
          "modulus_frequency_hz": 0.1, "temperature_note": TEMPERATURE_NOTE}
CENTRIFUGATION = {"kind": "centrifugation", "sample_g": 1, "rpm": 4800, "duration_min": 30}

def bundled_files():
    return {name: (ROOT / "data" / name).read_text(encoding="utf-8-sig") for name in SCHEMAS}

def canonical_text(s):
    return s.removeprefix("\ufeff").replace("\r\n", "\n").replace("\r", "\n")

# Compare parsed values, not CSV formatting. Preserve the actual uploaded text
# for hashes and row evidence, even when the values match the study.
NUMERIC_COLUMNS = set(COMPOSITION_FIELDS) | {
    "endpoint_day", "day", "viscosity_pa_s", "g_prime_pa", "g_double_prime_pa", "e24_pct"
}

def semantic_rows(text, fields):
    reader = csv.DictReader(io.StringIO(text), strict=True)
    if reader.fieldnames is None or len(reader.fieldnames) != len(fields) or set(reader.fieldnames) != set(fields):
        raise ValueError("Invalid CSV header")
    normalized = []
    for row in reader:
        if None in row or any(v is None for v in row.values()):
            raise ValueError("Invalid CSV row")
        values = []
        for field in fields:
            raw = row[field]
            if field in NUMERIC_COLUMNS:
                if not raw.strip():
                    values.append(None)
                else:
                    v = Decimal(raw.strip())
                    if not v.is_finite():
                        raise ValueError("Non-finite number")
                    values.append(v)
            else:
                values.append(raw if field == "source" else raw.strip())
        normalized.append(tuple(values))
    # Keep multiplicity; never drop repeated experimental observations.
    from collections import Counter
    return Counter(normalized)

def values_match(files, original):
    try:
        return all(semantic_rows(files[k], SCHEMAS[k]) == semantic_rows(original[k], SCHEMAS[k]) for k in SCHEMAS)
    except (csv.Error, ValueError, InvalidOperation):
        return False

def digest(s):
    return hashlib.sha256(s.encode("utf-8")).hexdigest()

def ref(evidence_id, *fields):
    return {"evidence_id": evidence_id, "fields": list(fields)}

def metric(value, unit, evidence_refs, basis="reported"):
    return {"value": value, "unit": unit, "basis": basis, "evidence_refs": evidence_refs}

def ingest(files):
    """Accept mapping of three known CSV filenames to UTF-8 text (not file paths).
    Return all structured validation findings and raw row evidence. Block unsafe
    structure/values; missing optional measurements and known uncertainty stay visible.
    """
    issues, evidence, forms, screening = [], {}, {}, []
    def issue(severity, code, message, evidence_refs=None):
        issues.append({"issue_id": f"issue-{len(issues)+1:03d}", "severity": severity,
                       "code": code, "message": message, "evidence_refs": evidence_refs or []})
    def result(dataset=None):
        return {"schema_version": "1.0-fucopol", "status": (
            "rejected" if any(x["severity"] == "error" for x in issues)
            else "accepted_with_review" if any(x["severity"] == "review" for x in issues)
            else "accepted"),
            "issues": issues, "dataset": dataset, "raw_evidence": evidence}
    if not isinstance(files, dict) or set(files) != set(SCHEMAS):
        issue("error", "file_set", "Provide exactly formulations.csv, rheology.csv and screening_runs.csv.")
        return result()
    if any(not isinstance(v, str) for v in files.values()):
        issue("error", "file_type", "Each input must be decoded UTF-8 CSV text.")
        return result()
    files = {k:canonical_text(v) for k,v in files.items()}
    original = {k:canonical_text(v) for k,v in bundled_files().items()}
    source_exact = values_match(files, original)
    revision = digest(json.dumps(files, sort_keys=True, ensure_ascii=False))
    dataset_id = "fucopol-" + revision[:16]
    rows = {}
    for name, expected in SCHEMAS.items():
        reader = csv.DictReader(io.StringIO(files[name]), strict=True)
        rows[name] = []
        try:
            header = reader.fieldnames
            if header is None or len(header) != len(set(header)) or set(header) != set(expected):
                issue("error", "columns", f"{name}: expected columns {', '.join(expected)}.")
                continue
            for row_number, row in enumerate(reader, start=1):
                eid = f"{dataset_id}:{name}:record-{row_number:03d}"
                evidence[eid] = {"evidence_id": eid, "filename": name,
                                 "record_number": row_number, "csv_line_end": reader.line_num,
                                 "raw_fields": row, "file_sha256": digest(files[name]),
                                 "origin": "published transcription" if source_exact else "user-supplied (unverified modification)",
                                 "source_locator": row.get("source") if source_exact else None,
                                 "source_locator_as_supplied": row.get("source")}
                if None in row or any(v is None for v in row.values()):
                    issue("error", "row_width", f"{name} record {row_number}: wrong field count.", [ref(eid)])
                    continue
                rows[name].append((eid, row))
        except csv.Error as exc:
            issue("error", "csv_parse", f"{name}: {exc}")
    if any(x["severity"] == "error" for x in issues):
        return result()
    if not source_exact:
        issue("review", "modified_source", "Input differs from the bundled transcription. Scientific method and source references require confirmation; published attribution is withheld. Comparisons will be descriptive only.")
    def number(row, eid, field, lower=0, upper=None, optional=False, positive=False, integer=False):
        raw = row[field]
        refs = [ref(eid, field)]
        if not raw.strip():
            if optional:
                issue("info", "missing_measurement", f"{eid}: {field} not reported; retained as null.", refs)
                return None
            issue("error", "required_value", f"{eid}: {field} required.", refs)
            return None
        try:
            value = float(raw)
            if not math.isfinite(value) or value < lower or (upper is not None and value > upper) or (positive and value <= 0):
                raise ValueError()
            if integer:
                if not value.is_integer():
                    raise ValueError()
                value = int(value)
            return value
        except ValueError:
            issue("error", "invalid_number", f"{eid}: {field} has invalid value {raw!r}; scientific review/correction and re-upload required. Original value retained in raw evidence.", refs)
            return None
    def choice(row, eid, field, allowed):
        v = row[field].strip()
        if v not in allowed:
            issue("error", "invalid_category", f"{eid}: {field} must be one of {', '.join(allowed)}.", [ref(eid, field)])
            return None
        return v
    def identity(row, eid, field):
        v = row[field].strip()
        if not v:
            issue("error", "missing_id", f"{eid}: {field} is missing.", [ref(eid, field)])
        return v

    for eid, row in rows["formulations.csv"]:
        fid = identity(row, eid, "formulation_id")
        if fid in forms:
            issue("error", "duplicate_formulation_id", f"Duplicate formulation ID {fid}. No records deleted.", [ref(eid, "formulation_id"), *forms[fid]["evidence_refs"]])
            continue
        phase = choice(row, eid, "emulsion_type", ("O/W", "W/O"))
        ingredients = {i:metric(number(row,eid,i+"_wt_pct",upper=100),"wt%",[ref(eid,i+"_wt_pct")]) for i in INGREDIENTS}
        choice(row,eid,"water_qs",("qs",))
        values = [m["value"] for m in ingredients.values()]
        water = None
        if all(v is not None for v in values):
            water = round(100 - math.fsum(values), 8)
            if water < 0 or water > 100:
                issue("error", "composition_balance", f"{fid}: non-water ingredients exceed 100 wt%.", [ref(eid,*COMPOSITION_FIELDS)])
        ingredients["water"] = metric(water, "wt%", [ref(eid,*COMPOSITION_FIELDS,"water_qs")], "calculated_balance")
        condition = dict(CENTRIFUGATION) if source_exact else {"kind":"centrifugation", "conditions":"unverified"}
        outcome = choice(row,eid,"centrifugation_endpoint",("pass","fail"))
        day = number(row,eid,"endpoint_day",positive=True,integer=True)
        ordinary = choice(row,eid,"ordinary_storage_60d",("homogeneous","separated","not_reported"))
        forms[fid] = {
            "record_id": f"{dataset_id}:formulation:{fid}", "formulation_id":fid,
            "study_stage":"characterisation_100g" if source_exact else "characterisation",
            "emulsion_type":phase, "phase_evidence_refs":[ref(eid,"emulsion_type")],
            "composition_wt_pct": ingredients,
            "ordinary_storage":{"day":60,"outcome":ordinary,"evidence_refs":[ref(eid,"ordinary_storage_60d")]},
            "centrifugation":{"outcome":outcome,"reported_day":day,"method":condition,
                             "evidence_refs":[ref(eid,"centrifugation_endpoint","endpoint_day")]},
            "measurements":[], "evidence_refs":[ref(eid)]
        }
    if not forms:
        issue("error","empty_formulations","At least one formulation is required.")
    seen = {}
    for eid,row in rows["rheology.csv"]:
        fid = identity(row,eid,"formulation_id")
        day = number(row,eid,"day",positive=True,integer=True)
        if fid not in forms:
            issue("error","orphan_observation", f"{fid}: measurement references an unknown formulation.",[ref(eid,"formulation_id")])
            continue
        if day is None:
            continue
        key=(fid,day)
        if key in seen:
            issue("error","duplicate_observation",f"{fid} day {day}: duplicate identity; independent replicates need an explicit replicate ID (outside this demo schema). Neither row deleted.",[ref(eid),ref(seen[key])])
            continue
        seen[key]=eid
        method=dict(METHOD) if source_exact else {"kind":"rheology","conditions":"unverified"}
        forms[fid]["measurements"].append({"measurement_id":f"{dataset_id}:formulation:{fid}:day:{day}",
            "day":day,"method":method,
            "viscosity_pa_s":metric(number(row,eid,"viscosity_pa_s",optional=True,positive=True),"Pa·s",[ref(eid,"viscosity_pa_s","day")]),
            "g_prime_pa":metric(number(row,eid,"g_prime_pa",optional=True,positive=True),"Pa",[ref(eid,"g_prime_pa","day")]),
            "g_double_prime_pa":metric(number(row,eid,"g_double_prime_pa",optional=True,positive=True),"Pa",[ref(eid,"g_double_prime_pa","day")]),
            "evidence_refs":[ref(eid)]})
    for f in forms.values():
        f["measurements"].sort(key=lambda m:m["day"])
        missing_days=sorted(set(DAYS)-{m["day"] for m in f["measurements"]})
        if missing_days:
            issue("review","incomplete_time_series",f"{f['formulation_id']}: no observation at expected days {missing_days}. Do not interpolate.",f["evidence_refs"])
    seen_run={}
    for eid,row in rows["screening_runs.csv"]:
        rid=identity(row,eid,"run_id")
        if rid in seen_run:
            issue("error","duplicate_run_id",f"Duplicate screening run ID {rid}; no rows deleted.",[ref(eid),ref(seen_run[rid])])
            continue
        seen_run[rid]=eid
        factor_names=("fucopol_wt_pct","cetyl_alcohol_wt_pct","glycerin_wt_pct")
        factors={k:metric(number(row,eid,k,upper=100),"wt%",[ref(eid,k)]) for k in factor_names}
        screening.append({"run_id":rid,"record_id":f"{dataset_id}:screening:{rid}",
            "study_stage":"screening_5g" if source_exact else "screening",
            "factors":factors,"e24_pct":metric(number(row,eid,"e24_pct",upper=100),"%",[ref(eid,"e24_pct")]),
            "viscosity_pa_s":metric(number(row,eid,"viscosity_pa_s",optional=True,positive=True),"Pa·s",[ref(eid,"viscosity_pa_s")]),
            "viscosity_shear_rate_s_inv":0.1 if source_exact else None,
            "centrifugation":{"outcome":choice(row,eid,"centrifugation_result",("pass","fail","not_reported")),"evidence_refs":[ref(eid,"centrifugation_result")]},
            "evidence_refs":[ref(eid)]})
    temperature = TEMPERATURE_NOTE if source_exact else "The bundled study has an unresolved temperature ambiguity; edited files have no verified measurement or storage temperature. Confirm the protocol."
    issue("review","temperature_ambiguous",temperature,[r for f in forms.values() for m in f["measurements"] for r in m["evidence_refs"]])
    issue("review","replication_unknown","Independent batch IDs/raw replicate distributions are unavailable. Repeated screening compositions retained; timepoints are not independent batches.",[r for s in screening for r in s["evidence_refs"]])
    issue("info","separate_stages","Screening and characterisation are separate experimental stages; no pooling of measurements.")
    issue("info","calculated_water","Water calculated as balance to 100 wt%; not an independent measurement.")
    if any(x["severity"]=="error" for x in issues):
        return result()
    dataset={"dataset_id":dataset_id,"revision_sha256":revision,"source":SOURCE if source_exact else None,
             "profile":"fucopol_csv_v1","source_matches_bundled_transcription":source_exact,
             "formulations":list(forms.values()),"screening_runs":screening,
             "evidence":evidence,"validation_issues":issues}
    return result(dataset)

def _form(dataset,fid):
    for row in dataset["formulations"]:
        if row["formulation_id"]==fid:
            return row
    raise ValueError(f"Unknown characterisation formulation: {fid}")

def _delta(a,b,unit):
    val = None if a["value"] is None or b["value"] is None else round(b["value"]-a["value"],8)
    return metric(val,unit,a["evidence_refs"]+b["evidence_refs"],"calculated_difference")

def compare(dataset, reference_id, comparator_id):
    """Comparator minus reference. Descriptive only; every result links to raw rows."""
    if reference_id==comparator_id:
        raise ValueError("Choose two different formulations.")
    a,b=_form(dataset,reference_id),_form(dataset,comparator_id)
    same_phase=a["emulsion_type"]==b["emulsion_type"]
    source_exact=dataset["source_matches_bundled_transcription"]
    method_match=source_exact and a["centrifugation"]["method"]==b["centrifugation"]["method"]
    diffs={k:_delta(v,b["composition_wt_pct"][k],"percentage points") for k,v in a["composition_wt_pct"].items()}
    changed=[{"ingredient":k,**v} for k,v in diffs.items() if v["value"] is not None and v["value"]!=0]
    all_known=all(v["value"] is not None for v in diffs.values())
    distance=metric(round(sum(abs(v["value"]) for v in diffs.values()),8) if all_known else None,
                    "percentage points",a["evidence_refs"]+b["evidence_refs"],"sum_absolute_composition_differences_including_water")
    by_day={m["day"]:m for m in b["measurements"]}
    pairs=[]
    for ma in a["measurements"]:
        mb=by_day.get(ma["day"])
        if mb is None: continue
        same_method=source_exact and ma["method"]==mb["method"]
        values={}
        for k in ("viscosity_pa_s","g_prime_pa","g_double_prime_pa"):
            delta=_delta(ma[k],mb[k],ma[k]["unit"]) if same_method else metric(None,ma[k]["unit"],ma[k]["evidence_refs"]+mb[k]["evidence_refs"],"not_calculated_unverified_conditions")
            values[k]={"reference":ma[k],"comparator":mb[k],"difference":delta}
        pairs.append({"day":ma["day"],"reported_protocol_matches":same_method,"metrics":values})
    warnings=["Observational comparison only: no ingredient-specific causal or predictive claim.",
              "Centrifugation stress outcomes are not ordinary storage shelf life; endpoints may be at different days.",
              "Independent batch variation is not available; repeated timepoints are not independent replicates." if source_exact else "Independent batch variation is unverified."]
    if not same_phase: warnings.append("Different reported emulsion types; do not attribute outcome differences to a particular ingredient.")
    if not source_exact: warnings.append("Methods and source unverified for modified input; outcome and measurement comparisons require human confirmation.")
    if source_exact: warnings.append(TEMPERATURE_NOTE)
    if any(p["metrics"]["viscosity_pa_s"]["difference"]["value"] is None for p in pairs) or len(pairs)<len(DAYS):
        warnings.append("Incomplete or unverified measurements; no interpolation or zero imputation.")
    return {"comparison_id":f"{dataset['dataset_id']}:compare:{reference_id}:{comparator_id}",
            "reference_id":reference_id,"comparator_id":comparator_id,
            "comparability":{"same_reported_emulsion_type":same_phase,"same_reported_stress_protocol":method_match,
                             "evidence_refs":a["phase_evidence_refs"]+b["phase_evidence_refs"]+a["centrifugation"]["evidence_refs"]+b["centrifugation"]["evidence_refs"],
                             "causal_equivalence_established":False},
            "composition_differences":diffs,"changed_ingredients":changed,"composition_l1":distance,
            "longitudinal_comparisons":pairs,"reference_outcomes":{"ordinary":a["ordinary_storage"],"stress":a["centrifugation"]},
            "comparator_outcomes":{"ordinary":b["ordinary_storage"],"stress":b["centrifugation"]},"warnings":warnings}

def rank_passing_candidates(dataset,reference_id):
    _form(dataset,reference_id)
    if not dataset["source_matches_bundled_transcription"]:
        return {"status":"withheld","reason":"Unverified source and test conditions.","candidates":[]}
    candidates=[]
    for f in dataset["formulations"]:
        if f["formulation_id"]==reference_id: continue
        if f["centrifugation"]["outcome"]!="pass" or f["centrifugation"]["reported_day"]<60: continue
        c=compare(dataset,reference_id,f["formulation_id"])
        candidates.append({"formulation_id":f["formulation_id"],
                           "same_phase":c["comparability"]["same_reported_emulsion_type"],
                           "composition_l1":c["composition_l1"],
                           "stress_outcome":f["centrifugation"],
                           "relevance_explanation":"Same reported phase preferred; rank by L1 ingredient distance including balancing water.",
                           "evidence_refs":c["comparability"]["evidence_refs"]+c["composition_l1"]["evidence_refs"]})
    candidates.sort(key=lambda c:(not c["same_phase"],c["composition_l1"]["value"] if c["composition_l1"]["value"] is not None else math.inf,c["formulation_id"]))
    return {"status":"available","method":"exploratory, not validated chemical similarity; passing through reported day 60; not prediction",
            "candidates":candidates}

def _refs(obj):
    if isinstance(obj,dict):
        if "evidence_id" in obj and "fields" in obj:
            yield obj["evidence_id"]
        for v in obj.values(): yield from _refs(v)
    elif isinstance(obj,list):
        for v in obj: yield from _refs(v)

def report(dataset,reference_id,comparator_id):
    """A portable report payload for YA: data + warnings + source references."""
    c=compare(dataset,reference_id,comparator_id)
    ranking=rank_passing_candidates(dataset,reference_id)
    p={"schema_version":"1.0-report","dataset_id":dataset["dataset_id"],"revision_sha256":dataset["revision_sha256"],
       "source":dataset["source"],"comparison":c,"passing_history":ranking,
       "limitations":dataset["validation_issues"],"decision_prompt":{
           "text":"Review the historical comparison; consider a controlled follow-up with independent batches and agreed measurement conditions. No optimal formulation or causal claim is inferred.",
           "basis":"scientific review prompt; not a prediction","evidence_refs":c["comparability"]["evidence_refs"]+c["composition_l1"]["evidence_refs"]}}
    # Published case-specific proposed next experiment; never apply automatically to another pair.
    if dataset["source_matches_bundled_transcription"] and (reference_id,comparator_id)==("D","F"):
        p["decision_prompt"]={"text":"Repeat D and F as independent batches, then consider testing 3.25 wt% stearic acid (with balancing water) if feasible. Compare viscosity and centrifugation at agreed storage times; measure droplet-size evolution if available. This midpoint is a proposed condition, not a prediction.",
                              "basis":"case-specific human-authored hypothesis, not generated optimisation",
                              "evidence_refs":c["changed_ingredients"][0]["evidence_refs"]+c["comparability"]["evidence_refs"]}
    # Context from all characterised formulations is available to the report,
    # not only the selected pair or passing candidates.
    p["historical_context"] = [{
        "formulation_id": f["formulation_id"], "emulsion_type": f["emulsion_type"],
        "composition_wt_pct": f["composition_wt_pct"],
        "ordinary_storage": f["ordinary_storage"], "centrifugation": f["centrifugation"],
        "evidence_refs": f["evidence_refs"]
    } for f in dataset["formulations"]]
    p["evidence"]={eid:dataset["evidence"][eid] for eid in sorted(set(_refs(p)))}
    return p

if __name__=="__main__":
    import argparse
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input-dir",type=Path,default=ROOT/"data")
    parser.add_argument("--output-dir",type=Path,default=ROOT/"output")
    args=parser.parse_args()
    args.output_dir.mkdir(parents=True,exist_ok=True)
    try:
        files={k:(args.input_dir/k).read_text(encoding="utf-8-sig") for k in SCHEMAS}
    except (OSError,UnicodeError) as exc:
        parser.error(str(exc))
    result=ingest(files)
    def save(name,obj):
        (args.output_dir/name).write_text(json.dumps(obj,indent=2,ensure_ascii=False,allow_nan=False)+"\n",encoding="utf-8")
    # Don't leave stale accepted output in an output directory after a failed run.
    for name in ("dataset.json","report_D_F.json","comparison_D_A.json"):
        path=args.output_dir/name
        if path.exists(): path.unlink()
    save("ingestion_result.json",result)
    if result["status"]=="rejected":
        print("Rejected. See ingestion_result.json for issues.")
        raise SystemExit(1)
    dataset=result["dataset"]
    save("dataset.json",dataset)
    if {"D","F","A"}.issubset({f["formulation_id"] for f in dataset["formulations"]}):
        save("report_D_F.json",report(dataset,"D","F"))
        save("comparison_D_A.json",compare(dataset,"D","A"))
    print(f"{result['status']}: {len(dataset['formulations'])} formulations, {len(dataset['screening_runs'])} screening records, {sum(len(f['measurements']) for f in dataset['formulations'])} longitudinal rows; {len(result['issues'])} findings.")
