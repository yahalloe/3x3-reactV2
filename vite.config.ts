import {pathToFileURL} from "node:url";
import { socialPages } from "./scripts/social";
import {readFileSync} from "node:fs";
import { build, defineConfig, type Connect } from 'vite'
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
    async writeBundle(options) {
      if (!options.dir) return;
      await build({
        configFile:false, publicDir:false, esbuild:{jsx:"automatic"},
        build:{ssr:"scripts/render.tsx",outDir:"node_modules/.cache/archive-render",emptyOutDir:true,
          rollupOptions:{output:{entryFileNames:"render.mjs"}}}
      });
      const modulePath = "node_modules/.cache/archive-render/render.mjs";
      const {render} = await import(pathToFileURL(modulePath).href);
      await socialPages(options.dir,render);
    },
    generateBundle(_,bundle){
      const files = new Set<string>();
      function include(path: string) {
        const asset = bundle[path];
        if (!asset || files.has(path)) return;
        files.add(path);
        if (asset.type === "chunk") asset.imports.forEach(include);
      }
      // Preserve offline navigation and sharing after splitting public chunks.
      Object.keys(bundle).filter(path=>/^assets\/(index|AnimePage|exportImage)-.*\.(js|css)$/.test(path)).forEach(include);
      const source=readFileSync("src/offline.js","utf8").replace("/*FILES*/[]",JSON.stringify([...files]));
      this.emitFile({type:"asset",fileName:"sw.js",source});
    }
  }],
})

