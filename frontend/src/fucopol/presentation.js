export const human = s => s.replace(/_/g, ' ')
export function valueText(value, digits = 2) {
  if (value === null || value === undefined) return 'Not reported / not calculated'
  if (typeof value !== 'number') return String(value)
  return new Intl.NumberFormat('en-GB', { maximumFractionDigits: digits }).format(value)
}
export const signed = v => typeof v === 'number' && v > 0 ? '+' + valueText(v) : valueText(v)
export const outcome = o => o === 'pass' ? 'Passed' : o === 'fail' ? 'Failed' : human(o || 'not reported')

export const metricLabel = key => ({ viscosity_pa_s: "Apparent viscosity", g_prime_pa: "Storage modulus G′", g_double_prime_pa: "Loss modulus G″" })[key] || human(key)
