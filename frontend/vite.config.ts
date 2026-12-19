import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const target = env.BACKEND_ORIGIN || 'http://127.0.0.1:3000'
  const proxy = {
    '/api': { target, rewrite: (path: string) => path.replace(/^\/api(?=\/|$)/, '') },
    '/socket.io': { target },
  }
  return { server: { proxy }, preview: { proxy } }
})
