(function () {
    "use strict";
    const list = document.getElementById("entry-editor");
    const status = document.getElementById("editor-status");
    const addButton = document.getElementById("add-entry");
    const exportButton = document.getElementById("export-log");
    const importFile = document.getElementById("import-log");
    if (!list) return;
    let entries = cleanEntries(window.W124_LOG || []);
    let pending = 0;
    let dirty = false;
    function node(tag, className, text) {
        const el = document.createElement(tag);
        if (className) el.className = className;
        if (text !== undefined) el.textContent = text;
        return el;
    }
    function cleanEntries(data) {
        if (!Array.isArray(data)) throw new Error("The journal must be an array of entries.");
        return data.filter(e => e && typeof e === "object").map(e => ({
            date: /^\d{4}-\d{2}-\d{2}$/.test(e.date || "") ? e.date : "",
            title: String(e.title || ""),
            category: String(e.category || ""),
            mileage: e.mileage === undefined || e.mileage === null ? "" : String(e.mileage),
            parts: Array.isArray(e.parts) ? e.parts.map(String) : [],
            notes: String(e.notes || ""),
            photos: Array.isArray(e.photos) ? e.photos.filter(p => p && typeof p.src === "string" &&
                (/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p.src) ||
                /^\.\.\/images\/Projects\/w124\/[^?#\\]+$/i.test(p.src) && !p.src.includes("..", 3)))
                .map(p => ({ src: p.src, alt: String(p.alt || ""), caption: String(p.caption || "") })) : []
        }));
    }
    function change() { dirty = true; status.textContent = "Unsaved edits — download the updated journal when ready."; }
    function blank() { return {date:"",title:"",category:"",mileage:"",parts:[],notes:"",photos:[]}; }
    function button(text, className, onClick) {
        const btn = node("button", className, text);
        btn.type = "button";
        btn.addEventListener("click", onClick);
        return btn;
    }
    function field(parent, labelText, name, value, handler, type, wide, placeholder) {
        const wrap = node("div", wide ? "editor-full" : "");
        const id = name;
        const label = node("label", "", labelText);
        label.htmlFor = id;
        const input = node(type === "textarea" ? "textarea" : "input");
        input.id = id;
        if (type !== "textarea") input.type = type || "text";
        if (type === "number") { input.min = "0"; input.step = "1"; }
        input.value = value;
        if (placeholder) input.placeholder = placeholder;
        input.addEventListener("input", () => { handler(input.value); change(); });
        wrap.append(label, input);
        parent.append(wrap);
        return input;
    }
    function pictureData(file) {
        return new Promise((resolve, reject) => {
            if (!/^image\/(?:jpeg|png|webp|gif|avif)$/i.test(file.type)) { reject(new Error("Please select a JPEG, PNG, WebP, GIF or AVIF image.")); return; }
            if (file.size > 25 * 1024 * 1024) { reject(new Error("The selected photo exceeds 25 MB.")); return; }
            const url = URL.createObjectURL(file);
            const img = new Image();
            img.onload = () => {
                try {
                    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
                    const canvas = document.createElement("canvas");
                    canvas.width = Math.max(1, Math.round(img.width * scale));
                    canvas.height = Math.max(1, Math.round(img.height * scale));
                    const context = canvas.getContext("2d");
                    context.fillStyle = "#fff";
                    context.fillRect(0, 0, canvas.width, canvas.height);
                    context.drawImage(img, 0, 0, canvas.width, canvas.height);
                    const src = canvas.toDataURL("image/jpeg", 0.86);
                    if (!src.startsWith("data:image/jpeg")) throw new Error("Photo conversion failed.");
                    resolve(src);
                } catch (error) { reject(error); }
                finally { URL.revokeObjectURL(url); }
            };
            img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("This image could not be opened.")); };
            img.src = url;
        });
    }
    function render(focusIndex) {
        list.replaceChildren();
        if (!entries.length) list.append(node("p","editor-empty","No entries. Select Add maintenance entry to start your journal."));
        entries.forEach((entry, i) => {
            const article = node("article", "editor-entry");
            const heading = node("div", "editor-heading");
            const title = node("h3", "", entry.title || "New maintenance entry");
            heading.append(title, button("Remove entry", "editor-remove", () => {
                if (confirm("Remove this entry from the exported journal?")) { entries.splice(i, 1); change(); render(); }
            }));
            article.append(heading);
            const fields = node("div","editor-fields");
            article.append(fields);
            field(fields,"Work title","title-"+i,entry.title, v => { entry.title=v; title.textContent=v||"New maintenance entry"; },"text",true,"e.g. Replaced front brake pads");
            field(fields,"Date of work","date-"+i,entry.date,v=>entry.date=v,"date");
            field(fields,"Work type / category","category-"+i,entry.category,v=>entry.category=v,"text",false,"e.g. Brakes");
            field(fields,"Odometer (miles, optional)","mileage-"+i,entry.mileage,v=>entry.mileage=v,"number",false,"e.g. 165000");
            field(fields,"Parts and materials (one per line)","parts-"+i,entry.parts.join("\n"),v=>entry.parts=v.split("\n").map(x=>x.trim()).filter(Boolean),"textarea",true,"Part names, brand, part numbers…");
            field(fields,"Repair notes","notes-"+i,entry.notes,v=>entry.notes=v,"textarea",true,"What was wrong, what I replaced, and the results…");
            const label = node("label","","Add photos");
            label.htmlFor = "photos-"+i;
            const picker = node("input"); picker.type="file"; picker.id="photos-"+i; picker.accept="image/jpeg,image/png,image/webp,image/gif,image/avif"; picker.multiple=true;
            picker.addEventListener("change", async () => {
                const files = Array.from(picker.files || []);
                if (!files.length) return;
                pending++; exportButton.disabled=true; status.textContent="Preparing photos…";
                const errors=[];
                for (const file of files) {
                    try {
                        const src=await pictureData(file);
                        if (entries.includes(entry)) {
                            const name=file.name.replace(/\.[^.]+$/,"").replace(/[_-]+/g," ");
                            entry.photos.push({src,alt:name,caption:""});
                        }
                    } catch (error) { errors.push(file.name + ": " + error.message); }
                }
                pending--; exportButton.disabled=pending>0; change();
                render();
                if (errors.length) status.textContent=errors.join(" | ");
            });
            article.append(label,picker);
            const photos=node("div","editor-photos");
            entry.photos.forEach((photo,j) => {
                const card=node("div","editor-photo");
                const img=node("img"); img.src=photo.src; img.alt=photo.alt || "Selected repair photo"; img.loading="lazy";
                card.append(img);
                field(card,"Photo caption","caption-"+i+"-"+j,photo.caption,v=>photo.caption=v,"text",false,"What does this show?");
                field(card,"Image description (alt text)","alt-"+i+"-"+j,photo.alt,v=>photo.alt=v,"text",false,"Describe the part");
                card.append(button("Remove photo","editor-remove",()=>{entry.photos.splice(j,1);change();render();}));
                photos.append(card);
            });
            article.append(photos);
            list.append(article);
        });
        if (typeof focusIndex==="number") {
            const focus=document.getElementById("title-"+focusIndex);
            if (focus) { focus.focus(); focus.scrollIntoView({block:"center",behavior:"smooth"}); }
        }
    }
    addButton.addEventListener("click",()=>{entries.unshift(blank()); change(); render(0);});
    exportButton.addEventListener("click",()=>{
        if (pending) return;
        const wrong=entries.findIndex(entry=>!entry.title.trim());
        if (wrong!==-1) { status.textContent="Please give every entry a title before downloading."; document.getElementById("title-"+wrong).focus();return; }
        const clean=cleanEntries(entries);
        const code="/* W124 restoration journal — exported by the journal editor. */\nwindow.W124_LOG = "+JSON.stringify(clean,null,2)+";\n";
        const url=URL.createObjectURL(new Blob([code],{type:"text/javascript;charset=utf-8"}));
        const anchor=node("a"); anchor.href=url;anchor.download="w124-log.js"; document.body.append(anchor);anchor.click();anchor.remove();
        setTimeout(()=>URL.revokeObjectURL(url),1500);
        dirty=false;status.textContent="Journal download requested. Replace projects/w124-log.js with the downloaded file, then refresh w124.html.";
    });
    importFile.addEventListener("change",async()=>{
        const file=importFile.files && importFile.files[0]; if(!file)return;
        if (dirty && !confirm("Replace your unsaved journal edits with the imported file?")) { importFile.value="";return; }
        try {
            const raw=(await file.text()).trim();
            // Parse the saved JSON array without executing imported JavaScript.
            const start=raw.indexOf("window.W124_LOG");
            const json=start>=0 ? raw.slice(raw.indexOf("=",start)+1).trim().replace(/;\s*$/,"") : raw;
            entries=cleanEntries(JSON.parse(json));
            dirty=false;status.textContent="Journal imported. You can continue editing.";
            render();
        } catch(error) {status.textContent="Could not import this journal: "+error.message;}
        finally {importFile.value="";}
    });
    window.addEventListener("beforeunload", event => {
        if (dirty) {event.preventDefault();event.returnValue="";}
    });
    render();
})();
