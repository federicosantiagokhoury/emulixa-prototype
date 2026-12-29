import { useState } from 'react'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Legend, Tooltip, ResponsiveContainer } from 'recharts'
import { expectedFiles, loadSample, ingest, compare, report } from './api'
import { valueText, signed, human, outcome, metricLabel } from './presentation'
import { downloadReport } from './reportExport'
import './FucoPol.css'

function Evidence({ refs = [], catalog = {} }) {
  if (!refs.length) return null
  const grouped = new Map()
  for (const r of refs) {
    const fields = grouped.get(r.evidence_id) || new Set()
    for (const f of r.fields || []) fields.add(f)
    grouped.set(r.evidence_id, fields)
  }
  return <details className="fu-evidence">
    <summary>Evidence ({grouped.size} {grouped.size === 1 ? 'record' : 'records'})</summary>
    {Array.from(grouped.entries()).map(([id, fields]) => {
      const e = catalog[id]
      if (!e) return <p key={id}>Evidence unavailable: {id}</p>
      const selected = fields.size ? Array.from(fields) : Object.keys(e.raw_fields)
      return <div className="fu-source-row" key={id}>
        <strong>{e.filename} · record {e.record_number}</strong>
        <span>{e.source_locator || 'User-supplied source not verified'}</span>
        <dl>{selected.map(f => <div key={f}><dt>{human(f)}</dt><dd>{e.raw_fields[f] === '' ? 'Blank in source' : String(e.raw_fields[f] ?? 'Not reported')}</dd></div>)}</dl>
        <small>{e.origin}</small>
      </div>
    })}
  </details>
}

function Validation({ result }) {
  const all = result.issues || []
  return <section className="fu-panel" aria-label="Validation results">
    <h2>{result.status === 'rejected' ? 'Import rejected' : result.status === 'accepted_with_review' ? 'Validated with review notes' : 'Validated'}</h2>
    {['error', 'review', 'info'].map(severity => {
      const items = all.filter(i => i.severity === severity)
      if (!items.length) return null
      return <div key={severity} className={'fu-findings ' + severity}>
        <h3>{severity === 'error' ? 'Correction required' : severity === 'review' ? 'Scientific review notes' : 'Data handling'} ({items.length})</h3>
        {items.map(i => <div key={i.issue_id}><p>{i.message}</p><Evidence refs={i.evidence_refs} catalog={result.raw_evidence} /></div>)}
      </div>
    })}
    {result.status === 'rejected' && <p>Correct the input and re-upload all three files. No usable dataset has been created from this import.</p>}
    {result.status === 'accepted_with_review' && <p>Review notes remain attached to the records and report. They have not been resolved or approved.</p>}
  </section>
}

function Outcomes({ title, data, catalog }) {
  const ordinary = data.ordinary
  const stress = data.stress
  return <article className="fu-outcome">
    <h3>{title}</h3>
    <p><span>Ordinary storage, day {ordinary.day}</span> <strong>{outcome(ordinary.outcome)}</strong></p>
    <Evidence refs={ordinary.evidence_refs} catalog={catalog} />
    <p><span>Centrifugation, reported day {stress.reported_day}</span> <strong>{outcome(stress.outcome)}</strong></p>
    <p className="fu-method">{stress.method.rpm ? `${stress.method.rpm} rpm · ${stress.method.duration_min} min · ${stress.method.sample_g} g` : 'Test conditions unverified'}</p>
    <Evidence refs={stress.evidence_refs} catalog={catalog} />
  </article>
}

