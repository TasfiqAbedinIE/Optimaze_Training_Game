import {build} from 'vite'
import {readFileSync,writeFileSync} from 'node:fs'
const {output}=await build({build:{write:false,modulePreload:false}})
const asset=ext=>output.find(a=>a.fileName.endsWith(ext))
const icon='data:image/svg+xml;base64,'+readFileSync('public/optimizar.svg').toString('base64')
const html=asset('.html').source
 .replace('/optimizar.svg',icon)
 .replace(/<script .*?<\/script>/,'')
 .replace(/<link rel="stylesheet".*?>/,()=>'<style>'+asset('.css').source+'</style>')
writeFileSync('Play.html',html+'<script type="module">'+asset('.js').code+'</script>')
