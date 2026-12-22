// Yomi Store · vitrine publique (/b/nom-de-la-boutique)
// Un vrai petit site par boutique : accueil, produits, fiche produit, histoire, points de vente, contact.
// Tout texte venant du commerçant ou du client est affiché comme du texte (h() → nœuds texte).
(function () {
  const { sb, argent, h, s, vider, urlSure, chiffres, toast, delai, habiller } = window.Y;
  const $ = (sel) => document.querySelector(sel);

  const COLS = 'id,slug,nom,whatsapp,devise,description,ville,logo_url,theme_couleur,theme_mode,essai_jusqu_au,paye_jusqu_au';

  // ------------------------------------------------------------ langue (textes de l'interface seulement)
  let langue = 'fr';
  try { if (localStorage.getItem('yomi:langue') === 'en') langue = 'en'; } catch (e) { /* rien */ }
  const L = (fr, en) => (langue === 'en' ? en : fr);

  const ERREURS_CONNUES = {
    panier_vide: ['Votre panier est vide.', 'Your cart is empty.'],
    trop_d_articles: ['Maximum 50 articles par commande.', 'Maximum 50 items per order.'],
    quantite_invalide: ['Une quantité n\'est pas valable.', 'One quantity is not valid.'],
    produit_indisponible: ['Un produit de votre panier n\'est plus disponible. Le panier a été mis à jour.', 'A product in your cart is no longer available. Your cart has been updated.'],
    boutique_inactive: ['Cette boutique ne prend pas de commandes en ce moment.', 'This shop is not taking orders right now.'],
    boutique_introuvable: ['Cette boutique n\'existe plus.', 'This shop no longer exists.'],
    nom_invalide: ['Écrivez votre nom.', 'Please enter your name.'],
    telephone_invalide: ['Vérifiez votre numéro de téléphone.', 'Please check your phone number.'],
    texte_trop_long: ['L\'adresse ou la note est trop longue.', 'The address or note is too long.'],
    trop_de_commandes: ['Trop de commandes avec ce numéro. Attendez quelques minutes.', 'Too many orders with this number. Please wait a few minutes.'],
  };

  const m = location.pathname.match(/\/b\/([a-z0-9-]{3,30})\/?$/);
  const slug = m ? m[1] : (new URLSearchParams(location.search).get('s') || '').toLowerCase();
  const estDemo = slug === 'demo' && !!window.YOMI_DEMO;

  let boutique = null;
  let infos = {};        // contenu « vitrine » rempli par le commerçant
  let produits = [];
  let recherche = '';
  let tri = 'vedette';
  let panier = new Map(); // id -> quantité
  const clePanier = 'yomi:panier:' + slug;
  const cleClient = 'yomi:client';

  const racine = $('#vitrine');
  const dlg = $('#dialog-panier');
  const fc = $('#form-commande');

  // ------------------------------------------------------------ icônes (traits fins)
  const ICONES = {
    sac: ['M5 8h14l-1 12.5H6z', 'M9 10.5V7a3 3 0 0 1 6 0v3.5'],
    recherche: ['M17.5 11a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0z', 'M20.5 20.5l-4.6-4.6'],
    fleche: ['M5 12h14', 'M13 6l6 6-6 6'],
    retour: ['M15 6l-6 6 6 6'],
    bas: ['M6 9l6 6 6-6'],
    menu: ['M4 7h16', 'M4 12h16', 'M4 17h16'],
    fermer: ['M6 6l12 12', 'M18 6L6 18'],
    lieu: ['M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z', 'M14.5 9.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z'],
    tel: ['M6 3.5h3l1.5 4-2 1.5a11 11 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2 2A15.5 15.5 0 0 1 4 5.5a2 2 0 0 1 2-2z'],
    horloge: ['M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0z', 'M12 7.5V12l3 2'],
    medaille: ['M17 9a5 5 0 1 1-10 0 5 5 0 0 1 10 0z', 'M9 13.5L8 21l4-2.2L16 21l-1-7.5'],
    camion: ['M3 6h11v10H3z', 'M14 9.5h4l3 3.2V16h-7', 'M9 17.5a1.8 1.8 0 1 1-3.6 0 1.8 1.8 0 0 1 3.6 0z', 'M19 17.5a1.8 1.8 0 1 1-3.6 0 1.8 1.8 0 0 1 3.6 0z'],
    casque: ['M4.5 14v-2a7.5 7.5 0 0 1 15 0v2', 'M4.5 13.5h3v5h-3z', 'M16.5 13.5h3v5h-3z'],
    carte: ['M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z', 'M3 10h18', 'M7 15h3'],
    lettre: ['M3.5 6h17v12h-17z', 'M3.5 7l8.5 6.5L20.5 7'],
    globe: ['M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0z', 'M3.5 12h17', 'M12 3.5c5 5 5 12 0 17', 'M12 3.5c-5 5-5 12 0 17'],
    whatsapp: ['M4 20l1.2-4.2A8.2 8.2 0 1 1 8.3 19z', 'M9 8.2c-.6 3.6 3.200 7.300 6.700 6.700l.5-1.700-2-1.100-1 .9a6 6 0 0 1-2.200-2.200l.9-1-1.100-2z'],
  };
  function icone(nom, taille) {
    const t = taille || 20;
    return s('svg', { viewBox: '0 0 24 24', width: t, height: t, fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'ico' },
      ICONES[nom].map((d) => s('path', { d })));
  }

  // ------------------------------------------------------------ outils
  const sansAccent = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const texte = (v) => (typeof v === 'string' ? v.trim() : '');
  const liste = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);
  // Images : notre Storage, ou les dessins fournis avec la boutique de démonstration.
  const image = (u) => (estDemo && typeof u === 'string' && /^\/assets\/demo\/[a-z0-9-]+\.svg$/.test(u) ? u : urlSure(u));

  function ouverte(b) {
    if (estDemo) return true;
    const fin = Math.max(new Date(b.essai_jusqu_au).getTime(), b.paye_jusqu_au ? new Date(b.paye_jusqu_au).getTime() : 0);
    return fin > Date.now();
  }
  function lienWhatsapp(t) { return `https://wa.me/${chiffres(boutique.whatsapp)}?text=${encodeURIComponent(t)}`; }
  function lienWa(props, t, ...enfants) {
    if (estDemo) return h('button', Object.assign({ type: 'button', onclick: () => toast(L('Démonstration : ici, WhatsApp s\'ouvre avec le numéro de la boutique.', 'Demo: WhatsApp opens here with the shop\'s number.')) }, props), ...enfants);
    return h('a', Object.assign({ href: lienWhatsapp(t), target: '_blank', rel: 'noopener' }, props), ...enfants);
  }
  function afficheTel(v) { return '+' + chiffres(v); }
  function reseaux() {
    const bases = { instagram: ['Instagram', 'https://www.instagram.com/'], facebook: ['Facebook', 'https://www.facebook.com/'], tiktok: ['TikTok', 'https://www.tiktok.com/@'] };
    return Object.entries(bases).map(([cle, [nom, base]]) => {
      const pseudo = texte(infos[cle]).replace(/^https?:\/\/(www\.|m\.)?[a-z]+\.com\//i, '').replace(/^@/, '').replace(/[/?#].*$/, '');
      return /^[\w.-]{2,60}$/.test(pseudo) ? { nom, url: base + pseudo } : null;
    }).filter(Boolean);
  }

  function afficherMessage(titre, txt) {
    vider(racine).append(
      h('div', { class: 'b-message' }, h('h1', null, titre), h('p', null, txt),
        h('a', { href: '/' }, h('img', { src: '/assets/symbole.svg', alt: '' }), 'Yomi Store')));
  }

  // ------------------------------------------------------------ chargement
  async function chargerBoutique() {
    const lire = (cols) => Promise.race([sb.from('boutiques').select(cols).eq('slug', slug).maybeSingle(), delai(10000).then(() => ({ lent: true }))]);
    const r = await lire(COLS + ',vitrine');
    // Tant que la colonne « vitrine » n'existe pas dans la base, la boutique s'affiche sans les parties personnalisées.
    return r.error && r.error.code === '42703' ? lire(COLS) : r;
  }

  async function charger() {
    if (estDemo) {
      boutique = window.YOMI_DEMO.boutique; produits = window.YOMI_DEMO.produits;
    } else {
      const absente = ['Boutique introuvable', 'Vérifiez le lien que vous avez reçu.'];
      if (!/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(slug)) return afficherMessage(...absente);
      const r = await chargerBoutique();
      if (r.lent || r.error) return afficherMessage('Connexion difficile', 'La boutique n\'a pas pu se charger. Vérifiez votre connexion et rechargez la page.');
      if (!r.data) return afficherMessage(...absente);
      boutique = r.data;
      if (!(await chargerProduits())) return afficherMessage('Connexion difficile', 'Les produits n\'ont pas pu se charger. Rechargez la page.');
    }
    infos = boutique.vitrine && typeof boutique.vitrine === 'object' ? boutique.vitrine : {};

    dlg.classList.add('boutique');
    for (const el of [racine, dlg]) habiller(el, boutique.theme_couleur, boutique.theme_mode === 'sombre');
    if (boutique.theme_mode === 'sombre') document.body.style.background = '#14100D';

    lirePanier();
    rendreCadre();
    window.addEventListener('hashchange', () => rendrePage(true));
    window.addEventListener('scroll', majEntete, { passive: true });
  }

  async function chargerProduits() {
    const { data, error } = await sb.from('produits').select('*')
      .eq('boutique_id', boutique.id).eq('actif', true).order('ordre').order('created_at');
    if (error) return false;
    produits = data || [];
    return true;
  }

  // ------------------------------------------------------------ panier
  const epuise = (p) => p.stock === 'rupture';
  function lirePanier() {
    try {
      const brut = JSON.parse(localStorage.getItem(clePanier) || '[]');
      const ids = new Set(produits.filter((p) => !epuise(p)).map((p) => p.id));
      panier = new Map(brut.filter(([id, q]) => ids.has(id) && Number.isInteger(q) && q > 0).map(([id, q]) => [id, Math.min(q, 50)]));
    } catch (e) { panier = new Map(); }
  }
  function sauverPanier() {
    try { localStorage.setItem(clePanier, JSON.stringify([...panier])); } catch (e) { /* stockage plein ou bloqué */ }
  }
  function nbArticles() { let n = 0; panier.forEach((q) => { n += q; }); return n; }
  function totalPanier() {
    let t = 0;
    panier.forEach((q, id) => { const p = produits.find((x) => x.id === id); if (p) t += p.prix * q; });
    return t;
  }
  function changer(id, delta) {
    if (delta > 0 && nbArticles() + delta > 50) { toast(ERREURS_CONNUES.trop_d_articles[langue === 'en' ? 1 : 0]); return false; }
    const q = (panier.get(id) || 0) + delta;
    if (q <= 0) panier.delete(id); else panier.set(id, q);
    sauverPanier();
    rafraichir();
    if (dlg.open) rendreLignes();
    return true;
  }
  // Met à jour les compteurs sans redessiner la page : les photos ne clignotent pas.
  function rafraichir() {
    const n = nbArticles();
    const past = $('#pastille');
    if (past) { past.hidden = n === 0; past.textContent = String(n); }
    document.querySelectorAll('[data-ajout]').forEach((b) => {
      const q = panier.get(b.dataset.ajout) || 0;
      b.querySelector('span').textContent = q ? L('Au panier', 'In cart') + ' · ' + q : L('Ajouter', 'Add');
      b.classList.toggle('dedans', q > 0);
    });
  }

  // ------------------------------------------------------------ pages
  // #accueil, #produits, #produits/Catégorie, #p/id, #histoire, #boutiques, #contact
  function route() {
    const brut = location.hash.replace(/^#/, '');
    const i = brut.indexOf('/');
    const page = i < 0 ? brut : brut.slice(0, i);
    let arg = '';
    try { arg = i < 0 ? '' : decodeURIComponent(brut.slice(i + 1)); } catch (e) { /* lien abîmé */ }
    return { page: page || 'accueil', arg };
  }
  const lienCategorie = (c) => '#produits/' + encodeURIComponent(c);
  const lienProduit = (p) => '#p/' + p.id;

  function categories() {
    const vues = new Map();
    for (const p of produits) {
      if (!p.categorie) continue;
      const c = vues.get(p.categorie) || { nom: p.categorie, nb: 0, photo: null };
      c.nb += 1;
      c.photo = c.photo || image(p.photo_url);
      vues.set(p.categorie, c);
    }
    return [...vues.values()].sort((a, b) => b.nb - a.nb);
  }
  const lieux = () => liste(infos.lieux).filter((l) => texte(l.nom) || texte(l.adresse));
  const aHistoire = () => !!(texte(infos.histoire) || texte(boutique.description));

  function rubriques() {
    return [
      ['accueil', L('Accueil', 'Home')],
      ['produits', L('Produits', 'Products')],
      aHistoire() ? ['histoire', L('Notre histoire', 'Our story')] : null,
      lieux().length ? ['boutiques', L('Boutiques', 'Stores')] : null,
      ['contact', 'Contact'],
    ].filter(Boolean);
  }

  function logo() {
    const src = image(boutique.logo_url);
    return src ? h('img', { class: 'b-logo', src, alt: '' })
      : h('span', { class: 'b-logo b-logo-lettre', 'aria-hidden': 'true' }, (boutique.nom.charAt(0) || '?').toUpperCase());
  }

  function rendreCadre() {
    document.documentElement.lang = langue;
    document.querySelectorAll('[data-en]').forEach((el) => {
      if (!el.dataset.fr) el.dataset.fr = el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' ? el.placeholder : el.textContent;
      const v = L(el.dataset.fr, el.dataset.en);
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') el.placeholder = v; else el.textContent = v;
    });

    const menu = (cls) => h('nav', { class: cls, 'aria-label': 'Menu' }, rubriques().map(([id, nom]) => h('a', { href: '#' + id, 'data-page': id }, nom)));
    const mobile = menu('b-menu-mobile');
    mobile.hidden = true;
    const burger = h('button', { type: 'button', class: 'b-rond b-burger', 'aria-label': 'Menu', 'aria-expanded': 'false' }, icone('menu', 22));
    const fermerMenu = (ferme) => { mobile.hidden = ferme; burger.setAttribute('aria-expanded', String(!ferme)); vider(burger).append(icone(ferme ? 'menu' : 'fermer', 22)); majEntete(); };
    burger.addEventListener('click', () => fermerMenu(!mobile.hidden));
    mobile.addEventListener('click', () => fermerMenu(true));

    const entete = h('header', { class: 'b-entete', id: 'entete' },
      h('div', { class: 'b-cadre' },
        h('a', { class: 'b-marque', href: '#accueil' }, logo(), h('span', null, boutique.nom)),
        menu('b-menu'),
        h('div', { class: 'b-actions' },
          h('button', { type: 'button', class: 'b-langue', 'aria-label': L('Switch to English', 'Passer en français'), onclick: () => {
            langue = langue === 'en' ? 'fr' : 'en';
            try { localStorage.setItem('yomi:langue', langue); } catch (e) { /* rien */ }
            rendreCadre();
          } }, icone('globe', 16), L('EN', 'FR')),
          h('button', { type: 'button', class: 'b-rond', 'aria-label': L('Panier', 'Cart'), onclick: () => { if (panier.size) ouvrirPanier(); else toast(ERREURS_CONNUES.panier_vide[langue === 'en' ? 1 : 0]); } },
            icone('sac', 22), h('span', { class: 'b-pastille', id: 'pastille', hidden: true })),
          burger)),
      mobile, h('span', { class: 'b-progres', id: 'progres' }));

    vider(racine).append(...[
      estDemo ? h('div', { class: 'b-demo' }, L('Boutique de démonstration · ', 'Demo shop · '), h('a', { href: '/app.html#inscription' }, L('Créer la mienne', 'Create mine'))) : null,
      !ouverte(boutique) ? h('p', { class: 'b-fermee', role: 'status' }, L('Cette boutique ne prend pas de commandes en ce moment.', 'This shop is not taking orders right now.')) : null,
      entete,
      h('main', { id: 'page' }),
      pied(),
      lienWa({ class: 'b-flottant', 'aria-label': L('Écrire sur WhatsApp', 'Message on WhatsApp') }, `Bonjour ${boutique.nom}, `, icone('whatsapp', 28)),
    ].filter(Boolean));
    rendrePage(false);
  }

  function majEntete() {
    const e = $('#entete');
    if (!e) return;
    const ouvert = !e.querySelector('.b-menu-mobile').hidden;
    e.classList.toggle('posee', window.scrollY > 30 || ouvert || route().page === 'p');
    const reste = document.documentElement.scrollHeight - innerHeight;
    $('#progres').style.transform = 'scaleX(' + (reste > 0 ? Math.min(1, scrollY / reste) : 0) + ')';
  }

  function rendrePage(remonter) {
    const { page, arg } = route();
    const zone = $('#page');
    const pages = { accueil: pageAccueil, produits: () => pageProduits(arg), p: () => pageProduit(arg), histoire: pageHistoire, boutiques: pageBoutiques, contact: pageContact };
    const connue = pages[page] ? page : 'accueil';
    vider(zone).append(...pages[connue]().flat().filter(Boolean));
    document.querySelectorAll('[data-page]').forEach((a) => {
      if (a.dataset.page === (connue === 'p' ? 'produits' : connue)) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    const p = connue === 'p' && produits.find((x) => x.id === arg);
    const titre = p ? p.nom : (rubriques().find(([id]) => id === connue) || [])[1];
    document.title = connue === 'accueil' ? boutique.nom + ' · ' + L('Commander en ligne', 'Order online') : titre + ' · ' + boutique.nom;
    if (connue === 'produits') rendreGrille(arg);
    if (remonter) window.scrollTo(0, 0);
    majEntete(); rafraichir();
  }

  // ------------------------------------------------------------ morceaux
  function titre(sur, principal, sous) {
    return h('div', { class: 'b-titre' }, sur ? h('p', { class: 'b-sur' }, sur) : null, h('h2', null, principal), sous ? h('p', null, sous) : null);
  }
  function bandeau(sur, principal, sous) {
    return h('section', { class: 'b-bandeau' }, h('div', { class: 'b-cadre' }, sur ? h('p', { class: 'b-sur' }, sur) : null, h('h1', null, principal), sous ? h('p', null, sous) : null));
  }
  function visuel(src, nom, props) {
    return src ? h('img', Object.assign({ src, alt: nom || '', loading: 'lazy' }, props))
      : h('span', { class: 'b-sans-photo', 'aria-hidden': 'true' }, ((nom || '?').charAt(0) || '?').toUpperCase());
  }
  function etatStock(p) {
    const e = { en_stock: ['ok', L('En stock', 'In stock')], limite: ['limite', L('Stock limité', 'Low stock')], rupture: ['rupture', L('Rupture de stock', 'Out of stock')] }[p.stock];
    return e ? h('span', { class: 'b-stock ' + e[0] }, e[1]) : null;
  }
  function boutonAjout(p) {
    if (epuise(p)) return h('button', { type: 'button', class: 'b-btn b-btn-accent', disabled: true }, L('Épuisé', 'Sold out'));
    return h('button', { type: 'button', class: 'b-btn b-btn-accent', 'data-ajout': p.id, disabled: !ouverte(boutique), 'aria-label': L('Ajouter au panier : ', 'Add to cart: ') + p.nom,
      onclick: () => { if (changer(p.id, 1)) toast(L('Ajouté au panier.', 'Added to cart.')); } }, icone('sac', 17), h('span', null, L('Ajouter', 'Add')));
  }
  function carte(p) {
    return h('article', { class: 'b-carte' },
      h('a', { class: 'b-carte-photo', href: lienProduit(p), tabindex: '-1', 'aria-hidden': 'true' }, visuel(image(p.photo_url), p.nom),
        p.vedette ? h('span', { class: 'b-vedette' }, L('Vedette', 'Featured')) : null),
      h('div', { class: 'b-carte-txt' },
        h('div', { class: 'b-carte-haut' }, h('span', { class: 'b-cat' }, p.categorie || ''), etatStock(p)),
        h('h3', null, h('a', { href: lienProduit(p) }, p.nom)),
        h('div', { class: 'b-carte-bas' }, h('span', { class: 'b-prix' }, argent(p.prix, boutique.devise)), boutonAjout(p))));
  }
  function paragraphes(t) { return texte(t).split(/\n\s*\n/).map((x) => h('p', null, x)); }

  // ------------------------------------------------------------ accueil
  function titreHeros() {
    const t = texte(infos.slogan) || boutique.nom;
    const i = t.indexOf(',');
    return i > 0 && i < t.length - 2 ? h('h1', null, t.slice(0, i + 1), h('em', null, t.slice(i + 1).trim())) : h('h1', null, t);
  }

  function pageAccueil() {
    const couverture = image(infos.couverture);
    const vedettes = produits.filter((p) => p.vedette);
    const enAvant = (vedettes.length ? vedettes : produits).slice(0, 8);
    const produitPhoto = [...vedettes, ...produits].map((p) => image(p.photo_url)).find(Boolean);
    const depuis = /^\d{4}$/.test(String(infos.depuis || '')) ? String(infos.depuis) : '';
    const atouts = [
      depuis ? ['medaille', L('Depuis ', 'Since ') + depuis] : null,
      ['camion', texte(infos.livraison) || L('Livraison à convenir', 'Delivery on request')],
      ['casque', L('Commande sur WhatsApp', 'Order on WhatsApp')],
      ['carte', L('Paiement à la boutique', 'Pay the shop directly')],
    ].filter(Boolean);

    const heros = h('section', { class: 'b-heros' + (couverture ? ' avec-photo' : '') },
      couverture ? h('img', { class: 'b-heros-fond', src: couverture, alt: '' }) : null,
      h('div', { class: 'b-cadre' },
        h('div', { class: 'b-heros-txt' },
          h('p', { class: 'b-badge' }, depuis ? L('Depuis ', 'Since ') + depuis : (texte(boutique.ville) || L('Boutique en ligne', 'Online shop'))),
          titreHeros(),
          texte(infos.slogan) ? h('p', { class: 'b-heros-nom' }, boutique.nom) : null,
          boutique.description ? h('p', { class: 'b-heros-desc' }, boutique.description) : null,
          h('div', { class: 'b-boutons' },
            h('a', { class: 'b-btn b-btn-accent b-grand', href: '#produits' }, L('Découvrir nos produits', 'Discover our products')),
            lienWa({ class: 'b-btn b-btn-verre b-grand' }, `Bonjour ${boutique.nom}, je voudrais commander.`, icone('whatsapp', 20), L('Commander via WhatsApp', 'Order on WhatsApp')))),
        !couverture ? h('div', { class: 'b-heros-cadre' }, visuel(produitPhoto || image(boutique.logo_url), boutique.nom, { loading: 'eager' })) : null));

    const bande = h('section', { class: 'b-atouts' }, h('div', { class: 'b-cadre' }, atouts.map(([ic, t]) => h('span', null, icone(ic, 18), t))));

    const selection = h('section', { class: 'b-section' }, h('div', { class: 'b-cadre' },
      titre(L('La sélection', 'Our selection'), vedettes.length ? L('Nos produits vedettes', 'Featured products') : L('Nos produits', 'Our products'), null),
      enAvant.length ? h('div', { class: 'b-grille' }, enAvant.map(carte)) : h('p', { class: 'b-vide' }, L('Les produits arrivent bientôt.', 'Products are coming soon.')),
      produits.length > enAvant.length ? h('p', { class: 'b-centre' }, h('a', { class: 'b-btn b-btn-ligne b-grand', href: '#produits' }, L('Voir tous les produits', 'View all products') + ' (' + produits.length + ')', icone('fleche', 18))) : null));

    const cats = categories();
    const univers = cats.length > 1 ? h('section', { class: 'b-section b-nuit' }, h('div', { class: 'b-cadre' },
      titre(null, L('Nos catégories', 'Our categories'), L('Trouvez ce que vous cherchez', 'Find what you are looking for')),
      h('div', { class: 'b-univers n' + Math.min(cats.length, 8) }, cats.slice(0, 8).map((c) => h('a', { href: lienCategorie(c.nom) }, visuel(c.photo, c.nom),
        h('span', { class: 'b-univers-txt' }, h('small', null, c.nb + (c.nb > 1 ? L(' articles', ' items') : L(' article', ' item'))), h('strong', null, c.nom), h('span', null, L('Explorer', 'Explore'), icone('fleche', 16)))))))) : null;

    const phrase = texte(infos.slogan) && texte(infos.histoire) ? h('section', { class: 'b-phrase' }, h('div', { class: 'b-cadre' }, h('p', { class: 'b-sur' }, boutique.nom), h('p', null, '« ' + texte(infos.slogan) + ' »'))) : null;

    return [heros, bande, selection, texte(infos.histoire) ? blocHistoire(true) : null, phrase, univers, blocGalerie(), blocAvis(), blocLieux(true)];
  }

  function blocCitation() {
    if (!texte(infos.citation)) return null;
    return h('blockquote', { class: 'b-citation' }, h('p', null, '« ' + texte(infos.citation) + ' »'),
      texte(infos.signature) ? h('footer', null, h('strong', null, texte(infos.signature)), texte(infos.role) ? h('span', null, texte(infos.role)) : null) : null);
  }
  function blocHistoire(court) {
    const src = image(infos.histoire_photo) || image(boutique.logo_url);
    const paras = paragraphes(texte(infos.histoire) || boutique.description);
    return h('section', { class: 'b-section' }, h('div', { class: 'b-cadre b-histoire' + (src ? '' : ' seule') },
      src ? h('div', { class: 'b-histoire-photo' }, visuel(src, boutique.nom)) : null,
      h('div', { class: 'b-histoire-txt' }, court ? h('p', { class: 'b-sur' }, L('Notre histoire', 'Our story')) : null, h('h2', null, boutique.nom),
        court ? paras.slice(0, 3) : paras, blocCitation(),
        court ? h('a', { class: 'b-btn b-btn-noir b-grand', href: '#histoire' }, L('Notre histoire', 'Our story'), icone('fleche', 18)) : null)));
  }
  function blocGalerie() {
    const photos = (Array.isArray(infos.galerie) ? infos.galerie : []).map(image).filter(Boolean).slice(0, 6);
    return photos.length ? h('section', { class: 'b-section b-nuit' }, h('div', { class: 'b-cadre' },
      titre(L('En images', 'In pictures'), L('La vie chez ', 'Life at ') + boutique.nom, null),
      h('div', { class: 'b-galerie n' + photos.length }, photos.map((u) => visuel(u, ''))))) : null;
  }
  function blocAvis() {
    const avis = liste(infos.avis).filter((a) => texte(a.texte) && texte(a.nom)).slice(0, 6);
    return avis.length ? h('section', { class: 'b-section' }, h('div', { class: 'b-cadre' },
      titre(L('Avis clients', 'Customer reviews'), L('Ils nous font confiance', 'They trust us'), null),
      h('div', { class: 'b-avis' }, avis.map((a) => h('figure', null, h('blockquote', null, '« ' + texte(a.texte) + ' »'),
        h('figcaption', null, h('strong', null, texte(a.nom)), texte(a.ville) ? h('span', null, texte(a.ville)) : null)))))) : null;
  }
  function blocLieux(avecTitre) {
    const l = lieux();
    if (!l.length) return null;
    return h('section', { class: 'b-section b-nuit' }, h('div', { class: 'b-cadre' },
      avecTitre ? titre(L('Où nous trouver', 'Where to find us'), L('Nos boutiques', 'Our stores'), null) : null,
      h('div', { class: 'b-lieux' }, l.map((x) => h('article', null,
        h('h3', null, texte(x.nom) || boutique.nom),
        texte(x.adresse) ? h('p', null, icone('lieu', 18), texte(x.adresse)) : null,
        texte(x.tel) ? h('p', null, icone('tel', 18), h('a', { href: 'tel:' + texte(x.tel).replace(/[^\d+]/g, '') }, texte(x.tel))) : null,
        texte(x.horaires) ? h('p', null, icone('horloge', 18), texte(x.horaires)) : null,
        h('a', { class: 'b-btn b-btn-accent', target: '_blank', rel: 'noopener', href: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([texte(x.adresse), texte(x.nom)].filter(Boolean).join(', ')) }, L('Voir l\'itinéraire', 'Get directions')))))));
  }

  // ------------------------------------------------------------ catalogue
  function pageProduits(cat) {
    const cats = categories();
    const lien = (nom, href, actif) => h('a', { href, 'aria-current': actif ? 'true' : null }, nom);
    return [
      bandeau(boutique.nom, cat || L('Tous les produits', 'All products'), null),
      h('section', { class: 'b-section b-catalogue' }, h('div', { class: 'b-cadre' },
        h('div', { class: 'b-outils' },
          h('label', { class: 'b-recherche' }, icone('recherche', 18), h('span', { class: 'sr' }, L('Rechercher un produit', 'Search a product')),
            h('input', { type: 'search', value: recherche, placeholder: L('Rechercher un produit…', 'Search a product…'), autocomplete: 'off', oninput: (e) => { recherche = e.target.value; rendreGrille(cat); } })),
          h('label', { class: 'b-tri' }, h('span', { class: 'sr' }, L('Trier', 'Sort')),
            h('select', { onchange: (e) => { tri = e.target.value; rendreGrille(cat); } },
              [['vedette', L('En vedette', 'Featured')], ['recent', L('Plus récents', 'Newest')], ['croissant', L('Prix croissant', 'Price: low to high')], ['decroissant', L('Prix décroissant', 'Price: high to low')]]
                .map(([v, t]) => h('option', { value: v, selected: tri === v }, t))))),
        cats.length > 1 ? h('nav', { class: 'b-filtres', 'aria-label': L('Catégories', 'Categories') }, lien(L('Tous', 'All'), '#produits', !cat), cats.map((c) => lien(c.nom, lienCategorie(c.nom), c.nom === cat))) : null,
        h('p', { class: 'b-compte', id: 'compte', role: 'status' }),
        h('div', { class: 'b-grille', id: 'grille' }))),
    ];
  }
  function rendreGrille(cat) {
    const q = sansAccent(recherche.trim());
    const res = produits.filter((p) => (!cat || p.categorie === cat) && (!q || sansAccent([p.nom, p.description, p.categorie].join(' ')).includes(q)));
    const ordres = {
      vedette: (a, b) => Number(!!b.vedette) - Number(!!a.vedette),
      recent: (a, b) => new Date(b.created_at) - new Date(a.created_at),
      croissant: (a, b) => a.prix - b.prix, decroissant: (a, b) => b.prix - a.prix,
    };
    res.sort(ordres[tri]);
    $('#compte').textContent = res.length + (res.length > 1 ? L(' produits', ' products') : L(' produit', ' product'));
    vider($('#grille')).append(...(res.length ? res.map(carte) : [h('p', { class: 'b-vide' }, q ? L('Aucun produit ne correspond à votre recherche.', 'No product matches your search.') : L('Les produits arrivent bientôt.', 'Products are coming soon.'))]));
    rafraichir();
  }

  // ------------------------------------------------------------ fiche produit
  function pageProduit(id) {
    const p = produits.find((x) => x.id === id);
    if (!p) return [bandeau(null, L('Produit introuvable', 'Product not found'), null), h('p', { class: 'b-centre b-section' }, h('a', { class: 'b-btn b-btn-accent', href: '#produits' }, L('Voir tous les produits', 'View all products')))];
    let qte = 1;
    const compteur = h('span', { 'aria-live': 'polite' }, '1');
    const regler = (d) => { qte = Math.min(50, Math.max(1, qte + d)); compteur.textContent = String(qte); };
    const bloque = epuise(p) || !ouverte(boutique);
    const proches = [...produits.filter((x) => x.id !== p.id && x.categorie === p.categorie), ...produits.filter((x) => x.id !== p.id && x.categorie !== p.categorie)].slice(0, 4);
    return [
      h('section', { class: 'b-fiche' }, h('div', { class: 'b-cadre' },
        h('a', { class: 'b-retour', href: '#produits' }, icone('retour', 16), L('Tous les produits', 'All products')),
        h('div', { class: 'b-fiche-corps' },
          h('div', { class: 'b-fiche-photo' }, visuel(image(p.photo_url), p.nom, { loading: 'eager' }), p.vedette ? h('span', { class: 'b-vedette' }, L('Vedette', 'Featured')) : null),
          h('div', { class: 'b-fiche-txt' },
            h('div', { class: 'b-carte-haut' }, p.categorie ? h('a', { class: 'b-cat', href: lienCategorie(p.categorie) }, p.categorie) : h('span'), etatStock(p)),
            h('h1', null, p.nom),
            p.description ? h('div', { class: 'b-fiche-desc' }, paragraphes(p.description)) : null,
            h('p', { class: 'b-prix' }, argent(p.prix, boutique.devise)),
            h('div', { class: 'b-qte' }, h('span', null, L('Quantité', 'Quantity')), h('div', { class: 'v-quantite' },
              h('button', { type: 'button', 'aria-label': L('Moins', 'Less'), onclick: () => regler(-1) }, '−'), compteur,
              h('button', { type: 'button', 'aria-label': L('Plus', 'More'), onclick: () => regler(1) }, '+'))),
            h('div', { class: 'b-boutons' },
              h('button', { type: 'button', class: 'b-btn b-btn-accent b-grand', disabled: bloque, onclick: () => { if (changer(p.id, qte)) toast(L('Ajouté au panier.', 'Added to cart.')); } }, icone('sac', 19), epuise(p) ? L('Épuisé', 'Sold out') : L('Ajouter au panier', 'Add to cart')),
              h('button', { type: 'button', class: 'b-btn b-btn-wa b-grand', disabled: bloque, onclick: () => { if (panier.has(p.id) || changer(p.id, qte)) ouvrirPanier(); } }, icone('whatsapp', 20), L('Commander via WhatsApp', 'Order on WhatsApp'))),
            h('ul', { class: 'b-garanties' },
              h('li', null, icone('camion', 18), texte(infos.livraison) || L('Livraison à convenir avec la boutique', 'Delivery arranged with the shop')),
              h('li', null, icone('carte', 18), L('Vous payez directement la boutique', 'You pay the shop directly')),
              h('li', null, icone('casque', 18), L('Une question ? La boutique répond sur WhatsApp', 'Any question? The shop answers on WhatsApp'))))))),
      proches.length ? h('section', { class: 'b-section' }, h('div', { class: 'b-cadre' }, titre(null, L('Vous aimerez aussi', 'You may also like'), null), h('div', { class: 'b-grille' }, proches.map(carte)))) : null,
    ];
  }

  // ------------------------------------------------------------ histoire, boutiques, contact
  function pageHistoire() {
    return [bandeau(boutique.nom, L('Notre histoire', 'Our story'), texte(infos.slogan)), blocHistoire(false), blocGalerie(), blocAvis(),
      h('section', { class: 'b-phrase' }, h('div', { class: 'b-cadre' }, h('p', null, L('Découvrez notre collection', 'Discover our collection')), h('div', { class: 'b-boutons' }, h('a', { class: 'b-btn b-btn-accent b-grand', href: '#produits' }, L('Voir les produits', 'View products')), h('a', { class: 'b-btn b-btn-verre b-grand', href: '#contact' }, L('Nous contacter', 'Contact us')))))];
  }
  function pageBoutiques() { return [bandeau(boutique.nom, L('Nos boutiques', 'Our stores'), null), blocLieux(false)]; }

  function pageContact() {
    const champ = (nom, lib, props, tag) => h('label', { class: 'champ' }, h('span', null, lib), h(tag || 'input', Object.assign({ name: nom }, props)));
    const f = h('form', { class: 'b-contact-form', novalidate: true, onsubmit: (e) => {
      e.preventDefault();
      const nom = f.elements.nom.value.trim(); const msg = f.elements.message.value.trim();
      if (nom.length < 2 || msg.length < 2) return toast(L('Écrivez votre nom et votre message.', 'Please enter your name and message.'), 'erreur');
      if (estDemo) return toast(L('Démonstration : aucun message n\'est envoyé.', 'Demo: no message is sent.'));
      window.open(lienWhatsapp(`Bonjour ${boutique.nom},\n\n${msg}\n\n${nom}`), '_blank', 'noopener');
    } },
    h('h2', null, L('Envoyer un message', 'Send a message')),
    champ('nom', L('Votre nom', 'Your name'), { type: 'text', maxlength: 80, autocomplete: 'name' }),
    champ('message', L('Votre message', 'Your message'), { maxlength: 800, rows: 5 }, 'textarea'),
    h('button', { type: 'submit', class: 'b-btn b-btn-wa b-grand' }, icone('whatsapp', 20), L('Envoyer sur WhatsApp', 'Send on WhatsApp')));
    return [bandeau(L('Parlons', 'Let\'s talk'), L('Contactez-nous', 'Contact us'), L('Nous sommes là pour vous', 'We are here for you')),
      h('section', { class: 'b-section' }, h('div', { class: 'b-cadre b-contact' }, f, h('div', { class: 'b-coord' }, h('h2', null, L('Nos coordonnées', 'Our details')), coordonnees())))];
  }
  function coordonnees() {
    const mail = texte(infos.email);
    return h('ul', null,
      h('li', null, icone('whatsapp', 18), lienWa({}, `Bonjour ${boutique.nom}, `, afficheTel(boutique.whatsapp))),
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail) ? h('li', null, icone('lettre', 18), h('a', { href: 'mailto:' + mail }, mail)) : null,
      texte(boutique.ville) ? h('li', null, icone('lieu', 18), boutique.ville) : null,
      texte(infos.horaires) ? h('li', null, icone('horloge', 18), texte(infos.horaires)) : null,
      reseaux().map((r) => h('li', null, icone('globe', 18), estDemo ? r.nom : h('a', { href: r.url, target: '_blank', rel: 'noopener' }, r.nom))));
  }

  function pied() {
    return h('footer', { class: 'b-pied' }, h('div', { class: 'b-cadre' },
      h('div', { class: 'b-pied-haut' },
        h('div', null, h('a', { class: 'b-marque', href: '#accueil' }, logo(), h('span', null, boutique.nom)), texte(infos.slogan) || boutique.description ? h('p', null, texte(infos.slogan) || boutique.description) : null),
        h('nav', { 'aria-label': L('Liens rapides', 'Quick links') }, h('h3', null, L('Liens rapides', 'Quick links')), h('ul', null, rubriques().map(([id, nom]) => h('li', null, h('a', { href: '#' + id }, nom))))),
        h('div', null, h('h3', null, 'Contact'), coordonnees()),
        h('div', null, h('h3', null, L('Nouveautés', 'News')), h('p', null, L('Recevez les nouveaux articles sur WhatsApp.', 'Get new arrivals on WhatsApp.')),
          lienWa({ class: 'b-btn b-btn-accent' }, `Bonjour ${boutique.nom}, je voudrais recevoir vos nouveautés.`, L('Me prévenir', 'Keep me posted')))),
      h('div', { class: 'b-pied-bas' }, h('span', null, '© ' + new Date().getFullYear() + ' ' + boutique.nom),
        h('a', { href: '/' }, h('img', { src: '/assets/symbole.svg', alt: '' }), L('Propulsé par Yomi Store', 'Powered by Yomi Store')))));
  }

  // ------------------------------------------------------------ fenêtre panier
  function rendreLignes() {
    const z = vider($('#lignes-panier'));
    panier.forEach((q, id) => {
      const p = produits.find((x) => x.id === id);
      if (!p) return;
      z.append(h('li', null,
        h('span', { class: 'v-l-nom' }, p.nom),
        h('span', { class: 'v-l-prix' }, argent(p.prix * q, boutique.devise)),
        h('div', { class: 'v-quantite' },
          h('button', { type: 'button', 'aria-label': L('Retirer un ', 'Remove one ') + p.nom, onclick: () => changer(id, -1) }, '−'),
          h('span', null, String(q)),
          h('button', { type: 'button', 'aria-label': L('Ajouter un ', 'Add one ') + p.nom, onclick: () => changer(id, 1) }, '+')),
        h('span', { class: 'aide', style: { 'text-align': 'right', 'align-self': 'center' } }, argent(p.prix, boutique.devise) + L(' l\'unité', ' each'))));
    });
    $('#total-panier').textContent = argent(totalPanier(), boutique.devise);
    if (panier.size === 0) dlg.close();
  }

  function ouvrirPanier() {
    $('#corps-panier').hidden = false; $('#merci').hidden = true;
    vider($('#commande-message'));
    try {
      const c = JSON.parse(localStorage.getItem(cleClient) || '{}');
      if (!fc.nom.value) fc.nom.value = c.nom || '';
      if (!fc.tel.value) fc.tel.value = c.tel || '';
      if (!fc.adresse.value) fc.adresse.value = c.adresse || '';
    } catch (e) { /* rien */ }
    rendreLignes();
    dlg.showModal();
  }
  dlg.querySelector('[data-fermer]').addEventListener('click', () => dlg.close());

  // ------------------------------------------------------------ commande
  function messageWhatsapp(numero, lignes, total, client) {
    const dev = boutique.devise;
    const t = [];
    t.push(`Bonjour ${boutique.nom}, je voudrais commander :`);
    t.push('');
    t.push(numero ? `Commande N° ${numero}` : 'Commande (sans numéro : la connexion était lente)');
    for (const l of lignes) t.push(`${l.qte} x ${l.nom} : ${argent(l.prix * l.qte, dev)}`);
    t.push('');
    t.push(`Total : ${argent(total, dev)}`);
    t.push('');
    t.push(`Nom : ${client.nom}`);
    t.push(`Téléphone : ${client.tel}`);
    if (client.adresse) t.push(`Adresse : ${client.adresse}`);
    if (client.note) t.push(`Note : ${client.note}`);
    return t.join('\n');
  }

  function codeErreur(err) {
    const msg = (err && (err.message || '')) + '';
    return Object.keys(ERREURS_CONNUES).find((k) => msg.includes(k)) || null;
  }

  fc.addEventListener('submit', async (e) => {
    e.preventDefault();
    const zone = $('#commande-message');
    vider(zone);
    const client = {
      nom: fc.nom.value.trim(),
      tel: fc.tel.value.trim(),
      adresse: fc.adresse.value.trim(),
      note: fc.note.value.trim(),
    };
    const erreur = (t) => zone.append(h('div', { class: 'message message-erreur', role: 'alert' }, t));
    if (client.nom.length < 2) return erreur(L('Écrivez votre nom.', 'Please enter your name.'));
    if (!/^\+?[0-9]{6,15}$/.test(client.tel.replace(/[^\d+]/g, ''))) return erreur(L('Écrivez un numéro de téléphone valable.', 'Please enter a valid phone number.'));
    if (!panier.size) return erreur(L('Votre panier est vide.', 'Your cart is empty.'));
    if (estDemo) return toast(L('Démonstration : la commande n\'est pas envoyée.', 'Demo: the order is not sent.'));
    try { localStorage.setItem(cleClient, JSON.stringify({ nom: client.nom, tel: client.tel, adresse: client.adresse })); } catch (er) { /* rien */ }

    const btn = $('#btn-commander');
    btn.disabled = true; btn.textContent = L('Envoi de la commande…', 'Sending your order…');

    const articles = [...panier].map(([id, qte]) => ({ id, qte }));
    const lignesLocales = articles.map((a) => { const p = produits.find((x) => x.id === a.id); return { nom: p.nom, prix: p.prix, qte: a.qte }; });

    let numero = null;
    let lignes = lignesLocales;
    let total = totalPanier();

    // La base a 5 secondes pour répondre. Sinon, WhatsApp s'ouvre quand même : on ne perd jamais une vente.
    const appel = sb.rpc('passer_commande', {
      p_slug: slug, p_articles: articles, p_nom: client.nom, p_tel: client.tel,
      p_adresse: client.adresse || null, p_note: client.note || null,
    });
    const r = await Promise.race([appel, delai(5000).then(() => ({ lent: true }))]).catch((er) => ({ error: er }));

    if (!r.lent && r.error) {
      const code = codeErreur(r.error);
      if (code) {
        btn.disabled = false; btn.textContent = L('Commander sur WhatsApp', 'Order on WhatsApp');
        if (code === 'produit_indisponible') {
          if (await chargerProduits()) { lirePanier(); sauverPanier(); rendrePage(false); rendreLignes(); }
        }
        return erreur(ERREURS_CONNUES[code][langue === 'en' ? 1 : 0]);
      }
      // erreur inconnue (réseau…) : on envoie quand même sur WhatsApp
    } else if (!r.lent && r.data) {
      numero = r.data.numero;
      total = r.data.total;
      lignes = (r.data.articles || []).map((a) => ({ nom: a.nom, prix: a.prix, qte: a.qte }));
    }

    const texte = messageWhatsapp(numero, lignes, total, client);
    const url = `https://wa.me/${chiffres(boutique.whatsapp)}?text=${encodeURIComponent(texte)}`;

    panier.clear(); sauverPanier(); rafraichir();
    fc.note.value = '';
    btn.disabled = false; btn.textContent = L('Commander sur WhatsApp', 'Order on WhatsApp');

    $('#corps-panier').hidden = true; $('#merci').hidden = false;
    $('#merci-numero').textContent = numero ? 'N° ' + numero : L('Commande prête', 'Order ready');
    $('#merci-wa').href = url;
    location.href = url;
  });

  charger();
})();
