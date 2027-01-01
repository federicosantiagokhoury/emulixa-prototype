import { useEffect, useRef, useState } from 'react'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Legend, Tooltip, ResponsiveContainer } from 'recharts'
import { expectedFiles, loadSample, ingest, compare, report } from './api'
import { valueText, signed, human, outcome, metricLabel } from './presentation'
import { downloadReport } from './reportExport'
import logo from './emulixa-logo.png'
import './FucoPol.css'

const filenames = {
  'formulations.csv': 'Recipes, emulsion types and test results',
  'rheology.csv': 'Viscosity, G′ and G″ by storage day',
  'screening_runs.csv': 'Separate screening experiments',
}
const phase = type => type === 'O/W' ? 'Oil-in-water' : type === 'W/O' ? 'Water-in-oil' : 'Not reported'
const label = name => name === 'water' ? 'Water (calculated balance)' : name === 'fucopol' ? 'FucoPol' : human(name).replace(/^./, c=>c.toUpperCase())
const condition = method => method?.rpm ? `Centrifugation: ${method.sample_g} g sample, ${method.rpm.toLocaleString('en-GB')} rpm, ${method.duration_min} min` : 'Test conditions unverified'
const recorded = (value, day) => value === 'pass' ? `Passed to day ${day}` : value === 'fail' ? `Failed at day ${day}` : value === 'homogeneous' ? `Homogeneous to day ${day}` : value === 'separated' ? `Separated at day ${day}` : 'Not reported'
const value = v => v == null ? 'Not reported' : valueText(v)
const delta = m => m.basis === 'not_calculated_unverified_conditions' ? 'Withheld' : m.value == null ? 'Not calculated' : signed(m.value)
const counts = d => [d.formulations.length, d.screening_runs.length, d.formulations.reduce((n,f)=>n+f.measurements.length,0)]
const measurements = ['viscosity_pa_s','g_prime_pa','g_double_prime_pa']

