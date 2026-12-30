import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // 프로젝트 페이지 경로에서도 정적 파일의 주소가 루트로 빠지지 않게 한다.
  base: '/signalforge-simulator/',
  // 검토한 comparison.v2.json만 명시적으로 가져온다. public 전체의 자동 복사는 끈다.
  publicDir: false,
})
