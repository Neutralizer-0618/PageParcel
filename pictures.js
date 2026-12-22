'use strict';
// A saved picture may have many occurrences. Coordinates are attached to occurrences.
const Pictures = (() => {
  const mime = {png:'image/png',jpg:'image/jpeg',webp:'image/webp',gif:'image/gif',avif:'image/avif',bmp:'image/bmp'};
  function identify(d){
    const h=String.fromCharCode(...d.subarray(0,32));
    if(h.startsWith('\x89PNG\r\n\x1a\n'))return 'png';
    if(h.startsWith('\xff\xd8\xff'))return 'jpg';
    if(h.startsWith('GIF87a')||h.startsWith('GIF89a'))return 'gif';
    if(h.startsWith('RIFF')&&h.slice(8,12)==='WEBP')return 'webp';
    if(h.slice(4,8)==='ftyp'&&/avi[fs]/.test(h))return 'avif';
    if(h.startsWith('BM'))return 'bmp';
    return null;
  }
  const small=(w,h,min)=>min>0 && (Math.max(w,h)<min||Math.min(w,h)<8);
  const readable=(w,h)=>w>0&&h>0&&w*h<=64000000;
  const digest=async data=>globalThis.crypto?.subtle
    ?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),n=>n.toString(16).padStart(2,'0')).join(''):null;
  function dataBytes(url) {
    const comma=url.indexOf(',');
    if(comma<5)throw Error('invalid_data');
    const encoding=url.slice(5,comma);
    let b=url.slice(comma+1);
    if(b.length>100*1024*1024)throw Error('image_too_large');
    if(/;base64\s*$/i.test(encoding)){
      if(b.includes('%'))b=decodeURIComponent(b);
      b=atob(b);
    } else if(/image\/svg\+xml/i.test(encoding)){
      return Parcel.encode(decodeURIComponent(b));
    }else{
      b=b.replace(/%([0-9a-f]{2})/ig,(_,hex)=>String.fromCharCode(parseInt(hex,16)));
    }
    const bytes=new Uint8Array(b.length);
    for(let n=0;n<b.length;n++)bytes[n]=b.charCodeAt(n);
    return bytes;
  }
  async function png(canvas) {
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if(!blob)throw Error('decode_error');
    return new Uint8Array(await blob.arrayBuffer());
  }
  // Only raster bytes leave this decoder. No imported markup or active SVG is exported.
  async function decode(url,min) {
    let bytes=dataBytes(url), format=identify(bytes);
    const svg=!format&&/^data:image\/svg\+xml[,;]/i.test(url);
    if(!format&&!svg)throw Error('unsupported_format');
    const image=new Image();
    const src=URL.createObjectURL(new Blob([bytes],{type:svg?'image/svg+xml':mime[format]}));
    try {
      image.src=src;
      await timed(image.decode(),20000);
      const w=image.naturalWidth,h=image.naturalHeight;
      if(!w||!h)throw Error('decode_error');
      if(small(w,h,min))return null;
      if(svg){
        if(!readable(w,h))throw Error('image_too_large');
        const canvas=document.createElement('canvas');
        canvas.width=w;canvas.height=h;
        try{
          canvas.getContext('2d').drawImage(image,0,0,w,h);
          bytes=await png(canvas);format='png';
        }finally{canvas.width=canvas.height=1}
      }
      return {bytes,format,width:w,height:h,conversion:svg?'svg_to_png':'embedded_bytes'};
    }finally{URL.revokeObjectURL(src)}
  }
  class Book {
    constructor(min){
      this.min=min;
      this.files={};this.assets=[];this.figures=[];this.issues=[];this.filtered=0;
      this.byKey=new Map();
    }
    async register(pic){
      if(!pic)return null;
      const {bytes,format,width,height,conversion}=pic;
      const sha=await digest(bytes);
      const key=sha||[bytes.length,fflate.crc32?.(bytes),bytes[0],width,height].join(':');
      const group=this.byKey.get(key)||[];
      for(const other of group){
        const before=this.files[other.file][0];
        if(before.length===bytes.length&&bytes.every((v,i)=>v===before[i]))return other;
      }
      const id='img'+String(this.assets.length+1).padStart(4,'0');
      const asset={id,file:'IMAGES/'+id+'.'+format,mime:mime[format],width,height,bytes:bytes.length,sha256:sha,conversion};
      this.files[asset.file]=[bytes,{level:0}];
      this.assets.push(asset);group.push(asset);this.byKey.set(key,group);
      return asset;
    }
    record(asset,where){
      if(asset)this.figures.push({...where,image_id:asset.id,file:asset.file});
      else this.filtered++;
    }
    miss(where,reason){
      this.issues.push({...where,reason});
    }
  }
  return {Book,decode,small,readable,digest,png};
})();
