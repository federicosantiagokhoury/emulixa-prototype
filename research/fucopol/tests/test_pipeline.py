import csv
import io
import json
import unittest
from pipeline import ingest, compare, rank_passing_candidates, report, bundled_files

def change_file(files,name,transform):
    files=files.copy()
    reader=csv.DictReader(io.StringIO(files[name]))
    rows=list(reader)
    transform(rows)
    data=io.StringIO()
    writer=csv.DictWriter(data,fieldnames=reader.fieldnames,lineterminator="\n")
    writer.writeheader()
    writer.writerows(rows)
    files[name]=data.getvalue()
    return files

class PipelineTests(unittest.TestCase):
    def setUp(self):
        self.files=bundled_files()
        self.r=ingest(self.files)
        self.d=self.r["dataset"]
    def test_counts_and_reviews(self):
        self.assertEqual(self.r["status"],"accepted_with_review")
        self.assertEqual(len(self.d["formulations"]),6)
        self.assertEqual(len(self.d["screening_runs"]),11)
        self.assertEqual(sum(len(f["measurements"]) for f in self.d["formulations"]),30)
        self.assertEqual(len(self.d["evidence"]),47)
        self.assertIn("temperature_ambiguous",{i["code"] for i in self.r["issues"]})
    def test_stable_identity(self):
        self.assertEqual(self.d["dataset_id"],ingest(self.files)["dataset"]["dataset_id"])
        win={k:v.replace("\n","\r\n") for k,v in self.files.items()}
        self.assertEqual(self.d["dataset_id"],ingest(win)["dataset"]["dataset_id"])
    def test_mass_balance(self):
        for f in self.d["formulations"]:
            self.assertAlmostEqual(sum(m["value"] for m in f["composition_wt_pct"].values()),100)
            self.assertEqual(f["composition_wt_pct"]["water"]["basis"],"calculated_balance")
    def test_screening_nulls_and_replicates(self):
        rows=self.d["screening_runs"]
        self.assertEqual(sum(x["viscosity_pa_s"]["value"] is None for x in rows),4)
        centers=[x for x in rows if x["run_id"] in ("2","5","10")]
        self.assertEqual([x["viscosity_pa_s"]["value"] for x in centers],[20,52,21])
        self.assertTrue(all(x["viscosity_shear_rate_s_inv"]==0.1 for x in rows))
    def test_d_a(self):
        c=compare(self.d,"D","A")
        self.assertFalse(c["comparability"]["same_reported_emulsion_type"])
        self.assertFalse(c["comparability"]["causal_equivalence_established"])
        self.assertAlmostEqual(c["longitudinal_comparisons"][0]["metrics"]["viscosity_pa_s"]["difference"]["value"],-.03)
    def test_d_f(self):
        c=compare(self.d,"D","F")
        self.assertTrue(c["comparability"]["same_reported_emulsion_type"])
        self.assertEqual(c["composition_differences"]["stearic_acid"]["value"],-3.5)
        self.assertEqual(c["composition_differences"]["water"]["value"],3.5)
        self.assertEqual(c["composition_l1"]["value"],7)
        self.assertEqual(c["reference_outcomes"]["stress"]["outcome"],"fail")
        self.assertEqual(c["reference_outcomes"]["stress"]["reported_day"],30)
        self.assertEqual(c["comparator_outcomes"]["stress"]["reported_day"],60)
        self.assertEqual(c["reference_outcomes"]["ordinary"]["outcome"],"homogeneous")
    def test_all_pairs(self):
        for a in "ABCDEF":
            for b in "ABCDEF":
                if a==b: continue
                c=compare(self.d,a,b)
                self.assertEqual(len(c["longitudinal_comparisons"]),5)
                self.assertGreaterEqual(c["composition_l1"]["value"],0)
                self.assertEqual(c["composition_l1"]["value"],compare(self.d,b,a)["composition_l1"]["value"])
    def test_rank(self):
        self.assertEqual([c["formulation_id"] for c in rank_passing_candidates(self.d,"D")["candidates"]],["F","E","A"])
    def test_evidence_integrity(self):
        p=report(self.d,"D","F")
        def walk(v):
            if isinstance(v,dict):
                if "evidence_id" in v and "fields" in v:
                    self.assertIn(v["evidence_id"],p["evidence"])
                    for field in v["fields"]: self.assertIn(field,p["evidence"][v["evidence_id"]]["raw_fields"])
                for k,w in v.items():
                    if k!="evidence": walk(w)
            if isinstance(v,list):
                for w in v: walk(w)
        walk(p)
        json.dumps(p,allow_nan=False)
        self.assertIn("3.25",p["decision_prompt"]["text"])
        self.assertNotIn("3.25",report(self.d,"A","B")["decision_prompt"]["text"])
    def test_negative_measurement(self):
        f=change_file(self.files,"rheology.csv",lambda r:r[0].update(viscosity_pa_s="-1"))
        r=ingest(f)
        self.assertEqual(r["status"],"rejected")
        self.assertIsNone(r["dataset"])
        self.assertIn("invalid_number",{x["code"] for x in r["issues"]})
        self.assertTrue(any(e["raw_fields"].get("viscosity_pa_s")=="-1" for e in r["raw_evidence"].values()))
    def test_missing_measurement(self):
        f=change_file(self.files,"rheology.csv",lambda r:r[0].update(viscosity_pa_s=""))
        r=ingest(f)
        self.assertEqual(r["status"],"accepted_with_review")
        self.assertIsNone(r["dataset"]["formulations"][0]["measurements"][0]["viscosity_pa_s"]["value"])
        self.assertIsNone(r["dataset"]["source"])
        self.assertEqual(rank_passing_candidates(r["dataset"],"D")["status"],"withheld")
        self.assertIsNone(compare(r["dataset"],"D","F")["longitudinal_comparisons"][0]["metrics"]["viscosity_pa_s"]["difference"]["value"])
    def test_orphan(self):
        f=change_file(self.files,"rheology.csv",lambda r:r[0].update(formulation_id="UNKNOWN"))
        self.assertEqual(ingest(f)["status"],"rejected")
    def test_duplicate_observation(self):
        f=change_file(self.files,"rheology.csv",lambda r:r.append(r[0].copy()))
        self.assertIn("duplicate_observation",{i["code"] for i in ingest(f)["issues"]})
    def test_invalid_composition(self):
        f=change_file(self.files,"formulations.csv",lambda r:r[0].update(olive_oil_wt_pct="100"))
        self.assertIn("composition_balance",{i["code"] for i in ingest(f)["issues"]})
    def test_duplicate_formulation(self):
        f=change_file(self.files,"formulations.csv",lambda r:r.append(r[0].copy()))
        self.assertIn("duplicate_formulation_id",{i["code"] for i in ingest(f)["issues"]})
    def test_missing_column(self):
        f=self.files.copy(); f["formulations.csv"]=f["formulations.csv"].replace("emulsion_type,","",1)
        self.assertIn("columns",{i["code"] for i in ingest(f)["issues"]})
    def test_equal_numeric_formatting(self):
        f=change_file(self.files,"rheology.csv",lambda r:r[0].update(viscosity_pa_s="8.7200"))
        r=ingest(f)
        self.assertTrue(r["dataset"]["source_matches_bundled_transcription"])
        self.assertNotEqual(r["dataset"]["revision_sha256"],self.d["revision_sha256"])
        self.assertAlmostEqual(compare(r["dataset"],"D","A")["longitudinal_comparisons"][0]["metrics"]["viscosity_pa_s"]["difference"]["value"],-.03)
        self.assertTrue(any(e["raw_fields"].get("viscosity_pa_s")=="8.7200" for e in r["raw_evidence"].values()))

    def test_real_edit_retains_review(self):
        f=change_file(self.files,"rheology.csv",lambda r:r[0].update(viscosity_pa_s="8.71"))
        r=ingest(f)
        self.assertFalse(r["dataset"]["source_matches_bundled_transcription"])
        self.assertIsNone(r["dataset"]["source"])
        self.assertTrue({"modified_source","temperature_ambiguous","replication_unknown"}.issubset({i["code"] for i in r["issues"]}))
        self.assertIsNone(compare(r["dataset"],"D","A")["longitudinal_comparisons"][0]["metrics"]["viscosity_pa_s"]["difference"]["value"])
        self.assertNotIn("3.25",report(r["dataset"],"D","F")["decision_prompt"]["text"])

    def test_report_context_all_formulations(self):
        for a,b in [("D","F"),("B","C")]:
            p=report(self.d,a,b)
            self.assertEqual({f["formulation_id"] for f in p["historical_context"]},set("ABCDEF"))
            self.assertEqual({e["raw_fields"]["formulation_id"] for e in p["evidence"].values() if e["filename"]=="formulations.csv"},set("ABCDEF"))

    def test_bad_selection(self):
        for a,b in [("D","D"),("X","F")]:
            with self.assertRaises(ValueError): compare(self.d,a,b)

if __name__=="__main__":
    unittest.main()
