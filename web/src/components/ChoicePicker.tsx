import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTransitionLimit } from './useTransitionLimit'
import { Icon } from './Icon'

type Choice<Key extends string> = {
  key: Key
  label: string
  detail: string
  art: ReactNode
  tone: 'amber' | 'green' | 'blue' | 'coral'
  energy?: number
}

type Props<Key extends string> = {
  kind: 'scenario' | 'charge' | 'season' | 'level' | 'order' | 'speed'
  title: string
  hint: string
  value: Key
  items: Choice<Key>[]
  onSelect: (key: Key) => void
  children: ReactNode
  disabledReason?: string
  readOnly?: boolean
  valueLabel?: string
  note?: ReactNode
}

// 모든 선택 메뉴가 같은 조작 규칙을 쓴다. 방향키로 둘러보거나 같은 항목을 눌러도 시간표와 스위치가 바뀌지 않는다.
export function ChoicePicker<K extends string>({kind, title, hint, value, items, onSelect, disabledReason, readOnly, valueLabel, note, children}: Props<K>) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const id = useId()
  const active = open && !disabledReason
  const list = useTransitionLimit<HTMLDivElement>(active, 300)
  const selected = items.find(item => item.key === value)!
  const below = kind === 'scenario' || kind === 'charge' || kind === 'season'

  function dismiss() {
    setOpen(false)
    trigger.current?.focus({preventScroll:true})
  }

  useLayoutEffect(() => {
    if (!active) return
    const button = trigger.current!
    const menu = list.current!
    // 지도와 패널의 overflow 영역 밖에 띄운다. 접힌 패널, 작은 가로 화면, 스크롤도 고려한다.
    function place() {
      const anchor = button.getBoundingClientRect()
      const edge = 9
      const vw = document.documentElement.clientWidth
      const vh = window.innerHeight
      if (!anchor.width || anchor.bottom <= 0 || anchor.top >= vh) { setOpen(false); return }
      const header = button.closest('header')
      // 아래 패널의 두 줄과 겹치지 않게 한다. 위가 좁을 때는 아래의 넓은 쪽을 사용한다.
      const panel = button.closest('.mix, footer')?.getBoundingClientRect()
      const needed = menu.scrollHeight + menu.offsetHeight - menu.clientHeight
      const upper = (panel?.top ?? anchor.top) - edge
      const lower = (header?.getBoundingClientRect().bottom ?? panel?.bottom ?? anchor.bottom) + 6
      const spaceDown = vh - lower - edge
      const spaceUp = upper - edge
      const up = below ? spaceDown < 145 && spaceUp > spaceDown : spaceUp >= needed || spaceUp >= spaceDown
      // 아주 낮은 화면에서 패널 전체보다 버튼 자체의 위치가 더 유용한 경우만 안쪽으로 옮긴다.
      const topLimit = up && spaceUp < needed ? anchor.top - edge : upper
      const bottomLimit = !up && spaceDown < needed && panel ? anchor.bottom + 6 : lower
      const mid = anchor.left + anchor.width / 2
      const start = kind === 'season' ? anchor.right - menu.offsetWidth : kind === 'scenario' || kind === 'speed' ? anchor.left : mid - menu.offsetWidth / 2
      const x = Math.max(edge, Math.min(start, vw - menu.offsetWidth - edge))
      menu.style.left = x + 'px'
      menu.style.maxHeight = Math.max(0, (up ? topLimit : vh - bottomLimit) - edge) + 'px'
      menu.style.top = up ? 'auto' : bottomLimit + 'px'
      menu.style.bottom = up ? (vh - topLimit) + 'px' : 'auto'
      menu.style.transformOrigin = (mid - x) + 'px ' + (up ? 'bottom' : 'top')
      menu.dataset.direction = up ? 'up' : 'down'
      button.dataset.direction = menu.dataset.direction
    }
    function outside(event: Event) {
      if (!button.contains(event.target as Node) && !menu.contains(event.target as Node)) setOpen(false)
    }
    place()
    const current = menu.querySelector<HTMLButtonElement>('[aria-pressed=true]')
    if (current) {
      menu.scrollTop = current.offsetTop - (menu.clientHeight - current.offsetHeight) / 2
      current.focus({preventScroll:true})
    }
    const observer = new ResizeObserver(place)
    observer.observe(button)
    observer.observe(menu)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place)
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside, true)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place)
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside, true)
    }
  }, [active, below, kind])

  function keyDown(e: KeyboardEvent) {
    if (active && e.key === 'Tab') { dismiss(); return }
    if (active && e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      dismiss()
      return
    }
    if (!['ArrowUp','ArrowDown','Home','End'].includes(e.key)) return
    e.preventDefault()
    e.stopPropagation()
    if (!active) { setOpen(true); return }
    const buttons = Array.from(list.current!.querySelectorAll('button'))
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? buttons.length - 1 :
      (index + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
    buttons[next]?.focus({preventScroll:true})
    buttons[next]?.scrollIntoView({block:'nearest',inline:'nearest'})
  }

  const styleName = {scenario:'scenario',charge:'pairs',season:'season-picker',level:'level-picker',order:'order-open',speed:'speed'}[kind]
  return <>
    <button type="button" className={'choice-trigger ' + styleName} ref={trigger}
      data-picker={kind} data-value={value} data-season={kind==='season'? value:undefined}
      aria-label={title + ' · ' + (valueLabel ?? selected.label)} disabled={!!disabledReason}
      title={disabledReason || title} aria-description={disabledReason}
      aria-expanded={active} aria-controls={id} onKeyDown={keyDown} onClick={() => setOpen(v => !v)}>
      {children}
      <Icon name={disabledReason?'lock':'down'} size={kind==='level'||kind==='order'?12:14}/>
    </button>
    {createPortal(
      <div ref={list} id={id} className={'choice-list ' + kind + '-list'}
        aria-label={title} role="group" inert={!active} data-open={active} data-menu={kind} onKeyDown={keyDown}>
        <div className="choice-legend"><strong>{title}</strong><span>{hint}</span></div>
        {items.map(item => <button key={item.key} type="button" tabIndex={-1}
          aria-pressed={item.key===value} aria-disabled={readOnly || undefined} data-option={item.key} data-tone={item.tone}
          onClick={() => {
            if (readOnly) return
            if (item.key !== value) onSelect(item.key)
            dismiss()
          }}>
          {item.art}
          <span className="choice-name"><strong>{item.label}</strong><span>{item.detail}</span></span>
          {item.energy !== undefined && <span className="choice-energy">{Math.round(item.energy).toLocaleString('ko-KR')} <span>kWh</span></span>}
          <i aria-hidden="true"><Icon name="check" size={13}/></i>
        </button>)}
        {note && <div className="choice-note">{note}</div>}
      </div>, document.body)}
  </>
}
