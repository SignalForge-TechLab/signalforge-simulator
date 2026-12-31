import { useId, useState, type ReactNode } from 'react'
import { useTransitionLimit } from './useTransitionLimit'
import { Icon } from './Icon'

// 화면 표시만 바꾼다. 요소를 유지하므로 접힌 채 재생해도 그래프, 설비, 스위치가 초기화되지 않는다.
export function useDisclosure(name: string) {
  const [expanded, setExpanded] = useState(true)
  const id = useId()
  return { name, id, expanded, toggle: () => setExpanded(value => !value) }
}
type Props = { panel: ReturnType<typeof useDisclosure> }
export function FoldButton({ panel, bottom = false, label = false }: Props & {bottom?:boolean; label?:boolean}) {
  const action = panel.expanded ? '접기' : '펼치기'
  return <button type="button" className="section-toggle" data-bottom={bottom}
    title={panel.name + ' ' + action} aria-label={panel.name + ' ' + action}
    aria-expanded={panel.expanded} aria-controls={panel.id} onClick={panel.toggle}>
    {label && <span>{action}</span>}<Icon name="down" size={16}/>
  </button>
}
export function FoldBody({ panel, children }: Props & {children:ReactNode}) {
  const body = useTransitionLimit<HTMLDivElement>(panel.expanded)
  return <div ref={body} className="fold-body" id={panel.id} inert={!panel.expanded} data-open={panel.expanded}>
    <div>{children}</div>
  </div>
}
