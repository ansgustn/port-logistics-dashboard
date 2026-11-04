import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: true, // 같은 Wi-Fi의 실제 스마트폰에서도 접속 가능
    proxy: {
      // 백엔드(3000) API와 실시간 소켓을 같은 주소로 프록시
      '/api': { target: 'http://localhost:3000', changeOrigin: true },
      '/socket.io': { target: 'http://localhost:3000', ws: true, changeOrigin: true }
    }
  },
})
