// Outils partagés par app.html et b.html.
// Règle de sécurité : aucun texte venant d'un utilisateur ne passe par innerHTML.
// Tout est construit avec h() qui crée des nœuds texte.
(function () {
  const cfg = window.YOMIN_CONFIG;
  const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY);

  const DEVISES = {
    CDF: { nom: 'Franc congolais', sym: 'FC' },
    USD: { nom: 'Dollar américain', sym: '$' },
    XAF: { nom: 'Franc CFA (Afrique centrale)', sym: 'FCFA' },
    XOF: { nom: "Franc CFA (Afrique de l'Ouest)", sym: 'FCFA' },
    KES: { nom: 'Shilling kényan', sym: 'KSh' },
    RWF: { nom: 'Franc rwandais', sym: 'FRw' },
    UGX: { nom: 'Shilling ougandais', sym: 'USh' },
    TZS: { nom: 'Shilling tanzanien', sym: 'TSh' },
    BIF: { nom: 'Franc burundais', sym: 'FBu' },
    NGN: { nom: 'Naira nigérian', sym: '₦' },
    GHS: { nom: 'Cedi ghanéen', sym: 'GH₵' },
  };

  const COULEURS = [
    { nom: 'Malachite', hex: '#0B6B4F' },
    { nom: 'Encre', hex: '#14110F' },
    { nom: 'Bleu nuit', hex: '#1F4E79' },
    { nom: 'Lagon', hex: '#0E6E78' },
    { nom: 'Olive', hex: '#4A6B1E' },
    { nom: 'Brique', hex: '#A8392A' },
    { nom: 'Safran', hex: '#A35F0A' },
    { nom: 'Café', hex: '#6B4F2A' },
  ];

  const nf = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
  // 36 000 FC · 12 $ — espaces insécables pour que le montant ne se coupe jamais
  function argent(n, devise) {
    const sym = (DEVISES[devise] || { sym: devise || '' }).sym;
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

  function delai(ms) { return new Promise((r) => setTimeout(r, ms)); }

  const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
  const dateCourte = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const dateLongue = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

  window.Y = { sb, cfg, DEVISES, COULEURS, argent, nombre, h, s, vider, urlSure, slugifier, normaliserWhatsapp, RE_WHATSAPP, chiffres, toast, delai, JOURS, dateCourte, dateLongue };
})();
