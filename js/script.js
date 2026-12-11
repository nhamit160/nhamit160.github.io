// =========================================================================
// Portfolio Nils Hamitouche — scripts communs
// =========================================================================

document.addEventListener('DOMContentLoaded', () => {
    initMenu();
    initContactForm();
    initNetwork();
    initTabs();
    if (document.getElementById('feed-container')) loadFeed();
});

// --- MENU MOBILE ---------------------------------------------------------
function initMenu() {
    const button = document.getElementById('hamburger');
    const links = document.getElementById('nav-links');
    if (!button || !links) return;

    // Sur mobile, c'est le bloc <nav> entier qui s'affiche ou se masque
    const panel = links.closest('nav') || links;

    const setOpen = (open) => {
        button.classList.toggle('active', open);
        links.classList.toggle('open', open);
        panel.classList.toggle('open', open);
        button.setAttribute('aria-expanded', String(open));
        button.setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu');
    };

    button.addEventListener('click', () => setOpen(!panel.classList.contains('open')));
    document.addEventListener('click', (e) => {
        if (!button.contains(e.target) && !panel.contains(e.target)) setOpen(false);
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });
}

// --- BILLES INTERCONNECTÉES (BARRE LATÉRALE) -----------------------------
// Reprise de l'animation d'origine, adaptée à la barre latérale :
// des nœuds dérivent lentement et se relient quand ils sont proches,
// comme les équipements d'un réseau. La souris les repousse.
function initNetwork() {
    const canvas = document.getElementById('sidebar-net');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const LINK_DISTANCE = 95;           // distance max (px) pour relier deux billes
    const COLORS = ['232, 168, 60', '79, 193, 180'];  // ambre, turquoise
    const mouse = { x: null, y: null, radius: 110 };
    let particles = [];
    let width = 0, height = 0, frame = null;

    function resize() {
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return;   // barre masquée (mobile)
        const dpr = window.devicePixelRatio || 1;   // net sur les écrans Retina
        width = rect.width; height = rect.height;
        canvas.width = width * dpr; canvas.height = height * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        // nombre de billes proportionnel à la surface, plafonné
        const count = Math.min(70, Math.round((width * height) / 6500));
        particles = Array.from({ length: count }, () => ({
            x: Math.random() * width,
            y: Math.random() * height,
            vx: (Math.random() - 0.5) * 0.5,
            vy: (Math.random() - 0.5) * 0.5,
            r: Math.random() * 1.6 + 1,
            c: COLORS[Math.random() < 0.35 ? 0 : 1],
        }));
        if (reduceMotion) draw();
    }

    function draw() {
        ctx.clearRect(0, 0, width, height);
        // liaisons
        for (let a = 0; a < particles.length; a++) {
            for (let b = a + 1; b < particles.length; b++) {
                const dx = particles[a].x - particles[b].x;
                const dy = particles[a].y - particles[b].y;
                const d = Math.hypot(dx, dy);
                if (d < LINK_DISTANCE) {
                    ctx.strokeStyle = `rgba(79, 193, 180, ${(1 - d / LINK_DISTANCE) * 0.28})`;
                    ctx.lineWidth = 1;
                    ctx.beginPath();
                    ctx.moveTo(particles[a].x, particles[a].y);
                    ctx.lineTo(particles[b].x, particles[b].y);
                    ctx.stroke();
                }
            }
        }
        // billes
        particles.forEach((p) => {
            ctx.fillStyle = `rgba(${p.c}, 0.75)`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fill();
        });
    }

    function update() {
        particles.forEach((p) => {
            if (mouse.x !== null) {
                const dx = p.x - mouse.x, dy = p.y - mouse.y;
                const d = Math.hypot(dx, dy);
                if (d < mouse.radius && d > 1) {
                    const force = (mouse.radius - d) / mouse.radius;
                    p.x += (dx / d) * force * 3;
                    p.y += (dy / d) * force * 3;
                }
            }
            p.x += p.vx; p.y += p.vy;
            if (p.x < 0) p.x = width; else if (p.x > width) p.x = 0;
            if (p.y < 0) p.y = height; else if (p.y > height) p.y = 0;
        });
    }

    function loop() {
        update();
        draw();
        frame = requestAnimationFrame(loop);
    }

    const sidebar = canvas.parentElement;
    sidebar.addEventListener('mousemove', (e) => {
        const rect = canvas.getBoundingClientRect();
        mouse.x = e.clientX - rect.left;
        mouse.y = e.clientY - rect.top;
    });
    sidebar.addEventListener('mouseleave', () => { mouse.x = null; mouse.y = null; });
    window.addEventListener('resize', resize);

    // Pas de calcul quand l'onglet est en arrière-plan (économie de batterie)
    document.addEventListener('visibilitychange', () => {
        if (reduceMotion) return;
        if (document.hidden) { cancelAnimationFrame(frame); frame = null; }
        else if (!frame) loop();
    });

    resize();
    if (!reduceMotion) loop();
}

