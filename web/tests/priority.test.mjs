import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { change, calculate } from '../src/simulation/dispatch.ts'
import { profiles } from '../src/simulation/solarProfiles.ts'
import { initialSelection, selection } from '../src/simulation/selectors.ts'

const {cases}=JSON.parse(readFileSync(new URL('../public/data/comparison.v2.json',import.meta.url)))
const march=cases.MAR2026
const near=(a,b)=>assert(Math.abs(a-b)<1e-6, a+' != '+b)
const order=(at,on,mode='B2')=>({mode,at,key:'generatorFirst',on})

test('반복 정전에서 B2 기본 적용, 45시 충전 → 49시 완충 → 56시 저장 전력 공급',()=>{
  for(const [id,base] of Object.entries(cases)){
    assert.equal(selection(initialSelection,{type:'case',id}).pair,base.hours===base.outage_hours?'A-B1':'A-B2')
  }
  const {B1,B2}=calculate(march,'annual_mean',[]).conditions
  for(const t of [45,46,47]){
    const row=B2.series[t]
    near(row.grid_charge_kwh,800)
    near(row.grid_kwh,march.timeline[t].demand_kw)
    near(B1.series[t].grid_charge_kwh,0)
  }
  const fill=B2.series[48]
  near(fill.soc_kwh,3000)
  near(fill.grid_charge_kwh,(3000-B2.series[47].soc_kwh)/.95)
  for(let t=49;t<56;t++){
    const row=B2.series[t]
    near(row.grid_charge_kwh+row.pv_charge_kwh+row.ess_kwh+row.generator_kwh,0)
    near(row.grid_kwh,march.timeline[t].demand_kw)
    near(row.soc_kwh,3000)
  }
  const back=B2.series[56]
  near(back.grid_kwh+back.grid_charge_kwh+back.generator_kwh,0)
  assert(back.ess_kwh>0 && back.pv_direct_kwh>0 && back.soc_kwh<3000)
})
test('지정 시각 이후에만 선택한 조건의 발전기 우선, 외부망 복전 규칙과 이전 설정 유지',()=>{
  const profile='annual_mean'
  const edits=change(march,profile,[],order(56,true))
  const before=calculate(march,profile,[]).conditions
  const after=calculate(march,profile,edits).conditions
  assert.deepEqual(before.B1,after.B1)
  assert.deepEqual(before.A,after.A)
  assert.deepEqual(before.B2.series.slice(0,56),after.B2.series.slice(0,56))
  const flow=after.B2.series[56]
  near(flow.ess_kwh,0)
  near(flow.generator_kwh,before.B2.series[56].ess_kwh)
  near(flow.soc_kwh,3000)
  assert(flow.fuel_used_l>0)
  const resumed=calculate(march,profile,change(march,profile,edits,order(57,false))).conditions.B2
  assert(resumed.series[57].ess_kwh>0)
  assert.deepEqual(change(march,profile,edits,order(57,true,'A')),edits)
  assert.deepEqual(change(march,profile,edits,order(96,false)),edits)
})
test('발전기 연료가 한 시간 중간에 고갈되면 ESS로 부족분을 채우고 끈 전원은 건너뛴다',()=>{
  const base={...cases.CONT168_FULL,initial_fuel_l:35}
  const first=order(0,true,'B1')
  const run=(edits)=>calculate(base,'annual_mean',[first,...edits]).conditions.B1.series[0]
  const flow=run([])
  assert(flow.ess_kwh>0 && flow.generator_kwh>0)
  near(flow.fuel_left_l,0)
  near(flow.generator_kwh+flow.ess_kwh,base.timeline[0].demand_kw)
  const disabled=run([{...first,key:'generator',on:false}])
  near(disabled.ess_kwh,base.timeline[0].demand_kw)
  near(disabled.fuel_left_l,35)
})
test('모든 대표일·정전 시나리오에서 발전기 우선 모드도 에너지 보존과 충방전 한도 준수',()=>{
  for(const base of Object.values(cases)) for(const key of Object.keys(profiles)){
    const result=calculate(base,key,[order(0,true,'B1'),order(0,true,'B2')])
    for(const mode of ['B1','B2']){
      let fuel=base.initial_fuel_l,soc=2400
      for(const r of result.conditions[mode].series){
        const t=base.timeline[r.hour], charge=r.grid_charge_kwh+r.pv_charge_kwh
        assert(charge<=800+1e-6 && r.ess_kwh<=800 && r.generator_kwh<=800)
        assert(!charge||!r.ess_kwh)
        if(t.grid_on)near(r.ess_kwh+r.generator_kwh+r.pv_direct_kwh,0)
        if(!t.grid_on||mode==='B1')near(r.grid_charge_kwh,0)
        if(soc>=3000-1e-6)near(charge,0)
        near(t.demand_kw,r.grid_kwh+r.ess_kwh+r.generator_kwh+r.pv_direct_kwh+r.unserved_kwh)
        soc+=charge*.95-r.ess_kwh/.95
        fuel-=r.fuel_used_l
        assert(soc>=-1e-6 && soc<=3000+1e-6 && fuel>=-1e-6)
        near(r.soc_kwh,soc)
        near(r.fuel_left_l,fuel)
      }
    }
  }
})
