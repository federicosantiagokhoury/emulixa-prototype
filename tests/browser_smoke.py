"""Run with local API & Vite started. Optional: CHROMIUM_EXECUTABLE, SMOKE_SCREENSHOT_DIR."""
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "research" / "fucopol" / "data"
BASE = "http://127.0.0.1:8765"

def main():
    with sync_playwright() as p, TemporaryDirectory() as tmp:
        opts={"headless":True}
        if os.environ.get("CHROMIUM_EXECUTABLE"):
            opts["executable_path"]=os.environ["CHROMIUM_EXECUTABLE"]
        browser=p.chromium.launch(**opts)
        page=browser.new_page(viewport={"width":1440,"height":1000},accept_downloads=True)
        errors=[]
        page.on("pageerror",lambda err:errors.append(str(err)))
        page.goto("http://127.0.0.1:5173",wait_until="networkidle")
        def button(name): return page.get_by_role("button",name=name,exact=True)
        def heading(name): return page.get_by_role("heading",name=name,exact=True)
        def snap(name):
            if os.environ.get("SMOKE_SCREENSHOT_DIR"):
                d=Path(os.environ["SMOKE_SCREENSHOT_DIR"]); d.mkdir(parents=True,exist_ok=True)
                page.screenshot(path=str(d/(name+".png")),full_page=False)
        def upload(rheology=SOURCE/"rheology.csv"):
            page.locator("#fu-files").set_input_files([SOURCE/"formulations.csv",rheology,SOURCE/"screening_runs.csv"])
            button("Check files").click()
        def ready():
            button("Continue").click()
            expect(heading("Ready to explore")).to_be_visible()
            button("Open library").click()
        def select_pair(a,b):
            button("Library").click()
            if button("Clear selection").count(): button("Clear selection").click()
            page.get_by_role("checkbox",name="Select formulation "+a).check()
            page.get_by_role("checkbox",name="Select formulation "+b).check()
            button("Compare formulations").click()
            expect(heading(a+" and "+b+": what changed")).to_be_visible()
        expect(heading("Find and compare past formulations")).to_be_visible()
        snap("home")
        button("Open emulsions").click()
        expect(heading("Add the FucoPol files")).to_be_visible()
        snap("upload")
        upload()
        expect(heading("Checked, with 2 review notes")).to_be_visible(timeout=10000)
        expect(page.get_by_text("retained as null",exact=False)).to_have_count(4)
        snap("validation")
        ready()
        expect(heading("Emulsions: FucoPol creams")).to_be_visible()
        expect(button("Compare formulations")).to_be_disabled()
        snap("library")
        select_pair("D","A")
        expect(heading("Different reported emulsion phases")).to_be_visible()
        expect(page.get_by_role("row").filter(has_text="Day").first).to_be_visible()
        expect(page.get_by_text("-0.03",exact=True)).to_be_visible()
        page.get_by_label("Comparator",exact=True).select_option("F")
        expect(heading("D and F: what changed")).to_be_visible()
        snap("compare")
        stearic=page.get_by_role("row").filter(has_text="Stearic acid").first
        expect(stearic.get_by_text("-3.5",exact=True)).to_be_visible()
        stearic.get_by_role("button").first.click()
        expect(page.get_by_role("dialog")).to_be_visible()
        expect(page.get_by_role("dialog").get_by_text("formulations.csv · record 4",exact=False)).to_be_visible()
        expect(page.get_by_role("dialog").locator(".fu-highlight")).to_have_count(1)
        button("Close").click()
        expect(page.get_by_role("dialog")).to_have_count(0)
        button("Create report").click()
        expect(heading("D and F compared")).to_be_visible()
        expect(page.get_by_text("Repeat D and F as independent batches",exact=False)).to_be_visible()
        snap("report")
        with page.expect_download() as download:
            button("Download evidence JSON").click()
        path=Path(tmp)/"report.json";download.value.save_as(path)
        data=json.loads(path.read_text())
        assert data["comparison"]["composition_differences"]["stearic_acid"]["value"]==-3.5
        assert {r["raw_fields"]["formulation_id"] for r in data["evidence"].values() if r["filename"]=="formulations.csv"}==set("ABCDEF")
        assert data["source"]["doi"]=="10.3390/molecules27227759"
        with page.expect_download() as download:
            button("Download HTML report").click()
        html=Path(tmp)/"report.html";download.value.save_as(html)
        report_page=browser.new_page()
        report_page.goto(html.as_uri())
        expect(report_page.get_by_role("heading",name="Emulixa · Historical comparison")).to_be_visible()
        anchors=report_page.locator("a[href^='#evidence-']").evaluate_all("(links)=>links.map(l=>l.getAttribute('href').slice(1))")
        assert anchors and all(report_page.locator("#"+a).count()==1 for a in set(anchors))
        report_page.close()
        button("Where this came from").click()
        expect(heading("Where “D and F compared” came from")).to_be_visible()
        snap("trace")
        button("Back to the report").click()
        select_pair("B","C")
        button("Create report").click()
        expect(heading("B and C compared")).to_be_visible()
        expect(page.get_by_text("3.25 wt%",exact=False)).to_have_count(0)
        button("Where this came from").click()
        expect(heading("Where “B and C compared” came from")).to_be_visible()
        # Server state and UI must invalidate old results after rejection.
        button("Add records").click()
        bad=Path(tmp)/"rheology.csv"
        original=(SOURCE/"rheology.csv").read_text()
        bad.write_text(original.replace("8.72","-1",1))
        upload(bad)
        expect(heading("Not imported: 1 value or issue to fix")).to_be_visible()
        expect(button("Library")).to_be_disabled();expect(button("Reports")).to_be_disabled()
        expect(page.get_by_text("invalid value '-1'",exact=False)).to_be_visible()
        try:
            urlopen(Request(BASE+"/compare",data=json.dumps({"dataset_id":data["dataset_id"],"reference_id":"D","comparator_id":"F"}).encode(),headers={"Content-Type":"application/json"}))
            raise AssertionError("Old dataset unexpectedly accessible")
        except HTTPError as e:
            assert e.code==404
        snap("rejected")
        button("Choose different files").click()
        bad.write_text(original.replace("8.75","8.57",1))
        upload(bad);expect(heading("Checked, but not verified")).to_be_visible()
        expect(page.get_by_text("The bundled study has an unresolved temperature ambiguity",exact=False)).to_be_visible()
        ready();select_pair("D","F")
        expect(page.get_by_text("Withheld",exact=True).first).to_be_visible()
        expect(page.locator(".fu-chart")).to_have_count(0)
        snap("edited")
        button("Add records").click()
        bad.write_text(original.replace("8.72","8.7200",1))
        upload(bad);expect(heading("Checked, with 2 review notes")).to_be_visible()
        ready();select_pair("D","A")
        expect(page.get_by_text("-0.03",exact=True)).to_be_visible()
        button("Add records").click()
        button("Use study sample files").click()
        expect(page.get_by_text("Bundled FucoPol sample files",exact=False)).to_be_visible()
        button("Check files").click()
        expect(heading("Checked, with 2 review notes")).to_be_visible()
        ready()
        page.set_viewport_size({"width":390,"height":844})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        snap("mobile")
        page.set_viewport_size({"width":1440,"height":1000})
        page.get_by_role("navigation",name="Emulixa navigation").get_by_role("button",name="Home",exact=True).click()
        button("Open shampoo bases").click()
        expect(heading("Welcome to Emulixa")).to_be_visible()
        button("All Formulations").click()
        page.get_by_placeholder("Search by formulation ID...").fill("424")
        expect(heading("Formulation #424")).to_be_visible()
        page.get_by_placeholder("Search by formulation ID...").fill("")
        page.locator(".formulation-selection").nth(1).get_by_role("button",name="Compare").click()
        expect(heading("Ingredient Difference Analysis")).to_be_visible()
        button("Emulsion case study").click()
        expect(heading("Find and compare past formulations")).to_be_visible()
        assert not errors, errors
        print(f"PASS: actual import, explicit selection, D/A and D/F, evidence field, HTML/JSON ({len(anchors)} references), B/C report/trace, rejected stale state, edited/reformatted inputs, sample import, responsive layout, legacy shampoo.")
        browser.close()

if __name__=="__main__": main()
