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
const vm=require('node:vm'),fs=require('node:fs');
const {pack}=vm.runInNewContext(fs.readFileSync('illustrated.js','utf8')+'\nIllustrated', {Parcel:require('./engine.js'),TextDecoder});
const pages=['蓝🌻'.repeat(350)+'\n\n','图示','另页'];
const whole=pages.join('\n\n');
function packTest(pages,figures,pdf){
  const data=makeText(pages,1024,pdf,false,true);
  const meta={title:'<script>test</script>',parts:data.entries},out={};
  const book={assets:[],files:{'IMAGES/img0001.png':[]},figures,issues:[]};
  for(const f of figures){f.file='IMAGES/img0001.png';f.image_id='img0001'}
  pack(data,pages,book,meta,out);
  assert.ok(!Buffer.from(out['READ.html']).toString().includes('<script>'));
  for(const f of figures){
    const part=meta.parts.find(p=>p.file===f.part);
    assert.ok(part.figure_ids.includes(f.id));
    assert.equal(f.offset,part.start+f.part_offset);
    assert.ok(Buffer.from(out[part.markdown]).toString().includes('(../IMAGES/img0001.png)'));
  }
  return meta;
}
const cut=makeText([whole],1024,false).entries[1].start;
const html=packTest([whole],[{unit:0},{unit:Array.from(whole).slice(0,cut).join('').length},{unit:whole.length}],false);
assert.deepEqual(html.figures.map(x=>x.offset),[0,cut,Array.from(whole).length]);
assert.equal(html.figures[1].part_offset,0);
assert.equal(html.figures[2].after,'');
const pdf=packTest(pages,[{page:1},{page:2},{page:3}],true);
assert.equal(pdf.figures[0].related_parts.length,3);
assert.equal(pdf.figures[1].after,'图示');
assert.equal(pdf.figures[2].before,'');
assert.equal(packTest([''],[{unit:0}],false).figures[0].part_offset,0);
console.log('OK: inline anchors, page boundaries, image-only imports, Markdown links, escaped reader.');
