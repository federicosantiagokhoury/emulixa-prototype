# Emulixa - Scientific Formulation Intelligence

An early stage scientific software prototype exploring how historical formulation experiments can support data driven research and development.

Built with **Python, React and JavaScript**. Emulixa aims to help formulation scientists retrieve experimental records, analyse formulation properties and eventually use machine learning to inform future experiments.

## Current functionality

- Process and structure experimental formulation datasets using Python.
- Load formulation records into a React application.
- Filter formulations by whether stability testing was performed.
- Select individual formulations and inspect measured properties including turbidity and viscosity.

## Technology stack

- **Python:** Scientific data processing and dataset preparation.
- **React:** Interactive formulation browser.
- **JavaScript:** Frontend logic, filtering and state management.
- **Vite:** Frontend development environment.
- **JSON:** Structured experimental records.

## Development roadmap

- [x] Dataset ingestion and preprocessing
- [x] Basic formulation retrieval and filtering
- [x] Individual formulation inspection
- [ ] Formulation comparison interface
- [ ] Machine learning inference integration
- [ ] Experiment recommendation workflows
- [ ] Improved frontend architecture and visualisation

## Research background

Emulixa builds on my research interests in machine learning, computational chemistry and formulation science.
My first-author peer-reviewed research explored machine learning for predicting emulsion properties. The published research reported an R^2 of 0.93 and a mean absolute percentage error of 12.1% for its evaluated prediction task.
These results describe the published research, **not the performance of the current Emulixa prototype**.

## Dataset

The prototype uses the publicly available *Liquid Formulations Dataset* associated with the research publication *Accelerating Formulation Design via Machine Learning: Generating a High-throughput Shampoo Formulations Dataset*.
Source: https://springernature.figshare.com/articles/software/Liquid_Formulations_Dataset/25451878
The source dataset is distributed under CC0. The dataset is third-party research data and is distinct from my published emulsion machine learning research.

## Running locally

```bash
cd frontend
npm install
npm run dev
```
Open the local URL displayed by Vite.

## Project status

**Active development - October 2026**

This repository currently demonstrates data processing and frontend exploration. Predictive modelling and advanced descision support capabilities are planned and should not be interpreted as implemented product functionality.

## Machine Learning: Baseline Stability Prediction

The repository includes an experimental machine learning module
for predicting formulation stability from ingredient concentrations.

This module is currently a standalone Python proof of concept
and is not yet integrated into the React frontend.

### Environment setup

The original experiment was developed using Python 3.9.6.

From the repository root:

```bash
python3 -m venv .venv-ml
source .venv-ml/bin/activate
python -m pip install -r ml/requirements.txt
```

### Running the ML workflow

```bash
python ml/dataset.py
python ml/audit.py
python ml/explore.py
python ml/train_baseline.py
```

### Dataset

The ML module uses the existing formulation dataset located at:

`data/LiquidFormulationsDataset_2023.json`

The dataset contains 812 formulation records. The model uses
18 ingredient concentration features to predict the binary
experimental stability outcome.

### Baseline methodology

- Stratified 80/20 training and testing split
- Random seed: 42
- Majority-class classifier as the reference baseline
- Logistic regression with standardised input features
- Numerical sanity checks
- Evaluation on 163 held-out formulations

### Experimental results

| Metric | Majority-class baseline | Logistic regression |
| --- | --- | --- |
| Accuracy | 63.8% | 73.0% |
| Balanced accuracy | 50.0% | 70.8% |
| Stable precision | 0.0% | 62.7% |
| Stable recall | 0.0% | 62.7% |
| Stable F1 | 0.0% | 62.7% |

### Limitations

- Results are specific to the current formulation dataset.
- Independent external validation has not yet been performed.
- Model generalisation to other formulation systems is unverified.
- Model probabilities have not been independently calibrated.
- The current implementation is not a production prediction service.
- Predictions are intended to support scientific investigation,
  not replace experimental validation or scientific judgement.


## FucoPol integrated demonstration (1 January 2027)

A separate, scope-limited emulsion evidence workspace coexists with the original
shampoo prototype. The interface follows YA's supplied customer journey and connects to the
functional Python service; it is not a production laboratory service.

Run in two terminals from the repository root:

```bash
# Terminal 1: local Python service (standard library, Python 3.9+)
cd research/fucopol
python3 server.py
```

```bash
# Terminal 2: React development server
cd frontend
npm ci
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open the displayed frontend URL. From Home choose **Open emulsions**. Use the
bundled study files or upload the three CSVs in research/fucopol/data/. Select
**Check files**, review the findings, then **Continue** and **Open library**.
Choose formulations D and A or D and F, compare, create the report, and open
**Where this came from** or download HTML/JSON. The HTML includes linked original
rows with referenced field names. The original shampoo prototype is available
from Home.
Equivalent numeric formatting is accepted; changed values are treated as unverified; scientific comparisons requiring
confirmed protocols are withheld; no arbitrary dataset mapping or ML is enabled.

Read research/fucopol/YA_INTEGRATION.md for the handoff and acceptance checks,
research/fucopol/CONTRACT.md for the API contract and research/fucopol/SOURCE.md
for the published data attribution and limitations. The backend accepts this
specific three-file schema. The ML module and shampoo data remain untouched.
The service listens only on localhost and retains the current import in memory;
a rejected import clears the previous dataset. On Windows use `py -3 server.py` if applicable.

```bash
# From the repo root
cd research/fucopol
python3 -m unittest discover -s tests -v
cd ../../frontend
npm run lint
npm run build
```

The optional `tests/browser_smoke.py` tests both workspaces using Playwright
for Python against the two running local services. It is not a runtime dependency.
