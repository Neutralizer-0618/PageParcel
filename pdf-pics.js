'use strict';
// PDF objects have a reliable page number but not necessarily an adjacent sentence.
const PdfPics=(()=>{
  async function save(img,book,clip){
    const {width:w,height:h}=img;
    const {x,y,w:width,h:height}=clip||{x:0,y:0,w,h};
    if(Pictures.small(width,height,book.min))return null;
    if(!Pictures.readable(w,h)||!Pictures.readable(width,height))throw Error('image_too_large');
    const canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    try{
      const ctx=canvas.getContext('2d');
      if(img.bitmap)ctx.drawImage(img.bitmap,x,y,width,height,0,0,width,height);
      else{
        const d=img.data,pixels=ctx.createImageData(width,height);
        if(!d||![1,2,3].includes(img.kind))throw Error('unsupported_format');
        const a=pixels.data;
        let to=0;
        for(let j=y;j<y+height;j++){
          for(let i=x;i<x+width;i++){
            if(img.kind===1){
              const v=d[Math.ceil(w/8)*j+(i>>3)] & (128>>(i%8))?255:0;
              a[to++]=v;a[to++]=v;a[to++]=v;a[to++]=255;
            }else{
              let k=(i+j*w)*(img.kind===3?4:3);
              a[to++]=d[k++];a[to++]=d[k++];a[to++]=d[k++];a[to++]=img.kind===3?d[k]:255;
            }
          }
        }
        ctx.putImageData(pixels,0,0);
      }
      const bytes=await Pictures.png(canvas);
      return await book.register({bytes,format:'png',width,height,conversion:'pdf_to_png'});
    }finally{canvas.width=canvas.height=1}
  }
  async function collect(page,n,reader,book){
    const op=reader.OPS, where={page:n,attachment:'pdf_page',kind:'pdf'};
    const cache=new Map();
    let list;
    try{list=await page.getOperatorList()}catch{book.miss(where,'page_unavailable');return}
    for(const [i,fn] of list.fnArray.entries()){
      const ref=fn===op.paintImageXObject||fn===op.paintImageXObjectRepeat;
      const group=fn===op.paintInlineImageXObjectGroup;
      if(!ref&&!group&&fn!==op.paintInlineImageXObject)continue;
      const args=list.argsArray[i],first=args[0];
      const count=group?args[1].length:fn===op.paintImageXObjectRepeat?args[3].length/2:1;
      for(let k=0;k<count;k++){
        guard();
        try{
          let asset;
          if(ref&&cache.has(first))asset=cache.get(first);
          else{
            let image=first;
            if(ref){
              const objs=first.startsWith('g_')?page.commonObjs:page.objs;
              image=await timed(new Promise(resolve=>objs.get(first,resolve)),10000);
            }
            asset=await save(image,book,group?args[1][k]:null);
            if(ref)cache.set(first,asset);
          }
          book.record(asset,where);
        }catch(e){
          book.miss(where,['image_too_large','unsupported_format'].includes(e.message)?e.message:'decode_error');
        }
      }
    }
  }
  return {collect};
})();