function Comparison({ data, catalog }) {
  const a = data.reference_id
  const b = data.comparator_id
  const chart = data.longitudinal_comparisons.map(p => ({
    day:p.day,
    reference:p.metrics.viscosity_pa_s.reference.value,
    comparator:p.metrics.viscosity_pa_s.comparator.value,
  }))
  const sameMethod = data.longitudinal_comparisons.length > 0 && data.longitudinal_comparisons.every(p => p.reported_protocol_matches)
  return <section className="fu-panel">
    <h2>Formulation {a} vs {b}</h2>
    <div className="fu-review">
      <strong>{data.comparability.same_reported_emulsion_type ? 'Same reported emulsion phase' : 'Different reported emulsion phases'}</strong>
      <Evidence refs={data.comparability.evidence_refs} catalog={catalog}/>
      <ul>{data.warnings.map(w=><li key={w}>{w}</li>)}</ul>
    </div>
    <div className="fu-two">
      <Outcomes title={`Formulation ${a}`} data={data.reference_outcomes} catalog={catalog}/>
      <Outcomes title={`Formulation ${b}`} data={data.comparator_outcomes} catalog={catalog}/>
    </div>
    <h3>Ingredient differences (comparator − reference)</h3>
    <div className="fu-scroll"><table><thead><tr><th>Ingredient</th><th>Difference (pp)</th><th>Source</th></tr></thead>
      <tbody>{Object.entries(data.composition_differences).sort(([,a],[,b])=>Math.abs(b.value ?? -Infinity)-Math.abs(a.value ?? -Infinity)).map(([name,m])=><tr key={name}>
        <td>{human(name)}{name === 'water' ? ' (calculated balance)' : ''}</td><td className="fu-num">{signed(m.value)}</td><td><Evidence refs={m.evidence_refs} catalog={catalog}/></td>
      </tr>)}</tbody></table></div>
    <h3>Matched-day apparent viscosity</h3>
    {sameMethod ? <>
      <p className="fu-method">Reported at 2.30 s⁻¹. Measurement temperature requires clarification.</p>
      <div className="fu-chart"><ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
        <LineChart data={chart}><CartesianGrid strokeDasharray="3 3" stroke="#dbe2e4"/><XAxis dataKey="day" type="number" domain={['dataMin','dataMax']} ticks={chart.map(p=>p.day)} label={{value:'Storage day',position:'insideBottom',offset:-4}}/><YAxis label={{value:'Viscosity (Pa·s)',angle:-90,position:'insideLeft'}}/><Tooltip/><Legend verticalAlign="top"/><Line type="linear" dataKey="reference" name={a} stroke="#167c72" strokeWidth={2} connectNulls={false}/><Line type="linear" dataKey="comparator" name={b} stroke="#b76539" strokeWidth={2} connectNulls={false}/></LineChart>
      </ResponsiveContainer></div>
    </> : <p>No comparable reported protocol confirmed. Numerical differences are withheld.</p>}
    <div className="fu-scroll"><table><thead><tr><th>Day</th><th>Metric</th><th>{a}</th><th>{b}</th><th>Difference</th><th>Source</th></tr></thead>
      <tbody>{data.longitudinal_comparisons.flatMap(p=>Object.entries(p.metrics).map(([k,m])=><tr key={p.day+k}>
        <td>{p.day}</td><td>{metricLabel(k)} ({m.reference.unit})</td><td className="fu-num">{valueText(m.reference.value)}</td><td className="fu-num">{valueText(m.comparator.value)}</td><td className="fu-num">{signed(m.difference.value)}</td><td><Evidence refs={m.difference.evidence_refs} catalog={catalog}/></td>
      </tr>))}</tbody></table></div>
  </section>
}

