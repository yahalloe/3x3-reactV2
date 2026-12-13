import {readFileSync} from "node:fs";
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(),tailwindcss(),{
    name:"archive-offline",apply:"build",enforce:"post",
    generateBundle(_,bundle){
      const files=Object.keys(bundle).filter(path=>/^assets\/index-.*\.(js|css)$/.test(path));
      const source=readFileSync("src/offline.js","utf8").replace("/*FILES*/[]",JSON.stringify(files));
      this.emitFile({type:"asset",fileName:"sw.js",source});
    }
  }],
})

