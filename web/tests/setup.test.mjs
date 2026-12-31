import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {calculate, change, prepare, controlState} from '../src/simulation/dispatch.ts'
import {profiles} from '../src/simulation/solarProfiles.ts'
const {cases}=JSON.parse(readFileSync(new URL('../public/data/comparison.v2.json',import.meta.url)))
const base=cases.CONT168_FULL, annual='annual_mean'
test('시작 전 B의 태양광과 ESS는 자정에도 독립적으로 설정, 시작 후 야간에는 잠금',()=>{
  const control=(edits,mode='B1',before=true)=>controlState(base,annual,edits,mode,0,before)
  assert(control([])('solar').checked)
  assert(!control([])('solar').lock)
  const noPV=prepare(base,annual,[],'B1','solar',false)
  assert(!control(noPV)('solar').checked)
  assert(!control(noPV)('ess').lock)
  const neither=prepare(base,annual,noPV,'B1','ess',false)
  const solarOnly=prepare(base,annual,neither,'B1','solar',true)
  assert(!control(solarOnly)('ess').checked)
  assert(control(solarOnly)('solar').checked)
  for(const k of ['ess','solar']){
    assert(control(solarOnly,'B1',false)(k).lock)
    assert(control(solarOnly,'A',true)(k).lock)
  }
  assert(control(solarOnly)('grid').lock)
  assert(!controlState(cases.MAR2026,annual,[],'B2',0,true)('grid').lock)
  assert.equal(calculate(base,annual,solarOnly).conditions.B1.series[0].pv_direct_kwh,0)
})
test('5개 정전 일정과 6개 대표일에서 ESS 초기 OFF가 B1·B2에 유지된다',()=>{
  for(const data of Object.values(cases))for(const key of Object.keys(profiles)){
    const seed=prepare(data,key,[],'B2','ess',false)
    const calc=calculate(data,key,seed)
    for(const mode of ['B1','B2']){
      const rows=calc.conditions[mode].series
      assert(rows.some(r=>r.pv_direct_kwh>0))
      for(const r of rows){
        assert.equal(r.ess_kwh+r.pv_charge_kwh+r.grid_charge_kwh,0)
        assert.equal(r.soc_kwh,2400)
        if(!data.timeline[r.hour].grid_on)assert.equal(r.grid_kwh,0)
        assert.equal(r.pv_direct_kwh,data.timeline[r.hour].grid_on?0:Math.min(data.timeline[r.hour].demand_kw,profiles[key].kw[r.hour%24]))
      }
    }
  }
})
test('일시정지와 되감기로 OFF가 해제되지 않고 사용자가 직접 켠 구간부터만 재가동한다',()=>{
  const seed=prepare(base,annual,[],'B1','ess',false)
  const user={at:0,key:'ess',mode:'B1',on:true}
  assert.deepEqual(change(base,annual,seed,user),seed)
  const later=change(base,annual,seed,{...user,at:12})
  const {B1,B2}=calculate(base,annual,later).conditions
  assert(B1.series.slice(0,12).every(r=>r.soc_kwh===2400))
  assert(B1.series[12].pv_charge_kwh>0)
  assert(B2.series.every(r=>r.soc_kwh===2400))
  const rewind=change(base,annual,later,{at:4,key:'generator',mode:'B1',on:false})
  assert(calculate(base,annual,rewind).conditions.B1.series.every(r=>r.soc_kwh===2400))
})
