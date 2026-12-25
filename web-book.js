'use strict';
const WebBook=(()=>{
  const clean=s=>(s||'').replace(/\s+/g,' ').trim();
  const label=s=>clean(s).slice(0,600);
  const external=s=>{
    try{
      const u=new URL(s);
      if(/^https?:$/.test(u.protocol))return u.origin+u.pathname;
    }catch{}
    return null;
  };
  const imgData=s=>/^data:(?:image\/[\w.+-]+|application\/octet-stream)?[;,]/i.test(s);
  const graphic=s=>/(?:url\(|var\(\s*--sf-img-)/i.test(s);
  const block=new Set('address article aside blockquote dd details div dl dt fieldset figcaption figure footer h1 h2 h3 h4 h5 h6 header hr li main ol p pre section summary table tr ul'.split(' '));
  const ignore='script,style,noscript,template,iframe,frame,object,embed,link,base,meta,title,head,svg,canvas,audio,input,textarea,select,option,button,[hidden]';
  const chrome='nav,[role="navigation"],[role="toolbar"],[role="menu"],[role="banner"],[role="contentinfo"],[role="search"],form,aside:not(.portable-infobox):not(.infobox):not([role="note"]),footer,.mw-editsection,.mw-jump-link,.catlinks,.printfooter,.cookie-banner,.social-share';
  const urlRE=/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/gi;
  function cssSources(s,vars) {
    const out=[];
    for(const m of s.matchAll(/var\(\s*(--sf-img-[\w-]+)/gi)){
      if(vars.has(m[1]))out.push(vars.get(m[1]));
    }
    for(const m of s.matchAll(urlRE)){
      const url=(m[1]||m[2]||m[3]||'').trim();
      if(imgData(url))out.push(url);
    }
    return out;
  }
  function styles(root){
    const vars=new Map(),bound=new WeakMap();
    let limited=false,rules=0;
    const visit=list=>{
      for(const rule of list){
        if(rule.cssRules?.length&&!rule.selectorText){visit(rule.cssRules);continue}
        if(!rule.style||!rule.selectorText)continue;
        const s=rule.style;
        for(const name of s){
          if(!name.startsWith('--sf-img-'))continue;
          const [url]=cssSources(s.getPropertyValue(name),vars);
          if(url)vars.set(name,url);
        }
        const css=[s.content,s.backgroundImage].filter(x=>x&&graphic(x)).join(' ');
        if(!css||!/data:image|--sf-img-|data:application\/octet-stream/i.test(css))continue;
        const sel=rule.selectorText;
        if(sel.includes('::')||sel.includes(':has(')||sel.length>600||++rules>1500){limited=true;continue}
        try{for(const node of root.querySelectorAll(sel))bound.set(node,css)}catch{limited=true}
      }
    };
    // A constructed stylesheet is never adopted into the document.
    for(const style of root.querySelectorAll('style')){
      const text=style.textContent;
      if(!/--sf-img-|data:image|data:application\/octet-stream/i.test(text))continue;
      try{
        const sheet=new CSSStyleSheet();
        sheet.replaceSync(text);
        visit(sheet.cssRules);
      }catch{limited=true}
    }
    return {bound,vars,limited};
  }
  function candidates(el,css,isImg){
    const result=cssSources(css.bound.get(el)||'',css.vars);
    const inline=el.getAttribute('style')||'';
    if(graphic(inline))result.unshift(...cssSources(inline,css.vars));
    if(isImg){
      const embedded=[];
      for(const key of ['src','data-original','data-src','data-lazy-src']){
        const v=el.getAttribute(key)?.trim();
        if(v&&imgData(v)){
          if(/^data:image\/svg\+xml/i.test(v))result.push(v);
          else embedded.push(v);
        }
      }
      result.unshift(...embedded);
      const sources=el.parentElement?.localName==='picture'?[...el.parentElement.querySelectorAll('source'),el]:[el];
      for(const source of sources){
        const set=source.getAttribute('srcset')||'';
        for(const m of set.matchAll(/data:image\/[\w.+-]+;base64,[a-zA-Z0-9+\/=]+/gi))result.push(m[0]);
      }
    }else if(el.localName==='video'){
      const v=el.getAttribute('poster');
      if(v&&imgData(v))result.push(v);
    }
    return [...new Set(result)];
  }
  function parse(source,options) {
    // Template content is inert: never adopt these nodes, URL attributes or styles.
    const tpl=document.createElement('template');
    tpl.innerHTML=source;
    const root=tpl.content;
    const header=source.slice(0,16384).match(/<!--\s*(?:Page saved with SingleFile|Archive processed by SingleFile)[\s\S]*?-->/i)?.[0]||'';
    const title=label(root.querySelector('title')?.textContent||root.querySelector('h1')?.textContent);
    const info={source_kind:header?'SingleFile':'HTML',title,cleaned:options.clean};
    if(options.source){
      info.source_url=external(header.match(/\burl:\s*([^\s]+)/i)?.[1]||root.querySelector('link[rel~="canonical"]')?.getAttribute('href')||root.querySelector('meta[property="og:url"]')?.content);
      info.saved_date=label(header.match(/saved date:[ \t]*([^\n]+)/i)?.[1]);
    }
    const css=options.book?styles(root):null;
    if(css?.limited)info.css_review=true;
    const hidden=options.clean?ignore+','+chrome:ignore;
    for(const el of root.querySelectorAll(hidden))el.remove();
    if(options.clean){
      for(const el of root.querySelectorAll('[style]')){
        if(el.style.display==='none'||el.style.visibility==='hidden')el.remove();
      }
    }
    let text='',pending='',section='';
    const pictures=[];
    const gap=s=>{if(text&&s.length>pending.length)pending=s};
    const push=word=>{if(word){text+=pending+word;pending=''}};
    function walk(el,pre=false){
      if(el.nodeType===3){
        const s=el.data;
        if(pre){push(s);return}
        if(/^\s/.test(s))gap(' ');
        push(clean(s));
        if(/\s$/.test(s))gap(' ');
        return;
      }
      if(el.nodeType!==1)return;
      const tag=el.localName;
      if(tag==='br'){gap('\n');return}
      if(block.has(tag))gap('\n\n');
      else if(tag==='td'||tag==='th')gap('\t');
      if(/^h[1-6]$/.test(tag))section=label(el.textContent);
      if(css){
        const isImg=tag==='img';
        const values=candidates(el,css,isImg);
        if(isImg||values.length){
          const caption=el.closest('figure')?.querySelector('figcaption')?.textContent
            ||el.closest('.thumb,.thumbinner')?.querySelector('.thumbcaption')?.textContent
            ||el.getAttribute('title')||'';
          const alt=el.getAttribute('alt')||el.getAttribute('aria-label')||'';
          const where={unit:text.length,attachment:'html_position',kind:isImg?'image':tag==='video'?'poster':'css',section,caption:label(caption),alt:label(alt)};
          pictures.push({values,where});
        }
      }
      for(const c of el.childNodes)walk(c,pre||tag==='pre');
      if(block.has(tag))gap(tag==='tr'||tag==='li'?'\n':'\n\n');
    }
    for(const el of root.childNodes)walk(el);
    return {text,info,pictures};
  }
  async function read(source,options,update){
    const {text,info,pictures}=parse(source,options),book=options.book;
    const cache=new Map();
    for(const [i,{values,where}] of pictures.entries()){
      guard();
      if(i%8===0){update(i/pictures.length,T('Extracting image ','提取网页图片 ')+(i+1)+' / '+pictures.length);await pause()}
      let stored,reason=values.length?'decode_error':'not_embedded',filtered=false;
      for(const url of values){
        if(/^data:image\/svg\+xml,/i.test(url)&&url.length<300&&/rect fill-opacity=.0./.test(url))continue;
        try{
          if(!cache.has(url))cache.set(url,await book.register(await Pictures.decode(url,book.min)));
          const asset=cache.get(url);
          if(asset){stored=asset;break}
          filtered=true;
        }catch(e){if(['unsupported_format','image_too_large'].includes(e.message))reason=e.message}
      }
      if(stored||filtered)book.record(stored,where);
      else book.miss(where,reason);
    }
    if(!text.trim()&&!book?.figures.length){
      if(book?.filtered)throw Error('网页没有可读正文，图像过小。请改选「保留全部尺寸」。');
      throw Error('网页没有可读正文或可用图片。请检查已保存的内容，或取消网页清理。');
    }
    return {pages:[text],review:[],recognized:[],info};
  }
  return {read};
})();
