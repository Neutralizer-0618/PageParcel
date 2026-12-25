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
// Only UI labels are localized. Input, extracted text and ZIP bytes are never rewritten.
let chinese=false;
const T=(en,zh)=>chinese?zh:en;
const bilingual=new Map();
function display(el,copy){
  if(Array.isArray(copy)){
    bilingual.set(el,copy);
    el.textContent=T(...copy);
  }else{
    bilingual.delete(el);
    el.textContent=copy;
  }
}
for(const el of document.querySelectorAll('[data-zh]'))display(el,[el.textContent,el.dataset.zh]);
function languageUI(){
  document.documentElement.lang=T('en','zh-Hans');
  const button=$('language');
  button.lang=T('zh-Hans','en');
  button.textContent=T('中文','English');
  button.setAttribute('aria-label',T('Switch to Chinese','切换到英文'));
  $('sourceLabel').title=T('Paths may include personal information.','可能含私人路径，仅在需要时勾选');
  for(const [el,copy] of bilingual){
    if(el.isConnected)el.textContent=T(...copy);
    else bilingual.delete(el);
  }
  for(const [i,el] of [...$('queue').children].entries()){
    el.lastElementChild.setAttribute('aria-label',T('Remove ','移除 ')+selection[i].name);
  }
}
$('language').onclick=()=>{
  chinese=!chinese;
  languageUI();
};
function note(message,warning=false){
  display($('status'),message);
  $('status').classList.toggle('bad',warning);
}
function invalidate(){
  for(const btn of document.querySelectorAll('.show-book')){bilingual.delete(btn);btn.remove()}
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
  display($('modeHint'),mode()==='book'
    ?['Includes TXT, Markdown, images, an offline reader, and an index.','内含 TXT、图文 Markdown、可用图片、离线阅读页和索引。']
    :['Split text at chapters or scenes and include a position index.','按章节或场景切分，保留纯文字和索引。']);
  $('webdemo').hidden=pdf;
  document.querySelector('.demos span').hidden=pdf;
  $('textOptions').hidden=pdf; $('pdfOptions').hidden=!pdf;
  $('customBox').hidden=$('limit').value!=='0';
  $('ocr').disabled=!hasPDF&&!!n;
  display($('types'),pdf?['PDF · Select one or more','PDF · 可多选']:['SingleFile HTML, PDF, TXT, MD, SRT, ASS · Select one or more','SingleFile HTML、PDF、TXT、MD、SRT、ASS · 可多选']);
  $('files').accept=pdf?'.pdf':'.html,.htm,.pdf,.md,.txt,.srt,.ass';
  $('clear').hidden=$('queue').hidden=!n;
  $('drop').classList.toggle('compact',!!n);
  display($('choose').querySelector('span'),n?['Add files','继续添加']:['Choose files','选择文件']);
  const wrong=pdf&&selection.some(f=>ext(f)!=='pdf');
  $('start').disabled=!n||wrong;
  $('queue').replaceChildren();
  for(const el of bilingual.keys())if(!el.isConnected)bilingual.delete(el);
  selection.forEach((f,i)=>{
    const el=document.createElement('div');el.className='row';
    el.innerHTML='<b></b><div><strong></strong><small></small></div><button type="button">×</button>';
    el.querySelector('b').textContent=ext(f).toUpperCase();
    el.querySelector('strong').textContent=f.name;
    el.querySelector('small').textContent=fmt(f.size);
    const btn=el.querySelector('button');
    btn.setAttribute('aria-label',T('Remove ','移除 ')+f.name);
    btn.onclick=()=>{if(!running){selection.splice(i,1);sync()}};
    $('queue').append(el);
  });
  const total=fmt(selection.reduce((a,f)=>a+f.size,0));
  note(wrong?['Remove non-PDF files or switch to Illustrated.','按页切分只支持 PDF，请移除其他格式或切回图文包。']:
    message||(n?[n+(n===1?' file':' files')+' · '+total,'已选择 '+n+' 份文档，合计 '+total]:['Waiting for files','等待添加文件']),warning||wrong);
}
function add(files){
  if(running)return;
  let skipped=0;
  for(const f of files){
    if(!/\.(html?|pdf|txt|md|srt|ass)$/i.test(f.name)||!f.size){skipped++;continue}
    selection.push(f);
  }
  sync(skipped?['Skipped empty or unsupported files: '+skipped,'跳过 '+skipped+' 个空文件或不支持的文件。']:'',!!skipped);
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
  }catch{note(['Could not load the demo. Try a recent browser.','示例无法加载，请用新版浏览器打开。'],true)}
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
  $('dialogTitle').textContent=help?T('Help','使用说明'):T('Open-source licenses','开源组件与许可');
  document.querySelector('dialog').showModal(); document.querySelector('dialog').scrollTop=0;
};
$('close').onclick=()=>document.querySelector('dialog').close();
$('cancel').onclick=()=>{cancelled=true;note(['Stopping…','正在停止…'])};
function guard(){if(cancelled)throw Error('已取消')}
function row(i,txt,bad=false){
  const tag=$('queue').children[i].querySelector('small');
  display(tag,txt);tag.classList.toggle('bad',bad);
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
      guard();update((i-1)/doc.numPages,[T('Reading page ','读页 ')+i,doc.numPages].join(' / '));
      const page=await doc.getPage(i);
      let text='',failed=false;
      try {text=textLines((await page.getTextContent()).items)}catch{failed=true}
      const short=text.replace(/\s/g,'').length<12, odd=/[\uFFFD\u0000]/.test(text);
      if(ocr==='all'||(ocr==='auto'&&(short||odd||failed))){
        guard();update((i-1)/doc.numPages,T('OCR · Page '+i+' / '+doc.numPages,'OCR 识别第 '+i+' / '+doc.numPages+' 页'));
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
    guard();update(begin/total,T('Splitting page '+(begin+1)+' / '+total,'拆分第 '+(begin+1)+' / '+total+' 页'));
    const d=await PDFDocument.create(),end=Math.min(total,begin+per);
    const pages=await d.copyPages(src,Array.from({length:end-begin},(_,k)=>begin+k));
    for(const p of pages)d.addPage(p);
    const data=await d.save(),check=await PDFDocument.load(data,{updateMetadata:false});
    if(check.getPageCount()!==end-begin)throw Error('页数校验失败');
    const file=String(entries.length+1).padStart(Math.max(4,String(Math.ceil(total/per)).length),'0')+'_p'+(begin+1)+'-'+end+'.pdf';
    out['PDF/'+file]=[data,{level:0}];entries.push({file,first_page:begin+1,last_page:end,bytes:data.length});
    await pause();
  }
  return {out,meta:{mode:'PDF',source_pages:total,parts:entries},message:[total+' pages · PDF files: '+entries.length,total+' 页 · '+entries.length+' 份 PDF']};
}
async function textVolumes(bytes,file,limit,ocr,update){
  const pdf=ext(file)==='pdf',html=isHTML(file),book=mode()==='book'?new Pictures.Book(Number($('minEdge').value)):null;
  let parsed;
  if(pdf)parsed=await readPDF(bytes,ocr,update,book);
  else {
    const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
    if(html){
      if(/PK\x03\x04/.test(text))throw Error('请用 SingleFile 保存普通 HTML，压缩归档不支持。');
      update(.02,T('Reading page content','整理网页正文'));await pause();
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
    Illustrated.pack(t,pages,book,meta,out,chinese);
  }
  const message=(pdf?pages.length+' 页 · ':'')+(pages.some(s=>s.trim())?t.entries.length+' 份 TXT · 已校验':'纯图片 · 未提取正文')+
    (review.length?' · '+review.length+' 页待复核（第 '+review.slice(0,5).map(r=>r.page).join('、')+(review.length>5?'…':'')+' 页）':'')+(forced?' · 有强制断点':'');
  const extra=book&&(html||pdf)?' · '+book.assets.length+' 张图 / '+book.figures.length+' 处引用'+
    (book.filtered?' · 已滤 '+book.filtered:'')+(book.issues.length?' · 缺图 '+book.issues.length:'')+
    (meta.css_review?' · 样式待复核':''):'';
  const english=[
    pdf?'Pages: '+pages.length:'',
    pages.some(s=>s.trim())?'TXT files verified: '+t.entries.length:'Images only',
    review.length?'Check pages: '+review.slice(0,5).map(r=>r.page).join(', ')+(review.length>5?'…':''):'',
    forced?'Forced break':'',
    book&&(html||pdf)?'Images: '+book.assets.length+' / references: '+book.figures.length:'',
    book?.filtered?'Filtered: '+book.filtered:'',
    book?.issues.length?'Missing: '+book.issues.length:'',
    meta.css_review?'Check styles':''
  ].filter(Boolean).join(' · ');
  return {out,meta,book,message:[english,message+extra],warn:dir==='REVIEW'||!!book?.issues.length||!!meta.css_review};
}
const errors={
  '没有识别到可读文字。可改选「原版 PDF」保留页面。':'No readable text. For PDFs, select PDF to keep the original pages.',
  '网页没有可读正文，图像过小。请改选「保留全部尺寸」。':'No text found and the images are too small. Choose Keep all sizes.',
  '网页没有可读正文或可用图片。请检查已保存的内容，或取消网页清理。':'No readable text or images. Check the saved page or disable cleanup.',
  '请用 SingleFile 保存普通 HTML，压缩归档不支持。':'Save regular HTML with SingleFile. Compressed archives are unsupported.',
  '图片位置校验失败':'Image position check failed.',
  '图文关联校验失败':'Image reference check failed.',
  '页数校验失败':'Page count check failed.',
  'PDF 没有页面':'This PDF has no pages.',
  'OCR 未能完成，请尝试仅提取现有文字或导出原版 PDF。':'OCR failed. Try using existing text only or choose PDF.'
};
function failure(e){
  const msg=String(e?.message||e);
  if(e?.name==='PasswordException'||/encrypted|password/i.test(msg))return ['Cannot read an encrypted PDF. Choose an unencrypted copy.','无法处理加密 PDF，请选择可直接读取的副本。'];
  if(/UTF-?8|encoded data/i.test(msg))return ['Save text as UTF-8 first.','请先将文本另存为 UTF-8。'];
  if(Object.hasOwn(errors,msg))return [errors[msg],msg];
  return ['Check for damage, try smaller files, or change the output format.','处理失败，请检查文件是否损坏或过大，或改用另一种导出方式。'];
}
function lock(yes){
  running=yes;
  for(const el of document.querySelectorAll('#language,#settings,#choose,#demo,#webdemo,#clear,#queue button,#start')) el.disabled=yes;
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
    selection.forEach((f,i)=>row(i,['Waiting','等待处理']));
    for(const [i,file] of selection.entries()){
      guard();
      const update=(p,msg)=>{progress.value=(i+p)/selection.length;row(i,msg);note(T('File ','文档 ')+(i+1)+' / '+selection.length+' · '+msg)};
      update(0,T('Preparing…','准备中…')); await pause();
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
    if(!ok){note(['Nothing to export. Check the message beside each file.','没有可打包的内容，请查看文件旁的提示。'],true);return}
    if(Object.values(zip).reduce((n,f)=>n+(Array.isArray(f)?f[0]:f).length,0)>0xE0000000)throw Error('请分批导出');
    if(Object.keys(zip).length>=65535)throw Error('文件数量过多，请分批处理。');
    note(T('Creating ZIP…','打包中…'));progress.value=1;await pause();guard();
    const packed=fflate.zipSync(zip,{level:5});
    const a=$('again');
    resultURL=URL.createObjectURL(new Blob([packed],{type:'application/zip'}));
    a.href=resultURL;
    a.download=(selection.length===1?Parcel.safeName(selection[0].name):'PageParcel')+(pdf?'_PDF':mode()==='book'?T('_Illustrated','_图文'):'_TXT')+'.zip';
    for(const show of previews)show();
    a.hidden=false;a.click();
    note(['Files packed: '+ok+' · '+fmt(packed.length)+(warnings?' · Review: '+warnings:'')+(fail?' · Failed: '+fail:''),
      '已打包 '+ok+' 份文档 · '+fmt(packed.length)+(warnings?' · '+warnings+' 份待复核':'')+(fail?' · '+fail+' 份失败未收录':'')],!!(warnings||fail));
  }catch(e){
    if(cancelled)selection.forEach((f,i)=>row(i,['Canceled','已取消']));
    note(cancelled?['Canceled. No ZIP was created.','已取消，本次未生成 ZIP。']:['Could not create the ZIP. Try fewer files or parts.','打包失败，请减少文件或分卷数量后重试。'],true);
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
  btn.type='button';btn.className='show-book';display(btn,['Preview','查看图文']);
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
    make('p',gallery,T('Images: '+book.assets.length+' · References: '+book.figures.length+' · Filtered: '+book.filtered+' · Missing: '+book.issues.length,book.assets.length+' 张图片 · '+book.figures.length+' 处引用 · 已过滤 '+book.filtered+' 处小图 · '+book.issues.length+' 处未提取'));
    if(meta.source_kind==='PDF')make('p',gallery,T('The text below starts at the top of the page. See the original PDF for the exact image position.','下方显示同页文字开头。页内图片位置请查阅原版 PDF。'));
    const reasons={not_embedded:T('Image is not embedded','图片未嵌入，离线无法读取'),image_too_large:T('Image too large','图片过大'),unsupported_format:T('Unsupported image format','不支持的图片格式'),page_unavailable:T('Page image unavailable','页面图片不可用'),decode_error:T('Image decoding failed','图片解码失败')};
    const assets=new Map(book.assets.map(a=>[a.id,a]));
    const anchors=[...book.figures,...book.issues].sort((a,b)=>a.offset-b.offset);
    let drawn=0;
    const more=make('button',gallery,T('Show 30 more','再看 30 处'),'mini');
    function draw(){
      for(const f of anchors.slice(drawn,drawn+30)){
        const card=make('div',gallery,'','reference');
        const asset=assets.get(f.image_id);
        if(asset){
          if(!previewURLs.has(f.file))previewURLs.set(f.file,URL.createObjectURL(new Blob([book.files[f.file][0]],{type:asset.mime})));
          const img=make('img',card);
          img.loading='lazy';img.src=previewURLs.get(f.file);img.alt=Illustrated.titleOf(f);
        }else make('small',card,reasons[f.reason]||T('Missing image','图片缺失'),'bad');
        const d=make('div',card);
        make('small',d,Illustrated.location(f,chinese)+(asset?' · '+asset.id+' · '+asset.width+' × '+asset.height:''));
        make('h3',d,f.caption||f.alt||f.id||T('Unavailable','未提取'));
        const p=make('p',d,f.before);
        make('em',p,f.page?T('Same page','同页'):T('Image','图'));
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
  const doc=!chinese?
    '<!doctype html><html lang="en"><title>Studio notes · Two twills</title><body><nav>Studio home</nav><article>'+
    '<h1>Swatch 01 · Pine green</h1><p>I want a dark coat. The weave should show up close and look solid green from a distance.</p>'+
    '<figure><img src="'+green+'" alt="Pale green stripes on pine green"><figcaption>Pine green twill</figcaption></figure>'+
    '<h2>Swatch 02 · Terracotta</h2><p>Try a fine gold thread at the cuffs.</p>'+
    '<figure><img src="'+orange+'"><figcaption>Terracotta twill</figcaption></figure>'+
    '<p>One more look at the first swatch.</p><img src="'+green+'" alt="Pine green again"><p>Pine green for the coat, terracotta for the lining.</p></article></body></html>':
    '<!doctype html><html lang="zh"><title>工作室手记 · 两种斜纹</title><body><nav>工作室首页</nav><article>'+
    '<h1>试色 01　松绿</h1><p>我想用深色做外套，近看能看出织纹，远看尽量是一整片绿。</p>'+
    '<figure><img src="'+green+'" alt="绿底浅绿斜纹"><figcaption>松绿布样</figcaption></figure>'+
    '<h2>试色 02　陶橘</h2><p>把斜纹换成金色细线，放到袖口试试看。</p>'+
    '<figure><img src="'+orange+'"><figcaption>陶橘布样</figcaption></figure>'+
    '<p>再看看第一块。</p><img src="'+green+'" alt="回看第一块布料"><p>决定用松绿做外套，陶橘留给内衬。</p></article></body></html>';
  add([new File([doc],T('Two twills.html','两种斜纹.html'),{type:'text/html'})]);
};
sync();
