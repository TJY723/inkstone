const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
function setup(){const c=vm.createContext({console,window:{},document:{addEventListener(){}},setTimeout,clearTimeout});vm.runInContext(fs.readFileSync(path.join(__dirname,'../../app/js/01-store.js'),'utf8'),c);return c;}
test('a delayed earlier novel selection cannot replace the latest selection',async()=>{
 const c=setup();let release;const held=new Promise(r=>release=r);
 c.dbGet=async(k,id)=>{if(id===1)await held;return {id,title:'作品'+id};};c.dbBy=async(k,f,id)=>k==='chapters'?[{id:id*10,novelId:id}]:[];
 const first=vm.runInContext('selectNovel(1)',c);await vm.runInContext('selectNovel(2)',c);release();await first;
 assert.equal(vm.runInContext('S.novel.id',c),2);assert.equal(vm.runInContext('S.chapters[0].novelId',c),2);
});
test('an old data refresh cannot put another novel chapters into the current work',async()=>{
 const c=setup();vm.runInContext(fs.readFileSync(path.join(__dirname,'../../app/js/09-app.js'),'utf8'),c);
 let release;const held=new Promise(r=>release=r);c.dbBy=async(k,f,id)=>{await held;return k==='chapters'?[{id:10,novelId:id}]:[];};c.loadNovels=async()=>{};c.computeStats=()=>{};
 vm.runInContext('S.novel={id:1};S.novels=[{id:1},{id:2}];',c);
 const refresh=vm.runInContext('loadNovelData()',c);
 vm.runInContext('S.novel={id:2};S.chapters=[{id:20,novelId:2}];',c);release();await refresh;
 assert.equal(vm.runInContext('S.novel.id',c),2);assert.equal(vm.runInContext('S.chapters[0].novelId',c),2);
});

