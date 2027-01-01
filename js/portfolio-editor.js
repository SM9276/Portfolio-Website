(function(){
"use strict";
const F=window.PortfolioFiles, nav=document.getElementById("sections"), content=document.getElementById("content"), saveBtn=document.getElementById("save"), connectBtn=document.getElementById("connect"), msg=document.getElementById("message");
const docs=new Map(), dirty=new Set(), pendingBinary=new Map();let selection="intro",pending=0,working=false;
const q=(el,s)=>el?.querySelector(s), qa=(el,s)=>Array.from(el?.querySelectorAll(s)||[]);
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
const button=(text,cb,cls="")=>{const b=el("button",cls,text);b.type="button";b.addEventListener("click",cb);return b;};
const say=(text,error=false)=>{msg.textContent=text;msg.className=error?"error":"";};
const page=path=>docs.get(path)?.doc;
const home=()=>page("index.html");
const cards=()=>qa(home(),".folio-list__item");
const cardPath=card=>q(card,".folio-list__item-link")?.getAttribute("href")||"";
const isProject=p=>/^projects\/[a-z0-9][a-z0-9-]{0,80}\.html$/.test(p)&&p!=="projects/w124-editor.html";
const safeURL=value=>!/^(?:javascript|vbscript|data):/i.test(value.trim())&&!/[\x00-\x1f]/.test(value);
function update(){
 const n=dirty.size+pendingBinary.size;document.getElementById("dirty-count").textContent=n?n+" unsaved file"+(n===1?"":"s"):"No unsaved changes";saveBtn.disabled=!n||pending>0||working;
 const mode=F.mode();document.getElementById("mode").textContent=mode==="preview"?"Preview mode — not connected":"Saving to "+F.name();
 document.getElementById("context").textContent=mode==="preview"?"Connect the root folder containing index.html, or run portfolio-editor.py for one-click local saves.":"Save writes edited files directly into this website folder. Deploy your Git changes as usual.";
 connectBtn.textContent=mode==="folder"?"Change folder":mode==="local"?"Local folder connected":"Connect website folder";connectBtn.disabled=mode==="local"||working;
}
function mark(path){dirty.add(path); update();}
function ownText(node){return Array.from(node.childNodes).filter(x=>x.nodeType===3).map(x=>x.textContent).join("").trim();}
function ownSet(node,value){
 const texts=Array.from(node.childNodes).filter(x=>x.nodeType===3);
 texts.forEach(t=>t.remove());node.prepend(node.ownerDocument.createTextNode(value+(node.children.length?" ":"")));
}
function formField(parent,label,value,callback,{multi=false,wide=false,type="text",placeholder=""}={}){
 const l=el("label","field"+(wide?" wide":""));l.append(el("span","",label));const input=el(multi?"textarea":"input");if(!multi)input.type=type;
 input.value=value??"";if(placeholder)input.placeholder=placeholder;input.addEventListener("input",()=>callback(input.value));l.append(input);parent.append(l);return input;
}
function textField(parent,path,node,label,opts={}){
 if(!node)return;
 const mixed=node.children.length>0;
 return formField(parent,label,mixed?ownText(node):node.textContent.trim(),value=>{if(mixed)ownSet(node,value);else node.textContent=value;mark(path);},opts);
}
function attrField(parent,path,node,attr,label,opts={}){
 if(!node)return;return formField(parent,label,node.getAttribute(attr)||"",v=>{if((attr==="href"||attr==="src")&&!safeURL(v)){say("Use a safe URL or relative file path.",true);return;}node.setAttribute(attr,v);mark(path);},opts);
}
function block(label,remove=null,parent=content){
 const b=el("article","block"),head=el("div","block-head");head.append(el("h3","",label));if(remove){const actions=el("div","controls");actions.append(button("Remove",remove,"danger"));head.append(actions);}b.append(head);const f=el("div","fields");b.append(f);parent.append(b);return {b,f,head};
}
function top(title,description){content.replaceChildren(el("h1","section-title",title),el("p","section-desc",description));}
function rerender(){renderNav();render();}
function addRow(parent,items){const row=el("div","add-row");items.forEach(x=>row.append(x));parent.append(row);return row;}
function addText(d,tag,text,cls){const n=d.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
function removeNode(path,node){node.remove();mark(path);rerender();}
function moveItem(path,node,dir){const other=dir<0?node.previousElementSibling:node.nextElementSibling;if(other){if(dir<0)node.parentNode.insertBefore(node,other);else node.parentNode.insertBefore(other,node);mark(path);rerender();}}
function controls(head,path,node){const c=el("div","controls");c.append(button("Move up",()=>moveItem(path,node,-1)),button("Move down",()=>moveItem(path,node,1)),button("Remove",()=>removeNode(path,node),"danger"));head.append(c);}
function linkFields(parent,path,anchor,prefix="Link"){textField(parent,path,anchor,prefix+" label");attrField(parent,path,anchor,"href",prefix+" destination");}
function linksEditor(parent,path,list){
 const items=qa(list,":scope > li");
 items.forEach((li,i)=>{const {f,head}=block("Link "+(i+1),null,parent);const a=q(li,"a");if(a)linkFields(f,path,a);controls(head,path,li);});
 addRow(parent,[button("Add link",()=>{const d=list.ownerDocument,li=addText(d,"li"),a=addText(d,"a","New link");a.setAttribute("href","https://example.com");li.append(a);list.append(li);mark(path);rerender();})]);
}
function imageFields(parent,path,img,label="Photo"){
 const box=el("div","field wide");box.append(el("span","",label));const preview=el("img","image-preview");preview.alt=img.getAttribute("alt")||"Image preview";box.append(preview);parent.append(box);
 F.previewURL(img.getAttribute("src"),path).then(url=>{if(url)preview.src=url;else preview.hidden=true;}).catch(()=>preview.hidden=true);
 attrField(parent,path,img,"alt","Image description (alt text)",{wide:true});
 const pick=el("label","field wide");pick.append(el("span","","Choose replacement photo"));const input=el("input");input.type="file";input.accept="image/jpeg,image/png,image/webp,image/gif,image/avif";pick.append(input);parent.append(pick);
 input.onchange=async()=>{const file=input.files[0];if(!file)return;pending++;update();try{const src=await F.photo(file);img.setAttribute("src",src);img.removeAttribute("srcset");preview.src=src;preview.hidden=false;mark(path);say("Photo prepared. Save to apply it.");}catch(e){say(e.message,true);}finally{pending--;update();}};
}
function addGallery(parent,path,container,buttonLabel="Add photos"){
 const row=el("label","field wide");row.append(el("span","",buttonLabel));const picker=el("input");picker.type="file";picker.accept="image/jpeg,image/png,image/webp,image/gif,image/avif";picker.multiple=true;row.append(picker);parent.append(row);
 picker.onchange=async()=>{const files=Array.from(picker.files||[]);if(!files.length)return;pending++;update();let ok=0;try{let gallery=q(container,":scope > .portfolio-gallery");if(!gallery){gallery=addText(container.ownerDocument,"div",undefined,"portfolio-gallery");container.append(gallery);}for(const file of files){try{const src=await F.photo(file),d=container.ownerDocument,figure=addText(d,"figure"),img=addText(d,"img"),caption=addText(d,"figcaption","");img.setAttribute("src",src);img.setAttribute("alt",file.name.replace(/\.[^.]+$/,"").replace(/[_-]/g," "));img.loading="lazy";figure.append(img,caption);gallery.append(figure);ok++;}catch(e){say(file.name+": "+e.message,true);}}if(ok){mark(path);say(ok+" photo(s) prepared.");rerender();}}finally{pending--;update();}};
}
async function load(path){
 const bytes=await F.read(path);if(bytes===null)throw Error("Missing "+path);
 const raw=new TextDecoder().decode(bytes),d=new DOMParser().parseFromString(raw,"text/html");
 if(!q(d,"html")||!q(d,"body"))throw Error("Invalid page: "+path);
 docs.set(path,{doc:d,expected:await F.sha(bytes)});return d;
}
async function loadAll(){
 docs.clear();dirty.clear();pendingBinary.clear();
 await Promise.all([load("index.html"),load("photography.html")]);
 const unique=[...new Set(cards().map(cardPath).filter(isProject))];
 const results=await Promise.allSettled(unique.map(load));
 const failed=results.filter(r=>r.status==="rejected");
 if(failed.length)say(failed.map(r=>r.reason.message).join("; "),true);
 renderNav();render();update();
}
function renderNav(){
 nav.replaceChildren();
 const group=(label,items)=>{nav.append(el("h2","",label));for(const [id,name] of items){const b=button(name,()=>{selection=id;renderNav();render();window.scrollTo({top:0,behavior:"instant"});});b.classList.toggle("active",selection===id);if(selection===id)b.setAttribute("aria-current","page");nav.append(b);}};
 group("Home", [["intro","Intro & social links"],["about","About & résumé"],["skills","Skills"],["experience","Experience"],["leadership","Leadership"],["projects","Project cards"],["photos","Photos / albums"],["contact","Contact"],["site","Site details & footer"]]);
 const items=cards().map(c=>[cardPath(c),q(c,".folio-list__item-title")?.textContent.trim()||"Project"]).filter(([path])=>docs.has(path));
 if(items.length)group("Project pages",items);
}
function intro(){
 top("Intro & social links","Edit the homepage greeting, headline, and social profiles.");
 const path="index.html",d=home(),{f}=block("Intro");
 textField(f,path,q(d,"#intro .text-pretitle"),"Greeting",{wide:true});
 const h=q(d,"#intro h1"),lines=h.innerHTML.replace(/<br\s*\/?\s*>/gi,"\n").replace(/<[^>]*>/g,"").split("\n").map(x=>x.trim()).filter(Boolean).join("\n");
 formField(f,"Headline (one line per line break)",lines,v=>{h.replaceChildren();v.split("\n").forEach((s,i)=>{if(i)h.append(d.createElement("br"));h.append(d.createTextNode(s));});mark(path);},{multi:true,wide:true});
 linksEditor(content,path,q(d,".intro-social"));
}
function about(){
 top("About & résumé","Update the about section, portrait and CV link.");
 const path="index.html",d=home(),{f}=block("About");textField(f,path,q(d,".about-info h2"),"Section heading");textField(f,path,q(d,".about-info .attention-getter"),"Biography",{multi:true,wide:true});imageFields(f,path,q(d,".about-info__pic"),"Portrait");
 const {f:resume}=block("Résumé");
 const a=q(d,".about-info__text a.btn");linkFields(resume,path,a,"Résumé");
 const label=el("label","field wide");label.append(el("span","","Replace resume.pdf (optional)"));const file=el("input");file.type="file";file.accept="application/pdf,.pdf";label.append(file);resume.append(label);
 file.onchange=async()=>{const pdf=file.files[0];if(!pdf)return;pending++;update();try{const bytes=new Uint8Array(await pdf.arrayBuffer());if(bytes.length>25*1024*1024||new TextDecoder().decode(bytes.slice(0,5))!=="%PDF-")throw Error("Choose a valid PDF under 25 MB.");const expected=pendingBinary.get("resume.pdf")?.expected??await F.sha(await F.read("resume.pdf"));pendingBinary.set("resume.pdf",{content:bytes,expected});a.setAttribute("href","resume.pdf");mark(path);say("Résumé ready to save.");}catch(e){say(e.message,true);}finally{pending--;update();}};
}
function skills(){
 top("Skills","Add, remove or reorder the skills listed on the homepage.");
 const path="index.html",d=home(),{f}=block("Skills list");textField(f,path,q(d,".about-expertise h2"),"Section heading");const list=q(d,".skills-list");
 formField(f,"Skills (one per line)",qa(list,"li").map(n=>n.textContent.trim()).join("\n"),v=>{list.replaceChildren();v.split("\n").map(x=>x.trim()).filter(Boolean).forEach(x=>list.append(addText(d,"li",x)));mark(path);},{multi:true,wide:true});
}
function timeline(which){
 const path="index.html",d=home(),col=qa(d,".about-timelines > .column")[which],list=q(col,".timeline");
 top(which?"Leadership & activities":"Experience","Edit the existing entries or add new roles. Changes keep the original timeline layout.");
 const {f}=block("Section heading");textField(f,path,q(col,"h2"),"Heading",{wide:true});
 qa(list,".timeline__block").forEach(item=>{
  const {f,head}=block(ownText(q(item,".timeline__title"))||"Timeline entry");
  textField(f,path,q(item,".timeline__title"),"Organization");textField(f,path,q(item,".timeline__meta"),"Role");textField(f,path,q(item,".timeline__timeframe"),"Dates",{wide:true});
  const desc=q(item,".timeline__desc"),paragraphs=qa(desc,"p"),links=qa(desc,"a");
  formField(f,"Description (one paragraph per line)",paragraphs.map(p=>p.children.length?ownText(p):p.textContent.trim()).join("\n"),v=>{const saved=qa(desc,"a");desc.replaceChildren();v.split("\n").filter(x=>x.trim()).forEach(p=>desc.append(addText(d,"p",p)));if(saved.length){let last=desc.lastElementChild;if(!last){last=d.createElement("p");desc.append(last);}for(const a of saved){last.append(d.createTextNode(" "),a);}}mark(path);},{multi:true,wide:true});
  if(links.length){links.forEach(a=>linkFields(f,path,a));}
  controls(head,path,item);
 });
 addRow(content,[button("Add entry",()=>{const box=addText(d,"div",undefined,"timeline__block");box.innerHTML='<div class="timeline__bullet"></div><div class="timeline__header"><h4 class="timeline__title">New organization</h4><h5 class="timeline__meta">Role</h5><p class="timeline__timeframe">Dates</p></div><div class="timeline__desc"><p></p></div>';list.append(box);mark(path);rerender();})]);
}
async function newProject(title){
 title=title.trim();if(!title){say("Enter the new project name.",true);return;}
 let slug=title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,60)||"project";
 let path="projects/"+slug+".html",n=2;
 while(docs.has(path)||await F.read(path)!==null){path="projects/"+slug+"-"+n+++".html";if(n>100)throw Error("Unable to choose an unused project name.");}
 const template=page("projects/spot-arm.html")||[...docs].find(([k])=>isProject(k)&&k!=="projects/w124.html")?.[1].doc;
 if(!template)throw Error("A project page template is required.");
 const d=new DOMParser().parseFromString(template.documentElement.outerHTML,"text/html");
 d.title=title+" | "+home().title.split("|").at(-1).trim();q(d,".project-intro h1").textContent=title;q(d,".project-intro .text-pretitle").textContent="Personal project";q(d,".project-lead").textContent="";q(d,'meta[name="description"]').setAttribute("content",title);
 qa(d,".project-section,dialog,script:not([src='../js/main.js'])").forEach(x=>x.remove());addSection(d,"Project overview");docs.set(path,{doc:d,expected:null});
 const h=home(),item=addText(h,"li",undefined,"folio-list__item column");item.innerHTML='<a class="folio-list__item-link"><div class="folio-list__item-pic"><span class="project-thumb" aria-hidden="true">PROJECT</span></div><div class="folio-list__item-text"><div class="folio-list__item-cat">Personal project</div><div class="folio-list__item-title"></div></div></a>';q(item,"a").setAttribute("href",path);q(item,".folio-list__item-title").textContent=title;q(h,".folio-list").append(item);mark(path);mark("index.html");selection=path;rerender();
}
function projects(){
 top("Project cards","Edit the Works section and each card. Select a project page from the sidebar to edit its details.");
 const path="index.html",d=home(),{f}=block("Projects section");textField(f,path,q(d,"#works .text-pretitle"),"Heading");textField(f,path,q(d,"#works .h1"),"Introduction",{multi:true,wide:true});
 for(const card of cards()){
  const target=cardPath(card),{f,head,b}=block(q(card,".folio-list__item-title")?.textContent.trim()||"Project");textField(f,path,q(card,".folio-list__item-title"),"Card title");textField(f,path,q(card,".folio-list__item-cat"),"Category");
  const thumb=q(card,".project-thumb"),img=q(card,"img");
  if(thumb){textField(f,path,thumb,"Thumbnail initials",{wide:true});const pick=el("label","field wide");pick.append(el("span","","Replace initials with photo"));const input=el("input");input.type="file";input.accept="image/*";pick.append(input);f.append(pick);input.onchange=async()=>{if(!input.files[0])return;pending++;update();try{const im=d.createElement("img");im.setAttribute("src",await F.photo(input.files[0]));im.alt=q(card,".folio-list__item-title").textContent;im.loading="lazy";thumb.replaceWith(im);mark(path);rerender();}catch(e){say(e.message,true);}finally{pending--;update();}};}
  if(img)imageFields(f,path,img,"Card photo");
  controls(head,path,card);if(docs.has(target))addRow(b,[button("Edit project page",()=>{selection=target;rerender();})]);
 }
 const name=el("input");name.placeholder="New project name";name.setAttribute("aria-label","New project name");
 addRow(content,[name,button("Add project page",async()=>{try{await newProject(name.value);}catch(e){say(e.message,true);}})]);
}
function addSection(d,title){const s=addText(d,"section",undefined,"row wide project-section"),col=addText(d,"div",undefined,"column lg-12");col.append(addText(d,"h2",title),addText(d,"p",""));s.append(col);const journal=q(d,".journal-section");if(journal)journal.before(s);else q(d,".project-detail").append(s);return s;}
function genericFields(parent,path,container){
 for(const node of qa(container,"h2,h3,h4,p,li,dt,dd,a,img,figcaption")){
  if(node.closest("#restoration-log")||node.closest(".journal-filter")||node.closest("noscript"))continue;
  const tag=node.tagName.toLowerCase();
  if(tag==="img"){const f=el("div","inner field wide");parent.append(f);imageFields(f,path,node);f.append(button("Remove photo",()=>removeNode(path,node.closest("figure")||node),"danger"));}
  else if(tag==="a"){linkFields(parent,path,node);}
  else if(tag==="li"){textField(parent,path,node,"List item",{wide:true});}
  else if(tag==="p"&&!ownText(node)&&node.children.length)continue;
  else textField(parent,path,node,{h2:"Section heading",h3:"Subheading",h4:"Heading",p:"Paragraph",dt:"Spec label",dd:"Spec value",figcaption:"Photo caption"}[tag]||"Text",{multi:tag==="p",wide:!["dt","dd"].includes(tag)});
 }
}
function project(path){
 const d=page(path);if(!d){top("Project not found","Connect your website folder to load this page.");return;}
 top(q(d,".project-intro h1")?.textContent||"Project page","Edit this project's title, introduction, text, links, and photo sections.");
 const {f}=block("Project introduction");textField(f,path,q(d,".project-intro .text-pretitle"),"Category");const title=q(d,".project-intro h1");formField(f,"Page title",title.textContent,v=>{title.textContent=v;d.title=v+" | "+home().title.split("|").at(-1).trim();mark(path);},{wide:true});const lead=q(d,".project-lead");formField(f,"Introduction",lead.textContent,v=>{lead.textContent=v;q(d,'meta[name="description"]')?.setAttribute("content",v);mark(path);},{multi:true,wide:true});
 for(const section of qa(d,".project-section")){
  const journal=section.classList.contains("journal-section"),inside=q(section,".column")||section,{f,b,head}=block(q(section,"h2")?.textContent||"Content section");
  if(journal){textField(f,path,q(section,"h2"),"Journal heading",{wide:true});textField(f,path,q(section,".journal-heading .text-pretitle"),"Journal subtitle",{wide:true});addRow(b,[button("Open maintenance journal editor",()=>navigate("projects/w124-editor.html"))]);continue;}
  genericFields(f,path,inside);controls(head,path,section);
  addRow(b,[button("Add paragraph",()=>{inside.append(addText(d,"p","New paragraph"));mark(path);rerender();}),button("Add list item",()=>{let ul=q(inside,"ul");if(!ul){ul=addText(d,"ul",undefined,"project-bullets");inside.append(ul);}ul.append(addText(d,"li","New item"));mark(path);rerender();}),button("Add link",()=>{const p=addText(d,"p"),a=addText(d,"a","New link");a.setAttribute("href","https://example.com");p.append(a);inside.append(p);mark(path);rerender();})]);addGallery(b,path,inside);
 }
 addRow(content,[button("Add content section",()=>{addSection(d,"New section");mark(path);rerender();})]);
}
function photos(){
 const path="photography.html",d=page(path);top("Photos & albums","Update your photography introduction and create albums with captions and images.");
 const {f}=block("Page introduction");textField(f,path,q(d,"main h1"),"Page heading");textField(f,path,q(d,"main p.h1"),"Title",{wide:true});const notice=q(d,".photo-notice");if(notice)genericFields(f,path,notice);
 const container=q(d,".works-portfolio .column");
 for(const album of qa(container,".photo-album")){
  const {f,b,head}=block(q(album,"h2")?.textContent||"Album");genericFields(f,path,album);controls(head,path,album);addGallery(b,path,album);
 }
 addRow(content,[button("Add album",()=>{const album=addText(d,"section",undefined,"photo-album");album.append(addText(d,"h2","New album"),addText(d,"p",""));container.append(album);mark(path);rerender();})]);
}
function contact(){
 const path="index.html",d=home();top("Contact","Update the contact text, email, button and social links.");const {f}=block("Contact section");textField(f,path,q(d,".contact-top h2"),"Heading");textField(f,path,q(d,".contact-top .h1"),"Contact message",{multi:true,wide:true});textField(f,path,q(d,".contact-block h3"),"Contact label");linkFields(f,path,q(d,".contact-links a"),"Contact");linkFields(f,path,q(d,".contact-btn"),"Contact button");textField(f,path,qa(d,".contact-block h3")[1],"Social heading");linksEditor(content,path,q(d,".contact-social"));
}
function site(){
 const d=home(),path="index.html";top("Site details & footer","Update website metadata, navigation labels and copyright text across your portfolio.");
 const {f}=block("Website information");textField(f,path,q(d,"title"),"Browser tab title",{wide:true});attrField(f,path,q(d,'meta[name="description"]'),"content","Description",{multi:true,wide:true});attrField(f,path,q(d,'meta[name="author"]'),"content","Author");
 const {f:shared}=block("Shared navigation and footer");qa(d,".main-nav a").forEach((a,i)=>formField(shared,"Navigation label: "+a.textContent.trim(),a.textContent.trim(),v=>{for(const [p,{doc}] of docs){const link=qa(doc,".main-nav a")[i];if(link){link.textContent=v;mark(p);}if(i===0){const mob=q(doc,".mobile-home-link a");if(mob){mob.textContent=v;mark(p);}}}},{wide:false}));
 formField(shared,"Copyright text",q(d,".ss-copyright span")?.textContent||"",v=>{for(const [p,{doc}] of docs){const node=q(doc,".ss-copyright span");if(node){node.textContent=v;mark(p);}}},{wide:true});
}
function navigate(url){if(dirty.size||pendingBinary.size){say("Save your changes before opening another editor.",true);return;}location.href=url;}
function render(){
 if(!home()){content.replaceChildren(el("h1","section-title","Connect your website folder"),el("p","section-desc","Open the local editor or connect a compatible browser to your website root."));return;}
 const f={intro,about,skills,experience:()=>timeline(0),leadership:()=>timeline(1),projects,photos,contact,site}[selection];if(f)f();else if(isProject(selection))project(selection);else{selection="intro";intro();}
}
function serialize(d){return "<!DOCTYPE html>\n"+d.documentElement.outerHTML+"\n";}
async function saveAll(){
 if(working||pending||(!dirty.size&&!pendingBinary.size))return;
 working=true;update();say("Saving edited files…");
 try{
  if(F.mode()==="preview")await F.connect();
  const files=[...dirty].sort((a,b)=>a==="index.html"?1:b==="index.html"?-1:0).map(path=>({path,expected:docs.get(path).expected,content:serialize(page(path))}));
  for(const [path,item] of pendingBinary)files.push({path,...item});
  const saved=await F.save(files);
  for(const file of files){if(docs.has(file.path))docs.get(file.path).expected=await F.sha(F.asBytes(file.content));dirty.delete(file.path);pendingBinary.delete(file.path);}
  say("Saved directly to your website folder: "+saved.join(", ")+". Refresh the portfolio to see your edits.");
 }catch(e){say(e.name==="AbortError"?"Folder selection cancelled. Your edits are still here.":e.message,true);}
 finally{working=false;update();}
}
connectBtn.onclick=async()=>{if(working)return;try{await F.connect();if(!dirty.size&&!pendingBinary.size){await loadAll();say("Website folder connected. Save writes directly into it.");}else say("Folder connected. Save will verify the files have not changed since loading.");}catch(e){say(e.name==="AbortError"?"Folder selection cancelled.":e.message,true);}update();};
saveBtn.onclick=saveAll;
window.addEventListener("beforeunload",e=>{if(dirty.size||pendingBinary.size||pending){e.preventDefault();e.returnValue="";}});
(async()=>{try{await F.detect();await loadAll();}catch(e){say(e.message,true);render();}finally{update();}})();
})();
