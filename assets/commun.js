// Outils partagés par app.html et b.html.
// Règle de sécurité : aucun texte venant d'un utilisateur ne passe par innerHTML.
// Tout est construit avec h() qui crée des nœuds texte.
(function () {
  const cfg = window.YOMI_CONFIG;
  const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY);

  // Proposées dans le formulaire, dans cet ordre. Les autres restent lisibles pour d’anciennes boutiques.
  const DEVISES = {
    GNF: { nom: "Franc guinéen", sym: "GNF" },
    USD: { nom: "Dollar américain", sym: "$" },
    EUR: { nom: "Euro", sym: "€" },
    XOF: { nom: "Franc CFA (Sénégal, Mali, Côte d’Ivoire…)", sym: "FCFA" },
    SLE: { nom: "Leone (Sierra Leone)", sym: "Le" },
    LRD: { nom: "Dollar libérien", sym: "L$" },
  };
  const ANCIENNES = { CDF: "FC", XAF: "FCFA", KES: "KSh", RWF: "FRw", UGX: "USh", TZS: "TSh", BIF: "FBu", NGN: "₦", GHS: "GH₵" };
  function symbole(devise) { return (DEVISES[devise] && DEVISES[devise].sym) || ANCIENNES[devise] || devise || ""; }

  // Couleurs proposées aux commerçants pour leur vitrine (texte blanc lisible sur chacune)
  const COULEURS = [
    { nom: "Rose bissap", hex: "#B8285E" },
    { nom: "Vert Fouta", hex: "#17583F" },
    { nom: "Bleu Kaloum", hex: "#1D5A7A" },
    { nom: "Latérite", hex: "#A6452A" },
    { nom: "Indigo lèppi", hex: "#2B3F73" },
    { nom: "Noix de kola", hex: "#8A5A12" },
    { nom: "Mangue verte", hex: "#4D6B1A" },
    { nom: "Nuit", hex: "#121514" },
  ];

  const nf = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
  // 65 000 GNF · 12 $ — espaces insécables pour que le montant ne se coupe jamais
  function argent(n, devise) {
    const sym = symbole(devise);
    return nf.format(Number(n) || 0).replace(/[  \s]/g, ' ') + ' ' + sym;
  }
  function nombre(n) {
    return nf.format(Number(n) || 0).replace(/[  \s]/g, ' ');
  }

  // Création d'éléments sans innerHTML
  function h(tag, props, ...enfants) {
    const el = document.createElement(tag);
    poser(el, props);
    ajouter(el, enfants);
    return el;
  }
  const NS = 'http://www.w3.org/2000/svg';
  function s(tag, props, ...enfants) {
    const el = document.createElementNS(NS, tag);
    poser(el, props);
    ajouter(el, enfants);
    return el;
  }
  function poser(el, props) {
    if (!props) return;
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.setAttribute('class', v);
      else if (k === 'style' && typeof v === 'object') {
        for (const [p, val] of Object.entries(v)) el.style.setProperty(p, val);
      } else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'hidden') el[k] = !!v;
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  function ajouter(el, enfants) {
    for (const c of enfants.flat(Infinity)) {
      if (c == null || c === false) continue;
      el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
  }
  function vider(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }

  // N'accepte que des images servies par notre propre Storage
  const PREFIXE_STORAGE = cfg.SUPABASE_URL + '/storage/v1/object/public/';
  function urlSure(u) {
    return typeof u === 'string' && u.startsWith(PREFIXE_STORAGE) ? u : null;
  }

  function slugifier(texte) {
    return (texte || '')
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '').slice(0, 30).replace(/-+$/g, '');
  }

  function normaliserWhatsapp(v) {
    let t = (v || '').replace(/[^\d+]/g, '');
    if (t.startsWith('00')) t = '+' + t.slice(2);
    if (!t.startsWith('+')) t = '+' + t;
    return t;
  }
  const RE_WHATSAPP = /^\+[1-9][0-9]{7,14}$/;

  function chiffres(v) { return (v || '').replace(/\D/g, ''); }

  function toast(message, type) {
    let zone = document.getElementById('toast');
    if (!zone) { zone = h('div', { id: 'toast', role: 'status', 'aria-live': 'polite' }); document.body.append(zone); }
    const t = h('div', { class: 'toast' + (type === 'erreur' ? ' toast-erreur' : '') }, message);
    zone.append(t);
    setTimeout(() => t.remove(), 4200);
  }

  // Couleur des boutons sur fond vert nuit : une teinte trop sombre devient rose.
  function accentLisible(hex) {
    const m = /^#([0-9a-f]{6})$/i.exec(hex || "");
    if (!m) return "#C8336B";
    const n = parseInt(m[1], 16);
    const l = (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
    return l < 0.12 ? "#C8336B" : hex;
  }

  function delai(ms) { return new Promise((r) => setTimeout(r, ms)); }

  const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
  const dateCourte = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const dateLongue = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

  window.Y = { sb, cfg, DEVISES, COULEURS, symbole, argent, nombre, h, s, vider, urlSure, slugifier, normaliserWhatsapp, RE_WHATSAPP, chiffres, toast, delai, accentLisible, JOURS, dateCourte, dateLongue };
})();
