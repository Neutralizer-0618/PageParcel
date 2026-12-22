const assert=require('node:assert/strict');
const {makeText,safeName}=require('./engine.js');
const lines=['第一章 开始\n小小的中文例子。\n','INT. LIVING ROOM - AFTERNOON\n\nThe clock stops.\n','✨🦄 Ä🌙'.repeat(440),'END'];
for(const limit of [4,7,11,31,1024,12288,960*1024]){
  const r=makeText(lines,limit,true);
  const whole=lines.join('\n\n');
  assert.equal(Buffer.concat(r.data).toString('utf8'),whole);
  const points=Array.from(whole);
  assert.equal(r.points,points.length);
  let j=0;
  r.entries.forEach((e,i)=>{
    assert.ok(e.bytes<=limit&&e.bytes>0);
    assert.equal(e.start,j);
    assert.equal(points.slice(e.start,e.end).join(''),new TextDecoder().decode(r.data[i]));
    assert.ok(e.last_page>=e.first_page);
    j=e.end;
  });
}
assert.equal(makeText(['a'.repeat(700)+'\n第二章 暮色\n'+'b'.repeat(700)],1024,false).entries[0].cut,'chapter_or_scene');
assert.throws(()=>makeText(['',' '],1024,true));
assert.ok(!safeName('../../danger.pdf').includes('/'));
console.log('OK: UTF-8 boundaries, chapter selection, offsets, reconstruction, empty input, filenames.');
