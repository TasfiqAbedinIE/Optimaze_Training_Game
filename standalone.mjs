import {build} from 'vite'
import {writeFileSync} from 'node:fs'
const {output}=await build({build:{write:false,modulePreload:false}})
const asset=ext=>output.find(a=>a.fileName.endsWith(ext))
writeFileSync('Play.html',asset('.html').source.replace(/<script .*?<\/script>/,'').replace(/<link .*?>/,()=>'<style>'+asset('.css').source+'</style>')+'<script type="module">'+asset('.js').code+'</script>')
