import {readFileSync,writeFileSync} from 'node:fs';
const root=new URL('../',import.meta.url),read=path=>readFileSync(new URL(path,root),'utf8');
const scanner=read('scanner.mjs');writeFileSync(new URL('cloudflare/scanner.mjs',root),"import {extract,mergeContacts} from '../extract.mjs';\n"+scanner.slice(scanner.indexOf('export function robotsAllows')).replace('reader=readPublicPage','reader'));
const assets={};for(const file of ['index.html','style.css','app.mjs','lock.html','lock.mjs'])assets[file]={body:read('public/'+file).replaceAll('playbeatdigital.world','nextradepro.top').replaceAll('creedbixby.lat','nextradepro.top'),type:file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8'};
assets['extract.mjs']={body:read('extract.mjs'),type:'text/javascript; charset=utf-8'};
writeFileSync(new URL('cloudflare/assets.mjs',root),'export default '+JSON.stringify(assets)+';\n');
console.log('Cloudflare app built.');