// --- FORMULAIRE DE CONTACT -----------------------------------------------
// Le site est statique (GitHub Pages) : pas de serveur pour envoyer un e-mail.
// Le formulaire prépare donc un e-mail dans la messagerie du visiteur.
function initContactForm() {
    const form = document.getElementById('contact-form');
    if (!form) return;
    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const data = new FormData(form);
        const body = `${data.get('message')}\n\n${data.get('nom')} (${data.get('email')})`;
        window.location.href = 'mailto:nils.hamitouche@gmail.com'
            + '?subject=' + encodeURIComponent(data.get('sujet'))
            + '&body=' + encodeURIComponent(body);
    });
}

// --- FLUX DE VEILLE ------------------------------------------------------
// Le flux n'est plus récupéré par un service tiers (rss2json) au moment de la
// visite : une GitHub Action télécharge les flux RSS toutes les 6 heures et
// enregistre le résultat dans data/veille.json, servi par le site lui-même.
const FEED_URL = new URL('../data/veille.json', document.currentScript ? document.currentScript.src : location.href).href;
const STORAGE_KEY = 'veille_zero_trust_cache';

async function loadFeed() {
    const container = document.getElementById('feed-container');
    try {
        const response = await fetch(FEED_URL, { cache: 'no-cache' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        if (!Array.isArray(data.items) || data.items.length === 0) throw new Error('Flux vide');
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch (_) { /* stockage indisponible */ }
        renderFeed(container, data, false);
    } catch (error) {
        console.warn('Flux de veille indisponible :', error.message);
        let cached = null;
        try { cached = JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch (_) { /* rien en cache */ }
        if (cached && Array.isArray(cached.items) && cached.items.length) {
            renderFeed(container, cached, true);
        } else {
            container.innerHTML = '';
            const box = el('div', 'feed-error');
            box.append(el('p', null, 'Le flux d\'actualités n\'a pas pu être chargé.'));
            box.append(el('p', 'muted', 'Rechargez la page dans quelques instants. Si le problème persiste, le flux est peut-être en cours de mise à jour.'));
            container.append(box);
        }
    }
}

function renderFeed(container, data, fromCache) {
    container.innerHTML = '';
    const updated = data.updated ? formatDate(data.updated, true) : null;
    let status = updated ? `Mis à jour le ${updated}` : '';
    if (fromCache) status += ' (copie enregistrée dans votre navigateur)';
    if (status) container.append(el('p', 'feed-status', status));

    const list = el('ul', 'feed');
    data.items.forEach((item) => {
        const li = el('li', 'feed-item');
        const meta = el('p', 'feed-meta');
        if (item.source) meta.append(el('span', 'feed-source', item.source));
        if (item.source && item.date) meta.append(document.createTextNode(', '));
        if (item.date) meta.append(document.createTextNode(formatDate(item.date)));

        const link = el('a', 'feed-title', item.title);
        link.href = safeUrl(item.link);
        link.target = '_blank';
        link.rel = 'noopener';

        li.append(meta, link);
        if (item.summary) li.append(el('p', 'feed-desc', item.summary));
        list.append(li);
    });
    container.append(list);
}

// Construction du DOM avec textContent : le contenu des flux n'est jamais
// interprété comme du HTML (protection contre l'injection de script).
function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
}

function safeUrl(url) {
    try {
        const u = new URL(url);
        return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : '#';
    } catch (_) { return '#'; }
}

function formatDate(iso, withTime) {
    const d = new Date(iso);
    if (isNaN(d)) return '';
    const opts = { day: 'numeric', month: 'long', year: 'numeric' };
    if (withTime) Object.assign(opts, { hour: '2-digit', minute: '2-digit' });
    return d.toLocaleDateString('fr-FR', opts);
}

// Onglets accessibles : sans JS, tous les panneaux restent visibles.
function initTabs() {
    document.querySelectorAll('[role="tablist"]').forEach((list) => {
        const tabs = Array.from(list.querySelectorAll('[role="tab"]'));
        const select = (tab, focus) => {
            tabs.forEach((t) => {
                const on = t === tab;
                t.setAttribute('aria-selected', on ? 'true' : 'false');
                t.tabIndex = on ? 0 : -1;
                const panel = document.getElementById(t.getAttribute('aria-controls'));
                if (panel) panel.hidden = !on;
            });
            if (focus) tab.focus();
        };
        tabs.forEach((tab, i) => {
            tab.addEventListener('click', () => {
                select(tab, false);
                history.replaceState(null, '', '#' + tab.id.replace('tab-', ''));
            });
            tab.addEventListener('keydown', (e) => {
                let j = null;
                if (e.key === 'ArrowRight') j = (i + 1) % tabs.length;
                else if (e.key === 'ArrowLeft') j = (i - 1 + tabs.length) % tabs.length;
                else if (e.key === 'Home') j = 0;
                else if (e.key === 'End') j = tabs.length - 1;
                if (j !== null) { e.preventDefault(); select(tabs[j], true); }
            });
        });
        const fromHash = tabs.find((t) => '#' + t.id.replace('tab-', '') === location.hash);
        select(fromHash || tabs.find((t) => t.getAttribute('aria-selected') === 'true') || tabs[0], false);
    });
}
