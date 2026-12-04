// =========================================================================
// Portfolio Nils Hamitouche — scripts communs
// =========================================================================

document.addEventListener('DOMContentLoaded', () => {
    initMenu();
    initContactForm();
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