function Report({ data }) {
  const ranking = data.passing_history
  return <section className="fu-panel" aria-label="Generated report">
    <div className="fu-title-row">
      <div><h2>Traceable report</h2><p>Formulation {data.comparison.reference_id} vs {data.comparison.comparator_id}</p></div>
      <div className="fu-actions"><button className="fu-primary" onClick={()=>downloadReport(data,'html')}>Download HTML report</button><button onClick={()=>downloadReport(data,'json')}>Download evidence JSON</button></div>
    </div>
    <p className="fu-method">Dataset {data.dataset_id}</p>
    <div className="fu-review"><strong>Scientific decision to investigate</strong><p>{data.decision_prompt.text}</p><small>{data.decision_prompt.basis}</small><Evidence refs={data.decision_prompt.evidence_refs} catalog={data.evidence}/></div>
    <h3>Historical passing candidates</h3>
    {ranking.status === 'available' ? <>
      <p>{ranking.method}</p>
      <div className="fu-scroll"><table><thead><tr><th>Formulation</th><th>Same phase</th><th>Composition distance (pp)</th><th>Evidence</th></tr></thead><tbody>{ranking.candidates.map(c=><tr key={c.formulation_id}><td>{c.formulation_id}</td><td>{c.same_phase?'Yes':'No'}</td><td>{valueText(c.composition_l1.value)}</td><td><Evidence refs={c.evidence_refs} catalog={data.evidence}/></td></tr>)}</tbody></table></div>
    </> : <p>{ranking.reason}</p>}
    <h3>Source</h3>
    {data.source ? <p>{data.source.authors.join(' and ')}. {data.source.title}. {data.source.journal}. <a href={data.source.url} target="_blank" rel="noreferrer">DOI</a> · <a href={data.source.license_url} target="_blank" rel="noreferrer">{data.source.license}</a>.</p> : <p>User-supplied data; published source not verified.</p>}
    <details className="fu-evidence"><summary>All validation findings ({data.limitations.length})</summary>{data.limitations.map(i=><div key={i.issue_id}><p>{i.message}</p><Evidence refs={i.evidence_refs} catalog={data.evidence}/></div>)}</details>
  </section>
}

