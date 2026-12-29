import { human, valueText, signed, outcome, metricLabel } from './presentation'

// Export is deliberately static and self-contained: no remote scripts,
// no file access, and no claims beyond the generated report payload.
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[c])
const e = escape

export function reportHtml(report) {
  const c = report.comparison
  const a = c.reference_id
  const b = c.comparator_id
  const evidence = Object.values(report.evidence)
  const anchors = new Map(evidence.map((r,i)=>[r.evidence_id,'evidence-'+(i+1)]))
  const refs = (items=[]) => items.map(r=>{
    const id=anchors.get(r.evidence_id)
    return id ? `<a href="#${id}">${id.replace('evidence-','E')} ${e(r.fields.join(', '))}</a>` : 'Unresolved evidence'
  }).join(' · ')
  const table = (header,rows) => `<table><thead><tr>${header.map(h=>`<th>${e(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(cell=>`<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table>`
  const source = report.source
  const outcomeRows = [c.reference_outcomes,c.comparator_outcomes].map((r,i)=>[
    e(i===0?a:b),
    e(outcome(r.ordinary.outcome)+' · day '+r.ordinary.day),
    e(outcome(r.stress.outcome)+' · reported day '+r.stress.reported_day),
    e(r.stress.method.rpm ? r.stress.method.rpm+' rpm, '+r.stress.method.duration_min+' min, '+r.stress.method.sample_g+' g' : 'Unverified conditions'),
    refs([...r.ordinary.evidence_refs,...r.stress.evidence_refs]),
  ])
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Emulixa comparison report ${e(a)} – ${e(b)}</title><style>
  body{font:15px/1.55 system-ui,sans-serif;color:#21343a;max-width:1000px;margin:32px auto;padding:0 20px}h1,h2,h3{line-height:1.25;color:#183d40}h1{font-size:32px}h2{margin-top:32px}p,ul{margin:8px 0 16px}table{border-collapse:collapse;width:100%;margin:12px 0;overflow-wrap:anywhere}th,td{text-align:left;padding:9px;border-bottom:1px solid #d7e0df;vertical-align:top}th{background:#eef4f3}a{color:#126c62}small,.muted{color:#53636a}.notice{background:#f9f4e6;padding:16px;border-left:4px solid #a47b35;margin:16px 0}.record{border:1px solid #d7e0df;padding:14px;margin:12px 0;border-radius:6px;overflow-wrap:anywhere}.record dl{display:grid;grid-template-columns:minmax(100px,1fr) 2fr;gap:3px 18px}.record dd{margin:0}.mono{font-family:monospace;overflow-wrap:anywhere}@media print{body{padding:0;margin:0;max-width:none}table{font-size:11px}h2,h3{break-after:avoid}tr,.record{break-inside:avoid}} </style></head><body>
  <h1>Emulixa · Historical comparison</h1><p>Formulation ${e(a)} vs ${e(b)}</p><p class="muted">Dataset revision <span class="mono">${e(report.revision_sha256)}</span></p>
  <div class="notice"><strong>Scientific context</strong><p>${c.comparability.same_reported_emulsion_type?'Same reported emulsion phase':'Different reported emulsion phases'}. ${c.comparability.same_reported_stress_protocol?'Same reported stress protocol.':'Stress protocol equivalence unverified.'} Causal equivalence is not established. ${refs(c.comparability.evidence_refs)}</p><ul>${c.warnings.map(w=>'<li>'+e(w)+'</li>').join('')}</ul></div>
  <h2>Measured outcomes</h2>${table(['Formulation','Ordinary storage','Centrifugation','Test conditions','Evidence'],outcomeRows)}
  <h2>Composition differences</h2><p>Comparator minus reference; percentage points. Water is calculated as the balance, not measured.</p>${table(['Ingredient','Difference (pp)','Evidence'],Object.entries(c.composition_differences).map(([name,m])=>[e(human(name)),e(signed(m.value)),refs(m.evidence_refs)]))}
  <h2>Matched-day rheology</h2><p>Study conditions: ${source?'viscosity at 2.30 s⁻¹; moduli at 0.1 Hz; exact temperature requires clarification.':'unverified; differences withheld.'} No interpolation.</p>
  ${table(['Day','Metric','Reference','Comparator','Difference','Evidence'],c.longitudinal_comparisons.flatMap(p=>Object.entries(p.metrics).map(([k,m])=>[e(p.day),e(metricLabel(k)+' ('+m.reference.unit+')'),e(valueText(m.reference.value)),e(valueText(m.comparator.value)),e(signed(m.difference.value)),refs(m.difference.evidence_refs)])))}
  <h2>Historical passing candidates</h2>${report.passing_history.status==='available'?`<p>${e(report.passing_history.method)}</p>${table(['Formulation','Same phase','Distance (pp)','Evidence'],report.passing_history.candidates.map(r=>[e(r.formulation_id),r.same_phase?'Yes':'No',e(valueText(r.composition_l1.value)),refs(r.evidence_refs)]))}`:`<p>${e(report.passing_history.reason)}</p>`}
  <h2>Scientific decision to investigate</h2><p>${e(report.decision_prompt.text)}</p><p class="muted">${e(report.decision_prompt.basis)} · ${refs(report.decision_prompt.evidence_refs)}</p>
  <h2>Validation and limitations</h2><ul>${report.limitations.map(i=>`<li><strong>${e(i.severity)}</strong>: ${e(i.message)} ${refs(i.evidence_refs)}</li>`).join('')}</ul>
  <h2>Source and rights</h2>${source?`<p>${e(source.authors.join(' and '))}. <em>${e(source.title)}</em>. ${e(source.journal)}. DOI: ${e(source.doi)}. ${e(source.license)} (${e(source.license_url)}).</p><p>${e(source.adaptation)}</p>`:'<p>User-supplied data; published source unverified.</p>'}
  <h2>Evidence appendix</h2><p>Click evidence links above to inspect the uploaded values and source locator. Hashes identify the normalised CSV text.</p>
  ${evidence.map(r=>`<article id="${anchors.get(r.evidence_id)}" class="record"><h3>${anchors.get(r.evidence_id).replace('evidence-','E')} · ${e(r.filename)} · record ${e(r.record_number)}</h3><p>${e(r.origin)} · ${e(r.source_locator||'Source not verified')}</p><small class="mono">SHA-256: ${e(r.file_sha256)}</small><dl>${Object.entries(r.raw_fields).map(([key,v])=>`<dt>${e(key)}</dt><dd>${e(v===''?'Blank in source':v)}</dd>`).join('')}</dl></article>`).join('')}
  </body></html>`
}
export function downloadReport(report,format) {
  const json = format==='json'
  const data = json ? JSON.stringify(report,null,2) : reportHtml(report)
  const blob = new Blob([data], {type:json?'application/json':'text/html;charset=utf-8'})
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href=url
  link.download=`Emulixa_${report.comparison.reference_id}_vs_${report.comparison.comparator_id}.${format}`
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}
