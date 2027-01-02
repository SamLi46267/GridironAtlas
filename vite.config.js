import {defineConfig} from 'vite'
export default defineConfig({
  base:'./',
  plugins:[{
    name:'local-atlas-data',
    apply:'serve',
    configureServer(server){
      server.middlewares.use((request,response,next)=>{
        if(request.url?.startsWith('/data/'))request.url='/site'+request.url
        next()
      })
    }
  }],
  build:{
    outDir:'site',emptyOutDir:false,sourcemap:false,
    rolldownOptions:{output:{entryFileNames:'assets/app.js',chunkFileNames:'assets/[name].js',assetFileNames:'assets/[name][extname]'}}
  }
})
