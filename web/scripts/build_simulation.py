"""연구 폴더의 기존 계산기를 실행해 전체 v1을 표준 출력으로만 전달한다.

이 파일은 로컬 유지보수용이다. 웹 앱이나 빌드에는 Python과 연구 자료가 필요 없다.
공개 필드 선별 및 파일 저장은 전체 계약을 검증한 뒤 Node에서만 수행한다.
"""

import json
import math
import subprocess
import sys
from pathlib import Path


# 72시간 비교는 재고가 다르므로 168시간 결과를 잘라서 만들 수 없다.
CASES = {
    "CONT168_FULL": ("CONT168", 24, None),
    "CONT168_FIRST72": ("CONT168", 72, 72),
    "DEC2024": ("DEC2024", 24, None),
    "MAR2026": ("MAR2026", 24, None),
    "APR2026": ("APR2026", 24, None),
}
FLOW_FIELDS = [
    "hour", "grid_kwh", "pv_direct_kwh", "ess_kwh", "generator_kwh", "unserved_kwh",
    "pv_charge_kwh", "grid_charge_kwh", "pv_unused_kwh", "units", "fuel_used_l",
    "fuel_left_l", "soc_kwh",
]


def load_inputs(root):
    """연구 환경이 관리하는 입력으로 시간표, 대표일 수요와 대표일 일사 출력을 만든다."""
    import pandas as pd
    from src.analysis.outage_schedule import build_outage_schedule
    from src.preprocessing import classify_outages, restore_outage_datetimes
    from src.preprocessing.outage_paths import RAW_OUTAGE_CSV
    from src.preprocessing.solar_profile import daily_output_per_kw, pick_typical_day
    from src.simulation.critical_load_profile import build_facility_day

    raw = pd.read_csv(RAW_OUTAGE_CSV, dtype="string", keep_default_na=False,
                      na_values=[""], skip_blank_lines=False)
    schedule = build_outage_schedule(classify_outages(restore_outage_datetimes(raw)))
    solar = root / "data/shared/raw/renewable/solar/2023_06_30_western_power_solar_hourly.csv"
    days = daily_output_per_kw(pd.read_csv(solar, encoding="cp949"))
    day = days.loc[pick_typical_day(days)]

    facilities = build_facility_day().set_index("clock_hour")
    profiles = {
        hour: {key: float(row[key + "_kw"]) for key in ("military", "hospital", "high_school")}
        for hour, row in facilities.iterrows()
    }
    return schedule, day, profiles


def condition(args):
    """시간별 원래 정밀도를 유지하고 마지막 차단 이후의 외부 충전량을 별도로 센다."""
    from src.simulation.ess_dispatch import simulate, summarize

    table, ess = args["table"], args["ess"]
    result = simulate(**args)
    for key in ("hour", "grid_on"):
        if result[key].tolist() != table[key].tolist():
            raise ValueError(f"운전 결과의 {key} 순서가 입력과 다릅니다.")
    if result.demand_kwh.tolist() != table.demand_kw.tolist():
        raise ValueError("한 시간 구간의 수요가 입력과 다릅니다.")

    summary = summarize(result)
    last_off = result.loc[result.grid_on.eq(0), "hour"].max()
    summary["post_outage_grid_charge_kwh"] = result.loc[
        result.hour > last_off, "grid_charge_kwh"
    ].sum()
    return {
        "ess_enabled": ess.capacity_kwh > 0,
        "grid_charge_allowed": args["grid_charge"],
        "initial_soc_kwh": ess.capacity_kwh * ess.initial_share,
        "series": result[FLOW_FIELDS].to_dict("records"),
        "summary": summary,
    }


