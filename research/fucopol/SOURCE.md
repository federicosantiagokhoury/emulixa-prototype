# Emulixa — retrospective emulsion evidence demonstrator
27 December 2026 | Standalone research prototype, not merged into Emulixa.

## Quick start
Open `demo.html` in a desktop browser. No server, internet connection or Python is needed for the demo. Select formulation D and compare with A, then F.

To rebuild or inspect the dataset:
```bash
python3 build_case.py
```
Python 3.9+; standard library only. The CSV inputs are in data/. The generated case_study.json contains separate screening and characterisation groups; analysis_summary.json records calculated comparisons. The HTML contains a snapshot of that JSON, not a live link; rebuild the HTML separately with `python3 build_demo.py` after changing data.

## Source and rights
Adapted numerical observations: Sílvia Baptista and Filomena Freitas, *Formulation of the Polysaccharide FucoPol into Novel Emulsified Creams with Improved Physicochemical Properties*, Molecules 2022, 27(22), 7759. DOI: https://doi.org/10.3390/molecules27227759. Published under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Source: Tables 1, 2, 6, sections 2.2.1, 3.2–3.4. We reorganised tabulated data, calculated water as balance to 100 wt%, and calculated descriptive comparisons. No raw replicate measurements were obtained; paper says underlying data are available on request. Dashes in ingredient table indicate absence; dashes in measurement table are missing, not zero. All source facts remain attributable to authors. No clinical, regulatory, shelf-life or product safety claims.

## Structure and mapping
- Screening: 11 five-gram experiments; IDs screen-1 ... screen-11; 3 factor columns, E24, viscosity at 0.1 s^-1 and centrifugation status. Retain centre rows 2/5/10, and 4 E24=0 runs with unreported viscosity and test status. Experiment independence and batch provenance are not verified.
- Characterisation: 6 separate 100 g preparations; ingredient wt%, reported phase type, ordinary-storage observation and reported centrifugation endpoint. 30 rheology rows linked by formulation ID and storage day (1,3,7,30,60); viscosity at 2.30 s^-1 and G'/G'' at 0.1 Hz. Table 2 says room temperature ~20 C, method states rheometer 25 C; preserve ambiguity.
- Do not join the 5 g screening and 100 g preparations as if they are comparable replicates. Do not assume storage measurements are independent formulations. No generic bool Stability_Test is generated: the observed metric, test method, time and status must travel together.
- Composition distance: sum of absolute ingredient wt-percentage-point differences, including balancing water, after restricting preferred comparisons to the same reported emulsion type. This is an exploratory ranking heuristic, not validated chemical similarity.

## Integration proposal (not applied)
Existing Emulixa uses data/LiquidFormulationsDataset_2023.json and frontend/src/data/formulations.json for shampoo data; the standalone baseline classifier expects 18 shampoo ingredients and Stability_Test. Keep those unchanged.
1. Put this folder under research/fucopol_case_study/ on a new feature branch; run build_case.py.
2. Introduce a dataset descriptor and a scoped adapter for formulation composition and condition-aware observations. Use canonical formulation IDs and longitudinal measurement IDs, and retain the source citation in the UI.
3. Reuse existing browse/filter, formulation details and ingredient-difference components after verifying the current source. Do not silently map centrifugation status to the previous shampoo stability label. Do not coerce missing viscosity to zero.
4. Add two critical capabilities: method/time-aware outcome display and comparable-history/longitudinal comparison. A simple explicit rule can flag cross-phase or cross-method comparisons; include an evidence-gap note. No new ML training is justified.
5. Verify npm build and existing shampoo workflow; then demo the adapted dataset in the actual product. Commit only after reviewing the current repo and confirming the new files.

## Interpretation
This is a worked retrospective evidence exercise, not proof of predictive accuracy or improved laboratory productivity. The demo uses published outcomes; the next experiment is a hypothesis, not a validated recommendation. Ask laboratory scientists if these comparisons provide useful evidence beyond their existing methods.
