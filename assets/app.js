// Yomi Store · tableau de bord du commerçant (app.html)
(function () {
  const { sb, cfg, DEVISES, COULEURS, symbole, argent, nombre, h, s, vider, urlSure, slugifier, normaliserWhatsapp, RE_WHATSAPP, chiffres, toast, supprimerBoutique, habiller, zonesParDefaut, dateCourte, dateLongue } = window.Y;
  const $ = (sel) => document.querySelector(sel);

  // « vitrine » (contenu personnalisé) arrive avec la migration 20261222_vitrine_personnalisee.sql.
  // Tant qu'elle n'est pas passée, le tableau de bord marche sans ces champs.
  let COLS_BOUTIQUE = 'vitrine,id,proprietaire,slug,nom,whatsapp,devise,description,ville,logo_url,theme_couleur,theme_mode,essai_jusqu_au,paye_jusqu_au,created_at';
  // Livraison, paiement et photos multiples : migration 20261222_livraison_paiement_photos.sql (voir etat.extension).
  const COLS_LIVRAISON = ',zone,quartier,repere,frais_livraison,paiement,paye';
  const COLS_COMMANDE = 'id,boutique_id,numero,client_nom,client_tel,adresse,note,articles,total,statut,created_at';
  const RE_SLUG = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;
  const STATUTS = { nouvelle: 'Nouvelle', en_preparation: 'En préparation', livree: 'Livrée', annulee: 'Annulée' };
  const VUES = ['apercu', 'commandes', 'produits', 'boutique', 'abonnement'];

  const etat = {
    user: null, boutique: null, produits: [], commandes: [],
    filtre: 'toutes', vue: 'apercu', canal: null, arrivees: new Set(), demarre: false, extension: false,
  };
  let recuperation = /type=recovery/.test(location.hash);

  // ------------------------------------------------------------ utilitaires
  function ecran(id) {
    for (const e of ['ecran-auth', 'ecran-assistant', 'ecran-tableau']) $('#' + e).hidden = e !== id;
  }
  function message(zone, texte, type = 'erreur') {
    vider(zone);
    if (texte) zone.append(h('div', { class: 'message message-' + type, role: type === 'erreur' ? 'alert' : 'status' }, texte));
  }
  async function occupe(btn, fn) {
    const texte = btn.textContent;
    btn.disabled = true; btn.textContent = 'Un instant…';
    try { return await fn(); } finally { btn.disabled = false; btn.textContent = texte; }
  }
  function lienVitrine(slug) { return location.origin + '/b/' + slug; }
  const perso = () => COLS_BOUTIQUE.startsWith('vitrine,');
  function devise() { return etat.boutique ? etat.boutique.devise : 'GNF'; }
  function majuscule(t) { return t.charAt(0).toUpperCase() + t.slice(1); }

  function traduireErreurAuth(e) {
    const m = ((e && e.message) || '').toLowerCase();
    if (m.includes('invalid login')) return 'E-mail ou mot de passe incorrect.';
    if (m.includes('email not confirmed')) return "Votre e-mail n'est pas encore confirmé. Ouvrez le lien que nous vous avons envoyé.";
    if (m.includes('already registered') || m.includes('already been registered')) return 'Cet e-mail a déjà un compte. Connectez-vous.';
    if (m.includes('rate limit') || m.includes('too many') || m.includes('security purposes')) return 'Trop d\'essais. Attendez quelques minutes, puis réessayez.';
    if (m.includes('password')) return 'Mot de passe trop faible : au moins 8 caractères.';
    if (m.includes('valid email') || m.includes('invalid email')) return 'Cet e-mail ne semble pas valide.';
    if (m.includes('fetch') || m.includes('network')) return 'Pas de connexion. Vérifiez Internet et réessayez.';
    return 'Une erreur est survenue. Réessayez.';
  }

  function vignette(url, nom) {
    const sur = urlSure(url);
    if (sur) return h('img', { class: 'vignette', src: sur, alt: '', loading: 'lazy' });
    return h('div', { class: 'vignette', 'aria-hidden': 'true' }, ((nom || '?').trim().charAt(0) || '?').toUpperCase());
  }

  async function reduireImage(fichier, max = 1200) {
    try {
      const bmp = await createImageBitmap(fichier);
      const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(bmp, 0, 0, c.width, c.height);
      return await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82));
    } catch (e) { return null; }
  }
  async function envoyerImage(fichier, max) {
    const blob = await reduireImage(fichier, max);
    if (!blob) return { erreur: 'Ce format de photo ne passe pas. Essayez une photo JPG ou PNG.' };
    const chemin = `${etat.user.id}/${crypto.randomUUID()}.jpg`;
    const { error } = await sb.storage.from('produits').upload(chemin, blob, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false });
    if (error) return { erreur: "La photo n'a pas pu être envoyée. Réessayez." };
    return { url: sb.storage.from('produits').getPublicUrl(chemin).data.publicUrl };
  }

  function sonner() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.18].forEach((t) => {
        const o = ctx.createOscillator(); const g = ctx.createGain();
        o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
        g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
        g.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.15);
        o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.16);
      });
    } catch (e) { /* pas de son, ce n'est pas grave */ }
  }

  // ------------------------------------------------------------ connexion
  function afficherAuth(mode) {
    ecran('ecran-auth');
    const formes = { connexion: '#form-connexion', inscription: '#form-inscription', oubli: '#form-oubli', nouveau: '#form-nouveau' };
    for (const [k, sel] of Object.entries(formes)) $(sel).hidden = k !== mode;
    $('#bloc-onglets').hidden = !(mode === 'connexion' || mode === 'inscription');
    $('#onglet-connexion').setAttribute('aria-selected', String(mode === 'connexion'));
    $('#onglet-inscription').setAttribute('aria-selected', String(mode === 'inscription'));
    message($('#auth-message'), '');
  }

  $('#onglet-connexion').addEventListener('click', () => afficherAuth('connexion'));
  $('#onglet-inscription').addEventListener('click', () => afficherAuth('inscription'));
  $('#lien-oubli').addEventListener('click', () => afficherAuth('oubli'));
  $('#retour-connexion').addEventListener('click', () => afficherAuth('connexion'));

  $('#form-connexion').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target; const email = f.email.value.trim(); const mdp = f.mdp.value;
    if (!email || !mdp) return message($('#auth-message'), 'Entrez votre e-mail et votre mot de passe.');
    await occupe(f.querySelector('[type=submit]'), async () => {
      const { data, error } = await sb.auth.signInWithPassword({ email, password: mdp });
      if (error) return message($('#auth-message'), traduireErreurAuth(error));
      await demarrer(data.user);
    });
  });

  $('#form-inscription').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target; const email = f.email.value.trim(); const mdp = f.mdp.value;
    if (!email) return message($('#auth-message'), 'Entrez votre e-mail.');
    if (mdp.length < 8) return message($('#auth-message'), 'Le mot de passe doit avoir au moins 8 caractères.');
    await occupe(f.querySelector('[type=submit]'), async () => {
      const { data, error } = await sb.auth.signUp({ email, password: mdp, options: { emailRedirectTo: location.origin + '/app.html' } });
      if (error) return message($('#auth-message'), traduireErreurAuth(error));
      if (data.session) return demarrer(data.user);
      afficherAuth('connexion');
      message($('#auth-message'), "Compte créé. Ouvrez l'e-mail que nous venons de vous envoyer et cliquez sur le lien pour l'activer.", 'ok');
    });
  });

  $('#form-oubli').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target; const email = f.email.value.trim();
    if (!email) return message($('#auth-message'), 'Entrez votre e-mail.');
    await occupe(f.querySelector('[type=submit]'), async () => {
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/app.html' });
      if (error) return message($('#auth-message'), traduireErreurAuth(error));
      message($('#auth-message'), "Si un compte existe pour cet e-mail, le lien vient de partir. Regardez aussi dans les courriers indésirables.", 'ok');
    });
  });

  $('#form-nouveau').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target; const mdp = f.mdp.value;
    if (mdp.length < 8) return message($('#auth-message'), 'Le mot de passe doit avoir au moins 8 caractères.');
    await occupe(f.querySelector('[type=submit]'), async () => {
      const { data, error } = await sb.auth.updateUser({ password: mdp });
      if (error) return message($('#auth-message'), traduireErreurAuth(error));
      recuperation = false;
      history.replaceState(null, '', location.pathname);
      toast('Mot de passe changé.');
      await demarrer(data.user);
    });
  });

  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-deconnexion]');
    if (!b) return;
    await sb.auth.signOut();
    arreter();
    afficherAuth('connexion');
  });

  function arreter() {
    if (etat.canal) sb.removeChannel(etat.canal);
    Object.assign(etat, { user: null, boutique: null, produits: [], commandes: [], canal: null, demarre: false });
    etat.arrivees.clear();
  }

  async function demarrer(user) {
    if (etat.demarre && etat.user && etat.user.id === user.id) return;
    etat.user = user; etat.demarre = true;
    if (/access_token|type=/.test(location.hash)) history.replaceState(null, '', location.pathname);
    const lire = () => sb.from('boutiques').select(COLS_BOUTIQUE).eq('proprietaire', user.id).maybeSingle();
    let { data, error } = await lire();
    if (error && error.code === '42703') {
      COLS_BOUTIQUE = COLS_BOUTIQUE.replace('vitrine,', '');
      ({ data, error } = await lire());
    }
    if (error) {
      etat.demarre = false;
      afficherAuth('connexion');
      return message($('#auth-message'), 'Impossible de charger votre boutique. Vérifiez la connexion et réessayez.');
    }
    if (!data) return afficherAssistant();
    etat.boutique = data;
    await ouvrirTableau();
  }

  // ------------------------------------------------------------ assistant
  let slugManuel = false;
  // Une ancienne monnaie, absente de la liste, reste proposée à la boutique qui l'utilise.
  function remplirDevises(sel, choix) {
    vider(sel);
    for (const [code, d] of Object.entries(DEVISES)) sel.append(h('option', { value: code }, `${d.sym} · ${d.nom}`));
    if (!DEVISES[choix]) sel.append(h('option', { value: choix }, choix));
    sel.value = choix;
  }
  function afficherAssistant() {
    ecran('ecran-assistant');
    remplirDevises($('#choix-devise'), 'GNF');
    $('#domaine-lien').textContent = location.host + '/b/';
    message($('#assistant-message'), '');
  }
  const fa = $('#form-assistant');
  fa.nom.addEventListener('input', () => { if (!slugManuel) fa.slug.value = slugifier(fa.nom.value); });
  fa.slug.addEventListener('input', () => {
    slugManuel = true;
    fa.slug.value = fa.slug.value.toLowerCase().replace(/[^a-z0-9-]/g, '');
  });
  fa.addEventListener('submit', async (e) => {
    e.preventDefault();
    const zone = $('#assistant-message');
    const nom = fa.nom.value.trim();
    const whatsapp = normaliserWhatsapp(fa.whatsapp.value);
    const slug = fa.slug.value.trim().replace(/^-+|-+$/g, '');
    if (nom.length < 2) return message(zone, 'Donnez un nom à votre boutique.');
    if (!RE_WHATSAPP.test(whatsapp)) return message(zone, 'Le numéro WhatsApp doit commencer par l\'indicatif, par exemple +224 620 00 00 00.');
    if (slug === 'demo') return message(zone, 'Ce lien est réservé. Choisissez-en un autre.');
    if (!RE_SLUG.test(slug)) return message(zone, 'Le lien doit avoir de 3 à 30 caractères : lettres minuscules, chiffres et tirets.');
    await occupe(fa.querySelector('[type=submit]'), async () => {
      const { data, error } = await sb.from('boutiques')
        .insert({ nom, whatsapp, devise: fa.devise.value, slug })
        .select(COLS_BOUTIQUE).single();
      if (error) {
        if (error.code === '23505' && /slug/.test(error.message)) return message(zone, 'Ce lien est déjà pris. Changez-le un peu, par exemple en ajoutant votre ville.');
        if (error.code === '23505') { etat.demarre = false; return demarrer(etat.user); }
        if (error.code === '23514') return message(zone, 'Vérifiez le numéro WhatsApp et le lien.');
        return message(zone, 'La boutique n\'a pas pu être créée. Réessayez.');
      }
      etat.boutique = data;
      toast('Votre boutique est prête.');
      await ouvrirTableau();
      afficherVue('produits');
    });
  });

  // ------------------------------------------------------------ tableau de bord
  async function ouvrirTableau() {
    ecran('ecran-tableau');
    $('#perso').hidden = $('#produit-perso').hidden = !perso();
    $('#bas-menu').hidden = false;
    $('#entete-boutique').textContent = etat.boutique.nom;
    const voir = $('#voir-boutique');
    voir.href = lienVitrine(etat.boutique.slug); voir.hidden = false;
    etat.extension = !(await sb.from('commandes').select('paiement').limit(1)).error;
    await Promise.all([chargerProduits(), chargerCommandes()]);
    ecouterCommandes();
    remplirFormBoutique();
    const demande = location.hash.replace('#', '');
    // Lien « Ajouter un produit » que le commerçant voit sur sa propre boutique.
    if (demande === 'ajouter-produit') { afficherVue('boutique'); return ouvrirProduit(null); }
    afficherVue(VUES.includes(demande) ? demande : 'apercu');
  }

  async function chargerProduits() {
    const { data, error } = await sb.from('produits').select('*')
      .eq('boutique_id', etat.boutique.id).order('ordre').order('created_at');
    if (error) toast('Impossible de charger les produits.', 'erreur');
    etat.produits = data || [];
  }
  async function chargerCommandes() {
    const { data, error } = await sb.from('commandes').select(COLS_COMMANDE + (etat.extension ? COLS_LIVRAISON : ''))
      .eq('boutique_id', etat.boutique.id).order('created_at', { ascending: false }).limit(500);
    if (error) toast('Impossible de charger les commandes.', 'erreur');
    etat.commandes = data || [];
  }

  function ecouterCommandes() {
    if (etat.canal) sb.removeChannel(etat.canal);
    const filtre = 'boutique_id=eq.' + etat.boutique.id;
    etat.canal = sb.channel('commandes-' + etat.boutique.id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'commandes', filter: filtre }, (p) => {
        const c = p.new;
        if (!c || etat.commandes.some((x) => x.id === c.id)) return;
        etat.commandes.unshift(c);
        etat.arrivees.add(c.id);
        sonner();
        toast(`Nouvelle commande ${c.numero} · ${argent(c.total, devise())}`);
        rendreTout();
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'commandes', filter: filtre }, (p) => {
        const i = etat.commandes.findIndex((x) => x.id === p.new.id);
        if (i >= 0) { etat.commandes[i] = Object.assign({}, etat.commandes[i], p.new); rendreTout(); }
      })
      .subscribe();
  }

  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'visible' && etat.boutique) {
      await chargerCommandes();
      rendreTout();
    }
  });

  function afficherVue(v) {
    etat.vue = v;
    for (const x of VUES) $('#vue-' + x).hidden = x !== v;
    document.querySelectorAll('.menu button').forEach((b) => {
      if (b.dataset.vue === v) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    history.replaceState(null, '', '#' + v);
    rendreTout();
    window.scrollTo(0, 0);
  }
  document.querySelectorAll('.menu button').forEach((b) => b.addEventListener('click', () => afficherVue(b.dataset.vue)));
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-aller]');
    if (b) afficherVue(b.dataset.aller);
  });

  function rendreTout() {
    if (!etat.boutique) return;
    const nouvelles = etat.commandes.filter((c) => c.statut === 'nouvelle').length;
    const p = $('#pastille-nouvelles');
    p.hidden = nouvelles === 0; p.textContent = nombre(nouvelles);
    rendreBandeau();
    if (etat.vue === 'apercu') rendreApercu();
    if (etat.vue === 'commandes') rendreCommandes();
    if (etat.vue === 'produits') rendreProduits();
    if (etat.vue === 'boutique') { rendreBande(); rendreApercuVitrine(); rendrePartage(); }
    if (etat.vue === 'abonnement') rendreAbonnement();
  }

  // ------------------------------------------------------------ vue d'ensemble
  function debutJour(d) { const x = new Date(d || Date.now()); x.setHours(0, 0, 0, 0); return x; }
  function somme(liste) { return liste.reduce((t, c) => t + Number(c.total || 0), 0); }
  function compact(n) {
    if (n >= 1e6) return (Math.round(n / 1e5) / 10).toString().replace('.', ',') + ' M';
    if (n >= 1e4) return Math.round(n / 1e3) + ' k';
    return nombre(n);
  }

  function rendreApercu() {
    const dev = devise();
    const valides = etat.commandes.filter((c) => c.statut !== 'annulee');
    const auj = debutJour();
    const debut7 = new Date(auj); debut7.setDate(debut7.getDate() - 6);
    const jour = valides.filter((c) => new Date(c.created_at) >= auj);
    const sept = valides.filter((c) => new Date(c.created_at) >= debut7);
    const total7 = somme(sept);
    $('#k-commandes-jour').textContent = nombre(jour.length);
    $('#k-ventes-jour').textContent = argent(somme(jour), dev);
    $('#k-ventes-7').textContent = argent(total7, dev);
    $('#k-panier').textContent = sept.length ? argent(Math.round(total7 / sept.length), dev) : '—';
    $('#apercu-date').textContent = majuscule(new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date()));

    const jours = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(debut7); d.setDate(d.getDate() + i);
      const f = new Date(d); f.setDate(f.getDate() + 1);
      const total = somme(valides.filter((c) => { const t = new Date(c.created_at); return t >= d && t < f; }));
      jours.push({ label: new Intl.DateTimeFormat('fr-FR', { weekday: 'short' }).format(d).replace('.', ''), total, date: d });
    }
    rendreGraphique($('#graphique-7'), jours, dev);

    const zone = vider($('#dernieres'));
    if (!etat.commandes.length) {
      zone.append(h('div', { class: 'vide' },
        h('strong', null, 'Pas encore de commande'),
        'Partagez votre lien pour recevoir les premières.',
        h('div', { style: { 'margin-top': '14px' } }, h('button', { type: 'button', class: 'btn btn-primaire btn-petit', 'data-aller': 'boutique' }, 'Voir mon lien'))));
      return;
    }
    for (const c of etat.commandes.slice(0, 5)) {
      zone.append(h('div', { class: 'commande-ligne' },
        h('div', null,
          h('span', { class: 'mono' }, c.numero), ' ',
          h('span', null, c.client_nom),
          h('div', { class: 'petit discret' }, dateCourte.format(new Date(c.created_at)))),
        h('div', { style: { 'text-align': 'right' } },
          h('div', { class: 'montant', style: { 'font-weight': '700' } }, argent(c.total, dev)),
          badge(c.statut))));
    }
  }

  function rendreGraphique(zone, jours, dev) {
    vider(zone);
    const W = 340, H = 176, bas = 146, haut = 26, n = jours.length, gap = 10;
    const lb = (W - gap * (n + 1)) / n;
    const max = Math.max(1, ...jours.map((j) => j.total));
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Ventes des 7 derniers jours' });
    svg.append(s('line', { x1: 0, x2: W, y1: bas + 0.5, y2: bas + 0.5, stroke: '#E7E3DB' }));
    jours.forEach((j, i) => {
      const x = gap + i * (lb + gap);
      const hh = j.total ? Math.max(3, ((bas - haut) * j.total) / max) : 0;
      const aujourdhui = i === n - 1;
      if (hh) svg.append(s('rect', { x, y: bas - hh, width: lb, height: hh, rx: 4, fill: aujourdhui ? '#4A2C1E' : '#E4CFBD' },
        s('title', null, `${j.label} : ${argent(j.total, dev)}`)));
      if (j.total) svg.append(s('text', { x: x + lb / 2, y: bas - hh - 7, 'text-anchor': 'middle', class: 'valeur' }, compact(j.total)));
      svg.append(s('text', { x: x + lb / 2, y: bas + 20, 'text-anchor': 'middle' }, aujourdhui ? "auj." : j.label));
    });
    zone.append(svg);
  }

  function badge(statut) {
    return h('span', { class: 'statut statut-' + statut }, STATUTS[statut] || statut);
  }

  // ------------------------------------------------------------ commandes
  const FILTRES = [['toutes', 'Toutes'], ['nouvelle', 'Nouvelles'], ['en_preparation', 'En préparation'], ['livree', 'Livrées'], ['annulee', 'Annulées']];

  function rendreCommandes() {
    const zf = vider($('#filtres-statut'));
    for (const [cle, lib] of FILTRES) {
      const n = cle === 'toutes' ? etat.commandes.length : etat.commandes.filter((c) => c.statut === cle).length;
      zf.append(h('button', {
        type: 'button', 'aria-pressed': String(etat.filtre === cle),
        onclick: () => { etat.filtre = cle; rendreCommandes(); },
      }, `${lib} · ${nombre(n)}`));
    }
    const liste = etat.filtre === 'toutes' ? etat.commandes : etat.commandes.filter((c) => c.statut === etat.filtre);
    const zone = vider($('#liste-commandes'));
    if (!liste.length) {
      zone.append(h('div', { class: 'vide' }, h('strong', null, 'Aucune commande ici'),
        etat.filtre === 'toutes' ? 'Dès qu\'un client commande, la commande apparaît ici et sur votre WhatsApp.' : 'Changez de filtre pour voir les autres commandes.'));
      return;
    }
    for (const c of liste) zone.append(carteCommande(c));
  }

  function carteCommande(c) {
    const dev = devise();
    const tel = String(c.client_tel || '');
    const waClient = tel.startsWith('+') ? 'https://wa.me/' + chiffres(tel) : null;
    const articles = Array.isArray(c.articles) ? c.articles : [];
    return h('article', { class: 'commande' + (etat.arrivees.has(c.id) ? ' nouvelle-arrivee' : '') },
      h('div', { class: 'haut' },
        h('div', null, h('span', { class: 'numero' }, c.numero), h('div', { class: 'quand' }, dateCourte.format(new Date(c.created_at)))),
        badge(c.statut)),
      h('p', { class: 'client' }, c.client_nom),
      h('p', { class: 'coord' },
        h('a', { href: 'tel:' + tel.replace(/[^\d+]/g, '') }, tel),
        waClient ? [' · ', h('a', { href: waClient, target: '_blank', rel: 'noopener' }, 'Écrire sur WhatsApp')] : null),
      c.zone ? h('p', { class: 'coord' }, h('strong', null, c.quartier + ', ' + c.zone), c.repere ? h('br') : null, c.repere ? 'Repère : ' + c.repere : null)
        : c.adresse ? h('p', { class: 'coord' }, c.adresse) : null,
      h('ul', null, articles.map((a) => h('li', null,
        h('span', null, `${a.qte} × ${a.nom}`),
        h('span', null, argent(a.sous_total != null ? a.sous_total : a.prix * a.qte, dev))))),
      c.zone ? h('div', { class: 'frais' }, h('span', null, 'Livraison'), h('span', null, c.frais_livraison == null ? 'À confirmer' : c.frais_livraison ? argent(c.frais_livraison, dev) : 'Offerte')) : null,
      h('div', { class: 'total' }, h('span', null, 'Total'), h('span', null, argent(Number(c.total) + Number(c.frais_livraison || 0), dev))),
      c.paiement ? h('div', { class: 'reglement' }, h('span', null, c.paiement === 'orange_money' ? 'Orange Money' : 'Paiement à la livraison', c.paye ? ' · Payé' : ' · Pas encore payé'),
        h('button', { type: 'button', class: 'btn btn-ligne btn-petit', 'aria-pressed': String(!!c.paye), onclick: () => marquerPaye(c) }, c.paye ? 'Annuler' : 'Argent reçu')) : null,
      c.note ? h('p', { class: 'note' }, c.note) : null,
      h('div', { class: 'actions' }, [['en_preparation', 'En préparation'], ['livree', 'Livrée'], ['annulee', 'Annulée']].map(([st, lib]) =>
        h('button', { type: 'button', class: 'btn btn-ligne btn-petit', 'aria-pressed': String(c.statut === st), onclick: () => changerStatut(c, st) }, lib))));
  }

  async function marquerPaye(c) {
    c.paye = !c.paye; rendreTout();
    const { error } = await sb.from('commandes').update({ paye: c.paye }).eq('id', c.id);
    if (error) { c.paye = !c.paye; rendreTout(); toast("Le changement n'a pas été enregistré. Réessayez.", 'erreur'); }
  }

  async function changerStatut(c, st) {
    if (c.statut === st) return;
    if (st === 'annulee' && !confirm(`Annuler la commande ${c.numero} ?`)) return;
    const avant = c.statut;
    c.statut = st; etat.arrivees.delete(c.id); rendreTout();
    const { error } = await sb.from('commandes').update({ statut: st }).eq('id', c.id);
    if (error) { c.statut = avant; rendreTout(); toast("Le changement n'a pas été enregistré. Réessayez.", 'erreur'); }
  }

  // ------------------------------------------------------------ produits
  function rendreProduits() {
    const visibles = etat.produits.filter((p) => p.actif).length;
    $('#produits-compte').textContent = etat.produits.length
      ? `${nombre(etat.produits.length)} produit${etat.produits.length > 1 ? 's' : ''}, dont ${nombre(visibles)} visible${visibles > 1 ? 's' : ''} dans la boutique.`
      : 'Ajoutez vos premiers produits.';
    const zone = vider($('#liste-produits'));
    if (!etat.produits.length) {
      zone.append(h('div', { class: 'vide' }, h('strong', null, 'Aucun produit pour le moment'),
        'Une photo, un nom, un prix : vos clients pourront commander tout de suite.',
        h('div', { style: { 'margin-top': '14px' } }, h('button', { type: 'button', class: 'btn btn-primaire btn-petit', onclick: () => ouvrirProduit(null) }, 'Ajouter un produit'))));
      return;
    }
    const dev = devise();
    for (const p of etat.produits) {
      zone.append(h('div', { class: 'produit-ligne' + (p.actif ? '' : ' masque') },
        vignette(p.photo_url, p.nom),
        h('div', null,
          h('div', { class: 'nom' }, p.nom),
          h('div', { class: 'meta' }, argent(p.prix, dev), p.categorie ? ' · ' + p.categorie : '', p.actif ? '' : ' · Masqué')),
        h('div', { style: { display: 'grid', gap: '4px', 'justify-items': 'end' } },
          h('button', { type: 'button', class: 'btn btn-ligne btn-petit', onclick: () => ouvrirProduit(p) }, 'Modifier'),
          h('button', { type: 'button', class: 'btn btn-texte btn-petit', onclick: () => basculerProduit(p) }, p.actif ? 'Masquer' : 'Afficher'),
          h('button', { type: 'button', class: 'btn btn-texte btn-petit texte-danger', 'aria-label': 'Supprimer ' + p.nom, onclick: () => supprimerProduit(p) }, 'Supprimer'))));
    }
  }

  // Produits dans « Ma boutique », le plus récent d'abord ; toucher un produit ouvre sa fiche.
  function rendreBande() {
    const zone = vider($('#bande-produits'));
    if (!etat.produits.length) return zone.append(h('p', { class: 'aide' }, 'Aucun produit pour le moment. Ajoutez le premier : une photo, un nom, un prix.'));
    zone.append(...etat.produits.slice().reverse().map((p) => h('button', { type: 'button', class: p.actif ? '' : 'masque', 'aria-label': 'Modifier ' + p.nom, onclick: () => ouvrirProduit(p) },
      vignette(p.photo_url, p.nom), h('strong', null, p.nom), h('span', null, p.actif ? argent(p.prix, devise()) : 'Masqué'))));
  }

  async function basculerProduit(p) {
    const { error } = await sb.from('produits').update({ actif: !p.actif }).eq('id', p.id);
    if (error) return toast("Le changement n'a pas été enregistré.", 'erreur');
    p.actif = !p.actif;
    toast(p.actif ? 'Produit visible dans la boutique.' : 'Produit masqué.');
    rendreProduits();
  }

  let produitEdite = null;
  let photosProduit = [];
  const fp = $('#form-produit');
  const dlg = $('#dialog-produit');

  function ouvrirProduit(p) {
    produitEdite = p || null;
    const connues = p && Array.isArray(p.photos) ? p.photos.filter((x) => x && urlSure(x.url)) : [];
    photosProduit = connues.length ? connues.map((x) => ({ url: x.url, nom: x.nom || '' })) : p && urlSure(p.photo_url) ? [{ url: p.photo_url, nom: '' }] : [];
    fp.reset();
    $('#titre-produit').textContent = p ? 'Modifier le produit' : 'Nouveau produit';
    remplirDevises(fp.devise, devise());
    if (p) {
      fp.nom.value = p.nom; fp.prix.value = String(p.prix);
      fp.categorie.value = p.categorie || ''; fp.description.value = p.description || '';
      fp.actif.checked = p.actif; fp.vedette.checked = !!p.vedette; fp.stock.value = p.stock || '';
    } else fp.actif.checked = true;
    rendrePhotosProduit();
    $('#btn-supprimer-produit').hidden = !p;
    const dl = vider($('#liste-categories'));
    [...new Set(etat.produits.map((x) => x.categorie).filter(Boolean))].forEach((c) => dl.append(h('option', { value: c })));
    message($('#produit-message'), '');
    dlg.showModal();
  }
  $('#btn-ajouter-produit').addEventListener('click', () => ouvrirProduit(null));
  $('#btn-ajouter-produit-boutique').addEventListener('click', () => ouvrirProduit(null));
  dlg.querySelector('[data-fermer]').addEventListener('click', () => dlg.close());

  // La première photo est celle des listes. Sans la migration des photos, une seule est possible.
  function rendrePhotosProduit() {
    const max = etat.extension ? 6 : 1;
    const l = photosProduit;
    vider($('#photos-produit')).append(
      h('div', { class: 'photos-liste' }, l.map((ph, i) => h('div', null,
        h('img', { class: 'vignette', src: ph.url, alt: '' }),
        h('div', null,
          max > 1 ? h('input', { type: 'text', maxlength: 40, value: ph.nom || '', placeholder: 'Couleur ou modèle (facultatif)', 'aria-label': 'Couleur ou modèle de la photo ' + (i + 1), oninput: (e) => { ph.nom = e.target.value; } }) : null,
          h('div', null,
            i > 0 ? h('button', { type: 'button', class: 'btn btn-texte btn-petit', onclick: () => { l.unshift(l.splice(i, 1)[0]); rendrePhotosProduit(); } }, 'Mettre en premier') : null,
            h('button', { type: 'button', class: 'btn btn-texte btn-petit', onclick: () => { l.splice(i, 1); rendrePhotosProduit(); } }, 'Retirer')))))),
      l.length < max ? h('label', { class: 'btn btn-ligne btn-petit' }, max > 1 ? 'Ajouter des photos' : 'Choisir une photo',
        h('input', { type: 'file', accept: 'image/*', class: 'sr', multiple: max > 1, onchange: (e) => {
          for (const f of [...e.target.files].slice(0, max - l.length)) l.push({ fichier: f, url: URL.createObjectURL(f), nom: '' });
          rendrePhotosProduit();
        } })) : '');
    $('#aide-photos').textContent = max > 1
      ? 'Mettez au moins 3 photos, 6 au maximum. Si le produit existe en plusieurs couleurs ou modèles, écrivez le nom sous chaque photo : le client pourra choisir.'
      : 'Prise avec le téléphone, c\'est très bien.';
  }

  fp.addEventListener('submit', async (e) => {
    e.preventDefault();
    const zone = $('#produit-message');
    const nom = fp.nom.value.trim();
    const prixTxt = fp.prix.value.replace(/[\s  .]/g, '');
    if (!nom) return message(zone, 'Donnez un nom au produit.');
    if (!/^\d+$/.test(prixTxt)) return message(zone, 'Le prix doit être un nombre entier, sans virgule. Exemple : 12000');
    const prix = Number(prixTxt);
    if (prix > 1e11) return message(zone, 'Ce prix est trop grand.');
    const autres = etat.produits.filter((x) => x !== produitEdite).length;
    if (fp.devise.value !== devise() && autres && !confirm(`Passer toute la boutique en ${symbole(fp.devise.value)} ? Vos autres produits gardent le même nombre, dans la nouvelle monnaie.`)) return;
    await occupe(fp.querySelector('[type=submit]'), async () => {
      if (!await changerMonnaie(fp.devise.value)) return message(zone, "La monnaie n'a pas été enregistrée. Réessayez.");
      for (const ph of photosProduit) {
        if (!ph.fichier) continue;
        const r = await envoyerImage(ph.fichier);
        if (r.erreur) return message(zone, r.erreur);
        ph.url = r.url; delete ph.fichier;
      }
      const photo_url = photosProduit.length ? photosProduit[0].url : null;
      const champs = {
        nom, prix, photo_url,
        categorie: fp.categorie.value.trim() || null,
        description: fp.description.value.trim() || null,
        actif: fp.actif.checked,
      };
      if (perso()) Object.assign(champs, { vedette: fp.vedette.checked, stock: fp.stock.value || null });
      if (etat.extension) champs.photos = photosProduit.map((x) => { const nom = (x.nom || '').trim(); return nom ? { url: x.url, nom } : { url: x.url }; });
      const req = produitEdite
        ? sb.from('produits').update(champs).eq('id', produitEdite.id).select().single()
        : sb.from('produits').insert(Object.assign({ boutique_id: etat.boutique.id, ordre: etat.produits.length }, champs)).select().single();
      const { data, error } = await req;
      if (error) return message(zone, "Le produit n'a pas été enregistré. Réessayez.");
      if (produitEdite) Object.assign(produitEdite, data); else etat.produits.push(data);
      dlg.close();
      toast(data.actif ? 'Produit enregistré. Vos clients le voient dans la boutique.' : 'Produit enregistré, mais masqué dans la boutique.');
      rendreTout();
    });
  });

  async function supprimerProduit(p) {
    if (!p || !confirm(`Supprimer « ${p.nom} » ? Les anciennes commandes restent gardées.`)) return;
    const { error } = await sb.from('produits').delete().eq('id', p.id);
    if (error) return toast("Le produit n'a pas été supprimé. Réessayez.", 'erreur');
    etat.produits = etat.produits.filter((x) => x.id !== p.id);
    if (dlg.open) dlg.close();
    toast('Produit supprimé.'); rendreTout();
  }
  $('#btn-supprimer-produit').addEventListener('click', () => supprimerProduit(produitEdite));

  // ------------------------------------------------------------ ma boutique
  const fb = $('#form-boutique');

  // Une seule monnaie par boutique : le panier et les commandes additionnent les prix.
  async function changerMonnaie(code) {
    if (code === devise()) return true;
    const { data, error } = await sb.from('boutiques').update({ devise: code }).eq('id', etat.boutique.id).select('devise').single();
    if (error || !data || data.devise !== code) return false;
    etat.boutique.devise = code;
    remplirDevises(fb.devise, code);
    if (listes.zones && !listes.zones.length) { listes.zones = zonesParDefaut(code); rendreListe('zones'); }
    rendreTout();
    return true;
  }
  fb.devise.addEventListener('change', async () => {
    const code = fb.devise.value;
    fb.devise.disabled = true;
    const ok = await changerMonnaie(code).catch(() => false);
    fb.devise.disabled = false;
    if (!ok) { fb.devise.value = devise(); return toast("La monnaie n'a pas été enregistrée. Réessayez.", 'erreur'); }
    toast('Monnaie enregistrée : ' + symbole(code) + '.');
  });

  // Contenu personnalisé. Les photos gardent leur fichier jusqu'à l'enregistrement : { url } ou { fichier, url: blob }.
  const TEXTES = ['slogan', 'depuis', 'livraison', 'histoire', 'citation', 'signature', 'role', 'horaires', 'email', 'instagram', 'facebook', 'tiktok', 'om_numero', 'om_nom'];
  const PHOTOS = ['couverture', 'histoire_photo', 'galerie'];
  const LISTES = {
    zones: [['nom', 'Zone ou commune', 80], ['prix', 'Prix de la livraison', 11]],
    lieux: [['nom', 'Nom', 80], ['adresse', 'Adresse', 200], ['tel', 'Téléphone', 30], ['horaires', 'Horaires', 120]],
    avis: [['texte', 'Avis', 400], ['nom', 'Nom du client', 80], ['ville', 'Ville', 80]],
  };
  let photos = {}; let listes = {};

  function remplirPerso() {
    const v = etat.boutique.vitrine || {};
    TEXTES.forEach((c) => { fb['v_' + c].value = v[c] || ''; });
    PHOTOS.forEach((c) => { photos[c] = [].concat(v[c] || []).filter(urlSure).map((url) => ({ url })); rendrePhotos(c); });
    fb.cod.checked = !v.sans_livraison;
    Object.keys(LISTES).forEach((c) => { listes[c] = (Array.isArray(v[c]) && v[c].length ? v[c] : c === 'zones' ? zonesParDefaut(etat.boutique.devise) : []).map((x) => Object.assign({}, x)); rendreListe(c); });
  }

  function rendrePhotos(cle) {
    const zone = vider(fb.querySelector('[data-photos=' + cle + ']'));
    const max = Number(zone.dataset.max || 1);
    const maj = () => { rendrePhotos(cle); rendreApercuVitrine(); };
    zone.append(h('div', { class: 'photos-perso' }, photos[cle].map((p, i) => h('div', null,
      h('img', { class: 'vignette', src: p.url, alt: '' }),
      h('button', { type: 'button', class: 'btn btn-texte btn-petit', onclick: () => { photos[cle].splice(i, 1); maj(); } }, 'Retirer')))));
    if (photos[cle].length >= max) return;
    zone.append(h('label', { class: 'btn btn-ligne btn-petit' }, max > 1 ? 'Ajouter des photos' : 'Choisir une photo',
      h('input', { type: 'file', accept: 'image/*', class: 'sr', multiple: max > 1, onchange: (e) => {
        e.stopPropagation();
        for (const f of [...e.target.files].slice(0, max - photos[cle].length)) photos[cle].push({ fichier: f, url: URL.createObjectURL(f) });
        maj();
      } })));
  }

  function rendreListe(cle) {
    const zone = vider(fb.querySelector('[data-liste=' + cle + ']'));
    if (zone.dataset.aide) zone.append(h('p', { class: 'aide', style: { margin: '0 0 12px' } }, zone.dataset.aide));
    listes[cle].forEach((x, i) => zone.append(h('div', { class: 'element-liste' },
      LISTES[cle].map(([c, nom, max]) => h('label', { class: 'champ' }, h('span', null, nom),
        h(c === 'texte' ? 'textarea' : 'input', { type: c === 'texte' ? null : 'text', maxlength: max, value: x[c] == null ? '' : String(x[c]), inputmode: c === 'prix' ? 'numeric' : null, oninput: (e) => { x[c] = e.target.value; } }))),
      h('button', { type: 'button', class: 'btn btn-texte btn-petit', onclick: () => { listes[cle].splice(i, 1); rendreListe(cle); } }, 'Retirer'))));
    if (listes[cle].length < Number(zone.dataset.max)) {
      zone.append(h('button', { type: 'button', class: 'btn btn-ligne btn-petit', onclick: () => { listes[cle].push({}); rendreListe(cle); } }, zone.dataset.ajouter));
    }
  }

  function lireTextesPerso() {
    const v = {};
    TEXTES.forEach((c) => { const t = fb['v_' + c].value.trim(); if (t) v[c] = t; });
    return v;
  }

  // Envoie les nouvelles photos puis rend le contenu complet à enregistrer.
  async function preparerPerso() {
    const v = lireTextesPerso();
    if (v.depuis && !/^(19|20)\d\d$/.test(v.depuis)) return { erreur: "L'année d'ouverture doit avoir 4 chiffres, par exemple 2019." };
    if (v.om_numero && !/^\+?\d{8,15}$/.test(v.om_numero.replace(/[\s.-]/g, ''))) return { erreur: 'Vérifiez le numéro Orange Money.' };
    if (!fb.cod.checked) {
      if (!v.om_numero) return { erreur: 'Gardez au moins un moyen de paiement : Orange Money ou paiement à la livraison.' };
      v.sans_livraison = true;
    }
    for (const cle of PHOTOS) {
      for (const p of photos[cle]) {
        if (!p.fichier) continue;
        const r = await envoyerImage(p.fichier, cle === 'couverture' ? 1920 : 1200);
        if (r.erreur) return r;
        p.url = r.url; delete p.fichier;
      }
      const urls = photos[cle].map((p) => p.url);
      if (urls.length) v[cle] = cle === 'galerie' ? urls : urls[0];
    }
    for (const cle of Object.keys(LISTES)) {
      const l = listes[cle].map((x) => Object.fromEntries(LISTES[cle].map(([c]) => [c, String(x[c] == null ? '' : x[c]).trim()]).filter(([, t]) => t))).filter((x) => Object.keys(x).length);
      if (cle === 'avis' && l.some((x) => !x.texte || !x.nom)) return { erreur: 'Chaque avis a besoin du texte et du nom du client.' };
      if (cle === 'zones') {
        for (const z of l) {
          if (!z.nom) return { erreur: 'Chaque zone de livraison a besoin d\'un nom.' };
          if (z.prix != null) z.prix = z.prix.replace(/[\s\u00a0\u202f.]/g, '');
          if (z.prix && !/^\d+$/.test(z.prix)) return { erreur: 'Le prix de livraison doit être un nombre entier. Exemple : 20000' };
        }
      }
      if (l.length || cle === 'zones') v[cle] = l;
    }
    return { vitrine: v };
  }
  let logoFichier = null;   // nouveau fichier choisi
  let logoRetire = false;
  let logoApercu = null;    // URL d'aperçu (blob ou storage)

  function remplirFormBoutique() {
    const b = etat.boutique;
    fb.nom.value = b.nom; fb.description.value = b.description || '';
    fb.ville.value = b.ville || ''; fb.whatsapp.value = b.whatsapp;
    remplirDevises(fb.devise, b.devise);
    logoFichier = null; logoRetire = false; logoApercu = urlSure(b.logo_url);
    const nuancier = vider($('#nuancier'));
    const actuelle = (b.theme_couleur || '').toUpperCase();
    COULEURS.forEach((c, i) => {
      nuancier.append(h('label', null,
        h('input', { type: 'radio', name: 'theme_couleur', value: c.hex, checked: actuelle === c.hex.toUpperCase() || (i === 0 && !COULEURS.some((x) => x.hex.toUpperCase() === actuelle)) }),
        h('span', { class: 'pastille-couleur', style: { background: c.hex } }),
        c.nom));
    });
    fb.querySelectorAll('input[name=theme_mode]').forEach((r) => { r.checked = r.value === b.theme_mode; });
    majLogoVignette();
    remplirPerso();
  }

  function majLogoVignette() {
    const src = logoRetire ? null : logoApercu;
    const v = src && src.startsWith('blob:')
      ? h('img', { class: 'vignette', alt: '', src })
      : vignette(src, fb.nom.value);
    v.id = 'logo-vignette';
    $('#logo-vignette').replaceWith(v);
    $('#logo-retirer').hidden = !(logoApercu && !logoRetire);
  }

  $('#logo-fichier').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    logoFichier = f; logoRetire = false;
    logoApercu = URL.createObjectURL(f);
    const img = h('img', { class: 'vignette', id: 'logo-vignette', alt: '', src: logoApercu });
    $('#logo-vignette').replaceWith(img);
    $('#logo-retirer').hidden = false;
    rendreApercuVitrine();
  });
  $('#logo-retirer').addEventListener('click', () => {
    logoFichier = null; logoRetire = true; logoApercu = null;
    majLogoVignette(); rendreApercuVitrine();
  });
  fb.addEventListener('input', () => rendreApercuVitrine());
  fb.addEventListener('change', () => rendreApercuVitrine());

  function lireFormBoutique() {
    const coul = fb.querySelector('input[name=theme_couleur]:checked');
    const mode = fb.querySelector('input[name=theme_mode]:checked');
    return {
      nom: fb.nom.value.trim() || etat.boutique.nom,
      description: fb.description.value.trim(),
      ville: fb.ville.value.trim(),
      theme_couleur: coul ? coul.value : etat.boutique.theme_couleur,
      theme_mode: mode ? mode.value : etat.boutique.theme_mode,
      logo: logoRetire ? null : logoApercu,
      vitrine: Object.assign(lireTextesPerso(), photos.couverture && photos.couverture[0] ? { couverture: photos.couverture[0].url } : {}),
    };
  }

  function rendreApercuVitrine() {
    const zone = $('#apercu-vitrine');
    if (!zone || etat.vue !== 'boutique') return;
    const v = lireFormBoutique();
    const dev = devise();
    const exemples = etat.produits.filter((p) => p.actif).slice(-2).reverse();
    while (exemples.length < 2) exemples.push({ nom: 'Votre produit', prix: 10000, photo_url: null });
    const logo = v.logo
      ? h('img', { class: 'b-logo', alt: '', src: v.logo })
      : h('div', { class: 'b-logo b-logo-lettre' }, (v.nom.charAt(0) || '?').toUpperCase());
    const slogan = v.vitrine.slogan || '';
    const k = slogan.indexOf(',');
    const titre = !slogan ? h('h1', null, v.nom || 'Votre boutique')
      : k > 0 && k < slogan.length - 1 ? h('h1', null, slogan.slice(0, k + 1), h('em', null, slogan.slice(k + 1).trim())) : h('h1', null, slogan);
    const mini = h('div', { class: 'boutique b-mini' },
      h('div', { class: 'b-mini-tete' }, logo, h('span', null, v.nom || 'Votre boutique')),
      h('div', { class: 'b-heros' + (v.vitrine.couverture ? ' avec-photo' : '') },
        v.vitrine.couverture ? h('img', { class: 'b-heros-fond', src: v.vitrine.couverture, alt: '' }) : null,
        h('div', null,
          h('p', { class: 'b-badge' }, v.vitrine.depuis ? 'Depuis ' + v.vitrine.depuis : v.ville || 'Boutique en ligne'),
          titre,
          slogan ? h('p', { class: 'b-heros-nom' }, v.nom) : null,
          v.description ? h('p', { class: 'b-heros-desc' }, v.description) : null,
          h('div', { class: 'b-boutons' }, h('span', { class: 'b-btn b-btn-accent' }, 'Découvrir nos produits')))),
      h('div', { class: 'b-grille' }, exemples.map((p) => h('div', { class: 'b-carte' },
        h('div', { class: 'b-carte-photo' }, urlSure(p.photo_url) ? h('img', { src: urlSure(p.photo_url), alt: '' }) : h('span', { class: 'b-sans-photo' }, p.nom.charAt(0).toUpperCase())),
        h('div', { class: 'b-carte-txt' }, h('h3', null, p.nom), h('div', { class: 'b-prix' }, argent(p.prix, dev)))))));
    habiller(mini, v.theme_couleur, v.theme_mode === 'sombre');
    vider(zone).append(mini);
  }

  fb.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nom = fb.nom.value.trim();
    const whatsapp = normaliserWhatsapp(fb.whatsapp.value);
    if (nom.length < 2) return toast('Donnez un nom à votre boutique.', 'erreur');
    if (!RE_WHATSAPP.test(whatsapp)) return toast('Le numéro WhatsApp doit commencer par l\'indicatif, par exemple +224.', 'erreur');
    await occupe(fb.querySelector('[type=submit]'), async () => {
      const v = lireFormBoutique();
      let logo_url = etat.boutique.logo_url;
      if (logoRetire) logo_url = null;
      if (logoFichier) {
        const r = await envoyerImage(logoFichier);
        if (r.erreur) return toast(r.erreur, 'erreur');
        logo_url = r.url;
      }
      let supplement = {};
      if (perso()) {
        const r = await preparerPerso();
        if (r.erreur) return toast(r.erreur, 'erreur');
        supplement = { vitrine: r.vitrine };
      }
      const { data, error } = await sb.from('boutiques').update({
        ...supplement, nom, whatsapp, logo_url, devise: fb.devise.value,
        description: v.description || null, ville: v.ville || null,
        theme_couleur: v.theme_couleur, theme_mode: v.theme_mode,
      }).eq('id', etat.boutique.id).select(COLS_BOUTIQUE).single();
      if (error) return toast("Les changements n'ont pas été enregistrés. Réessayez.", 'erreur');
      etat.boutique = data;
      $('#entete-boutique').textContent = data.nom;
      $('#voir-boutique').href = lienVitrine(data.slug);
      remplirFormBoutique();
      rendreTout();
      toast('Boutique enregistrée.');
    });
  });

  // Efface les photos du commerçant ; un échec ici ne gêne personne.
  async function effacerPhotos() {
    const dossier = sb.storage.from('produits');
    for (let tour = 0; tour < 20; tour++) {
      const { data } = await dossier.list(etat.user.id, { limit: 100 });
      if (!data || !data.length) return;
      const r = await dossier.remove(data.map((f) => etat.user.id + '/' + f.name));
      if (r.error || !r.data || !r.data.length) return;
    }
  }

  $('#btn-supprimer-boutique').addEventListener('click', () => supprimerBoutique(etat.boutique,
    'Votre page, vos produits, vos photos et toutes vos commandes seront effacés. Votre lien ne marchera plus.',
    async () => {
      if (etat.canal) sb.removeChannel(etat.canal);
      Object.assign(etat, { boutique: null, produits: [], commandes: [], canal: null });
      etat.arrivees.clear();
      fa.reset(); slugManuel = false;
      history.replaceState(null, '', location.pathname);
      afficherAssistant();
      toast('Boutique supprimée.');
      await effacerPhotos().catch(() => {});
    }));

  function qrSvg(texte) {
    const qr = window.qrcode(0, 'M');
    qr.addData(texte); qr.make();
    const n = qr.getModuleCount(); const m = 2; const t = n + 2 * m;
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
    return s('svg', { viewBox: `0 0 ${t} ${t}`, 'shape-rendering': 'crispEdges', role: 'img', 'aria-label': 'QR code du lien de la boutique' },
      s('rect', { width: t, height: t, fill: '#fff' }), s('path', { d, fill: '#1C1511' }));
  }

  function rendrePartage() {
    const lien = lienVitrine(etat.boutique.slug);
    $('#lien-vitrine').value = lien;
    $('#btn-partager-wa').href = 'https://wa.me/?text=' + encodeURIComponent(`Commandez chez ${etat.boutique.nom} directement ici : ${lien}`);
    $('#btn-ouvrir').href = lien;
    const zq = vider($('#qr-code'));
    if (window.qrcode) zq.append(qrSvg(lien));
  }

  $('#btn-copier').addEventListener('click', async () => {
    const lien = $('#lien-vitrine').value;
    try { await navigator.clipboard.writeText(lien); }
    catch (e) { $('#lien-vitrine').select(); document.execCommand('copy'); }
    toast('Lien copié.');
  });

  $('#btn-imprimer').addEventListener('click', () => {
    const lien = lienVitrine(etat.boutique.slug);
    $('#fiche-nom').textContent = etat.boutique.nom;
    $('#fiche-lien').textContent = lien.replace(/^https?:\/\//, '');
    const z = vider($('#fiche-qr-code'));
    if (window.qrcode) z.append(qrSvg(lien));
    document.body.classList.add('impression-qr');
    window.print();
  });
  window.addEventListener('afterprint', () => document.body.classList.remove('impression-qr'));

  // ------------------------------------------------------------ abonnement
  function etatAbonnement(b) {
    const maintenant = Date.now();
    const essai = new Date(b.essai_jusqu_au).getTime();
    const paye = b.paye_jusqu_au ? new Date(b.paye_jusqu_au).getTime() : 0;
    const fin = Math.max(essai, paye);
    return {
      actif: fin > maintenant,
      payeActif: paye > maintenant,
      jours: Math.max(0, Math.ceil((fin - maintenant) / 86400000)),
      fin: new Date(fin),
    };
  }

  function lienPaiement(formule, prix) {
    const b = etat.boutique;
    const texte = `Bonjour, je veux payer mon abonnement Yomi Store, formule ${formule} (${prix} par mois).\nBoutique : ${b.nom}\nLien : ${lienVitrine(b.slug)}\nE-mail : ${etat.user.email}`;
    return `https://wa.me/${cfg.WHATSAPP_ABONNEMENT}?text=${encodeURIComponent(texte)}`;
  }

  function rendreBandeau() {
    const zone = vider($('#bandeau-abonnement'));
    const a = etatAbonnement(etat.boutique);
    if (etat.vue === 'abonnement') return;
    if (!a.actif) {
      zone.append(h('div', { class: 'bandeau grave' },
        h('span', null, 'Votre boutique est en pause : vos clients ne peuvent plus commander.'),
        h('button', { type: 'button', class: 'btn btn-primaire btn-petit', 'data-aller': 'abonnement' }, 'Rouvrir ma boutique')));
    } else if (!a.payeActif && a.jours <= 3) {
      zone.append(h('div', { class: 'bandeau' },
        h('span', null, `Plus que ${a.jours} jour${a.jours > 1 ? 's' : ''} d'essai gratuit.`),
        h('button', { type: 'button', class: 'btn btn-ligne btn-petit', 'data-aller': 'abonnement' }, 'Voir l\'abonnement')));
    }
  }

  function rendreAbonnement() {
    const a = etatAbonnement(etat.boutique);
    let libelle, jours, detail, part;
    if (a.payeActif) {
      libelle = 'Abonnement payé';
      jours = `${a.jours} jour${a.jours > 1 ? 's' : ''}`;
      detail = `Votre boutique est ouverte jusqu'au ${dateLongue.format(a.fin)}.`;
      part = Math.min(1, a.jours / 30);
    } else if (a.actif) {
      libelle = 'Essai gratuit';
      jours = `${a.jours} jour${a.jours > 1 ? 's' : ''} restant${a.jours > 1 ? 's' : ''}`;
      detail = `Votre essai se termine le ${dateLongue.format(a.fin)}. Ensuite, c'est ${cfg.PRIX_MENSUEL} par mois, ou ${cfg.PRIX_PREMIUM} avec notre aide.`;
      part = Math.min(1, a.jours / 14);
    } else {
      libelle = 'Boutique en pause';
      jours = '0 jour';
      detail = 'Vos clients ne peuvent plus commander. Payez votre abonnement pour rouvrir tout de suite : vos produits et vos commandes sont gardés.';
      part = 0;
    }
    $('#abo-libelle').textContent = libelle;
    $('#abo-jours').textContent = jours;
    $('#abo-detail').textContent = detail;
    $('#abo-jauge').style.width = Math.round(part * 100) + '%';
    $('#btn-payer').href = lienPaiement('Standard', cfg.PRIX_MENSUEL);
    $('#btn-payer-premium').href = lienPaiement('Premium', cfg.PRIX_PREMIUM);
    $('#abo-email').textContent = etat.user.email;
  }

  // ------------------------------------------------------------ démarrage
  sb.auth.onAuthStateChange((evenement) => {
    if (evenement === 'PASSWORD_RECOVERY') { recuperation = true; afficherAuth('nouveau'); }
    else if (evenement === 'SIGNED_OUT') { arreter(); afficherAuth('connexion'); }
  });

  (async () => {
    const { data } = await sb.auth.getSession();
    const session = data && data.session;
    if (recuperation && session) return afficherAuth('nouveau');
    if (session) return demarrer(session.user);
    afficherAuth(location.hash === '#inscription' ? 'inscription' : 'connexion');
  })();
})();
