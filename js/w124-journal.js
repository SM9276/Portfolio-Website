(function () {
    "use strict";
    const log = document.getElementById("restoration-log");
    if (!log) return;
    const entries = Array.isArray(window.W124_LOG) ? window.W124_LOG : [];
    const filter = document.getElementById("category-filter");
    const filterWrap = document.getElementById("journal-filter");
    const viewer = document.getElementById("photo-viewer");
    const viewerImage = document.getElementById("viewer-image");
    const viewerCaption = document.getElementById("viewer-caption");
    let activePhoto = null;

    function element(tag, className, value) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (value !== undefined) node.textContent = value;
        return node;
    }
    function validDate(value) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return false;
        const date = new Date(value + "T12:00:00Z");
        return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
    }
    function displayDate(value) {
        return validDate(value) ? new Intl.DateTimeFormat("en-US", {
            month: "long", day: "numeric", year: "numeric", timeZone: "UTC"
        }).format(new Date(value + "T12:00:00Z")) : "Date not recorded";
    }
    function safePhoto(src) {
        return typeof src === "string" && (/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(src) ||
            /^\.\.\/images\/Projects\/w124\/[^?#\\]+$/i.test(src) && !src.includes("..", 3));
    }
    for (const category of [...new Set(entries.map(e => e.category).filter(Boolean))].sort()) {
        const option = element("option", "", category);
        option.value = category;
        filter.append(option);
    }
    if (filter.options.length > 1) filterWrap.hidden = false;

    function render() {
        const selected = filter.value;
        const sorted = entries.filter(e => selected === "all" || e.category === selected)
            .slice().sort((a, b) => (validDate(b.date) ? b.date : "").localeCompare(validDate(a.date) ? a.date : ""));
        log.replaceChildren();
        if (!sorted.length) { log.append(element("p", "", "No maintenance entries yet.")); return; }
        let group = null;
        for (const entry of sorted) {
            const year = validDate(entry.date) ? entry.date.slice(0, 4) : "Undated work";
            if (year !== group) {
                log.append(element("h3", "journal-year", year));
                group = year;
            }
            const article = element("article", "journal-entry");
            const top = element("div", "entry-topline");
            const date = element(validDate(entry.date) ? "time" : "span", "entry-date", displayDate(entry.date));
            if (validDate(entry.date)) date.dateTime = entry.date;
            top.append(date);
            if (entry.category) top.append(element("span", "entry-category", entry.category));
            article.append(top, element("h3", "", entry.title || "Maintenance entry"));
            if (entry.mileage !== "" && entry.mileage !== undefined && entry.mileage !== null) {
                article.append(element("p", "entry-mileage", "Mileage: " + entry.mileage + " mi"));
            }
            if (entry.notes) article.append(element("p", "", entry.notes));
            if (Array.isArray(entry.parts) && entry.parts.length) {
                article.append(element("h4", "entry-parts", "Parts and materials"));
                const parts = element("ul", "entry-part-list");
                entry.parts.filter(Boolean).forEach(part => parts.append(element("li", "", part)));
                article.append(parts);
            }
            const photos = Array.isArray(entry.photos) ? entry.photos.filter(photo => photo && safePhoto(photo.src)) : [];
            if (photos.length) {
                const gallery = element("div", "entry-photos");
                for (const photo of photos) {
                    const figure = element("figure");
                    const button = element("button", "photo-button");
                    button.type = "button";
                    button.setAttribute("aria-label", "Enlarge " + (photo.alt || photo.caption || entry.title || "repair photo"));
                    const img = element("img");
                    img.src = photo.src;
                    img.alt = photo.alt || photo.caption || entry.title || "Repair photo";
                    img.loading = "lazy";
                    button.append(img);
                    button.addEventListener("click", () => {
                        activePhoto = button;
                        viewerImage.src = photo.src;
                        viewerImage.alt = img.alt;
                        viewerCaption.textContent = photo.caption || img.alt;
                        if (!viewer.open) viewer.showModal();
                    });
                    figure.append(button);
                    if (photo.caption) figure.append(element("figcaption", "", photo.caption));
                    gallery.append(figure);
                }
                article.append(gallery);
            }
            log.append(article);
        }
    }

    filter.addEventListener("change", render);
    viewer.querySelector(".project-close").addEventListener("click", () => viewer.close());
    viewer.addEventListener("click", event => {
        if (event.target !== viewer) return;
        const box = viewer.getBoundingClientRect();
        if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) viewer.close();
    });
    viewer.addEventListener("close", () => {
        viewerImage.removeAttribute("src");
        if (activePhoto && activePhoto.isConnected) activePhoto.focus();
    });
    render();
})();
