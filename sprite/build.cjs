const fs=require('fs')
const read=file=>fs.readFileSync(file,'utf8')
const code=require('esbuild').buildSync({entryPoints:['stage3.js'],loader:{".html":"text"},bundle:true,minify:true,write:false}).outputFiles[0].text
const html=read('template.html').replace('<!--3D-->',()=>read('panel.html')+'<script>/*'+read('../THREE-LICENSE.txt')+'*/'+code.replace(/<\/script/gi,'<\\/script')+'</script>')
fs.writeFileSync('studio.html',html)