export default function FucoPolWorkspace() {
  const [files,setFiles] = useState({})
  const [fileLabel,setFileLabel] = useState('')
  const [result,setResult] = useState(null)
  const [refId,setRefId] = useState('')
  const [comparator,setComparator] = useState('')
  const [comparison,setComparison] = useState(null)
  const [reportData,setReportData] = useState(null)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const dataset = result?.dataset
  const ready = expectedFiles.every(f=>Object.hasOwn(files,f)) && Object.keys(files).length===expectedFiles.length
  const eligible = Boolean(dataset && refId && comparator && refId !== comparator)
  const request = {dataset_id:dataset?.dataset_id,reference_id:refId,comparator_id:comparator}
  function clearImport() {
    setResult(null);setRefId('');setComparator('');setComparison(null);setReportData(null);setError('')
  }
  async function pick(e) {
    setBusy(true);clearImport();setFiles({});setFileLabel('')
    try {
      const entries=Array.from(e.target.files)
      e.target.value=''
      const pairs=await Promise.all(entries.map(async f=>[f.name,await f.text()]))
      if(new Set(pairs.map(([name])=>name)).size!==pairs.length) throw new Error('Duplicate filenames. Select exactly one of each required CSV.')
      setFiles(Object.fromEntries(pairs));setFileLabel('Selected files')
    } catch(err) {setError(err.message)}
    finally {setBusy(false)}
  }
  async function sample() {
    clearImport();setFiles({});setFileLabel('');setBusy(true)
    try {const r=await loadSample();setFiles(r.files);setFileLabel('Bundled FucoPol sample files')}
    catch(err){setError(err.message)}
    finally {setBusy(false)}
  }
  async function validate() {
    clearImport();setBusy(true)
    try {
      const r=await ingest(files);setResult(r)
      if(r.dataset){
        const ids=r.dataset.formulations.map(f=>f.formulation_id)
        const preferred=ids.includes('D')?'D':ids[0]||''
        setRefId(preferred);setComparator(ids.includes('F')&&preferred!=='F'?'F':ids.find(id=>id!==preferred)||'')
      }
    } catch(err){setError(err.message)}
    finally {setBusy(false)}
  }
  async function doCompare() {
    setBusy(true);setError('');setComparison(null);setReportData(null)
    try{setComparison(await compare(request))}
    catch(err){setError(err.message)}
    finally{setBusy(false)}
  }
  async function doReport() {
    setBusy(true);setError('');setReportData(null)
    try{setReportData(await report(request))}
    catch(err){setError(err.message)}
    finally{setBusy(false)}
  }
  return <main className="fu-workspace">
    <header><h1>Emulsion evidence</h1><p>FucoPol case study · scoped integration preview</p></header>
    <section className="fu-panel">
      <h2>Import experimental records</h2>
      <p>Select the three CSVs from the study. The Python service validates and structures the actual file contents.</p>
      <label htmlFor="fu-files">Dataset files</label>
      <input id="fu-files" type="file" accept=".csv,text/csv" multiple onChange={pick} disabled={busy}/>
      <div className="fu-file-list">{fileLabel && <strong>{fileLabel}</strong>}{expectedFiles.map(f=><span key={f}>{Object.hasOwn(files,f)?'✓':'○'} {f}</span>)}{Object.keys(files).filter(f=>!expectedFiles.includes(f)).map(f=><span key={f}>Unsupported file: {f}</span>)}</div>
      <div className="fu-actions"><button onClick={sample} disabled={busy}>Use study sample files</button><button className="fu-primary" onClick={validate} disabled={!ready||busy}>Validate files</button></div>
    </section>
    {busy&&<p role="status">Working…</p>}
    {error&&<p className="fu-error" role="alert">{error}</p>}
    {result&&<Validation result={result}/>}
    {dataset&&<section className="fu-panel">
      <h2>Historical formulations</h2>
      <div className="fu-counts"><div><strong>{dataset.formulations.length}</strong>Characterised formulations</div><div><strong>{dataset.screening_runs.length}</strong>Screening runs</div><div><strong>{dataset.formulations.reduce((n,f)=>n+f.measurements.length,0)}</strong>Timepoint observations</div></div>
      <div className="fu-scroll"><table><thead><tr><th>Formulation</th><th>Reported phase</th><th>Day 1 viscosity (Pa·s)</th><th>Ordinary storage</th><th>Stress test</th></tr></thead><tbody>
        {dataset.formulations.map(f=><tr key={f.record_id}><td>{f.formulation_id}</td><td>{f.emulsion_type}</td><td>{valueText(f.measurements.find(m=>m.day===1)?.viscosity_pa_s.value)}</td><td>{outcome(f.ordinary_storage.outcome)} · day {f.ordinary_storage.day}</td><td>{outcome(f.centrifugation.outcome)} · day {f.centrifugation.reported_day}</td></tr>)}
      </tbody></table></div>
      <details className="fu-evidence"><summary>Separate screening stage ({dataset.screening_runs.length} runs)</summary><div className="fu-scroll"><table><thead><tr><th>Run</th><th>E24 (%)</th><th>Viscosity (Pa·s)</th><th>Centrifugation</th><th>Source</th></tr></thead><tbody>{dataset.screening_runs.map(r=><tr key={r.record_id}><td>{r.run_id}</td><td>{valueText(r.e24_pct.value)}</td><td>{valueText(r.viscosity_pa_s.value)}</td><td>{outcome(r.centrifugation.outcome)}</td><td><Evidence refs={r.evidence_refs} catalog={dataset.evidence}/></td></tr>)}</tbody></table></div></details>
      <div className="fu-two fu-selection"><div><label htmlFor="fu-reference">Reference</label><select id="fu-reference" value={refId} disabled={busy} onChange={e=>{setRefId(e.target.value);setComparison(null);setReportData(null)}}>{dataset.formulations.map(f=><option key={f.record_id} value={f.formulation_id}>{f.formulation_id}</option>)}</select></div><div><label htmlFor="fu-comparator">Comparator</label><select id="fu-comparator" value={comparator} disabled={busy} onChange={e=>{setComparator(e.target.value);setComparison(null);setReportData(null)}}>{dataset.formulations.map(f=><option key={f.record_id} value={f.formulation_id}>{f.formulation_id}</option>)}</select></div></div>
      <button className="fu-primary" disabled={!eligible||busy} onClick={doCompare}>Compare formulations</button>
    </section>}
    {comparison&&<><Comparison data={comparison} catalog={dataset.evidence}/><div className="fu-actions"><button className="fu-primary" disabled={busy} onClick={doReport}>Generate traceable report</button></div></>}
    {reportData&&<Report data={reportData}/>}
  </main>
}