def experiment(schedule, day, profiles, scenario, fuel_hours, first_hours):
    """복전 행을 포함한 공통 시간표를 만들고 조건별로 같은 초기 재고를 사용한다."""
    from src.simulation.joint_inputs import build_joint_inputs

    inputs = build_joint_inputs(schedule, day, scenario, fuel_hours=fuel_hours,
                                first_hours=first_hours, start_clock_hour=0, demand_case="base")
    base = inputs["A"]
    table = base["table"]
    keys = ["hour", "grid_on", "demand_kw"]
    for mode, args in inputs.items():
        if args["fuel_l"] != base["fuel_l"] or not args["table"][keys].equals(table[keys]):
            raise ValueError(f"{scenario} {mode}의 공통 시간표 또는 초기 재고가 다릅니다.")

    timeline = [
        dict(hour=row.hour, clock_hour=row.hour % 24, grid_on=row.grid_on,
             demand_kw=row.demand_kw, facilities_kw=profiles[row.hour % 24])
        for row in table.itertuples(index=False)
    ]
    modes = {mode: condition(args) for mode, args in inputs.items()}
    # 전체 v1에는 원자료 일사 열을 담지 않는다. 선별 전에 공급·충전·잉여 합을 대조한다.
    for mode, run in modes.items():
        for row, power in zip(run["series"], inputs[mode]["table"].pv_kw, strict=True):
            pv = row["pv_direct_kwh"] + row["pv_charge_kwh"] + row["pv_unused_kwh"]
            if not math.isclose(pv, power, abs_tol=1e-6, rel_tol=0):
                raise ValueError(f"{scenario} {mode} 태양광 입력과 배분량이 다릅니다.")
    return {
        "scenario_id": scenario,
        "source_type": schedule.loc[schedule.scenario_id == scenario, "source_type"].iloc[0],
        "hours": len(table),
        "outage_hours": int(table.grid_on.eq(0).sum()),
        "fuel_hours": fuel_hours,
        "initial_fuel_l": base["fuel_l"],
        "timeline": timeline,
        "conditions": modes,
    }


def build(root):
    """지정된 로컬 연구 저장소의 분석 함수만 사용한다. 원본과 노트북은 수정하지 않는다."""
    root = root.resolve()
    if not (root / "src/simulation/joint_inputs.py").is_file():
        raise ValueError("연구 저장소의 최상위 폴더를 지정하세요.")
    commit = subprocess.check_output(["git", "-C", str(root), "rev-parse", "HEAD"], text=True).strip()
    if subprocess.check_output(["git", "-C", str(root), "status", "--porcelain", "--", "src", "data"]):
        print("주의 · 연구 코드 또는 데이터에 로컬 변경이 있습니다. HEAD와 차이를 확인하세요.", file=sys.stderr)
    sys.path.insert(0, str(root))
    from src.simulation.ess_dispatch import Ess
    from src.simulation.joint_inputs import PV_KW

    schedule, day, profiles = load_inputs(root)
    ess = Ess()
    if ess.minimum_share != 0:
        raise ValueError("전체 v1은 ESS 최소 잔량 0%를 가정합니다.")
    return {
        "schema_version": "1.0",
        "source_commit": commit,
        "settings": {
            "start_clock_hour": 0, "step_hours": 1, "demand_case": "base",
            "pv_profile_date": day.name.date().isoformat(), "pv_capacity_kw": PV_KW,
            "ess_capacity_kwh": ess.capacity_kwh, "ess_power_kw": ess.power_kw,
            "ess_initial_share": ess.initial_share, "charge_efficiency": ess.charge_efficiency,
            "discharge_efficiency": ess.discharge_efficiency,
        },
        "cases": {name: experiment(schedule, day, profiles, *spec) for name, spec in CASES.items()},
    }


if __name__ == "__main__":
    try:
        if len(sys.argv) != 2:
            raise ValueError("연구 저장소 경로 하나가 필요합니다.")
        # NaN, Infinity를 포함한 불완전한 결과는 JSON으로 넘기지 않는다.
        payload = json.dumps(build(Path(sys.argv[1])), allow_nan=False, separators=(",", ":"))
    except ModuleNotFoundError as exc:
        sys.exit(f"Python 모듈 {exc.name}을 찾을 수 없습니다. 연구용 환경을 확인하세요.")
    except FileNotFoundError as exc:
        sys.exit(f"필요한 파일을 찾을 수 없습니다. {Path(exc.filename).name}")
    except (ValueError, KeyError, subprocess.CalledProcessError) as exc:
        sys.exit(f"연구 입력 및 계산을 확인하세요. {exc}")
    print(payload)
