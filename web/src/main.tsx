import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles/theme.css'
import './styles/panels.css'
import './styles/choices.css'

const root = document.getElementById('root')
if (!root) throw new Error('화면을 표시할 요소를 찾지 못했습니다.')

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
