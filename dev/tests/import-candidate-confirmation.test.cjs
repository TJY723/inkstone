const test = require('node:test');
const assert = require('node:assert/strict');
const { createPhase1Env } = require('./helpers/phase1-env.cjs');

test('import candidates can only be confirmed while their source evidence is valid', async () => {
  const { ctx } = await createPhase1Env();
  const novelId = await ctx.createNovel({ title: '灯塔' });
  const content = '钟在黎明敲响。';
  const sourceChapterId = await ctx.createChapter({ title: '第一章', content });
  const candidate = name => ctx.dbAdd('entities', {
    novelId, kind: 'item', name, authority: 'extracted_candidate', status: 'candidate',
    evidence: [{ sourceChapterId, sourceQuote: '黎明', sourceStart: 2, sourceEnd: 4,
      sourceContentHash: ctx.contentFingerprint(content) }]
  });
  assert.equal((await ctx.confirmEntity(await candidate('钟'))).status, 'confirmed');

  const changed = await candidate('钟声');
  await ctx.dbUpdateExisting('chapters', sourceChapterId, row => ({ ...row, content: content + '海面安静。' }));
  await assert.rejects(ctx.confirmEntity(changed), /证据已变化/);
  assert.equal((await ctx.dbGet('entities', changed)).status, 'candidate');

  const deleted = await candidate('钟楼');
  await ctx.dbDel('chapters', sourceChapterId);
  await assert.rejects(ctx.confirmEntity(deleted), /证据已变化或删除/);
  assert.equal((await ctx.dbGet('entities', deleted)).status, 'candidate');
});
