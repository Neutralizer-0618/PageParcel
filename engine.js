/* Browser and Node share the exact same splitting code. */
const Parcel = (() => {
  const enc = new TextEncoder();
  const encode = s => enc.encode(s);
  const cue = /^[ \t]*(?:\d+[ .\t]+)?(?:INT\.?\/EXT\.|EXT\.?\/INT\.|I\/E\.|INT\.|EXT\.|(?:内景|外景|内外景)[ ·：:]|第[零〇一二三四五六七八九十百千万两\d]+[章回卷幕节场場集]|CHAPTER\s+(?:\d+|[a-z]+)\b|#{1,3}\s+)/gim;
  function split(text, maxBytes, subtitles=false) {
    if (!Number.isSafeInteger(maxBytes) || maxBytes<4 || maxBytes>1048576) throw Error('分卷大小无效');
    const starts=Array.from(text.matchAll(cue), m=>m.index);
    let pos=0, point=0, cursor=0, anchor=-1;
    const result=[];
    while(pos<text.length) {
      let end=pos, used=0;
      while(end<text.length){
        const c=text.codePointAt(end), len=c<128?1:c<2048?2:c<65536?3:4;
        if(used+len>maxBytes) break;
        used+=len;
        end+=c>65535?2:1;
      }
      let cut='end';
      if(end<text.length) {
        while(cursor<starts.length && starts[cursor]<=end) anchor=starts[cursor++];
        const low=pos+Math.floor((end-pos)/2);
        if(anchor>=low && anchor>pos) {end=anchor;cut='chapter_or_scene'}
        else {
          cut='forced';
          const slice=text.slice(low,end);
          const seps=[[/\r?\n[ \t]*\r?\n/g,'paragraph'],[/\n/g,'line'],[/[。！？]|[.!?]\s/g,'sentence']];
          for(const [re,mode] of seps) {
            let last=0;
            for(const m of slice.matchAll(re)) last=m.index+m[0].length;
            if(last){end=low+last;cut=subtitles&&mode==='paragraph'?'subtitle_gap':mode;break}
          }
        }
      }
      if(end<=pos)throw Error('无法确定分卷边界');
      const str=text.slice(pos,end), bytes=encode(str);
      if(bytes.length>maxBytes) throw Error('分卷越界');
      let count=0;for(const c of str) count++;
      result.push({data:bytes, start:point, end:point+count, from:pos, to:end, cut});
      point+=count;pos=end;
    }
    return result;
  }
  function makeText(pages, size, isPDF, subtitles=false, allowImagesOnly=false) {
    const offsets=[]; let units=0, points=0;
    const whole=pages.join('\n\n');
    for(const [i,s] of pages.entries()) {
      offsets.push({page:i+1,unit:units,point:points});
      units+=s.length+2;
      for(const c of s)points++;
      points+=2;
    }
    if (!whole.trim()&&!allowImagesOnly) throw Error('没有识别到可读文字。可改选「原版 PDF」保留页面。');
    const chunks=split(whole,size,subtitles);
    if(!chunks.length&&allowImagesOnly)chunks.push({data:encode(''),start:0,end:0,from:0,to:0,cut:'end'});
    const dec=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
    const entries=[],data=[];
    let cursor=0,idx=0;
    const pageAt=u=>{while(idx+1<offsets.length && offsets[idx+1].unit<=u)idx++;return idx+1};
    for (const [i,c] of chunks.entries()) {
      const str=dec.decode(c.data);
      if(cursor!==c.from || str!==whole.slice(c.from,c.to))throw Error('还原检查失败');
      cursor=c.to;
      const file=String(i+1).padStart(Math.max(4,String(chunks.length).length),'0')+'.txt';
      const info={file,start:c.start,end:c.end,bytes:c.data.length,cut:c.cut};
      if(isPDF){info.first_page=pageAt(c.from);info.last_page=pageAt(c.to-1)}
      entries.push(info);data.push(c.data);
    }
    if(cursor!==whole.length) throw Error('发现文字缺口');
    return {entries,data,starts:isPDF?offsets.map(o=>o.point):null,points:chunks.at(-1).end};
  }
  function safeName(name){
    const base=name.replace(/\.[^.]*$/,'').normalize('NFC').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069<>:"/\\|?*]/gu,'_').replace(/^\.+|[. ]+$/g,'');
    return Array.from(base).slice(0,48).join('').trim()||'document';
  }
  return {makeText,split,safeName,encode};
})();
if(typeof module!=='undefined') module.exports=Parcel;
