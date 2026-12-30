import { useRef } from 'react'
import { Icon } from './Icon'

export function Header() {
  const dialog = useRef<HTMLDialogElement>(null)
  return (
    <header>
      <div className="brand">
        <svg viewBox="0 0 34 26" height="26" width="34" aria-hidden="true" fill="currentColor">
          <path d="M0 20 8 6h7L7 20z M8 25 22 1h7L15 25z M19 25l8-14h7l-8 14z" />
        </svg>
        SignalForge
      </div>
      <h1>전력 자립 비교</h1>
      <div className="scenario"><Icon name="layers" />연속 정전 · 168시간</div>
      <button className="about" aria-label="실험 조건과 출처" onClick={() => dialog.current?.showModal()}>
        <Icon name="info" size={22} />
      </button>
      <dialog ref={dialog} aria-labelledby="info-title">
        <div className="line">
          <h2 id="info-title">실험 조건과 출처</h2>
          <button aria-label="닫기" onClick={() => dialog.current?.close()}><Icon name="close" /></button>
        </div>
        <p>가상 구역 세 곳의 필수 수요를 합산해 외부 전력이 168시간 연속 차단되는 상황을 계산했습니다. 초기 연료는 두 조건 모두 24시간분입니다. 화면 아래 시간 차이는 B1과 A가 첫 공급 부족을 겪기까지 걸린 시간의 차이입니다.</p>
        <p>A는 400kW 발전기 3대 중 최대 2대를 가동합니다. B1은 태양광 1,500kW와 ESS 3,000kWh(출력 800kW, 초기 80%)를 더합니다. 충전과 방전 효율은 각각 95%입니다.</p>
        <p>잔량은 선택한 순간의 값입니다. 미공급량은 다음 한 시간에 충족하지 못한 필수 수요입니다. 처음 부족해진 뒤에도 일조량에 따라 공급이 회복될 수 있습니다.</p>
        <p>시설별 수요는 가상값입니다. 부족 여부는 구역 합계로 판정하며 실제 시설의 단전 시점을 뜻하지 않습니다.</p>
        <ul>
          <li><a href="https://doi.org/10.1038/s41597-020-00712-x">Miller 외 · BDG2</a> 병원과 학교 자료를 정규화하고 가상 수요로 환산했습니다. 파생 수요표는 <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>입니다.</li>
          <li><a href="https://www.data.go.kr/data/15025486/fileData.do">한국서부발전 태양광 발전 현황</a>의 2017년 8월 9일 출력을 설비 용량에 맞춰 환산했습니다.</li>
          <li><a href="https://www.generac.com/globalassets/products/business/stationary-generators/diesel-industrial-generators/spec-sheets/md400-400kw-diesel-generator-mps-specsheet.pdf#page=5">Generac MD400</a>의 부하별 연료 소비량을 적용했습니다.</li>
        </ul>
      </dialog>
    </header>
  )
}
