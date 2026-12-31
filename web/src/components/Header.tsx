import { useRef, type ReactNode } from 'react'
import mapLicense from 'maplibre-gl/LICENSE.txt?url&no-inline'
import type { Lighting } from '../map/power'
import { Icon } from './Icon'

export function Header({ lighting, onLighting, reset, children }: { reset: () => void; children: ReactNode; lighting: Lighting; onLighting: (mode: Lighting) => void }) {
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
      {children}
      <div className="theme" role="group" aria-label="지도 밝기와 스타일">
        {([['auto', '자동', 'clock'], ['day', '주간', 'sun'], ['night', '야간', 'moon']] as const)
          .map(([mode, label, icon]) => (
            <button type="button" key={mode} data-light={mode} aria-pressed={lighting === mode}
              title={mode === 'auto' ? '실험 시각에 따라 자동 전환' : mode === 'day' ? '주간 캠퍼스 고정' : '야간 네온 고정'}
              onClick={() => onLighting(mode)}><Icon name={icon} size={15} />{label}</button>
          ))}
      </div>
      <button className="about" aria-haspopup="dialog" aria-label="실험 조건과 출처" onClick={() => dialog.current?.showModal()}>
        <Icon name="info" size={22} />
      </button>
      <dialog ref={dialog} aria-labelledby="info-title">
        <div className="line">
          <h2 id="info-title">실험 조건과 출처</h2>
          <button aria-label="닫기" onClick={() => dialog.current?.close()}><Icon name="close" /></button>
        </div>
        <button className="reset-demo" onClick={() => { dialog.current?.close(); reset() }}>
          <Icon name="reset" size={17} />첫 화면으로 돌아가기
        </button>
        <p>연속 정전은 168시간(연료 24시간분)과 72시간(연료 72시간분)으로 나눠 계산했습니다. 반복 정전은 세 달에서 각각 선택한 96시간 중 광역 정전 구간에 외부 전력이 끊긴다고 가정하며 초기 연료는 24시간분입니다.</p>
        <p><strong>A · 정전 + 예비 발전기</strong><br/>400kW 예비 발전기 3대 중 최대 2대를 가동합니다.</p>
        <p><strong>B · 정전 + 예비 발전기 + 태양광 + ESS</strong><br/>A에 태양광 1,500kW와 ESS 3,000kWh(출력 800kW, 초기 80%)를 더합니다. 기본은 태양광만으로 충전합니다. 반복 정전에서는 복전 중 외부 전력으로도 충전할 수 있습니다. 충전과 방전 효율은 각각 95%입니다.</p>
        <p><strong>태양광 발전 가정</strong>　전남 영암의 2017~2020년 발전 기록에서 평균에 가까운 2017년 8월 9일을 대표일로 골랐습니다. 모든 시나리오에서 이 하루의 시간별 출력을 매일 반복했습니다. 흐린 날이 이어지면 공급률이 달라질 수 있습니다.</p>
        <p>첫 피격 장면이 끝나거나 건너뛰기를 누르면 0시간부터 자동 재생합니다. 장면 중 Esc를 누르면 0시간에서 멈춥니다. 피격 장면을 다시 본 뒤에는 재생 버튼으로 이어 보세요.</p>
        <p>재생 1배속은 1초에 모의 1시간입니다. 스페이스로 재생하거나 멈출 수 있습니다. 첫 공급 부족 시간, 정전·복전 구간이나 시설 수요 막대를 누르면 해당 구간으로 이동합니다.</p>
        <p>잔량은 선택한 순간의 값입니다. 미공급량은 다음 한 시간에 충족하지 못한 필수 수요입니다. 처음 부족해진 뒤에도 일조량에 따라 공급이 회복될 수 있습니다.</p>
        <p>시설별 수요는 가상값입니다. 부족 여부는 구역 합계로 판정하며 실제 시설의 단전 시점을 뜻하지 않습니다.</p>
        <p>시설이나 이름표를 선택하면 해당 시설의 수요와 구역 내 비중을 볼 수 있습니다. 에너지 센터는 두 조건의 공급원과 충전량을 비교합니다. 구역 현황 아래의 전체 결과 버튼에서 기간 합계를 확인하세요. 자동 모드에서는 실험 시각에 맞춰 지도가 바뀝니다. 05~08시에는 차츰 밝아지고 17~20시에는 노을을 거쳐 밤이 됩니다. 주간이나 야간을 선택하면 지도 스타일만 고정됩니다. 지도에서 빨간 경고등은 시설 공급 중단을 뜻합니다. 전선은 시설에 보낸 양에 비례해 색을 섞습니다. 태양광은 금색, ESS는 청록색, 외부망은 파란색, 발전기는 은회색입니다. 지도는 직접 구성한 가상 배치이며 실제 위치를 사용하지 않습니다.</p>
        <p><strong>지도에서 보는 전력</strong>　지도 위에서 두 비교 조건 중 하나를 선택하세요. 원형 불빛은 해당 구간에 부하로 전달된 전력의 방향을 표현합니다. 녹색은 정상, 주황은 부분 공급, 빨강은 공급 중단입니다. 세 시설의 표시색은 구역 공급 상태를 공통으로 나타냅니다. 시설별 실제 배분과 전선의 위치, 전류 속도는 추정하지 않습니다.</p>
        <p><strong>가상 피격 장면</strong>　외곽이 순서대로 무너지고 재생 중에도 드론과 추가 피격이 나타납니다. 피해 흔적을 끄면 불길과 비행 효과도 멈춥니다. 모두 무음 연출입니다. 피격 위치나 건물 피해를 예측하지 않습니다. 주변 동네의 조명은 외부망 상태에 따라 바뀌며 실제 정전 범위를 뜻하지 않습니다. 주변 건물과 가로등은 전력 수요에서 제외합니다.</p>
        <p>지도 오른쪽에서 3D 전경을 누르면 중앙 네 구역과 주변 피해를 함께 볼 수 있습니다. 피해 흔적은 따로 켜고 끌 수 있습니다. PC에서는 시간 이동 옆 그래프 버튼으로 작은 그래프를 열고 지표를 바꿀 수 있습니다. 그래프를 끌면 같은 시각의 지도와 두 조건을 확인할 수 있습니다.</p>
        <ul>
          <li><a href="https://energy-map.info/en/datasets/0f8f9882-1fb2-47c6-81dc-31fbad914f16">DiXi Group · Energy Map</a>의 무료 우크라이나어 정전 자료를 번역·집계해 반복 정전 일정을 재구성했습니다. 가상 시설의 실제 정전 이력을 뜻하지 않습니다.</li>
          <li><a href="https://doi.org/10.1038/s41597-020-00712-x">Miller 외 · BDG2</a> 병원과 학교 자료를 정규화하고 가상 수요로 환산했습니다. 파생 수요표는 <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>입니다.</li>
          <li><a href="https://www.data.go.kr/data/15025486/fileData.do">한국서부발전 태양광 발전 현황</a>에서 대표일의 출력을 1,500kW 설비 기준으로 환산했습니다.</li>
          <li><a href="https://www.generac.com/globalassets/products/business/stationary-generators/diesel-industrial-generators/spec-sheets/md400-400kw-diesel-generator-mps-specsheet.pdf#page=5">Generac MD400</a>의 부하별 연료 소비량을 적용했습니다.</li>
          <li>지도 렌더링은 MapLibre GL JS를 사용합니다. <a href={mapLicense} download={mapLicense.startsWith('data:') ? 'MapLibre-LICENSE.txt' : undefined} target="_blank" rel="noreferrer">저작권 및 라이선스</a></li>
        </ul>
      </dialog>
    </header>
  )
}
