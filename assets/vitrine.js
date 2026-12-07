// Yomi Store · vitrine publique (/b/nom-de-la-boutique)
// Tout texte venant du commerçant ou du client est affiché comme du texte (h() → nœuds texte).
(function () {
  const { sb, argent, h, s, vider, urlSure, chiffres, toast, delai, accentLisible } = window.Y;
  const $ = (sel) => document.querySelector(sel);

  const COLS = 'id,slug,nom,whatsapp,devise,description,ville,logo_url,theme_couleur,theme_mode,essai_jusqu_au,paye_jusqu_au';
  const ERREURS_CONNUES = {
    panier_vide: 'Votre panier est vide.',
    trop_d_articles: 'Maximum 50 articles par commande.',
    quantite_invalide: 'Une quantité n\'est pas valable.',
    produit_indisponible: 'Un produit de votre panier n\'est plus disponible. Le panier a été mis à jour.',
    boutique_inactive: 'Cette boutique ne prend pas de commandes en ce moment.',
    boutique_introuvable: 'Cette boutique n\'existe plus.',
    nom_invalide: 'Écrivez votre nom.',
    telephone_invalide: 'Vérifiez votre numéro de téléphone.',
    texte_trop_long: 'L\'adresse ou la note est trop longue.',
    trop_de_commandes: 'Trop de commandes avec ce numéro. Attendez quelques minutes.',
  };

  const m = location.pathname.match(/\/b\/([a-z0-9-]{3,30})\/?$/);
  const slug = m ? m[1] : (new URLSearchParams(location.search).get('s') || '').toLowerCase();

  let boutique = null;
  let produits = [];
  let categorie = null;
  let recherche = '';
  let panier = new Map(); // id -> quantité
  const clePanier = 'yomi:panier:' + slug;
  const cleClient = 'yomi:client';

  const racine = $('#vitrine');
  const dlg = $('#dialog-panier');
  const fc = $('#form-commande');

  // ------------------------------------------------------------ icônes (traits fins)
  const ICONES = {
    panier: [['path', 'M3 4h2.2l2.1 10.2a2 2 0 0 0 2 1.6h7.6a2 2 0 0 0 1.9-1.5L20.6 8H6.1'], ['circle', 10, 20, 1.3], ['circle', 17, 20, 1.3]],
    recherche: [['circle', 11, 11, 6.5], ['path', 'M20 20l-4.2-4.2']],
    fleche: [['path', 'M5 12h14'], ['path', 'M13 6l6 6-6 6']],
    lieu: [['path', 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z'], ['circle', 12, 9.5, 2.5]],
    bulle: [['path', 'M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v9a1.5 1.5 0 0 1-1.5 1.5H9l-5 4z'], ['path', 'M8 9h8'], ['path', 'M8 12h5']],
    carte: [['path', 'M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'], ['path', 'M3 10h18'], ['path', 'M7 15h3']],
    main: [['path', 'M12 3v4'], ['path', 'M5.6 5.6l2.8 2.8'], ['path', 'M18.4 5.6l-2.8 2.8'], ['path', 'M7 14l5 6 5-6-5-3z']],
    coeur: [['path', 'M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z']],
  };
  function icone(nom, taille) {
    const t = taille || 20;
    return s('svg', { viewBox: '0 0 24 24', width: t, height: t, fill: 'none', stroke: 'currentColor', 'stroke-width': '1.7', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'ico' },
      ICONES[nom].map(([tag, a, b, c]) => (tag === 'path' ? s('path', { d: a }) : s('circle', { cx: a, cy: b, r: c }))));
  }

  const sansAccent = (t) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  function ouverte(b) {
    const fin = Math.max(new Date(b.essai_jusqu_au).getTime(), b.paye_jusqu_au ? new Date(b.paye_jusqu_au).getTime() : 0);
    return fin > Date.now();
  }

  function afficherMessage(titre, texte) {
    vider(racine).append(
      h('div', { class: 'v-message' }, h('h1', null, titre), h('p', { class: 'discret' }, texte)),
      h('footer', { class: 'v-pied-simple' },
        h('a', { href: '/' }, h('img', { src: '/assets/symbole.svg', alt: '' }), 'Propulsé par Yomi Store')));
  }

  function logoDe(b) {
    return urlSure(b.logo_url)
      ? h('img', { class: 'v-logo', src: urlSure(b.logo_url), alt: '' })
      : h('div', { class: 'v-logo-lettre', 'aria-hidden': 'true' }, (b.nom.charAt(0) || '?').toUpperCase());
  }

  function lienWhatsapp(texte) {
    return `https://wa.me/${chiffres(boutique.whatsapp)}?text=${encodeURIComponent(texte)}`;
  }

  // ------------------------------------------------------------ chargement
  async function charger() {
    if (!/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(slug)) return afficherMessage('Boutique introuvable', 'Vérifiez le lien que vous avez reçu.');
    const req = sb.from('boutiques').select(COLS).eq('slug', slug).maybeSingle();
    const r = await Promise.race([req, delai(10000).then(() => ({ lent: true }))]);
    if (r.lent || r.error) return afficherMessage('Connexion difficile', 'La boutique n\'a pas pu se charger. Vérifiez votre connexion et rechargez la page.');
    if (!r.data) return afficherMessage('Boutique introuvable', 'Vérifiez le lien que vous avez reçu.');
    boutique = r.data;

    document.title = boutique.nom + ' · Commander en ligne';
    const accent = /^#[0-9a-f]{6}$/i.test(boutique.theme_couleur) ? boutique.theme_couleur : '#B8285E';
    for (const el of [racine, dlg]) {
      el.style.setProperty('--accent', accent);
      el.style.setProperty('--accent-heros', accentLisible(accent));
    }
    if (boutique.theme_mode === 'sombre') {
      racine.classList.add('sombre');
      dlg.classList.add('vitrine', 'sombre');
      document.body.style.background = '#121514';
      document.querySelector('meta[name=theme-color]').setAttribute('content', '#121514');
    } else {
      dlg.classList.add('vitrine');
    }
    dlg.style.minHeight = '0'; dlg.style.paddingBottom = '0';

    const { data: prods, error } = await sb.from('produits')
      .select('id,nom,description,prix,photo_url,categorie,ordre')
      .eq('boutique_id', boutique.id).eq('actif', true)
      .order('ordre').order('created_at');
    if (error) return afficherMessage('Connexion difficile', 'Les produits n\'ont pas pu se charger. Rechargez la page.');
    produits = prods || [];

    lirePanier();
    rendre();
  }

  // ------------------------------------------------------------ panier
  function lirePanier() {
    try {
      const brut = JSON.parse(localStorage.getItem(clePanier) || '[]');
      const ids = new Set(produits.map((p) => p.id));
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
    const q = (panier.get(id) || 0) + delta;
    if (q <= 0) panier.delete(id);
    else if (nbArticles() + delta > 50) { toast('Maximum 50 articles par commande.'); return; }
    else panier.set(id, q);
    sauverPanier();
    rendreGrille(); rendreBarre();
    if (dlg.open) rendreLignes();
  }

  // ------------------------------------------------------------ affichage
  function categories() {
    const vues = new Map();
    for (const p of produits) {
      if (!p.categorie) continue;
      const c = vues.get(p.categorie) || { nom: p.categorie, nb: 0, photo: null };
      c.nb += 1;
      if (!c.photo && urlSure(p.photo_url)) c.photo = urlSure(p.photo_url);
      vues.set(p.categorie, c);
    }
    return [...vues.values()];
  }

  function collage(b) {
    const photos = produits.map((p) => ({ url: urlSure(p.photo_url), nom: p.nom })).filter((p) => p.url).slice(0, 3);
    if (!photos.length) {
      return h('div', { class: 'v-collage-logo', 'aria-hidden': 'true' },
        urlSure(b.logo_url) ? h('img', { src: urlSure(b.logo_url), alt: '' }) : h('span', null, (b.nom.charAt(0) || '?').toUpperCase()));
    }
    return h('div', { class: 'v-collage n' + photos.length },
      photos.map((p, i) => h('img', { src: p.url, alt: p.nom, loading: i ? 'lazy' : 'eager' })));
  }

  function rendre() {
    const b = boutique;
    const cats = categories();
    const avecRecherche = produits.length > 4;
    const nbProduits = produits.length;

    const entete = h('header', { class: 'v-entete' + (avecRecherche ? '' : ' sans-recherche') }, h('div', { class: 'v-cadre' },
      h('a', { class: 'v-marque', href: '#haut' }, logoDe(b), h('span', null, b.nom)),
      avecRecherche ? h('label', { class: 'v-recherche' },
        icone('recherche', 18),
        h('span', { class: 'sr-only' }, 'Rechercher un produit'),
        h('input', { type: 'search', placeholder: 'Rechercher un produit', autocomplete: 'off', oninput: (e) => { recherche = e.target.value; rendreGrille(); } })) : null,
      h('button', { type: 'button', class: 'v-btn-panier', 'aria-label': 'Voir le panier', onclick: () => { if (panier.size) ouvrirPanier(); else toast('Votre panier est vide.'); } },
        icone('panier', 22), h('span', { class: 'v-pastille', id: 'pastille', hidden: true }))));

    const heros = h('section', { class: 'v-cadre v-heros-zone', id: 'haut' }, h('div', { class: 'v-heros' },
      h('div', { class: 'v-heros-txt' },
        h('p', { class: 'v-eyebrow' }, b.ville ? 'Boutique en ligne · ' + b.ville : 'Boutique en ligne'),
        h('h1', null, b.nom),
        b.description ? h('p', { class: 'v-heros-desc' }, b.description) : null,
        h('div', { class: 'v-heros-actions' },
          h('a', { class: 'v-btn v-btn-accent', href: '#produits' }, 'Voir les produits', icone('fleche', 18)),
          h('a', { class: 'v-btn v-btn-ligne', href: lienWhatsapp('Bonjour ' + b.nom + ', '), target: '_blank', rel: 'noopener' }, 'Écrire à la boutique')),
        h('ul', { class: 'v-heros-points' },
          nbProduits ? h('li', null, nbProduits + (nbProduits > 1 ? ' produits' : ' produit')) : null,
          cats.length > 1 ? h('li', null, cats.length + ' catégories') : null,
          h('li', null, 'Commande par WhatsApp'))),
      collage(b)));

    const avertissement = !ouverte(b) ? h('div', { class: 'v-cadre' }, h('div', { class: 'message message-erreur', style: { 'margin-top': '16px' } },
      'Cette boutique ne prend pas de commandes en ce moment. Contactez-la directement sur WhatsApp.')) : null;

    const univers = cats.length > 1 ? h('section', { class: 'v-cadre v-section' },
      h('div', { class: 'v-titre' }, h('h2', null, 'Explorez nos univers'), h('p', null, 'Touchez une catégorie pour voir ses produits.')),
      h('div', { class: 'v-univers', id: 'univers' })) : null;

    const listeProduits = h('section', { class: 'v-cadre v-section', id: 'produits' },
      h('div', { class: 'v-titre v-titre-ligne' },
        h('div', null, h('h2', { id: 'titre-produits' }), h('p', { id: 'compte-produits' })),
        cats.length > 1 ? h('nav', { class: 'v-cats', 'aria-label': 'Catégories', id: 'cats' }) : null),
      h('div', { class: 'v-grille', id: 'grille' }));

    const avantages = h('section', { class: 'v-avantages' }, h('div', { class: 'v-cadre' },
      [['bulle', 'Commande sur WhatsApp', 'Votre panier arrive tout prêt chez la boutique.'],
        ['carte', 'Paiement direct', 'Mobile money ou espèces, à voir avec la boutique.'],
        ['main', 'Contact direct', 'Vous parlez au vendeur, sans intermédiaire.'],
        b.ville ? ['lieu', 'Basée à ' + b.ville, 'Demandez la livraison dans votre quartier.'] : ['coeur', 'Panier gardé', 'Votre sélection reste sur ce téléphone.'],
      ].map(([ico, titre, texte]) => h('div', { class: 'v-avantage' },
        h('span', { class: 'v-a-ico' }, icone(ico, 22)),
        h('div', null, h('strong', null, titre), h('span', null, texte))))));

    const contact = h('section', { class: 'v-cadre v-contact' }, h('div', { class: 'v-contact-boite' },
      h('div', null, h('h2', null, 'Une question avant de commander ?'),
        h('p', null, 'Écrivez à ' + b.nom + ' sur WhatsApp. On vous répond directement.')),
      h('a', { class: 'v-btn v-btn-plein', href: lienWhatsapp('Bonjour ' + b.nom + ', j\'ai une question : '), target: '_blank', rel: 'noopener' }, 'Poser ma question', icone('fleche', 18))));

    const pied = h('footer', { class: 'v-pied' }, h('div', { class: 'v-cadre' },
      h('div', { class: 'v-pied-haut' },
        h('div', { class: 'v-pied-marque' },
          h('div', { class: 'v-pied-nom' }, logoDe(b), h('span', null, b.nom)),
          b.description ? h('p', null, b.description) : null),
        h('div', { class: 'v-pied-col' }, h('h3', null, 'Contact'),
          h('a', { href: lienWhatsapp('Bonjour ' + b.nom + ', '), target: '_blank', rel: 'noopener' }, 'WhatsApp +' + chiffres(b.whatsapp)),
          b.ville ? h('p', null, b.ville) : null),
        h('div', { class: 'v-pied-col' }, h('h3', null, 'Comment commander'),
          h('p', null, '1. Ajoutez vos articles au panier'),
          h('p', null, '2. Donnez votre nom et votre adresse'),
          h('p', null, '3. Envoyez la commande sur WhatsApp'))),
      h('div', { class: 'v-pied-bas' },
        h('span', null, '© ' + new Date().getFullYear() + ' ' + b.nom),
        h('a', { href: '/' }, h('img', { src: '/assets/symbole.svg', alt: '' }), 'Propulsé par Yomi Store'))));

    const barre = h('div', { class: 'v-barre', id: 'barre', hidden: true },
      h('button', { type: 'button', onclick: ouvrirPanier },
        h('span', { class: 'v-barre-g' }, icone('panier', 20), h('span', { id: 'barre-n' })),
        h('span', { id: 'barre-total' })));

    vider(racine).append(...[entete, avertissement, heros, univers, listeProduits, avantages, contact, pied, barre].filter(Boolean));
    if (cats.length > 1) rendreCats(cats);
    rendreGrille(); rendreBarre();
  }

  function choisirCategorie(cat, defiler) {
    categorie = categorie === cat ? null : cat;
    rendreCats(categories());
    rendreGrille();
    if (defiler) $('#produits').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function rendreCats(cats) {
    const z = $('#cats');
    if (z) {
      vider(z);
      [[null, 'Tout'], ...cats.map((c) => [c.nom, c.nom])].forEach(([val, lib]) => {
        z.append(h('button', { type: 'button', 'aria-pressed': String(categorie === val), onclick: () => { categorie = val; rendreCats(cats); rendreGrille(); } }, lib));
      });
    }
    const u = $('#univers');
    if (u) {
      vider(u);
      for (const c of cats) {
        u.append(h('button', { type: 'button', class: 'v-carte-univers', 'aria-pressed': String(categorie === c.nom), onclick: () => choisirCategorie(c.nom, true) },
          h('span', { class: 'v-u-img' }, c.photo ? h('img', { src: c.photo, alt: '', loading: 'lazy' }) : c.nom.charAt(0).toUpperCase()),
          h('span', { class: 'v-u-nom' }, c.nom),
          h('span', { class: 'v-u-nb' }, c.nb + (c.nb > 1 ? ' articles' : ' article'))));
      }
    }
  }

  function rendreGrille() {
    const z = vider($('#grille'));
    const q = sansAccent(recherche.trim());
    let liste = categorie ? produits.filter((p) => p.categorie === categorie) : produits;
    if (q) liste = liste.filter((p) => sansAccent(p.nom + ' ' + (p.description || '') + ' ' + (p.categorie || '')).includes(q));

    const titre = $('#titre-produits');
    if (titre) titre.textContent = categorie || 'Tous nos produits';
    const compte = $('#compte-produits');
    if (compte) compte.textContent = liste.length + (liste.length > 1 ? ' articles' : ' article') + (q ? ' pour « ' + recherche.trim() + ' »' : '');

    if (!liste.length) {
      z.classList.add('vide');
      z.append(h('div', { class: 'v-vide' }, h('p', null, q ? 'Aucun produit ne correspond à votre recherche.' : 'Aucun produit pour le moment.')));
      return;
    }
    z.classList.remove('vide');
    const actif = ouverte(boutique);
    for (const p of liste) {
      const qte = panier.get(p.id) || 0;
      const photo = urlSure(p.photo_url)
        ? h('img', { class: 'v-photo', src: urlSure(p.photo_url), alt: p.nom, loading: 'lazy' })
        : h('div', { class: 'v-photo-vide', 'aria-hidden': 'true' }, p.nom.charAt(0).toUpperCase());
      let action = null;
      if (actif) {
        action = qte === 0
          ? h('button', { type: 'button', class: 'v-ajouter', onclick: () => changer(p.id, 1) },
            icone('panier', 18), h('span', null, 'Ajouter', h('span', { class: 'v-plus-long' }, ' au panier')))
          : h('div', { class: 'v-quantite' },
            h('button', { type: 'button', 'aria-label': 'Retirer un ' + p.nom, onclick: () => changer(p.id, -1) }, '−'),
            h('span', { 'aria-live': 'polite' }, String(qte)),
            h('button', { type: 'button', 'aria-label': 'Ajouter un ' + p.nom, onclick: () => changer(p.id, 1) }, '+'));
      }
      z.append(h('article', { class: 'v-produit' },
        h('div', { class: 'v-photo-cadre' }, photo, p.categorie && !categorie ? h('span', { class: 'v-etiquette' }, p.categorie) : null),
        h('div', { class: 'v-txt' },
          h('h3', null, p.nom),
          p.description ? h('p', { class: 'v-desc' }, p.description) : null,
          h('div', { class: 'v-prix' }, argent(p.prix, boutique.devise))),
        action));
    }
  }

  function rendreBarre() {
    const n = nbArticles();
    const barre = $('#barre');
    if (!barre) return;
    barre.hidden = n === 0;
    $('#barre-n').textContent = `Panier · ${n} article${n > 1 ? 's' : ''}`;
    $('#barre-total').textContent = argent(totalPanier(), boutique.devise);
    const pastille = $('#pastille');
    if (pastille) { pastille.hidden = n === 0; pastille.textContent = String(n); }
  }

  function rendreLignes() {
    const z = vider($('#lignes-panier'));
    panier.forEach((q, id) => {
      const p = produits.find((x) => x.id === id);
      if (!p) return;
      z.append(h('li', null,
        h('span', { class: 'v-l-nom' }, p.nom),
        h('span', { class: 'v-l-prix' }, argent(p.prix * q, boutique.devise)),
        h('div', { class: 'v-quantite' },
          h('button', { type: 'button', 'aria-label': 'Retirer un ' + p.nom, onclick: () => changer(id, -1) }, '−'),
          h('span', null, String(q)),
          h('button', { type: 'button', 'aria-label': 'Ajouter un ' + p.nom, onclick: () => changer(id, 1) }, '+')),
        h('span', { class: 'aide', style: { 'text-align': 'right', 'align-self': 'center' } }, argent(p.prix, boutique.devise) + ' l\'unité')));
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
    if (client.nom.length < 2) return erreur('Écrivez votre nom.');
    if (!/^\+?[0-9]{6,15}$/.test(client.tel.replace(/[^\d+]/g, ''))) return erreur('Écrivez un numéro de téléphone valable.');
    if (!panier.size) return erreur('Votre panier est vide.');
    try { localStorage.setItem(cleClient, JSON.stringify({ nom: client.nom, tel: client.tel, adresse: client.adresse })); } catch (er) { /* rien */ }

    const btn = $('#btn-commander');
    btn.disabled = true; btn.textContent = 'Envoi de la commande…';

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
        btn.disabled = false; btn.textContent = 'Commander sur WhatsApp';
        if (code === 'produit_indisponible') {
          const { data } = await sb.from('produits').select('id,nom,description,prix,photo_url,categorie,ordre').eq('boutique_id', boutique.id).eq('actif', true).order('ordre').order('created_at');
          if (data) { produits = data; lirePanier(); sauverPanier(); rendreGrille(); rendreBarre(); rendreLignes(); }
        }
        return erreur(ERREURS_CONNUES[code]);
      }
      // erreur inconnue (réseau…) : on envoie quand même sur WhatsApp
    } else if (!r.lent && r.data) {
      numero = r.data.numero;
      total = r.data.total;
      lignes = (r.data.articles || []).map((a) => ({ nom: a.nom, prix: a.prix, qte: a.qte }));
    }

    const texte = messageWhatsapp(numero, lignes, total, client);
    const url = `https://wa.me/${chiffres(boutique.whatsapp)}?text=${encodeURIComponent(texte)}`;

    panier.clear(); sauverPanier(); rendreGrille(); rendreBarre();
    fc.note.value = '';
    btn.disabled = false; btn.textContent = 'Commander sur WhatsApp';

    $('#corps-panier').hidden = true; $('#merci').hidden = false;
    $('#merci-numero').textContent = numero ? 'N° ' + numero : 'Commande prête';
    $('#merci-wa').href = url;
    location.href = url;
  });

  charger();
})();
