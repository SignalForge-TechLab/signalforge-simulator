import ConditionList from './components/ConditionList'

// 데이터 연결 전의 시작 화면이다. 실제 실험 수치나 임의의 대체값을 표시하지 않는다.
export default function App() {
  return (
    <main>
      <header>
        <strong>
          <svg aria-hidden="true" width="34" height="32" viewBox="0 0 34 32" fill="none">
            <path d="M1 18h7l5-12 7 20 5-12h8" stroke="currentColor" strokeWidth="3.5" />
          </svg>
          SignalForge
        </strong>
        <span className="stage">STEP 14 · 개발 환경</span>
      </header>
      <section aria-labelledby="title">
        <small>전력 자립 시뮬레이터</small>
        <h1 id="title">정전이 이어지면 필수 전력을 <br />얼마나 오래 공급할 수 있을까?</h1>
        <p>가상 구역 안의 군부대, 종합병원, 고등학교를 대상으로 같은 정전 일정과 초기 연료량에서 세 가지 운전 방식을 비교합니다.</p>
      </section>
      <ConditionList />
      <footer>현재는 운전 조건만 소개합니다. 지도와 시간별 결과는 아직 연결하지 않았습니다.</footer>
    </main>
  )
}
