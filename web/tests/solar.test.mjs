import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { calculate, change, controlState } from '../src/simulation/dispatch.ts'
import { profiles } from '../src/simulation/solarProfiles.ts'
import { validateComparison } from '../src/simulation/comparison.ts'
const original = JSON.parse(readFileSync(new URL('../public/data/comparison.v2.json', import.meta.url)))
const continuous = original.cases.CONT168_FULL
const cycle = original.cases.MAR2026
const avg = 'summer_mean'
const edit = (at,key,on,mode='B1') => ({ at,key,on,mode })
const near = (v,x) => assert(Math.abs(v-x)<1e-6, v+' vs '+x)

test('대표일은 24시간이며 정상 조작의 모든 조건은 원래의 공급·재고·요약 검증을 통과한다',()=>{
  for(const [key,p] of Object.entries(profiles)) {
    assert.equal(p.kw.length,24)
    near(p.kw.reduce((a,b)=>a+b,0),p.kwh)
    if(p.level==='mean')assert(Math.abs(p.kwh/p.mean-1)<=.02)
    if(p.season==='summer')assert([6,7,8].includes(+p.date.slice(5,7)))
    if(p.season==='winter')assert([12,1,2].includes(+p.date.slice(5,7)))
    const cases = Object.fromEntries(Object.entries(original.cases).map(([id,base])=>[id,calculate(base,key,[])]))
    validateComparison({...original,cases})
  }
})
test('연간 평균은 기존 Python 내보내기와 모든 시간에 일치하고 저발전은 기존 3월 검산을 재현한다',()=>{
  for(const base of Object.values(original.cases)) {
    const data = calculate(base,'annual_mean',[])
    for(const [mode,run] of Object.entries(data.conditions)){
      const old=base.conditions[mode]
      near(run.held_hours,old.held_hours)
      for(const [k,v] of Object.entries(run.totals))near(v,old.totals[k])
      run.series.forEach((row,i)=>{for(const [k,v] of Object.entries(row)) near(v,old.series[i][k])})
    }
  }
  const low=calculate(cycle,'annual_low',[]).conditions
  assert.equal((low.B1.totals.served_share*100).toFixed(1),'73.2')
  near(low.B2.totals.served_share,1)
})
test('일조 시간과 모드, 반복 정전, 마지막 시점에 따라 스위치를 잠근다',()=>{
  for(const [key,p] of Object.entries(profiles)) {
    for(let t=0;t<48;t++){
      const state=controlState(continuous,key,[],'B1',t)
      const day=p.kw[t%24]>1e-6
      assert.equal(state('solar').checked,day)
      assert.equal(!state('solar').lock,day)
      assert.equal(!state('ess').lock,day)
      assert(state('grid').lock)
      assert(!state('generator').lock)
      for(const k of ['solar','ess'])assert(controlState(cycle,key,[],'A',t)(k).lock)
    }
    for(const device of ['solar','generator','grid','ess'])assert(controlState(cycle,key,[],'B1',96)(device).lock)
  }
  assert.deepEqual(change(continuous,avg,[],edit(1,'solar',false)),[])
  assert.deepEqual(change(continuous,avg,[],edit(1,'grid',true)),[])
  assert.deepEqual(change(continuous,avg,[],edit(1,'ess',false)),[])
})
test('정전 중 외부망을 켜도 공급은 복전부터 가능하며 B2만 외부 충전한다',()=>{
  const one=change(cycle,avg,[],edit(44,'grid',false))
  const two=change(cycle,avg,one,edit(44,'grid',true))
  assert(controlState(cycle,avg,one,'B2',44)('ess').lock)
  assert(!controlState(cycle,avg,two,'B2',44)('ess').lock)
  const off=calculate(cycle,avg,one)
  const on=calculate(cycle,avg,two)
  for(const mode of ['A','B1','B2']){
    assert.equal(off.conditions[mode].series[45].grid_kwh,0)
    assert.equal(off.conditions[mode].series[45].grid_charge_kwh,0)
    assert.equal(on.conditions[mode].series[44].grid_kwh,0)
    assert(on.conditions[mode].series[45].grid_kwh>0)
    assert.equal(on.conditions[mode].series[45].grid_charge_kwh>0,mode==='B2')
  }
  assert.equal(on.outage_hours,cycle.outage_hours)
  assert(off.outage_hours>cycle.outage_hours)
})
test('ESS 정지 시 잔량 보존, 태양광과 발전기를 끄면 공급 중단, 다시 켜면 다음 구간에 복구',()=>{
  let edits=[]
  for(const e of [edit(12,'ess',false),edit(12,'solar',false),edit(12,'generator',false),edit(13,'solar',true)])edits=change(continuous,avg,edits,e)
  const {B1:run,A}=calculate(continuous,avg,edits).conditions
  const baseline=calculate(continuous,avg,[]).conditions
  assert.deepEqual(A,baseline.A)
  assert.deepEqual(run.series.slice(0,12),baseline.B1.series.slice(0,12))
  near(run.series[12].unserved_kwh,continuous.timeline[12].demand_kw)
  near(run.series[12].fuel_left_l,run.series[11].fuel_left_l)
  assert(run.series[13].pv_direct_kwh>0)
  for(const row of run.series.slice(12))near(row.soc_kwh,run.series[11].soc_kwh)
  assert.equal(change(continuous,avg,edits,edit(11,'generator',false)).length,1)
})
test('수동 운전 후에도 수요, 잔량, 전력 수지가 매시간 일치한다',()=>{
  for(const base of [cycle,continuous]){
    let edits=[]
    for(let t=0;t<base.hours;t+=3){
      const device=['solar','ess','grid','generator'][(t/3)%4]
      edits=change(base,avg,edits,edit(t,device,(t%24)>=12))
    }
    const next=calculate(base,avg,edits)
    for(const run of Object.values(next.conditions)){
      let fuel=base.initial_fuel_l,soc=run.initial_soc_kwh
      for(const row of run.series){
        near(row.ess_kwh+row.generator_kwh+row.grid_kwh+row.pv_direct_kwh+row.unserved_kwh,base.timeline[row.hour].demand_kw)
        soc+=(row.grid_charge_kwh+row.pv_charge_kwh)*.95-row.ess_kwh/.95
        fuel-=row.fuel_used_l
        near(row.soc_kwh,soc)
        near(row.fuel_left_l,fuel)
        assert(soc>=-1e-6 && soc<=3000+1e-6 && fuel>=-1e-6)
      }
    }
  }
})
