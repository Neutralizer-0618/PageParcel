// Assemble an offline HTML. The browser never needs npm or a web server.
const fs=require('node:fs'), {gzipSync}=require('node:zlib');
const read=p=>fs.readFileSync(p,'utf8');
const base='node_modules/';
const data={};
const notice=[];
function binary(key,rel,pack=true){
  const b=fs.readFileSync(base+rel);
  data[key]=(pack?gzipSync(b,{level:9}):b).toString('base64');
}
for(const [key,name] of Object.entries({
  main:'pdfjs-dist/legacy/build/pdf.min.mjs',
  pdfworker:'pdfjs-dist/legacy/build/pdf.worker.min.mjs',
  pdflib:'pdf-lib/dist/pdf-lib.min.js',
  tesseract:'tesseract.js/dist/tesseract.min.js',
  worker:'tesseract.js/dist/worker.min.js',
  core:'tesseract.js-core/tesseract-core-lstm.wasm.js'
})) binary(key,name);
for(const lang of ['eng','chi_sim']) binary(lang,'@tesseract.js-data/'+lang+'/4.0.0_best_int/'+lang+'.traineddata.gz',false);
for (const dir of ['cmaps','standard_fonts','wasm']) {
  for (const name of fs.readdirSync(base+'pdfjs-dist/'+dir).sort()){
    if(name.includes('LICENSE'))continue;
    if(!/\.(bcmap|ttf|pfb|wasm)$/.test(name)) continue;
    binary(name,'pdfjs-dist/'+dir+'/'+name);
  }
}
for (const mod of ['pdfjs-dist','pdfjs-dist/cmaps','pdfjs-dist/standard_fonts','pdfjs-dist/wasm','pdf-lib','fflate','tesseract.js','tesseract.js/dist','tesseract.js-core','@pdf-lib/standard-fonts','@pdf-lib/upng','tslib','pako']) {
  for(const n of fs.readdirSync(base+mod).sort())if(/LICENSE|COPYRIGHT/i.test(n))
    notice.push('=== '+mod+' / '+n+' ===\n'+read(base+mod+'/'+n));
}
notice.push('Tesseract OCR tessdata chi_sim and eng · https://github.com/tesseract-ocr/tessdata_best · Apache License 2.0 (text above)\nPackaged by @tesseract.js-data/chi_sim and @tesseract.js-data/eng v1.0.0 · MIT, Balearica and contributors · https://github.com/naptha/tessdata');
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;');
let html=read('template.html');
for (const [k,v] of Object.entries({styles:read('style.css'),notices:esc(notice.join('\n\n')),data:JSON.stringify(data),zip:read(base+'fflate/umd/index.js'),engine:read('engine.js'),app:['pictures.js','web-book.js','pdf-pics.js','illustrated.js','app.js'].map(read).join('\n;\n')})){
  if(!html.includes('<!--'+k+'-->'))throw Error(k);
  html=html.replace('<!--'+k+'-->',()=>v);
}
fs.writeFileSync('PageParcel.html',html);
console.log('PageParcel.html',Buffer.byteLength(html),'bytes');
