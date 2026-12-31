import { useLayoutEffect, useRef } from 'react'

// 스위치와 접기 효과의 가장 긴 CSS 전환은 230ms다. WebGL 부하로 시작 프레임이
// 늦거나 멈추면 해당 요소의 전환만 취소해 현재 data 속성의 최종 스타일을 드러낸다.
export function useTransitionLimit<T extends HTMLElement>(state: boolean) {
  const ref = useRef<T>(null)
  const previous = useRef(state)
  useLayoutEffect(() => {
    if (previous.current === state) return
    previous.current = state
    const element = ref.current
    if (!element || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = window.setTimeout(() => {
      for (const animation of element.getAnimations()) {
        if (animation instanceof CSSTransition) animation.cancel()
      }
    }, 260)
    // 방향을 바꾸면 새 전환에 이전 타이머가 개입하지 않게 한다.
    return () => window.clearTimeout(timer)
  }, [state])
  return ref
}
