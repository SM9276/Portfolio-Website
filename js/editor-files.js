/* Direct saves: localhost helper, or a user-approved website directory. */
window.PortfolioFiles = (() => {
  "use strict";
  const encode = new TextEncoder(), decode = new TextDecoder();
  let server=null, folder=null;
  const root = new URL("../", document.currentScript.src);
  const allow = /^(index\.html|photography\.html|resume\.pdf|projects\/(?:[a-z0-9][a-z0-9-]{0,80}\.html|w124-log\.js))$/;
  const permitted=path=>allow.test(path)&&path!=="projects/w124-editor.html";
  const asBytes=value=>typeof value==="string"?encode.encode(value):value instanceof Uint8Array?value:new Uint8Array(value);
  const base64=bytes=>{let raw="";for(let i=0;i<bytes.length;i+=32768)raw+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(raw);};
  const sha=async bytes=>bytes==null?null:Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
  async function detect() {
    if (["127.0.0.1","localhost"].includes(location.hostname)) {
      try {
        const response=await fetch(new URL("__editor/status",root),{cache:"no-store"});
        if(response.ok){const data=await response.json();if(data.localEditor&&data.token)server=data;}
      } catch {}
    }
    return mode();
  }
  function mode(){return server?"local":folder?"folder":"preview";}
  function name(){return server?.folder||folder?.name||"";}
  async function locate(path,create=false,selected=folder){
    if(!selected)throw Error("Connect your website folder first.");
    if(path.startsWith("/")||path.split("/").some(x=>!x||x==="."||x===".."||x.includes("\\")))throw Error("Invalid relative path.");
    const parts=path.split("/");let dir=selected;
    for(const part of parts.slice(0,-1))dir=await dir.getDirectoryHandle(part,{create:false});
    return dir.getFileHandle(parts.at(-1),{create});
  }
  async function connect(){
    if(server)return mode();
    if(!window.showDirectoryPicker)throw Error("This browser cannot write to a selected folder. Run portfolio-editor.py in your website folder and open the local editor.");
    const candidate=await showDirectoryPicker({mode:"readwrite"});
    try {await locate("index.html",false,candidate);await locate("css/styles.css",false,candidate);await locate("projects/w124-log.js",false,candidate); }
    catch {throw Error("Select your portfolio's root folder (the one containing index.html, css, and projects).");}
    folder=candidate;return mode();
  }
  async function read(path){
    if(folder){
      try {const handle=await locate(path);return new Uint8Array(await (await handle.getFile()).arrayBuffer());}
      catch(error){if(error.name==="NotFoundError")return null;throw error;}
    }
    const response=await fetch(new URL(path,root),{cache:"no-store"});
    if(response.status===404)return null;
    if(!response.ok)throw Error("Could not read "+path);
    return new Uint8Array(await response.arrayBuffer());
  }
  async function text(path){const bytes=await read(path);if(bytes===null)throw Error("Missing "+path);return decode.decode(bytes);}
  async function save(files){
    if(!server&&!folder)throw Error("Connect your website folder or start the local editor before saving.");
    const prepared=[];
    for(const file of files){
      if(!permitted(file.path))throw Error("Cannot edit "+file.path);
      const current=await read(file.path);
      if(await sha(current)!==file.expected)throw Error(file.path+" changed outside the editor. Reload before saving.");
      const bytes=asBytes(file.content);
      prepared.push({...file,bytes});
    }
    if(server){
      const response=await fetch(new URL("__editor/save",root),{
        method:"POST",headers:{"Content-Type":"application/json","X-Editor-Token":server.token},
        body:JSON.stringify({files:prepared.map(f=>({path:f.path,expected:f.expected,base64:base64(f.bytes)}))})
      });
      const result=await response.json();
      if(!response.ok)throw Error(result.error+(result.saved?.length?" Saved before error: "+result.saved.join(", "):""));
      return result.saved;
    }
    const saved=[];
    for(const f of prepared){
      try {const h=await locate(f.path,true);const w=await h.createWritable();try{await w.write(f.bytes);await w.close();}catch(e){await w.abort().catch(()=>{});throw e;}saved.push(f.path);}
      catch(error){throw Error("Could not save "+f.path+": "+error.message+(saved.length?". Already saved: "+saved.join(", "):""));}
    }
    return saved;
  }
  function download(filename,content){const url=URL.createObjectURL(new Blob([content]));const a=document.createElement("a");a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
  async function photo(file){
    if(!/^image\/(jpeg|png|webp|gif|avif)$/i.test(file.type)||file.size>25*1024*1024)throw Error("Choose a JPEG, PNG, WebP, GIF or AVIF photo under 25 MB.");
    const url=URL.createObjectURL(file);
    try{const img=new Image();img.src=url;await img.decode();const scale=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight));const c=document.createElement("canvas");c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));const ctx=c.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);return c.toDataURL("image/jpeg",.86);}
    finally{URL.revokeObjectURL(url);}
  }
  async function previewURL(src,page){
    if(!src)return "";
    if(/^data:image\/(jpeg|png|webp);base64,/.test(src))return src;
    if(/^https?:\/\//i.test(src))return src;
    if(!folder)return new URL(src,new URL(page,root)).href;
    try{const resolved=new URL(src,new URL(page,"https://local.invalid/"));if(resolved.origin!=="https://local.invalid")return "";const h=await locate(decodeURIComponent(resolved.pathname.slice(1)));return URL.createObjectURL(await h.getFile());}catch{return "";}
  }
  return {detect,mode,name,connect,read,text,save,sha,asBytes,download,photo,previewURL};
})();
