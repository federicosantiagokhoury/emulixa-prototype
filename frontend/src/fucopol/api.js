// Local development contract; never sends lab data to an external service.
const base = import.meta.env.VITE_EMULIXA_API_URL || 'http://127.0.0.1:8765'

export const expectedFiles = ['formulations.csv', 'rheology.csv', 'screening_runs.csv']

async function request(path, body) {
  let response
  try {
    response = await fetch(base + path, body === undefined ? undefined : {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch {
    throw new Error('Cannot connect to the local Python service. Run server.py and try again.')
  }
  const data = await response.json()
  if (!response.ok && response.status !== 422) {
    throw new Error(data.error || 'The request failed.')
  }
  return data
}

export const loadSample = () => request('/sample-files')
export const ingest = files => request('/ingest', { files })
export const compare = selection => request('/compare', selection)
export const report = selection => request('/report', selection)
