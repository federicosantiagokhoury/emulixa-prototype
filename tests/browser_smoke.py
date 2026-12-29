"""Optional local browser smoke test. Run the Python API and Vite app first.

Install Playwright for Python and a browser independently if desired.
Use CHROMIUM_EXECUTABLE to override the normal Playwright browser.
"""
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "research" / "fucopol" / "data"

def main():
    with sync_playwright() as p, TemporaryDirectory() as tmp:
        opts={"headless":True}
        if os.environ.get("CHROMIUM_EXECUTABLE"):
            opts["executable_path"]=os.environ["CHROMIUM_EXECUTABLE"]
        browser=p.chromium.launch(**opts)
        page=browser.new_page(viewport={"width":1440,"height":1000}, accept_downloads=True)
        errors=[]
        page.on("pageerror",lambda err:errors.append(str(err)))
        page.goto("http://127.0.0.1:5173",wait_until="networkidle")
        expect(page.get_by_role("heading",name="Welcome to Emulixa")).to_be_visible()
        page.get_by_role("button",name="All Formulations").click()
        page.get_by_placeholder("Search by formulation ID...").fill("424")
        expect(page.get_by_role("heading",name="Formulation #424",exact=True)).to_be_visible()
        page.get_by_placeholder("Search by formulation ID...").fill("")
        choices=page.locator(".formulation-selection")
        choices.nth(1).get_by_role("button",name="Compare").click()
        expect(page.get_by_role("heading",name="Ingredient Difference Analysis")).to_be_visible()
        page.get_by_role("button",name="Emulsion case study").click()
        expect(page.get_by_role("heading",name="Emulsion evidence")).to_be_visible()
        # Real upload of a copy containing an invalid rheology observation.
        bad=Path(tmp)/"rheology.csv"
        bad.write_text((SOURCE/"rheology.csv").read_text().replace("8.72","-1",1))
        page.locator("#fu-files").set_input_files([SOURCE/"formulations.csv",bad,SOURCE/"screening_runs.csv"])
        page.get_by_role("button",name="Validate files").click()
        expect(page.get_by_role("heading",name="Import rejected")).to_be_visible(timeout=10000)
        expect(page.get_by_role("heading",name="Historical formulations")).to_have_count(0)
        # Original source files accepted on actual upload.
        page.locator("#fu-files").set_input_files([SOURCE/"formulations.csv",SOURCE/"rheology.csv",SOURCE/"screening_runs.csv"])
        page.get_by_role("button",name="Validate files").click()
        expect(page.get_by_role("heading",name="Validated with review notes")).to_be_visible(timeout=10000)
        expect(page.get_by_role("heading",name="Historical formulations")).to_be_visible()
        expect(page.get_by_text("Timepoint observations",exact=False)).to_be_visible()
        page.get_by_label("Comparator",exact=True).select_option("A")
        page.get_by_role("button",name="Compare formulations").click()
        expect(page.get_by_role("heading",name="Formulation D vs A",exact=True)).to_be_visible()
        expect(page.get_by_text("Different reported emulsion phases",exact=True)).to_be_visible()
        page.get_by_label("Comparator",exact=True).select_option("F")
        expect(page.get_by_role("heading",name="Formulation D vs A",exact=True)).to_have_count(0)
        page.get_by_role("button",name="Compare formulations").click()
        expect(page.get_by_role("heading",name="Formulation D vs F",exact=True)).to_be_visible(timeout=10000)
        stearic=page.get_by_role("row").filter(has_text="stearic acid").first
        expect(stearic.get_by_text("-3.5",exact=True)).to_be_visible()
        stearic.locator("summary").click()
        expect(stearic.get_by_text("formulations.csv · record 4")).to_be_visible()
        expect(stearic.get_by_text("formulations.csv · record 6")).to_be_visible()
        page.get_by_role("button",name="Generate traceable report").click()
        expect(page.get_by_role("heading",name="Traceable report")).to_be_visible()
        expect(page.get_by_text("Repeat D and F as independent batches",exact=False)).to_be_visible()
        with page.expect_download() as download:
            page.get_by_role("button",name="Download evidence JSON").click()
        path=Path(tmp)/"report.json"
        download.value.save_as(path)
        data=json.loads(path.read_text())
        assert data["comparison"]["composition_differences"]["stearic_acid"]["value"]==-3.5
        assert data["source"]["doi"]=="10.3390/molecules27227759"
        with page.expect_download() as download:
            page.get_by_role("button",name="Download HTML report").click()
        html=Path(tmp)/"report.html"
        download.value.save_as(html)
        report_page=browser.new_page()
        report_page.goto(html.as_uri())
        expect(report_page.get_by_role("heading",name="Emulixa · Historical comparison")).to_be_visible()
        anchors=report_page.locator("a[href^='#evidence-']").evaluate_all("(links)=>links.map(l=>l.getAttribute('href').slice(1))")
        assert anchors and all(report_page.locator("#"+a).count()==1 for a in set(anchors))
        if os.environ.get("SMOKE_SCREENSHOT_DIR"):
            d=Path(os.environ["SMOKE_SCREENSHOT_DIR"]); d.mkdir(parents=True,exist_ok=True)
            page.get_by_role("heading",name="Formulation D vs F",exact=True).scroll_into_view_if_needed()
            page.screenshot(path=str(d/"comparison.png"))
            page.get_by_role("heading",name="Traceable report").scroll_into_view_if_needed()
            page.screenshot(path=str(d/"report.png"))
        # Sample loading and invalidation tests.
        page.get_by_role("button",name="Use study sample files").click()
        expect(page.get_by_text("Bundled FucoPol sample files")).to_be_visible()
        expect(page.get_by_role("heading",name="Traceable report")).to_have_count(0)
        page.get_by_role("button",name="Validate files").click()
        expect(page.get_by_role("heading",name="Historical formulations")).to_be_visible()
        page.get_by_role("button",name="Shampoo prototype").click()
        expect(page.get_by_role("heading",name="Welcome to Emulixa")).to_be_visible()
        assert not errors, errors
        print("PASS: shampoo search/comparison regression; real upload rejection and recovery; D/A warning; D/F comparison; raw evidence; report generation, HTML/JSON downloads and links; sample import; workspace return.")
        browser.close()

if __name__=="__main__":
    main()
