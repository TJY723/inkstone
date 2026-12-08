const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const root=path.resolve(__dirname,'..');let count=0;
for(const file of ['start.html','app/index.html','_legacy/app.html','_legacy/frontend/index.html']){
 const full=path.join(root,file);
 if(!fs.existsSync(full)&&file.startsWith('_legacy/'))continue;
 const html=fs.readFileSync(full,'utf8'),scripts=[];
 for(const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
  const source=match[1].match(/\bsrc=["']([^"']+)["']/i);
  if(source){const target=path.resolve(path.dirname(path.join(root,file)),source[1]);if(!fs.existsSync(target))throw new Error('Missing script: '+target);scripts.push(fs.readFileSync(target,'utf8'));}
  else scripts.push(match[2]);
 }
 for(const source of scripts){new vm.Script(source);count++;}
 new vm.Script(scripts.join('\n;\n'),{filename:file});
 for(const match of html.matchAll(/<link\b[^>]*href=["']([^"']+)["'][^>]*>/gi)){
  if(/^(https?:|data:)/i.test(match[1]))continue;
  if(!fs.existsSync(path.resolve(path.dirname(path.join(root,file)),match[1])))throw new Error('Missing stylesheet: '+match[1]);
 }
 console.log('PASS '+file+' syntax and referenced resources');
}
JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));
console.log(`PASS ${count} scripts; no duplicate global declarations`);
