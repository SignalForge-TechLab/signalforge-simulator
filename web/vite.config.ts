import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // 프로젝트 페이지 경로에서도 정적 파일의 주소가 루트로 빠지지 않게 한다.
  base: '/signalforge-simulator/',
  // Vite는 public 폴더를 통째로 복사한다. 공개 파일 목록이 확정되기 전에는 끈다.
  publicDir: false,
})
