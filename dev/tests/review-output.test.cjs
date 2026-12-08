const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
function setup(){
 const body={innerHTML:'',prepend(){}},panel={prepend(){},scrollTop:0};
 const sec={innerHTML:'',remove(){},querySelector(){return {};}};
 const c=vm.createContext({VIEWS:{},S:{view:'review',novel:{id:1},chapter:{content:'完整的原始正文'},chapters:[],entities:[]},AI:{cfg:{provider:'openai-compatible'}},ICO:{},
  $:s=>s.includes('ai-panel-body')?panel:s==='#rv-body'?body:{},$$:()=>[],document:{createElement:()=>sec},wordCount:()=>100,
  toast(){},esc:s=>String(s).replaceAll('<','&lt;').replaceAll('>','&gt;'),genReview:()=>[{title:'本地示例',desc:'本地说明',level:'warn'}],
  runAI:async cfg=>cfg.onDone('真实远程审校指出：雨匣只能读取一天内雨声。<script>不可执行</script>')});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../../app/js/08-view-misc.js'),'utf8'),c);
 return {c,body};
}
test('remote review renders its returned report safely instead of replacing it with local mock issues',async()=>{
 const h=setup();await h.c.runReview('review-rule');
 assert.ok(h.body.innerHTML.includes('真实远程审校指出'));
 assert.ok(!h.body.innerHTML.includes('本地示例'));assert.ok(!h.body.innerHTML.includes('<script>'));
 assert.ok(h.c.reviewResultHtml().includes('真实远程审校指出'));
 h.c.S.novel={id:2};assert.ok(!h.c.reviewResultHtml().includes('真实远程审校指出'));
});
test('remote review completed after a novel switch does not replace the current screen',async()=>{
 const h=setup();h.c.runAI=async cfg=>{h.c.S.novel={id:2};h.body.innerHTML='新作品界面';return cfg.onDone('原作品的审校报告');};
 await h.c.runReview();assert.equal(h.body.innerHTML,'新作品界面');
 h.c.S.novel={id:1};assert.ok(h.c.reviewResultHtml().includes('原作品的审校报告'));
});
