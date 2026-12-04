import fs from 'node:fs';
const assets={};for(const name of ['index.html','game.js','world.js','three.module.js','sled.js','sled-rules.js','santa.js','santa-rules.js'])assets['/'+name]=fs.readFileSync('client/'+name,'utf8');
assets['/menu-background.png']=fs.readFileSync('client/menu-background.png').toString('base64');
for(const dir of ['avatars','taunts','santa-art'])for(const name of fs.readdirSync('client/'+dir))assets['/'+dir+'/'+name]=fs.readFileSync('client/'+dir+'/'+name).toString('base64');
const world=fs.readFileSync('client/world.js','utf8').replaceAll('export ','');
const sled=fs.readFileSync('client/sled-rules.js','utf8').replaceAll('export ','');
const santa=fs.readFileSync('client/santa-rules.js','utf8').replaceAll('export ','');
const api=fs.readFileSync('worker/api.js','utf8').replace(/^import .*;\r?\n/gm,'').replace('export async function api','async function api');
fs.mkdirSync('dist/server',{recursive:true});fs.mkdirSync('dist/.openai',{recursive:true});
fs.writeFileSync('dist/server/index.js',world+'\n'+sled+'\n'+santa+'\n'+api+'\nconst ASSETS='+JSON.stringify(assets)+`;\nexport default {async fetch(request,env){const url=new URL(request.url);if(url.pathname.startsWith('/api/'))return api(request,env);if(request.method!=='GET'&&request.method!=='HEAD')return new Response('Method not allowed',{status:405});const path=url.pathname==='/'?'/index.html':url.pathname;const avatar=path.endsWith('.png');const body=Object.hasOwn(ASSETS,path)?ASSETS[path]:undefined;if(body===undefined)return new Response('Not found',{status:404});return new Response(request.method==='HEAD'?null:(avatar||path.endsWith('.mp3'))?Uint8Array.from(atob(body),value=>value.charCodeAt(0)):body,{headers:{'Content-Type':path.endsWith('.mp3')?'audio/mpeg':avatar?'image/png':path.endsWith('.js')?'application/javascript; charset=utf-8':'text/html; charset=utf-8','Cache-Control':path.endsWith('three.module.js')?'public,max-age=86400':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'}})}};`);
fs.copyFileSync('.openai/hosting.json','dist/.openai/hosting.json');console.log('Built Worker with multiplayer API and '+Object.keys(assets).length+' bundled assets.');

