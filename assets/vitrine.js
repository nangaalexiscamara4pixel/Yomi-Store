// Yomin Store · vitrine publique (/b/nom-de-la-boutique)
// Tout texte venant du commerçant ou du client est affiché comme du texte (h() → nœuds texte).
(function () {
  const { sb, argent, h, vider, urlSure, chiffres, toast, delai } = window.Y;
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
  let panier = new Map(); // id -> quantité
  const clePanier = 'yomin:panier:' + slug;
  const cleClient = 'yomin:client';

  const racine = $('#vitrine');
  const dlg = $('#dialog-panier');
  const fc = $('#form-commande');

  function ouverte(b) {
    const fin = Math.max(new Date(b.essai_jusqu_au).getTime(), b.paye_jusqu_au ? new Date(b.paye_jusqu_au).getTime() : 0);
    return fin > Date.now();
  }

  function afficherMessage(titre, texte) {
    vider(racine).append(
      h('div', { class: 'v-message' }, h('h1', null, titre), h('p', { class: 'discret' }, texte)),
      piedDePage());
  }

  function piedDePage() {
    return h('footer', { class: 'v-pied' },
      h('a', { href: '/' }, h('img', { src: '/assets/symbole.svg', alt: '' }), 'Propulsé par Yomin Store'));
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
    racine.style.setProperty('--accent', /^#[0-9a-f]{6}$/i.test(boutique.theme_couleur) ? boutique.theme_couleur : '#0B6B4F');
    if (boutique.theme_mode === 'sombre') {
      racine.classList.add('sombre');
      dlg.classList.add('vitrine', 'sombre');
      document.body.style.background = '#14110F';
      document.querySelector('meta[name=theme-color]').setAttribute('content', '#14110F');
    } else {
      dlg.classList.add('vitrine');
    }
    dlg.style.setProperty('--accent', racine.style.getPropertyValue('--accent'));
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
  function rendre() {
    const b = boutique;
    const logo = urlSure(b.logo_url)
      ? h('img', { class: 'v-logo', src: urlSure(b.logo_url), alt: '' })
      : h('div', { class: 'v-logo-lettre', 'aria-hidden': 'true' }, (b.nom.charAt(0) || '?').toUpperCase());

    const cats = [...new Set(produits.map((p) => p.categorie).filter(Boolean))];
    vider(racine).append(...[
      h('header', { class: 'v-entete' }, h('div', { class: 'conteneur' },
        h('div', { class: 'v-identite' }, logo, h('div', null, h('h1', null, b.nom), b.ville ? h('p', null, b.ville) : null)),
        b.description ? h('p', { class: 'v-description' }, b.description) : null)),
      !ouverte(b) ? h('div', { class: 'conteneur' }, h('div', { class: 'message message-erreur', style: { 'margin-top': '16px' } },
        'Cette boutique ne prend pas de commandes en ce moment. Contactez-la directement sur WhatsApp.')) : null,
      cats.length > 1 ? h('nav', { class: 'v-cats', 'aria-label': 'Catégories', id: 'cats' }) : null,
      h('main', { class: 'v-grille', id: 'grille' }),
      piedDePage(),
      h('div', { class: 'v-barre', id: 'barre', hidden: true },
        h('button', { type: 'button', onclick: ouvrirPanier }, h('span', { id: 'barre-n' }), h('span', { id: 'barre-total' }))),
    ].filter(Boolean));
    if (cats.length > 1) rendreCats(cats);
    rendreGrille(); rendreBarre();
  }

  function rendreCats(cats) {
    const z = vider($('#cats'));
    [[null, 'Tout'], ...cats.map((c) => [c, c])].forEach(([val, lib]) => {
      z.append(h('button', { type: 'button', 'aria-pressed': String(categorie === val), onclick: () => { categorie = val; rendreCats(cats); rendreGrille(); } }, lib));
    });
  }

  function rendreGrille() {
    const z = vider($('#grille'));
    const liste = categorie ? produits.filter((p) => p.categorie === categorie) : produits;
    if (!liste.length) {
      z.style.display = 'block';
      z.append(h('div', { class: 'v-message', style: { margin: '30px auto' } }, h('p', { class: 'discret' }, 'Aucun produit pour le moment.')));
      return;
    }
    z.style.display = '';
    const actif = ouverte(boutique);
    for (const p of liste) {
      const q = panier.get(p.id) || 0;
      const photo = urlSure(p.photo_url)
        ? h('img', { class: 'v-photo', src: urlSure(p.photo_url), alt: p.nom, loading: 'lazy' })
        : h('div', { class: 'v-photo-vide', 'aria-hidden': 'true' }, p.nom.charAt(0).toUpperCase());
      let action = null;
      if (actif) {
        action = q === 0
          ? h('button', { type: 'button', class: 'v-ajouter', onclick: () => changer(p.id, 1) }, 'Ajouter')
          : h('div', { class: 'v-quantite' },
            h('button', { type: 'button', 'aria-label': 'Retirer un ' + p.nom, onclick: () => changer(p.id, -1) }, '−'),
            h('span', { 'aria-live': 'polite' }, String(q)),
            h('button', { type: 'button', 'aria-label': 'Ajouter un ' + p.nom, onclick: () => changer(p.id, 1) }, '+'));
      }
      z.append(h('article', { class: 'v-produit' }, photo,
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
    $('#barre-n').textContent = `Voir le panier · ${n} article${n > 1 ? 's' : ''}`;
    $('#barre-total').textContent = argent(totalPanier(), boutique.devise);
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
