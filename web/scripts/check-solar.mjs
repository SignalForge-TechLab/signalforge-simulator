import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { profiles } from '../src/simulation/solarProfiles.ts'
import { calculate } from '../src/simulation/dispatch.ts'
const ref = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const {cases} = JSON.parse(readFileSync(new URL('../public/data/comparison.v2.json', import.meta.url)))
let maxError = 0, count = 0, n = 0
function check(value, expected, label) {
  if (typeof value === 'boolean') return assert.equal(value, expected)
  const delta = Math.abs(value - expected)
  assert(delta <= 1e-6, label + ' ' + value + ' / ' + expected)
  maxError = Math.max(delta, maxError)
}
for (const key of Object.keys(profiles)) {
  for (const [id,base] of Object.entries(cases)) {
    const data = calculate(base, key, [])
    for (const [mode,run] of Object.entries(data.conditions)) {
      const {rows, summary} = ref[key][id][mode]
      assert.equal(run.series.length, rows.length)
      run.series.forEach((row,i) => {
        for(const [k,v] of Object.entries(row)) check(v, rows[i][k], [key,id,mode,i,k])
        count++
      })
      for(const k of ['held_hours','held_to_end']) check(run[k],summary[k],k)
      for(const [k,v] of Object.entries(run.totals)) check(v, summary[k],k)
      n++
    }
    if(id==='CONT168_FULL') console.log(key,'B1',data.conditions.B1.held_hours, data.conditions.B1.totals.served_share)
    if(id==='MAR2026') console.log(key,'MAR',data.conditions.B1.totals.served_share, data.conditions.B2.totals.served_share)
  }
}
console.log({n,count,maxError})
