"""Minimal local integration adapter. Development only; not a deployed lab service."""
import json
import os
from http.server import BaseHTTPRequestHandler, HTTPServer
from pipeline import ingest, compare, report, bundled_files

DATASETS = {}
MAX_BYTES = 2_000_000
ALLOWED_ORIGINS = {"http://localhost:5173","http://127.0.0.1:5173","http://localhost:3000","http://127.0.0.1:3000"}
ALLOWED_ORIGINS.update(x for x in os.getenv("EMULIXA_DEV_ORIGINS","").split(",") if x.startswith(("http://localhost:", "http://127.0.0.1:")))

class Handler(BaseHTTPRequestHandler):
    def _send(self, status, payload=None):
        self.send_response(status)
        origin=self.headers.get("Origin")
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin",origin)
            self.send_header("Vary","Origin")
            self.send_header("Access-Control-Allow-Methods","GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers","Content-Type")
        self.send_header("Cache-Control","no-store")
        if payload is not None:
            body=json.dumps(payload,ensure_ascii=False,allow_nan=False).encode("utf-8")
            self.send_header("Content-Type","application/json; charset=utf-8")
            self.send_header("Content-Length",str(len(body)))
        self.end_headers()
        if payload is not None: self.wfile.write(body)

    def do_OPTIONS(self):
        if self.headers.get("Origin") not in ALLOWED_ORIGINS:
            self._send(403,{"error":"Origin not allowed"}); return
        self._send(204)

    def do_GET(self):
        if self.path == "/health":
            self._send(200,{"status":"ok","profile":"fucopol_csv_v1"})
        elif self.path == "/sample-files":
            self._send(200,{"files":bundled_files()})
        else:
            self._send(404,{"error":"Unknown route"})

    def do_POST(self):
        origin=self.headers.get("Origin")
        if origin and origin not in ALLOWED_ORIGINS:
            self._send(403,{"error":"Origin not allowed"}); return
        if self.headers.get_content_type()!="application/json":
            self._send(415,{"error":"Content-Type must be application/json"}); return
        if self.path == "/ingest":
            DATASETS.clear()  # A new import attempt invalidates the previous dataset.
        try:
            n=int(self.headers.get("Content-Length","0"))
            if n<=0 or n>MAX_BYTES: raise ValueError("Invalid or oversized request")
            body=json.loads(self.rfile.read(n).decode("utf-8"))
            if not isinstance(body,dict): raise ValueError("JSON object required")
            if self.path == "/ingest":
                result=ingest(body.get("files"))
                if result["dataset"] is None:
                    self._send(422,result); return
                dataset=result["dataset"]
                # Local demo retains only the current successfully imported dataset.
                DATASETS[dataset["dataset_id"]]=dataset
                self._send(200,result)
            elif self.path in ("/compare","/report"):
                dataset_id=body.get("dataset_id")
                if not isinstance(dataset_id,str) or dataset_id not in DATASETS:
                    self._send(404,{"error":"Ingest this dataset first; server stores the current successful import only; rejected uploads clear it."}); return
                dataset=DATASETS[dataset_id]
                a,b=body.get("reference_id"),body.get("comparator_id")
                if not isinstance(a,str) or not isinstance(b,str): raise ValueError("Two formulation IDs required")
                out=(compare if self.path=="/compare" else report)(dataset,a,b)
                self._send(200,out)
            else:
                self._send(404,{"error":"Unknown route"})
        except (ValueError,UnicodeError) as exc:
            self._send(400,{"error":str(exc)})

if __name__=="__main__":
    port=int(os.getenv("EMULIXA_PORT","8765"))
    print(f"Local demo adapter: http://127.0.0.1:{port}",flush=True)
    HTTPServer(("127.0.0.1",port),Handler).serve_forever()
