// From public/projects/oahu-flow-lab first bundle town-hall.js with esbuild
// --bundle --format=iife --target=es2022. Pass the bundle and output paths below.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const app=new URL('../../public/projects/oahu-flow-lab/',import.meta.url);
const [bundle,output]=process.argv.slice(2);
assert.ok(bundle&&output,'Usage: node town-preview.mjs bundle.js output.html');
const read=(path,encoding='utf8')=>readFileSync(new URL(path,app),encoding);
const icon='data:image/svg+xml;base64,'+read('oahu-icon.svg','base64');
const shade='data:image/webp;base64,'+read('data/island-shade.webp','base64');
const source=readFileSync(bundle,'utf8').replaceAll('data/island-shade.webp',shade).replace(/<\/script/gi,'<\\/script');
const html=read('town-hall.html')
 .replace(/<button type="button" class="demo-trigger".*?<\/button>/,'')
 .replace(/<script type="module" src="flow-guide.js[^"]*"><\/script>/,'')
 .replace(/<link rel="stylesheet" href="([^"?]+)[^"]*">/g,(_,file)=>'<style>'+read(file).replace(/@import url\([^)]+\);/g,'')+'</style>')
 .replaceAll('oahu-icon.svg',icon)
 .replace(/<script type="module" src="town-hall.js[^"]*"><\/script>/,'')
 .replace(/<nav aria-label="Main navigation">.*?<\/nav>/,'<span>Town hall · Offline copy</span>')
 .replace(/<a class="brand"[^>]+>(.*?)<\/a>/,'<span class="brand">$1</span>')
 .replace(/<a href="(?:case-study|transit)\.html[^"]*">[^<]*<\/a>/g,'')
 .replace('</body>',()=>'<script>'+source+'</script></body>');
assert.doesNotMatch(html,/<(?:script|img)[^>]* src="(?!data:)|href="(?:\.\/|transit\.html|case-study\.html)|@import url/);
writeFileSync(output,html);
console.log('Standalone Town hall saved',Buffer.byteLength(html),'bytes');
