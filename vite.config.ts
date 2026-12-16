import {readFileSync} from "node:fs";
import { defineConfig, type Connect } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Match the Vercel rewrite before Vite falls back to the archive.
function serveResume(server: { middlewares: Connect.Server }) {
  server.middlewares.use((req, _res, next) => {
    req.url = req.url?.replace(/^\/resume\/?(?=\?|$)/, "/resume/index.html")
    next()
  })
}

export default defineConfig({
  plugins: [{ name: "resume", configureServer: serveResume, configurePreviewServer: serveResume }, react(),tailwindcss(),{
    name:"archive-offline",apply:"build",enforce:"post",
    generateBundle(_,bundle){
      const files=Object.keys(bundle).filter(path=>/^assets\/index-.*\.(js|css)$/.test(path));
      const source=readFileSync("src/offline.js","utf8").replace("/*FILES*/[]",JSON.stringify(files));
      this.emitFile({type:"asset",fileName:"sw.js",source});
    }
  }],
})

