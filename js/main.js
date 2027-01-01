/* Portfolio interactions — retains the original Luther layout and styling. */
(function () {
    "use strict";

    document.documentElement.classList.remove("no-js");
    document.documentElement.classList.add("js");

    const toggle = document.querySelector(".mobile-menu-toggle");
    const nav = document.querySelector(".main-nav-wrap");
    function setMenu(open) {
        if (!toggle || !nav) return;
        toggle.classList.toggle("is-clicked", open);
        document.body.classList.toggle("menu-is-open", open);
        toggle.setAttribute("aria-expanded", String(open));
    }
    if (toggle && nav) {
        toggle.addEventListener("click", function (event) {
            event.preventDefault();
            setMenu(toggle.getAttribute("aria-expanded") !== "true");
        });
        toggle.addEventListener("keydown", function (event) {
            if (event.key === " ") {
                event.preventDefault();
                toggle.click();
            }
        });
        nav.querySelectorAll("a").forEach(function (link) {
            link.addEventListener("click", function () { setMenu(false); });
        });
        window.addEventListener("resize", function () {
            if (window.innerWidth > 800) setMenu(false);
        });
        document.addEventListener("keydown", function (event) {
            if (event.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") {
                setMenu(false);
                toggle.focus();
            }
        });
    }

    // Highlight the active section without crashing on pages lacking the main sections.
    const sectionLinks = Array.from(document.querySelectorAll('.main-nav a[href^="#"]'))
        .map(function (link) {
            return { link, section: document.getElementById(link.hash.slice(1)) };
        }).filter(function (item) { return item.section; });
    function updateNav() {
        let active = sectionLinks[0];
        sectionLinks.forEach(function (item) {
            if (item.section.getBoundingClientRect().top <= 150) active = item;
        });
        if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 12) {
            active = sectionLinks[sectionLinks.length - 1];
        }
        sectionLinks.forEach(function (item) {
            const selected = item === active;
            item.link.parentElement.classList.toggle("current", selected);
            if (selected) item.link.setAttribute("aria-current", "location");
            else item.link.removeAttribute("aria-current");
        });
    }
    if (sectionLinks.length) {
        window.addEventListener("scroll", updateNav, { passive: true });
        updateNav();
    }

    // Keep the original reveal motion; content remains visible even if JS fails.
    if ("IntersectionObserver" in window && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const observer = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (entry.isIntersecting) {
                    entry.target.classList.add("ss-animated");
                    observer.unobserve(entry.target);
                }
            });
        }, { threshold: 0.08 });
        document.querySelectorAll("[data-animate-block]").forEach(function (block) {
            observer.observe(block);
        });
    }
})();