function Panel({children, className=''}) {return <section className={'fu-panel '+className}>{children}</section>}
function Table({headers,children}) {return <div className="fu-scroll"><table><thead><tr>{headers.map((h,i)=><th scope="col" key={i}>{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div>}
function Button({children,primary=false,...props}) {return <button type="button" className={primary?'fu-primary':''} {...props}>{children}</button>}
function Title({title,subtitle,action}) {return <header className="fu-title-row"><div><h1>{title}</h1>{subtitle&&<p className="fu-muted">{subtitle}</p>}</div>{action}</header>}
function Result({status,day,verified=true}) {
  return <span className="fu-result"><span className={status==='pass'||status==='homogeneous'?'fu-pass':status==='fail'||status==='separated'?'fu-fail':'fu-muted'}>{status==='pass'||status==='homogeneous'?'✓ ':status==='fail'||status==='separated'?'× ':''}{day==null?outcome(status):recorded(status,day)}</span><small>{verified?'Reported':'Source unverified'}</small></span>
}
function Citation({source}) {
  return source ? <p className="fu-citation">Data: {source.authors.join(' and ')}. <em>{source.title}</em>. {source.journal}, <a href={source.url} target="_blank" rel="noreferrer">doi.org/{source.doi}</a>, <a href={source.license_url} target="_blank" rel="noreferrer">{source.license}</a>. {source.adaptation}</p> : <p className="fu-citation">User-supplied data; published attribution and test conditions unverified.</p>
}
function Counts({dataset}) {
  return <div className="fu-counts">{counts(dataset).map((n,i)=><div key={i}><strong>{n}</strong><span>{['Characterised formulations','Screening runs','Timepoint observations'][i]}</span></div>)}</div>
}
function Evidence({refs=[],catalog={},open}) {
  const keys=Object.keys(catalog)
  const grouped=new Map()
  refs.forEach(r=>{const fields=grouped.get(r.evidence_id)||new Set();(r.fields||[]).forEach(f=>fields.add(f));grouped.set(r.evidence_id,fields)})
  if(!grouped.size)return null
  const items=Array.from(grouped,([id,fields])=>({id,fields:Array.from(fields),number:keys.indexOf(id)+1}))
  return <span className="fu-evidence-links">{items.length>3?<button type="button" className="fu-marker" onClick={e=>open(items,catalog,e.currentTarget)}>Evidence ({items.length} records)</button>:items.map(item=><button type="button" key={item.id} className="fu-marker" title={catalog[item.id]?.filename+' · record '+catalog[item.id]?.record_number} onClick={e=>open([item],catalog,e.currentTarget)}>{item.number?'E'+item.number:'Evidence'}</button>)}</span>
}
function EvidenceDialog({selection,onClose}) {
  const dialog=useRef(null)
  useEffect(()=>{const el=dialog.current;el.showModal();return()=>{if(el.open)el.close()}},[])
  return <dialog className="fu-dialog" ref={dialog} onCancel={e=>{e.preventDefault();onClose()}} aria-labelledby="fu-evidence-title">
    <div className="fu-title-row"><h2 id="fu-evidence-title">Source evidence</h2><Button onClick={onClose}>Close</Button></div>
    <p className="fu-muted">Original uploaded values. Highlighted fields support the selected finding.</p>
    {selection.items.map(item=>{
      const r=selection.catalog[item.id]
      if(!r)return <p key={item.id}>Evidence unavailable: {item.id}</p>
      return <section className="fu-source-row" key={item.id}>
        <h3>E{item.number} · {r.filename} · record {r.record_number}</h3>
        <p>{r.source_locator||'Source not verified'} · CSV line {r.csv_line_end}</p>
        <dl>{Object.entries(r.raw_fields).map(([k,v])=><div key={k} className={item.fields.includes(k)?'fu-highlight':''}><dt>{human(k)}</dt><dd>{v===''?'Blank in source':String(v??'Not reported')}</dd></div>)}</dl>
        <small>{r.origin} · SHA-256 <span className="fu-mono">{r.file_sha256}</span></small>
      </section>
    })}
  </dialog>
}
function Validation({result,open,onContinue,onReset}) {
  const all=result.issues||[], reviews=all.filter(i=>i.severity==='review'), errors=all.filter(i=>i.severity==='error'), info=all.filter(i=>i.severity==='info'), modified=all.some(i=>i.code==='modified_source')
  const render = i => <div className={'fu-finding '+i.severity} key={i.issue_id}><p>{i.message}</p>{i.severity==='error'&&i.evidence_refs?.map(r=>{const row=result.raw_evidence?.[r.evidence_id];return row&&<small key={r.evidence_id}>{row.filename} · CSV line {row.csv_line_end}{r.fields?.map(k=>' · '+k+': '+(row.raw_fields[k]===''?'(blank)':String(row.raw_fields[k]??'not reported'))).join('')}</small>})}<Evidence refs={i.evidence_refs} catalog={result.raw_evidence} open={open}/></div>
  return <>
    <Title title={result.status==='rejected'?`Not imported: ${errors.length} ${errors.length===1?'value or issue':'values or issues'} to fix`:modified?'Checked, but not verified':`Checked, with ${reviews.length} review notes`} subtitle={result.status==='rejected'?'Correct the files and select all three again. No previous results are available.':modified?'The uploaded values differ from the published transcription. Conditions remain unverified.':'The files can be used. Scientific questions remain open.'}/>
    <div className="fu-layout"><div className="fu-stack">
      {result.dataset&&<Panel><h2>What we read</h2><Counts dataset={result.dataset}/></Panel>}
      {errors.length>0&&<Panel><h2>Correction required</h2>{errors.map(render)}</Panel>}
      {reviews.length>0&&<Panel><h2>{reviews.length} open scientific questions</h2><p className="fu-muted">These stay with every comparison and report.</p>{reviews.map(render)}</Panel>}
      {info.length>0&&<Panel><h2>Handled for you</h2><p className="fu-muted">Standard handling rules. Missing data remains missing.</p>{info.map(render)}</Panel>}
    </div><aside><Panel><h3>What we need from you</h3><strong className="fu-big">{errors.length} {errors.length===1?'issue':'issues'} to fix</strong><p className="fu-muted">{errors.length?'Review the raw value and re-upload all three files.':'Review the notes before interpreting results. This is not scientific sign-off.'}</p>{result.dataset&&<Button primary onClick={onContinue}>Continue</Button>}<Button onClick={onReset}>Choose different files</Button></Panel></aside></div>
  </>
}
function Library({dataset,pair,setPair,onCompare,open}) {
  const [tab,setTab]=useState('outcomes')
  const [showIngredients,setShowIngredients]=useState(false)
  const known=dataset.source_matches_bundled_transcription
  const fs=dataset.formulations
  const e=(refs)=><Evidence refs={refs} catalog={dataset.evidence} open={open}/>
  const toggle=id=>setPair(pair.includes(id)?pair.filter(x=>x!==id):pair.filter(Boolean).length<2?[...pair.filter(Boolean),id]:pair)
  return <>
    <Title title="Emulsions: FucoPol creams" subtitle={known?'Published formulation characterisation. Choose two creams to investigate.':'Uploaded records; scientific conditions unverified.'}/>
    <div className="fu-questions">
      <Button aria-pressed={tab==='outcomes'} onClick={()=>setTab('outcomes')}><strong>Which creams held up under the stress test?</strong><span>{fs.filter(f=>f.centrifugation.outcome==='pass').length} recorded passes</span></Button>
      <Button aria-pressed={tab==='rheology'} onClick={()=>setTab('rheology')}><strong>How does viscosity change over storage?</strong><span>Recorded timepoints and moduli</span></Button>
      <Button aria-pressed={tab==='recipe'} onClick={()=>setTab('recipe')}><strong>What differs in the recipes?</strong><span>Ingredient concentrations, wt%</span></Button>
    </div>
    <Panel>
      <h2>{tab==='outcomes'?'Characterised formulations':tab==='rheology'?'Rheological observations':'Formulation composition'}</h2>
      {tab==='outcomes'&&<><p className="fu-muted">Ordinary storage and centrifugation are different tests. {known?'Characterisation batches: 100 g.':'Preparation scale unverified.'}</p>
      <Table headers={['Select','Formulation','Type',<>Stress test<br/><small>{condition(fs[0]?.centrifugation.method)}</small></>,<>Ordinary storage<br/><small>Reported visual outcome; temperature not specified here</small></>,<>Viscosity, Pa·s<br/><small>Day 1{known?', at 2.30 s⁻¹':''}</small></>]}>
        {fs.map(f=><tr key={f.record_id} className={pair.includes(f.formulation_id)?'fu-selected':''}><td><input type="checkbox" aria-label={'Select formulation '+f.formulation_id} checked={pair.includes(f.formulation_id)} disabled={pair.filter(Boolean).length===2&&!pair.includes(f.formulation_id)} onChange={()=>toggle(f.formulation_id)}/></td><td><strong>{f.formulation_id}</strong><br/>{e(f.evidence_refs)}</td><td>{phase(f.emulsion_type)}</td><td><Result status={f.centrifugation.outcome} day={f.centrifugation.reported_day} verified={known}/>{e(f.centrifugation.evidence_refs)}</td><td><Result status={f.ordinary_storage.outcome} day={f.ordinary_storage.day} verified={known}/>{e(f.ordinary_storage.evidence_refs)}</td><td>{value(f.measurements.find(m=>m.day===1)?.viscosity_pa_s.value)}</td></tr>)}
      </Table></>}
      {tab==='rheology'&&<><p className="fu-muted">{known?'Viscosity at 2.30 s⁻¹; moduli at 0.1 Hz. Temperature requires clarification.':'Methods unverified. Values shown as supplied.'}</p><Table headers={['Formulation','Day','Viscosity (Pa·s)','G′ (Pa)','G″ (Pa)','Evidence']}>{fs.flatMap(f=>f.measurements.map(m=><tr key={m.measurement_id}><td>{f.formulation_id}</td><td>{m.day}</td>{measurements.map(k=><td key={k}>{value(m[k].value)}</td>)}<td>{e(m.evidence_refs)}</td></tr>))}</Table></>}
      {tab==='recipe'&&<><p className="fu-muted">Water is calculated as the balance, not measured.</p><Table headers={['Ingredient',...fs.map(f=>f.formulation_id)]}>{Object.keys(fs[0]?.composition_wt_pct||{}).map(k=><tr key={k}><th scope="row">{label(k)}</th>{fs.map(f=><td key={f.formulation_id}>{value(f.composition_wt_pct[k].value)} {e(f.composition_wt_pct[k].evidence_refs)}</td>)}</tr>)}</Table></>}
      <div className="fu-selection-bar"><div><strong>{pair.length?pair.map((x,i)=>`${x} (${i===0?'reference':'comparator'})`).join(' · '):'No pair selected'}</strong><p className="fu-muted">Select two distinct formulations in the stress-test table.</p></div><div className="fu-actions">{pair.length>0&&<Button onClick={()=>setPair([])}>Clear selection</Button>}<Button primary disabled={pair.filter(Boolean).length!==2||pair[0]===pair[1]} onClick={()=>onCompare(pair)}>Compare formulations</Button></div></div>
    </Panel>
    <Panel><div className="fu-title-row"><div><h2>Separate screening stage ({dataset.screening_runs.length} runs)</h2><p className="fu-muted">{known?'5 g screening runs, viscosity at 0.1 s⁻¹.':'Conditions unverified.'} Do not pool with characterisation.</p></div><Button onClick={()=>setShowIngredients(x=>!x)}>{showIngredients?'Hide':'Show'} screening runs</Button></div>
      {showIngredients&&<Table headers={['Run','FucoPol (wt%)','Cetyl alcohol (wt%)','Glycerin (wt%)','E24 (%)','Viscosity (Pa·s)','Centrifugation','Evidence']}>{dataset.screening_runs.map(r=><tr key={r.record_id}><td>{r.run_id}</td>{Object.values(r.factors).map((m,i)=><td key={i}>{value(m.value)}</td>)}<td>{value(r.e24_pct.value)}</td><td>{value(r.viscosity_pa_s.value)}</td><td>{outcome(r.centrifugation.outcome)}</td><td>{e(r.evidence_refs)}</td></tr>)}</Table>}
    </Panel><Citation source={dataset.source}/>
  </>
}

function Comparison({data,dataset,open,catalog=dataset.evidence,showAll=false}) {
  const [metric,setMetric]=useState('viscosity_pa_s')
  const a=data.reference_id,b=data.comparator_id
  const fa=dataset.formulations.find(f=>f.formulation_id===a),fb=dataset.formulations.find(f=>f.formulation_id===b)
  const samePhase=data.comparability.same_reported_emulsion_type
  const sameStress=data.comparability.same_reported_stress_protocol
  const sameMethod=data.longitudinal_comparisons.length>0&&data.longitudinal_comparisons.every(p=>p.reported_protocol_matches)
  const known=dataset.source_matches_bundled_transcription
  const e=refs=><Evidence refs={refs} catalog={catalog} open={open}/>
  const chart=data.longitudinal_comparisons.map(p=>({day:p.day,reference:p.metrics[metric].reference.value,comparator:p.metrics[metric].comparator.value}))
  const rows=[data.reference_outcomes,data.comparator_outcomes]
  return <>
    <Panel className={!samePhase?'fu-warning-panel':''}>
      <h2>{!samePhase?'Different reported emulsion phases':sameStress?'Same reported tests, and the same emulsion type.':'Same reported emulsion type; test conditions unverified.'}</h2>
      <p className="fu-muted">Observational comparison only. {e(data.comparability.evidence_refs)}</p>
      <Table headers={['Check',a+' (reference)',b,'Result']}>
        <tr><td>Emulsion type</td><td>{phase(fa.emulsion_type)}</td><td>{phase(fb.emulsion_type)}</td><td className={samePhase?'fu-pass':'fu-fail'}>{samePhase?'✓ Same reported phase':'⚠ Different phases'}</td></tr>
        <tr><td>Stress test</td><td>{condition(rows[0].stress.method)}</td><td>{condition(rows[1].stress.method)}</td><td>{sameStress?'✓ Same reported protocol':'⚠ Unverified'}</td></tr>
        <tr><td>Rheology</td><td colSpan="2">{sameMethod?'Viscosity at 2.30 s⁻¹, moduli at 0.1 Hz; matched reported days':'Conditions or timepoints not verified'}</td><td>{sameMethod?'✓ Matched reported protocol':'⚠ Differences withheld'}</td></tr>
        <tr><td>Temperature</td><td colSpan="2">{known?'About 20 °C or 25 °C; study needs clarification':'Unverified'}</td><td className="fu-fail">⚠ Open question</td></tr>
        <tr><td>Repeat batches</td><td colSpan="2">Not reported</td><td className="fu-fail">⚠ Open question</td></tr>
      </Table>
    </Panel>
    <Panel><h2>Reported stability outcomes</h2><p className="fu-muted">Neither test establishes shelf life. The recorded stress endpoints may differ in storage day.</p>
      <Table headers={['Test',a+' (reference)',b,'Evidence']}>
        <tr><td>{condition(rows[0].stress.method)}</td>{rows.map((r,i)=><td key={i}><Result status={r.stress.outcome} day={r.stress.reported_day} verified={known}/></td>)}<td>{e(rows.flatMap(r=>r.stress.evidence_refs))}</td></tr>
        <tr><td>Ordinary storage</td>{rows.map((r,i)=><td key={i}><Result status={r.ordinary.outcome} day={r.ordinary.day} verified={known}/></td>)}<td>{e(rows.flatMap(r=>r.ordinary.evidence_refs))}</td></tr>
      </Table>
    </Panel>
    <Panel><h2>Recipe differences</h2><p className="fu-muted">Comparator minus reference, percentage points. Water is a calculated balance. Total absolute difference: <strong>{value(data.composition_l1.value)} pp</strong> {e(data.composition_l1.evidence_refs)}.</p>
      <Table headers={['Ingredient',a+' (wt%)',b+' (wt%)','Difference (pp)','Evidence']}>{Object.entries(data.composition_differences).sort(([,x],[,y])=>Math.abs(y.value??0)-Math.abs(x.value??0)).map(([k,m])=><tr key={k} className={m.value!==0?'fu-changed':''}><td>{label(k)}</td><td>{value(fa.composition_wt_pct[k].value)}</td><td>{value(fb.composition_wt_pct[k].value)}</td><td><strong>{delta(m)}</strong></td><td>{e(m.evidence_refs)}</td></tr>)}</Table>
    </Panel>
    <Panel><div className="fu-title-row"><div><h2>Matched-day rheology</h2><p className="fu-muted">{sameMethod?'Reported protocol matches; temperature remains a review question. No interpolation.':'Scientific conditions unverified. Values are shown; numerical differences and chart are withheld.'}</p></div>{sameMethod&&<select aria-label="Chart metric" value={metric} onChange={ev=>setMetric(ev.target.value)}>{measurements.map(k=><option key={k} value={k}>{metricLabel(k)}</option>)}</select>}</div>
      {sameMethod&&<div className="fu-chart"><ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}><LineChart data={chart} margin={{top:8,left:10,right:12,bottom:12}}><CartesianGrid strokeDasharray="3 3" stroke="#e3e8ee"/><XAxis dataKey="day" type="number" domain={['dataMin','dataMax']} ticks={chart.map(p=>p.day)} label={{value:'Storage day',position:'insideBottom',offset:-6}}/><YAxis/><Tooltip/><Legend verticalAlign="top"/><Line type="linear" dataKey="reference" name={a} stroke="#0d7d73" strokeWidth={2.5} connectNulls={false}/><Line type="linear" dataKey="comparator" name={b} stroke="#b66a35" strokeWidth={2.5} connectNulls={false}/></LineChart></ResponsiveContainer></div>}
      <Table headers={['Day','Metric',a,b,'Difference','Evidence']}>{data.longitudinal_comparisons.flatMap(p=>Object.entries(p.metrics).filter(([k])=>showAll||k===metric||!sameMethod).map(([k,m])=><tr key={p.day+k}><td>{p.day}</td><td>{metricLabel(k)} ({m.reference.unit})</td><td>{value(m.reference.value)}</td><td>{value(m.comparator.value)}</td><td>{delta(m.difference)}</td><td>{e(m.difference.evidence_refs)}</td></tr>))}</Table>
    </Panel>
    <Panel className="fu-warning-panel"><h2>Before you draw a conclusion</h2><ul>{data.warnings.map(w=><li key={w}>{w}</li>)}</ul></Panel>
  </>
}
function Report({data,dataset,open,onTrace}) {
  const c=data.comparison, a=c.reference_id, b=c.comparator_id, known=Boolean(data.source)
  const e=refs=><Evidence refs={refs} catalog={data.evidence} open={open}/>
  const ranking=data.passing_history
  return <><div className="fu-report-layout"><div className="fu-stack">
    <Panel><h1>{a} and {b} compared</h1><p className="fu-muted fu-mono">Dataset {data.dataset_id} · revision {data.revision_sha256}</p>
      <div className="fu-actions"><span className="fu-tag">{known?'Reported study values':'Unverified uploaded values'}</span><span className="fu-tag">Calculated by Emulixa</span></div>
      <hr/><h2>Summary</h2>
      <p><strong>{a}: {recorded(c.reference_outcomes.stress.outcome,c.reference_outcomes.stress.reported_day)}. {b}: {recorded(c.comparator_outcomes.stress.outcome,c.comparator_outcomes.stress.reported_day)}.</strong> {e([...c.reference_outcomes.stress.evidence_refs,...c.comparator_outcomes.stress.evidence_refs])}</p>
      <p>{condition(c.reference_outcomes.stress.method)}. Ordinary storage: {a} {recorded(c.reference_outcomes.ordinary.outcome,c.reference_outcomes.ordinary.day).toLowerCase()}; {b} {recorded(c.comparator_outcomes.ordinary.outcome,c.comparator_outcomes.ordinary.day).toLowerCase()}. {e([...c.reference_outcomes.ordinary.evidence_refs,...c.comparator_outcomes.ordinary.evidence_refs])}</p>
      <p>Recipe changes ({b} minus {a}): {c.changed_ingredients.length?c.changed_ingredients.map(m=><span key={m.ingredient}>{label(m.ingredient)} {delta(m)} pp {e(m.evidence_refs)}; </span>):'none recorded.'}</p>
      <p>{c.comparability.same_reported_emulsion_type?'Same reported emulsion type.':'Different reported emulsion types.'} {e(c.comparability.evidence_refs)} No ingredient-specific cause or prediction established.</p>
      <hr/><h2>Scientific decision to investigate</h2><div className="fu-finding review"><p>{data.decision_prompt.text} {e(data.decision_prompt.evidence_refs)}</p><small>{data.decision_prompt.basis}</small></div>
      <hr/><h2>How sure can you be?</h2><ul>{c.warnings.map(w=><li key={w}>{w}</li>)}</ul>
      <h3>Validation and review notes</h3>{data.limitations.map(i=><p key={i.issue_id}>{i.message} {e(i.evidence_refs)}</p>)}
      <hr/><h2>Closest reported passing formulations</h2>
      {ranking.status==='available'?<><p className="fu-muted">{ranking.method}. Same phase preferred; distance includes balancing water.</p><Table headers={['Formulation','Same phase','Distance (pp)','Evidence']}>{ranking.candidates.map(r=><tr key={r.formulation_id}><td>{r.formulation_id}</td><td>{r.same_phase?'Yes':'No'}</td><td>{value(r.composition_l1.value)}</td><td>{e(r.evidence_refs)}</td></tr>)}</Table></>:<p>{ranking.reason}</p>}
      <h3>Context from the other characterised formulations</h3><Table headers={['Formulation','Phase','Stress test','Evidence']}>{data.historical_context.map(f=><tr key={f.formulation_id}><td>{f.formulation_id}</td><td>{phase(f.emulsion_type)}</td><td>{recorded(f.centrifugation.outcome,f.centrifugation.reported_day)}</td><td>{e(f.evidence_refs)}</td></tr>)}</Table>
      <Citation source={data.source}/>
    </Panel>
    <details className="fu-panel"><summary>Full comparison and underlying measurements</summary><div className="fu-stack"><Comparison data={c} dataset={dataset} catalog={data.evidence} open={open} showAll/></div></details>
  </div><aside className="fu-stack"><Panel><h2>Ready to send?</h2><p className="fu-muted">Download a report pinned to this dataset revision. It opens independently of Emulixa.</p><Button primary onClick={()=>downloadReport(data,'html')}>Download HTML report</Button><Button onClick={()=>downloadReport(data,'json')}>Download evidence JSON</Button><Button onClick={onTrace}>Where this came from</Button></Panel><div className="fu-hint">Select an E marker to see its original row and highlighted fields. Calculated values retain the references to their inputs.</div></aside></div></>
}
function Trace({data,open,onBack}) {
  const groups=new Map()
  for(const r of Object.values(data.evidence)){if(!groups.has(r.filename))groups.set(r.filename,[]);groups.get(r.filename).push(r)}
  const files=Array.from(groups.entries())
  const e=refs=><Evidence refs={refs} catalog={data.evidence} open={open}/>
  return <><Title title={`Where “${data.comparison.reference_id} and ${data.comparison.comparator_id} compared” came from`} subtitle="From source rows, through calculations, to the report."/><div className="fu-report-layout"><div className="fu-stack">
  <Panel><h2>The files</h2><Table headers={['File','Rows in report','Source','File fingerprint (SHA-256)']}>{files.map(([name,rows])=><tr key={name}><td>{name}</td><td>{e(rows.map(r=>({evidence_id:r.evidence_id,fields:[]})))}</td><td>{[...new Set(rows.map(r=>r.source_locator||'Unverified'))].join('; ')}</td><td className="fu-mono">{rows[0].file_sha256}</td></tr>)}</Table></Panel>
  <Panel><h2>Calculations</h2><p>Ingredient difference = comparator concentration − reference concentration. Water = 100 − sum of other ingredients. Composition distance sums absolute ingredient differences, including balancing water.</p><Table headers={['Ingredient','Difference (pp)','Inputs']}>{data.comparison.changed_ingredients.map(m=><tr key={m.ingredient}><td>{label(m.ingredient)}</td><td>{delta(m)}</td><td>{e(m.evidence_refs)}</td></tr>)}</Table></Panel>
  <Panel><h2>How it was measured</h2><p>{condition(data.comparison.reference_outcomes.stress.method)}</p><ul>{data.comparison.warnings.map(w=><li key={w}>{w}</li>)}</ul><Citation source={data.source}/></Panel>
  </div><aside><Panel><h3>Pinned data</h3><p>{data.dataset_id}</p><p className="fu-mono">{data.revision_sha256}</p><Button onClick={onBack}>Back to the report</Button></Panel></aside></div></>
}

export default function FucoPolWorkspace({onShampoo}) {
  const [screen,setScreen]=useState('home'),[files,setFiles]=useState({}),[fileLabel,setFileLabel]=useState(''),[result,setResult]=useState(null),[pair,setPair]=useState([]),[comparison,setComparison]=useState(null),[reportData,setReportData]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[selection,setSelection]=useState(null)
  const dataset=result?.dataset
  const input=useRef(null)
  const focus=useRef(null)
  function navigate(s){setScreen(s);window.scrollTo({top:0,behavior:'instant'})}
  function open(items,catalog,element){focus.current=element;setSelection({items,catalog})}
  function close(){setSelection(null);requestAnimationFrame(()=>focus.current?.focus())}
  function clearImport(){setResult(null);setPair([]);setComparison(null);setReportData(null);setError('');setSelection(null)}
  function reset(){clearImport();setFiles({});setFileLabel('');navigate('upload')}
  const ready=expectedFiles.every(f=>Object.hasOwn(files,f))&&Object.keys(files).length===expectedFiles.length
  async function pick(e){
    clearImport();setFiles({});setFileLabel('');setBusy(true)
    try{
      const entries=Array.from(e.target.files);e.target.value=''
      const pairs=await Promise.all(entries.map(async f=>[f.name,await f.text()]))
      if(new Set(pairs.map(([n])=>n)).size!==pairs.length)throw new Error('Duplicate filenames. Select exactly one of each required CSV.')
      setFiles(Object.fromEntries(pairs));setFileLabel('Selected files')
      if(pairs.length!==expectedFiles.length||pairs.some(([n])=>!expectedFiles.includes(n)))setError('Select exactly the three named CSV files.')
    }catch(err){setError(err.message)}finally{setBusy(false)}
  }
  async function sample(){
    clearImport();setFiles({});setFileLabel('');setBusy(true)
    try{const r=await loadSample();setFiles(r.files);setFileLabel('Bundled FucoPol sample files')}
    catch(err){setError(err.message)}finally{setBusy(false)}
  }
  async function validate(){
    clearImport();setBusy(true);navigate('checking')
    try{const r=await ingest(files);setResult(r);navigate('validation')}
    catch(err){setError(err.message);navigate('upload')}finally{setBusy(false)}
  }
  function changePair(p){setPair(p);setComparison(null);setReportData(null);setError('')}
  const request=p=>({dataset_id:dataset.dataset_id,reference_id:p[0],comparator_id:p[1]})
  async function runCompare(p){
    changePair(p);navigate('compare')
    if(!dataset||p.length!==2||!p[0]||!p[1]||p[0]===p[1])return
    setBusy(true)
    try{setComparison(await compare(request(p)))}catch(err){setError(err.message)}finally{setBusy(false)}
  }
  async function runReport(){
    if(!comparison)return
    setBusy(true);setReportData(null);setError('')
    try{setReportData(await report(request(pair)));navigate('report')}
    catch(err){setError(err.message)}finally{setBusy(false)}
  }
  const active=screen==='home'?'home':['library','compare','ready'].includes(screen)?'library':['report','trace'].includes(screen)?'report':'upload'
  return <div className="fu-workspace">
    <nav className="fu-nav" aria-label="Emulixa navigation"><div className="fu-nav-inner"><Button className="fu-brand" onClick={()=>navigate('home')} disabled={busy}><img src={logo} alt="Emulixa"/></Button>
      <Button className={'fu-nav-link '+(active==='home'?'active':'')} disabled={busy} onClick={()=>navigate('home')}>Home</Button>
      <Button className={'fu-nav-link '+(active==='library'?'active':'')} disabled={!dataset||busy} onClick={()=>{if(pair.some(x=>!x))changePair(pair.filter(Boolean));navigate('library')}}>Library</Button>
      <Button className={'fu-nav-link '+(active==='report'?'active':'')} disabled={!reportData||busy} onClick={()=>navigate('report')}>Reports</Button>
      <span className="fu-project">Project: <strong>FucoPol creams</strong></span><Button disabled={busy} onClick={reset}>Add records</Button></div></nav>
    <main className="fu-content">
    {screen!=='home'&&<div className="fu-breadcrumb"><button onClick={()=>navigate('home')} disabled={busy}>Home</button> / FucoPol creams / {screen==='upload'||screen==='checking'||screen==='validation'?'Add records':screen==='ready'?'Ready':screen[0].toUpperCase()+screen.slice(1)}</div>}
    {error&&<p className="fu-finding error" role="alert">{error}</p>}
    {screen==='home'&&<>
      <Title title="Find and compare past formulations" subtitle="Explore published experimental records, compare reported results and trace the underlying evidence."/>
      <h2 className="fu-section-label">Projects</h2>
      <Panel className="fu-featured"><div className="fu-title-row"><div><h2>Emulsions: FucoPol creams</h2><p>What was different about the creams that failed a stress test?</p><p className="fu-muted">{dataset?'Current imported dataset.':'Import the study’s three CSV files to begin.'}</p></div><Button primary onClick={()=>navigate(dataset?'library':'upload')}>Open emulsions</Button></div>
        {dataset&&<><hr/><Counts dataset={dataset}/><div className="fu-two"><div><h3>Stress test</h3><p>{dataset.formulations.filter(f=>f.centrifugation.outcome==='pass').length} reported passes · {dataset.formulations.filter(f=>f.centrifugation.outcome==='fail').length} reported failures</p></div><div><h3>Ordinary storage</h3><p>{dataset.formulations.filter(f=>f.ordinary_storage.outcome==='homogeneous').length} reported homogeneous at their recorded endpoints</p></div></div><Citation source={dataset.source}/></>}
      </Panel>
      <Panel><div className="fu-title-row"><div><h2>Shampoo bases</h2><p className="fu-muted">Explore the existing formulation library and comparison prototype.</p></div><Button onClick={onShampoo}>Open shampoo bases</Button></div></Panel>
    </>}
    {screen==='upload'&&<>
      <Title title="Add the FucoPol files" subtitle="This release reads three CSVs in the FucoPol study schema. Other laboratory formats are outside the current scope."/>
      <div className="fu-layout"><Panel><h2>Choose three files</h2><p className="fu-muted">The names must match exactly.</p><input className="fu-file-input" id="fu-files" aria-label="Choose CSV files" ref={input} type="file" accept=".csv,text/csv" multiple disabled={busy} onChange={pick}/>
        <div className="fu-file-list">{expectedFiles.map(name=><div key={name}><span className="fu-file-icon" aria-hidden="true">▤</span><div><strong>{name}</strong><small>{filenames[name]}</small></div><span className={Object.hasOwn(files,name)?'fu-pass':'fu-muted'}>{Object.hasOwn(files,name)?'✓ Selected':'Not chosen yet'}</span></div>)}</div>
        {fileLabel&&<p className="fu-muted">{fileLabel}</p>}
        <div className="fu-actions"><Button onClick={()=>input.current.click()} disabled={busy}>Choose files</Button><Button onClick={sample} disabled={busy}>Use study sample files</Button><Button primary onClick={validate} disabled={!ready||busy}>Check files</Button></div>
      </Panel><aside><Panel><h3>What we need from you</h3><strong className="fu-big">3 files</strong><p>We check actual file contents and show the affected source rows if something must be fixed.</p><hr/><p className="fu-muted">Formatting changes such as 6.10 to 6.1 are treated as equivalent values. Changes to the values themselves require scientific review.</p></Panel></aside></div>
    </>}
    {screen==='checking'&&<Panel><Title title="Checking the files" subtitle="Reading the actual CSV contents and applying validation rules."/><p role="status">Checking…</p></Panel>}
    {screen==='validation'&&result&&<Validation result={result} open={open} onContinue={()=>navigate('ready')} onReset={reset}/>}
    {screen==='ready'&&dataset&&<><Title title="Ready to explore" subtitle="Scientific review notes remain attached to this dataset."/><Panel><Counts dataset={dataset}/><div className="fu-actions"><Button primary onClick={()=>navigate('library')}>Open library</Button>{dataset.source_matches_bundled_transcription&&dataset.formulations.some(f=>f.formulation_id==='D')&&dataset.formulations.some(f=>f.formulation_id==='F')&&<Button onClick={()=>runCompare(['D','F'])}>Try suggested comparison: D and F</Button>}</div></Panel></>}
    {screen==='library'&&dataset&&<Library dataset={dataset} pair={pair} setPair={changePair} onCompare={runCompare} open={open}/>}
    {screen==='compare'&&dataset&&<>
      <Title title={comparison?`${comparison.reference_id} and ${comparison.comparator_id}: what changed`:'Compare formulations'} subtitle={comparison?`Every difference is ${comparison.comparator_id} minus ${comparison.reference_id}.`:'Choose two distinct formulations.'} action={<Button primary disabled={!comparison||busy} onClick={runReport}>Create report</Button>}/>
      <Panel><div className="fu-pair"><label>Reference<select aria-label="Reference" value={pair[0]||''} disabled={busy} onChange={ev=>runCompare([ev.target.value,pair[1]||''])}><option value="">Choose a cream</option>{dataset.formulations.map(f=><option key={f.record_id} value={f.formulation_id}>{f.formulation_id}, {phase(f.emulsion_type)}</option>)}</select></label><label>Comparator<select aria-label="Comparator" value={pair[1]||''} disabled={busy} onChange={ev=>runCompare([pair[0]||'',ev.target.value])}><option value="">Choose a cream</option>{dataset.formulations.map(f=><option key={f.record_id} value={f.formulation_id}>{f.formulation_id}, {phase(f.emulsion_type)}</option>)}</select></label><Button disabled={busy||pair.length!==2||!pair[0]||!pair[1]||pair[0]===pair[1]} onClick={()=>runCompare([pair[1],pair[0]])}>Swap</Button><Button disabled={busy} onClick={()=>{changePair(pair.filter(Boolean));navigate('library')}}>Back to library</Button></div></Panel>
      {busy&&<p role="status">Working…</p>}{comparison&&<Comparison data={comparison} dataset={dataset} open={open}/>}
    </>}
    {screen==='report'&&reportData&&dataset&&<Report data={reportData} dataset={dataset} open={open} onTrace={()=>navigate('trace')}/>}
    {screen==='trace'&&reportData&&<Trace data={reportData} open={open} onBack={()=>navigate('report')}/>}
    </main>{selection&&<EvidenceDialog selection={selection} onClose={close}/>}
  </div>
}
