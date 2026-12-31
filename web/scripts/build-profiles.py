"""공유 원본을 로컬에서 읽고 대표일 6개와 독립 검증용 운전 결과를 만든다."""
import argparse
import json
import sys
from pathlib import Path

import pandas as pd

parser = argparse.ArgumentParser()
parser.add_argument("research", type=Path)
parser.add_argument("--oracle", type=Path, help="웹에 넣지 않을 임시 검산 파일 경로")
args = parser.parse_args()
sys.path.insert(0, str(args.research.resolve()))
from src.preprocessing.solar_profile import daily_output_per_kw, pick_typical_day
from src.simulation.ess_dispatch import simulate, summarize, Ess, NO_ESS

web = Path(__file__).resolve().parents[1]
raw = args.research / 'data/shared/raw/renewable/solar/2023_06_30_western_power_solar_hourly.csv'
daily = daily_output_per_kw(pd.read_csv(raw, encoding="cp949")).dropna().sort_index()
assert list(daily.columns) == list(range(24)) and daily.index.is_unique
cases = json.loads((web / 'public/data/comparison.v2.json').read_text())['cases']
profiles, checks = {}, {}
for season, months in {"annual": range(1, 13), "summer": (6, 7, 8), "winter": (12, 1, 2)}.items():
    frame = daily[daily.index.month.isin(months)] * 1500
    totals = frame.sum(axis=1)
    q10 = totals.quantile(.10)
    for level, date in {"mean": pick_typical_day(frame), "low": (totals - q10).abs().idxmin()}.items():
        key = season + "_" + level
        power = frame.loc[date].tolist()
        assert all(0 <= kw <= 1500 for kw in power)
        profiles[key] = dict(season=season, level=level, count=len(frame), date=str(date.date()),
                             mean=totals.mean(), q10=q10, kwh=sum(power), kw=power)
        print(key, len(frame), date.date(), *(round(x, 3) for x in [totals.mean(), q10, sum(power)]),
              [hour for hour, kw in enumerate(power) if kw > 0])
        if not args.oracle:
            continue
        checks[key] = {}
        for name, case in cases.items():
            checks[key][name] = {}
            data = pd.DataFrame(case["timeline"])[["hour", "demand_kw", "grid_on"]]
            for mode in ("A", "B1", "B2"):
                data['pv_kw'] = [0 if mode == 'A' else power[i % 24] for i in data.hour]
                result = simulate(data, ess=NO_ESS if mode == 'A' else Ess(),
                                  fuel_l=case['initial_fuel_l'], grid_charge=mode == 'B2')
                stat = summarize(result)
                last = result.index[result.grid_on.eq(0)].max()
                stat['post_outage_grid_charge_kwh'] = result.loc[result.hour.gt(last), 'grid_charge_kwh'].sum()
                cols = list(case['conditions']['A']['series'][0])
                checks[key][name][mode] = dict(rows=result[cols].to_dict('records'), summary=stat)

assert profiles['annual_mean']['date'] == '2017-08-09'
dest = web / 'src/simulation/solarProfiles.ts'
dest.write_text("// 한국서부발전 영암, 1,500 kW 환산 · scripts/build-profiles.py로 재생성\n"
                + "export const profiles = " + json.dumps(profiles, indent=2, allow_nan=False) + "\n")
if args.oracle:
    args.oracle.write_text(json.dumps(checks, allow_nan=False, default=lambda v: v.item()))
