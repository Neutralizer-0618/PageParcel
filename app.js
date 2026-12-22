'use strict';
const $=id=>document.getElementById(id);
const assets=JSON.parse($('assets').textContent);
$('assets').remove();
const raw=key=>Uint8Array.from(atob(assets[key]), c=>c.charCodeAt(0));
const unpack=key=>fflate.gunzipSync(raw(key));
const jsURL=parts=>URL.createObjectURL(new Blob(parts,{type:'text/javascript'}));
const pause=()=>new Promise(r=>setTimeout(r,0));
const mode=()=>document.querySelector('input[name=mode]:checked').value;
const fmt=n=>n>=1048576?(n/1048576).toFixed(1)+' MiB':Math.ceil(n/1024)+' KiB';
const isHTML=f=>/\.html?$/i.test(f.name);
const ext=f=>f.name.split('.').at(-1).toLowerCase();
let selection=[],resultURL='',running=false,cancelled=false,ocrWorker=null,workerURL='',reader=null;
function note(message,warning=false){
  $('status').textContent=message;
  $('status').classList.toggle('bad',warning);
}
function invalidate(){
  for(const btn of document.querySelectorAll('.show-book'))btn.remove();
  clearPreview();
  if(resultURL) URL.revokeObjectURL(resultURL);
  resultURL=''; $('again').removeAttribute('href');$('again').hidden=true;
}
function sync(message='',warning=false){
  invalidate();
  const pdf=mode()==='pdf', n=selection.length, hasPDF=selection.some(f=>ext(f)==='pdf');
  const html=selection.some(isHTML);
  $('webOptions').hidden=pdf||(!html&&!!n);
  $('ocrBox').hidden=!hasPDF&&!!n;
  $('imageOptions').hidden=mode()!=='book'||(!html&&!hasPDF&&!!n);
  $('modeHint').textContent=mode()==='book'?'内含 TXT、图文 Markdown、可用图片、离线阅读页和索引。':'按章节或场景切分，保留纯文字和索引。';
  $('webdemo').hidden=pdf;
  document.querySelector('.demos span').hidden=pdf;
  $('textOptions').hidden=pdf; $('pdfOptions').hidden=!pdf;
  $('customBox').hidden=$('limit').value!=='0';
  $('ocr').disabled=!hasPDF&&!!n;
  $('types').textContent=pdf?'PDF · 可多选':'SingleFile HTML、PDF、TXT、MD、SRT、ASS · 可多选';
  $('files').accept=pdf?'.pdf':'.html,.htm,.pdf,.md,.txt,.srt,.ass';
  $('clear').hidden=$('queue').hidden=!n;
  $('drop').classList.toggle('compact',!!n);
  $('choose').querySelector('span').textContent=n?'继续添加':'选择文件';
  const wrong=pdf&&selection.some(f=>ext(f)!=='pdf');
  $('start').disabled=!n||wrong;
  $('queue').replaceChildren();
  selection.forEach((f,i)=>{
    const el=document.createElement('div');el.className='row';
    el.innerHTML='<b></b><div><strong></strong><small></small></div><button type="button">×</button>';
    el.querySelector('b').textContent=ext(f).toUpperCase();
    el.querySelector('strong').textContent=f.name;
    el.querySelector('small').textContent=fmt(f.size);
    const btn=el.querySelector('button');
    btn.setAttribute('aria-label','移除 '+f.name);
    btn.onclick=()=>{if(!running){selection.splice(i,1);sync()}};
    $('queue').append(el);
  });
  note(wrong?'按页切分只支持 PDF，请移除其他格式或切回图文包。':
    message||(n?'已选择 '+n+' 份文档，合计 '+fmt(selection.reduce((a,f)=>a+f.size,0)):'等待添加文件'),warning||wrong);
}
function add(files){
  if(running)return;
  let skipped=0;
  for(const f of files){
    if(!/\.(html?|pdf|txt|md|srt|ass)$/i.test(f.name)||!f.size){skipped++;continue}
    selection.push(f);
  }
  sync(skipped?'跳过 '+skipped+' 个空文件或不支持的文件。':'',!!skipped);
}
$('choose').onclick=()=>$('files').click();
$('files').onchange=e=>{add([...e.target.files]);e.target.value=''};
$('clear').onclick=()=>{selection=[];sync()};
$('demo').onclick=async()=>{
  if(running)return;
  try{
    await pdfLib();
    const d=await PDFLib.PDFDocument.create();
    const font=await d.embedFont(PDFLib.StandardFonts.TimesRoman);
    for(let k=1;k<=3;k++){
      const p=d.addPage([400,460]);
      p.drawText('CHAPTER '+k,{x:40,y:382,size:16,font});
      p.drawText(['The Old Atlas','A Handwritten Note','The Return'][k-1],{x:40,y:327,size:28,font});
      p.drawText(['At noon, a second river appeared on the map.','The margin read: Follow it before sunset.','At dusk, we found the mapmaker at home.'][k-1],{x:40,y:275,size:15,font});
    }
    add([new File([await d.save()],'Atlas-demo.pdf',{type:'application/pdf'})]);
  }catch{note('示例无法加载，请用新版浏览器打开。',true)}
};
$('settings').onchange=()=>sync();
$('settings').oninput=e=>{if(e.target.type==='number')sync()};
for(const e of ['dragover','drop'])window.addEventListener(e,ev=>ev.preventDefault());
$('drop').ondragover=()=>{if(!running)$('drop').classList.add('over')};
$('drop').ondragleave=()=>$('drop').classList.remove('over');
$('drop').ondrop=e=>{$('drop').classList.remove('over');add(e.dataTransfer.files)};
$('helpBtn').onclick=$('legal').onclick=e=>{
  clearPreview();
  const help=e.currentTarget.id==='helpBtn';
  $('how').hidden=!help; $('notices').hidden=help;
  $('dialogTitle').textContent=help?'使用说明':'开源组件与许可';
  document.querySelector('dialog').showModal(); document.querySelector('dialog').scrollTop=0;
};
$('close').onclick=()=>document.querySelector('dialog').close();
$('cancel').onclick=()=>{cancelled=true;note('正在停止…')};
function guard(){if(cancelled)throw Error('已取消')}
function row(i,txt,bad=false){
  const tag=$('queue').children[i].querySelector('small');
  tag.textContent=txt;tag.classList.toggle('bad',bad);
}
const modules=new Map();
async function loadCode(key){
  if(!modules.has(key)) {
    const url=jsURL([unpack(key)]);
    modules.set(key,import(url).finally(()=>URL.revokeObjectURL(url)));
  }
  return modules.get(key);
}
const pdfLib=()=>loadCode('pdflib');
class LocalData {
  async fetch({filename}){
    if(!Object.hasOwn(assets,filename))throw Error('未内置的字体或图像资源');
    return unpack(filename);
  }
}
function timed(job,ms,onLate){
  let timer,expired=false;
  const timeout=new Promise((_,reject)=>{
    timer=setTimeout(()=>{expired=true;reject(Error('OCR 超时'))},ms);
  });
  return Promise.race([job.then(x=>{if(expired)onLate?.(x);return x}),timeout]).finally(()=>clearTimeout(timer));
}
async function getOCR(){
  if(!ocrWorker){
    await loadCode('tesseract');
    // Tesseract.js 7 needs binary data for loadLanguage and language names for Init.
    const initAdapter = `self.addEventListener('message',({data})=>{
      if(data.action==='initialize'&&Array.isArray(data.payload.langs))
        data.payload.langs=data.payload.langs.map(l=>typeof l==='string'?l:l.code);
    });\n`;
    workerURL=jsURL([initAdapter,unpack('core'),'\n;',unpack('worker')]);
    const langs=['chi_sim','eng'].map(code=>({code,data:raw(code)}));
    ocrWorker=await timed(Tesseract.createWorker(langs,1,{workerPath:workerURL,workerBlobURL:false,
        cacheMethod:'none',errorHandler:()=>{}}),60000,w=>w.terminate());
  }
  return ocrWorker;
}
async function recognize(page){
  const w=await getOCR();
  const unit=page.getViewport({scale:1});
  const scale=Math.min(3,2300/Math.max(unit.width,unit.height));
  const first=await ocrAt(w,page,scale);
  guard();
  if(first.confidence>=85&&first.text)return first;
  // Smaller letters can be more legible to OCR on title cards and large-print scans.
  const alt=await ocrAt(w,page,Math.min(1.25,scale*0.65));
  const pick=alt.text&&(!first.text||(alt.confidence>first.confidence&&alt.text.length>=first.text.length*.7));
  return pick?alt:first;
}
async function ocrAt(w,page,scale){
  const viewport=page.getViewport({scale});
  const canvas=document.createElement('canvas');
  canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
  try{
    await page.render({canvasContext:canvas.getContext('2d'),viewport,background:'white'}).promise;
    guard();
    const {data}=await timed(w.recognize(canvas),120000);
    return {text:data.text.trim().replace(/(\p{Script=Han})[ \t]+(?=\p{Script=Han})/gu,'$1'),confidence:Math.round(data.confidence)||0};
  } finally {canvas.width=canvas.height=1}
}
function textLines(items) {
  let text='',last=null;
  for(const it of items){
    if(typeof it.str!=='string')continue;
    if(last&&it.str&&!text.endsWith('\n')&&!last.hasEOL){
      const dy=Math.abs(last.transform[5]-it.transform[5]);
      const th=Math.max(2,Math.abs(last.height)*.65);
      if(dy>th) text+='\n';
      else if(!/\s$/.test(text)&&!/^\s/.test(it.str)&&it.transform[4]-last.transform[4]-last.width>Math.max(1,last.height*.18)) text+=' ';
    }
    text+=it.str;
    if(it.hasEOL)text+='\n';
    last=it;
  }
  return text;
}
async function readPDF(bytes,ocr,update,book){
  if(!reader){await loadCode('pdfworker');reader=await loadCode('main')}
  const task=reader.getDocument({data:bytes,isEvalSupported:false,useWorkerFetch:false,
    BinaryDataFactory:LocalData,verbosity:0,enableXfa:false,stopAtErrors:true});
  try{
    const doc=await task.promise;
    const pages=[],review=[],recognized=[];
    for(let i=1;i<=doc.numPages;i++){
      guard();update((i-1)/doc.numPages,'读页 '+i+' / '+doc.numPages);
      const page=await doc.getPage(i);
      let text='',failed=false;
      try {text=textLines((await page.getTextContent()).items)}catch{failed=true}
      const short=text.replace(/\s/g,'').length<12, odd=/[\uFFFD\u0000]/.test(text);
      if(ocr==='all'||(ocr==='auto'&&(short||odd||failed))){
        guard();update((i-1)/doc.numPages,'OCR 识别第 '+i+' / '+doc.numPages+' 页');
        let data;
        try{data=await recognize(page)}catch{
          guard();
          if(ocrWorker){ocrWorker.terminate();ocrWorker=null}
          if(workerURL){URL.revokeObjectURL(workerURL);workerURL=''}
          throw Error('OCR 未能完成，请尝试仅提取现有文字或导出原版 PDF。');
        }
        if(data.text)text=data.text;
        recognized.push({page:i,confidence:data.confidence,used:!!data.text});
        review.push({page:i,reason:data.text?'ocr_check':'blank_or_ocr_failed'});
      }else if(failed||short||odd){
        review.push({page:i,reason:failed?'extraction_failed':odd?'encoding':'short_or_blank'});
      }
      if(book){guard();await PdfPics.collect(page,i,reader,book)}
      pages.push(text);page.cleanup();
      if(i%5===0)await pause();
    }
    return {pages,review,recognized};
  }finally{await task.destroy()}
}
async function pdfVolumes(bytes,per,update){
  await pdfLib();
  const {PDFDocument}=PDFLib,src=await PDFDocument.load(bytes,{updateMetadata:false});
  const total=src.getPageCount(),out={},entries=[];
  if(!total) throw Error('PDF 没有页面');
  for(let begin=0;begin<total;begin+=per){
    guard();update(begin/total,'拆分第 '+(begin+1)+' / '+total+' 页');
    const d=await PDFDocument.create(),end=Math.min(total,begin+per);
    const pages=await d.copyPages(src,Array.from({length:end-begin},(_,k)=>begin+k));
    for(const p of pages)d.addPage(p);
    const data=await d.save(),check=await PDFDocument.load(data,{updateMetadata:false});
    if(check.getPageCount()!==end-begin)throw Error('页数校验失败');
    const file=String(entries.length+1).padStart(Math.max(4,String(Math.ceil(total/per)).length),'0')+'_p'+(begin+1)+'-'+end+'.pdf';
    out['PDF/'+file]=[data,{level:0}];entries.push({file,first_page:begin+1,last_page:end,bytes:data.length});
    await pause();
  }
  return {out,meta:{mode:'PDF',source_pages:total,parts:entries},message:total+' 页 · '+entries.length+' 份 PDF'};
}
async function textVolumes(bytes,file,limit,ocr,update){
  const pdf=ext(file)==='pdf',html=isHTML(file),book=mode()==='book'?new Pictures.Book(Number($('minEdge').value)):null;
  let parsed;
  if(pdf)parsed=await readPDF(bytes,ocr,update,book);
  else {
    const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
    if(html){
      if(/PK\x03\x04/.test(text))throw Error('请用 SingleFile 保存普通 HTML，压缩归档不支持。');
      update(.02,'整理网页正文');await pause();
      parsed=await WebBook.read(text,{book,clean:$('clean').checked,source:$('source').checked},update);
    }else parsed={pages:[text],review:[],recognized:[]};
  }
  const {pages,review,recognized}=parsed;
  guard();
  const t=Parcel.makeText(pages,limit,pdf,ext(file)==='srt',!!book?.figures.length);
  const forced=t.entries.some(p=>p.cut==='forced');
  const dir=review.length||forced?'REVIEW':'TEXT';
  const out={};
  t.entries.forEach((e,i)=>{out[dir+'/'+e.file]=t.data[i]});
  const meta={mode:dir,source_pages:pdf?pages.length:null,characters:t.points,encoding:'UTF-8',
    offset_unit:'Unicode code points, zero-based, end exclusive',page_start_offsets:t.starts,
    review_pages:review,ocr:recognized,parts:t.entries,
    reading_start_offsets:limit>12288?Parcel.split(pages.join('\n\n'),12288,ext(file)==='srt').map(c=>c.start):t.entries.map(e=>e.start)};
  if(html)Object.assign(meta,parsed.info);
  if(book){
    meta.title=meta.title||Parcel.safeName(file.name);
    meta.source_kind=meta.source_kind||ext(file).toUpperCase();
    Illustrated.pack(t,pages,book,meta,out);
  }
  const message=(pdf?pages.length+' 页 · ':'')+(pages.some(s=>s.trim())?t.entries.length+' 份 TXT · 已校验':'纯图片 · 未提取正文')+
    (review.length?' · '+review.length+' 页待复核（第 '+review.slice(0,5).map(r=>r.page).join('、')+(review.length>5?'…':'')+' 页）':'')+(forced?' · 有强制断点':'');
  const extra=book&&(html||pdf)?' · '+book.assets.length+' 张图 / '+book.figures.length+' 处引用'+
    (book.filtered?' · 已滤 '+book.filtered:'')+(book.issues.length?' · 缺图 '+book.issues.length:'')+
    (meta.css_review?' · 样式待复核':''):'';
  return {out,meta,book,message:message+extra,warn:dir==='REVIEW'||!!book?.issues.length||!!meta.css_review};
}
function failure(e){
  const msg=String(e?.message||e);
  if(e?.name==='PasswordException'||/encrypted|password/i.test(msg))return '无法处理加密 PDF，请选择可直接读取的副本。';
  if(/UTF-?8|encoded data/i.test(msg))return '请先将文本另存为 UTF-8。';
  if(/没有识别到|网页没有可读正文|请用 SingleFile|校验失败|没有页面|OCR 未能完成/.test(msg))return msg;
  return '处理失败，请检查文件是否损坏或过大，或改用另一种导出方式。';
}
function lock(yes){
  running=yes;
  for(const el of document.querySelectorAll('#settings,#choose,#demo,#webdemo,#clear,#queue button,#start')) el.disabled=yes;
  $('cancel').hidden=!yes;document.querySelector('progress').hidden=!yes;
}
$('start').onclick=async()=>{
  if(running||!selection.length)return;
  const pdf=mode()==='pdf',ocr=$('ocr').value;
  const limit=Number($('limit').value)||Number($('custom').value), per=Number($('pages').value);
  if(pdf?!$('pages').reportValidity():!Number($('limit').value)&&!$('custom').reportValidity())return;
  invalidate();lock(true);cancelled=false;
  let ok=0,warnings=0,fail=0;
  const zip={},previews=[],progress=document.querySelector('progress');
  progress.value=0;
  try{
    selection.forEach((f,i)=>row(i,'等待处理'));
    for(const [i,file] of selection.entries()){
      guard();
      const update=(p,msg)=>{progress.value=(i+p)/selection.length;row(i,msg);note('文档 '+(i+1)+' / '+selection.length+' · '+msg)};
      update(0,'准备中…'); await pause();
      try{
        const bytes=new Uint8Array(await file.arrayBuffer());
        const id=await Pictures.digest(bytes);
        const part=pdf?await pdfVolumes(bytes,per,update):await textVolumes(bytes,file,limit*1024,ocr,update);
        guard();
        const base=String(i+1).padStart(3,'0')+'_'+Parcel.safeName(file.name)+'/';
        for(const [name,data] of Object.entries(part.out))zip[base+name]=data;
        zip[base+'index.json']=Parcel.encode(JSON.stringify({source:file.name,source_sha256:id,...part.meta},null,2));
        if(part.book&&(part.book.figures.length||part.book.filtered||part.book.issues.length))
          previews.push(()=>addPreview(i,part.book,part.meta));
        row(i,part.message,!!part.warn); if(part.warn)warnings++; ok++;
      }catch(e){guard();row(i,failure(e),true);fail++}
    }
    guard();
    if(!ok){note('没有可打包的内容，请查看文件旁的提示。',true);return}
    if(Object.values(zip).reduce((n,f)=>n+(Array.isArray(f)?f[0]:f).length,0)>0xE0000000)throw Error('请分批导出');
    if(Object.keys(zip).length>=65535)throw Error('文件数量过多，请分批处理。');
    note('打包中…');progress.value=1;await pause();guard();
    const packed=fflate.zipSync(zip,{level:5});
    const a=$('again');
    resultURL=URL.createObjectURL(new Blob([packed],{type:'application/zip'}));
    a.href=resultURL;
    a.download=(selection.length===1?Parcel.safeName(selection[0].name):'PageParcel')+(pdf?'_PDF':mode()==='book'?'_图文':'_TXT')+'.zip';
    for(const show of previews)show();
    a.hidden=false;a.click();
    note('已打包 '+ok+' 份文档 · '+fmt(packed.length)+(warnings?' · '+warnings+' 份待复核':'')+(fail?' · '+fail+' 份失败未收录':''),!!(warnings||fail));
  }catch(e){
    if(cancelled)selection.forEach((f,i)=>row(i,'已取消'));
    note(cancelled?'已取消，本次未生成 ZIP。':'打包失败，请减少文件或分卷数量后重试。',true);
  }finally{
    lock(false);
    if(ocrWorker){ocrWorker.terminate();ocrWorker=null}
    if(workerURL){URL.revokeObjectURL(workerURL);workerURL=''}
  }
};
const dialog=document.querySelector('dialog');
const previewURLs=new Map();
function clearPreview(){
  for(const url of previewURLs.values())URL.revokeObjectURL(url);
  previewURLs.clear();
  $('gallery').replaceChildren();
  $('gallery').hidden=true;
  dialog.classList.remove('wide');
}
dialog.addEventListener('close',clearPreview);
function addPreview(i,book,meta){
  const btn=document.createElement('button');
  btn.type='button';btn.className='show-book';btn.textContent='查看图文';
  const item=$('queue').children[i];
  item.insertBefore(btn,item.lastElementChild);
  btn.onclick=()=>{
    clearPreview();
    const gallery=$('gallery');
    const make=(tag,p,s,cl)=>{
      const el=document.createElement(tag);
      if(s)el.textContent=s;
      if(cl)el.className=cl;
      p.append(el);
      return el;
    };
    $('how').hidden=$('notices').hidden=true;gallery.hidden=false;
    $('dialogTitle').textContent=meta.title;
    dialog.classList.add('wide');
    make('p',gallery,book.assets.length+' 张图片 · '+book.figures.length+' 处引用 · 已过滤 '+book.filtered+' 处小图 · '+book.issues.length+' 处未提取');
    if(meta.source_kind==='PDF')make('p',gallery,'下方显示同页文字开头。页内图片位置请查阅原版 PDF。');
    const reasons={not_embedded:'图片未嵌入，离线无法读取',image_too_large:'图片过大',unsupported_format:'不支持的图片格式',page_unavailable:'页面图片不可用',decode_error:'图片解码失败'};
    const assets=new Map(book.assets.map(a=>[a.id,a]));
    const anchors=[...book.figures,...book.issues].sort((a,b)=>a.offset-b.offset);
    let drawn=0;
    const more=make('button',gallery,'再看 30 处','mini');
    function draw(){
      for(const f of anchors.slice(drawn,drawn+30)){
        const card=make('div',gallery,'','reference');
        const asset=assets.get(f.image_id);
        if(asset){
          if(!previewURLs.has(f.file))previewURLs.set(f.file,URL.createObjectURL(new Blob([book.files[f.file][0]],{type:asset.mime})));
          const img=make('img',card);
          img.loading='lazy';img.src=previewURLs.get(f.file);img.alt=Illustrated.titleOf(f);
        }else make('small',card,reasons[f.reason]||'图片缺失','bad');
        const d=make('div',card);
        make('small',d,Illustrated.location(f)+(asset?' · '+asset.id+' · '+asset.width+' × '+asset.height:''));
        make('h3',d,f.caption||f.alt||f.id||'未提取');
        const p=make('p',d,f.before);
        make('em',p,f.page?'同页':'图');
        p.append(document.createTextNode(f.after));
        drawn++;
      }
      gallery.append(more);more.hidden=drawn>=anchors.length;
    }
    more.onclick=draw;draw();
    dialog.showModal();dialog.scrollTop=0;
  };
}
$('webdemo').onclick=()=>{
  if(running)return;
  function fabric(color,thread){
    const c=document.createElement('canvas');c.width=540;c.height=300;
    const ctx=c.getContext('2d');
    ctx.fillStyle=color;ctx.fillRect(0,0,540,300);
    for(let a=-300;a<600;a+=72){
      ctx.fillStyle=thread;ctx.globalAlpha=.44;
      ctx.beginPath();ctx.moveTo(a,0);ctx.lineTo(a+25,0);ctx.lineTo(a+325,300);ctx.lineTo(a+300,300);ctx.fill();
      ctx.globalAlpha=.8;ctx.strokeStyle=thread;ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(a+33,0);ctx.lineTo(a+333,300);ctx.stroke();
    }
    return c.toDataURL();
  }
  const green=fabric('#165b50','#95bf9e'),orange=fabric('#bb5232','#ffbc79');
  const doc='<!doctype html><html lang="zh"><title>工作室手记 · 两种斜纹</title><body><nav>工作室首页</nav><article>'+
    '<h1>试色 01　松绿</h1><p>我想用深色做外套，近看能看出织纹，远看尽量是一整片绿。</p>'+
    '<figure><img src="'+green+'" alt="绿底浅绿斜纹"><figcaption>松绿布样</figcaption></figure>'+
    '<h2>试色 02　陶橘</h2><p>把斜纹换成金色细线，放到袖口试试看。</p>'+
    '<figure><img src="'+orange+'"><figcaption>陶橘布样</figcaption></figure>'+
    '<p>再看看第一块。</p><img src="'+green+'" alt="回看第一块布料"><p>决定用松绿做外套，陶橘留给内衬。</p></article></body></html>';
  add([new File([doc],'两种斜纹.html',{type:'text/html'})]);
};
sync();
