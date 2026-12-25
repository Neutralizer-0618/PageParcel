'use strict';
const Illustrated=(()=>{
  const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const md=s=>s.replace(/[\\\[\]()*_#~|!+>.$~{}-]/g,'\\$&').replaceAll(String.fromCharCode(96),'\\'+String.fromCharCode(96)).replaceAll('&','&amp;').replaceAll('<','&lt;');
  const titleOf=f=>f.caption||f.alt||f.section||f.image_id;
  const pageLabel=(page,zh)=>zh?'第 '+page+' 页 · 同页参考':'Page '+page+' · Same-page reference';
  const location=(f,zh=false)=>(f.page?pageLabel(f.page,zh):f.section||(zh?'网页原位':'In context'))+' · '+f.part;
  function locate(t,whole,book){
    const byPart=t.entries.map(()=>[]);
    const partIndex=new Map(t.entries.map((e,i)=>[e.file,i]));
    let point=0,u=0,v=0;
    const all=[...book.figures,...book.issues];
    const index=f=>f.page?t.starts[f.page-1]:f.unit;
    all.sort((a,b)=>index(a)-index(b));
    for(const f of all){
      const to=index(f);
      while((f.page?point:u)<to&&u<whole.length){
        u+=whole.codePointAt(u)>65535?2:1;
        point++;
      }
      if((f.page?point:u)!==to)throw Error('图片位置校验失败');
      delete f.unit;
      while(v+1<t.entries.length&&t.entries[v+1].start<=point)v++;
      const e=t.entries[v];
      f.offset=point;f.part=e.file;f.part_offset=point-e.start;
      const a=f.page?t.starts[f.page-1]:0;
      const b=f.page?(t.starts[f.page]===undefined?t.points:t.starts[f.page]-2):t.points;
      // UTF-16 slices below have extra space for complete surrogate pairs.
      const beforeCount=Math.min(80,Math.max(0,point-a));
      f.before=beforeCount?Array.from(whole.slice(Math.max(0,u-170),u)).slice(-beforeCount).join(''):'';
      f.after=Array.from(whole.slice(u,u+170)).slice(0,Math.min(80,Math.max(0,b-point))).join('');
      if(f.page){
        f.related_parts=[e.file];
        for(let j=v+1;j<t.entries.length&&t.entries[j].start<b;j++)f.related_parts.push(t.entries[j].file);
      }
    }
    for(const [i,f] of book.figures.entries()){
      f.id='fig'+String(i+1).padStart(4,'0');
      byPart[partIndex.get(f.part)].push(f);
    }
    return byPart;
  }
  function figure(f,zh){
    return '<figure id="'+f.id+'"><a href="'+f.file+'"><img loading="lazy" src="'+f.file+'" alt="'+esc(f.alt||titleOf(f))+'"></a><figcaption>'+esc(f.id+' · '+location(f,zh))+'</figcaption></figure>';
  }
  function article(t,meta,book,byPart,out,zh){
    const body=[],nav=[],dec=new TextDecoder('utf-8',{ignoreBOM:true});
    for(const [i,e] of t.entries.entries()){
      const text=dec.decode(t.data[i]);
      e.markdown='WITH_IMAGES/'+e.file.replace(/\.txt$/,'.md');
      e.figure_ids=byPart[i].map(f=>f.id);
      const markdown=[];
      body.push('<section id="part'+i+'"><h2>'+e.file+'</h2>');
      let cp=0,u=0,start=0;
      function flush(){
        if(start<u){
          const s=text.slice(start,u);
          body.push('<span>'+esc(s)+'</span>');
          markdown.push(md(s));
        }
        start=u;
      }
      for(const f of byPart[i]){
        while(cp<f.part_offset&&u<text.length){
          u+=text.codePointAt(u)>65535?2:1;
          cp++;
        }
        if(cp!==f.part_offset||!book.files[f.file])throw Error('图文关联校验失败');
        flush();
        body.push(figure(f,zh));
        const where=f.page?pageLabel(f.page,zh):titleOf(f);
        markdown.push('\n\n!['+f.id+' · '+md(where)+'](../'+f.file+')\n\n');
        nav.push('<a title="'+esc(titleOf(f))+'" href="#'+f.id+'"><img loading="lazy" src="'+f.file+'" alt="'+esc(titleOf(f))+'"><span>'+f.id+'</span></a>');
      }
      u=text.length;flush();body.push('</section>');
      out[e.markdown]=Parcel.encode(markdown.join(''));
    }
    const title=esc(meta.title||(zh?'未命名文档':'Untitled document'));
    const html='<!doctype html><html lang="'+(zh?'zh-Hans':'en')+'"><head><meta charset="utf-8">'+
      '<meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; img-src &#39;self&#39; file:; style-src &#39;unsafe-inline&#39;; base-uri &#39;none&#39;; form-action &#39;none&#39;">'+
      '<meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+' · PageParcel</title><style>'+
      'body{margin:0 auto;padding:32px 5% 80px;max-width:790px;background:#fbfaf4;color:#1e3a33;font:17px/1.9 system-ui,sans-serif;overflow-wrap:anywhere}h1{font-size:clamp(22px,4vw,34px);line-height:1.38;margin:10px 0}b{font:700 20px Georgia;color:#1b6351}p,figcaption,nav span,summary{font-size:13px;color:#46665b}summary{cursor:pointer}h2{font:14px monospace;color:#a04d26;margin:34px 0 14px;padding:8px 0;border-bottom:1px solid #e1e4db}section>span{white-space:pre-wrap}figure{text-align:center;margin:14px auto 0;padding:12px;background:white;border:1px solid #e1e4db;border-radius:12px;scroll-margin-top:10px}figure:target{outline:2px solid #d78959}img{max-width:100%;max-height:80vh;border-radius:5px}a{color:inherit}nav{display:flex;overflow:auto;gap:12px;padding:10px 0}nav a{display:grid;text-align:center;text-decoration:none}nav img{width:100px;max-width:none;height:76px;object-fit:contain;background:#efece2}footer{margin-top:44px;font-size:14px}</style></head><body>'+
      '<b id="top">PageParcel</b><h1>'+title+'</h1><p>'+(zh?t.entries.length+' 卷 · '+book.assets.length+' 张图片 · '+book.figures.length+' 处引用'+
      (book.issues.length?' · '+book.issues.length+' 处图片未提取':'')+(meta.source_kind==='PDF'?' · 图片置于原页文字前，同页内的图文顺序请核对原件':'')+(meta.mode==='REVIEW'?' · 文字待复核':''):
      'Parts: '+t.entries.length+' · Images: '+book.assets.length+' · References: '+book.figures.length+
      (book.issues.length?' · Missing images: '+book.issues.length:'')+(meta.source_kind==='PDF'?' · Images precede the text of each page. See the PDF for the original layout.':'')+(meta.mode==='REVIEW'?' · Check extracted text':''))+'</p>'+
      (nav.length?'<details open><summary>' + (zh?'按图片跳到原文':'Jump to an image in context') + '</summary><nav>'+nav.join('')+'</nav></details>':'')+
      '<main>'+body.join('')+'</main><footer><a href="#top">' + (zh?'返回顶部 ↑':'Back to top ↑') + '</a></footer></body></html>';
    out['READ.html']=Parcel.encode(html);
  }
  function pack(t,pages,book,meta,out,zh=false){
    const byPart=locate(t,pages.join('\n\n'),book);
    Object.assign(meta,{schema_version:2,images:book.assets,figures:book.figures,missing_images:book.issues,filtered_images:book.filtered,min_long_edge:book.min});
    Object.assign(out,book.files);
    article(t,meta,book,byPart,out,zh);
  }
  return {pack,titleOf,location};
})();
