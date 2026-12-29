# FucoPol case-study data layer

Start from this directory. Python 3.9+; no new runtime dependencies.

- `python3 pipeline.py`: import the bundled three files and create inspectable
  outputs under output/. The generated files are not used as live frontend data.
- `python3 -m unittest discover -s tests -v`: deterministic regression tests.
- `python3 server.py`: start the local HTTP integration service at port 8765.
- `CONTRACT.md`: data structure and endpoint details, including limitations.
- `SOURCE.md`: source attribution and scope. Its "integration proposal" section
  describes the older standalone demo, not the current connected preview.

The frontend uploads actual CSV contents (or the source sample CSV contents),
validates through the server, compares from the accepted dataset and generates a
downloadable report. Evidence record IDs refer to the normalised CSV text
(BOM and line-ending normalisation) and record fields; hashes are not raw-byte
hashes. Review flags remain visible; no persisted human sign-off or arbitrary
dataset schema acceptance is implemented.
