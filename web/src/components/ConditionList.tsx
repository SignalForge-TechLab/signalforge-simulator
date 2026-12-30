import { conditions } from '../simulation/conditions'

export default function ConditionList() {
  return (
    <ul aria-label="비교할 운전 조건">
      {conditions.map(({ id, title, detail }) => (
        <li key={id}>
          <span className="code">{id}</span>
          <h2>{title}</h2>
          <p>{detail}</p>
        </li>
      ))}
    </ul>
  )
}
