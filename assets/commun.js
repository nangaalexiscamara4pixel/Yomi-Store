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

  // Couleurs proposées aux commerçants pour leur vitrine (le texte posé dessus est choisi par texteSur)
  const COULEURS = [
    { nom: "Orange mangue", hex: "#E05A0C" },
    { nom: "Chocolat", hex: "#4A2C1E" },
    { nom: "Bleu Kaloum", hex: "#1D5A7A" },
    { nom: "Latérite", hex: "#A6452A" },
    { nom: "Indigo lèppi", hex: "#2B3F73" },
    { nom: "Noix de kola", hex: "#8A5A12" },
    { nom: "Corail", hex: "#D9483B" },
    { nom: "Nuit", hex: "#1C1511" },
    { nom: "Or", hex: "#C9A646" },
    { nom: "Framboise", hex: "#C2185B" },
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

  // Luminance relative (WCAG), pour choisir un texte lisible sur la couleur du commerçant.
  function luminance(hex) {
    const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  }
  function texteSur(hex) { return 1.05 / (luminance(hex) + 0.05) >= 3.4 ? "#FFFFFF" : "#14100D"; }
  // Même teinte, éclaircie jusqu'à être lisible sur les sections sombres.
  function accentSurSombre(hex) {
    let v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const enHex = () => "#" + v.map((x) => Math.round(x).toString(16).padStart(2, "0")).join("");
    while (luminance(enHex()) < 0.22) v = v.map((x) => x + (255 - x) * 0.1);
    return enHex();
  }

  // Même teinte, foncée jusqu'à être lisible en petit texte sur fond clair.
  function accentSurClair(hex) {
    let v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const enHex = () => "#" + v.map((x) => Math.round(x).toString(16).padStart(2, "0")).join("");
    while (luminance(enHex()) > 0.16) v = v.map((x) => x * 0.94);
    return enHex();
  }
  // Pose les couleurs de la boutique sur un élément (vitrine ou aperçu).
  function habiller(el, couleur, sombre) {
    const c = /^#[0-9a-f]{6}$/i.test(couleur || "") ? couleur : "#E05A0C";
    el.style.setProperty("--accent", c);
    el.style.setProperty("--sur-accent", texteSur(c));
    el.style.setProperty("--accent-nuit", accentSurSombre(c));
    el.style.setProperty("--accent-txt", sombre ? accentSurSombre(c) : accentSurClair(c));
    el.classList.toggle("sombre", !!sombre);
  }

  // Zones proposées tant que le commerçant n'a pas réglé les siennes (prix confirmé par la boutique).
  const INTERIEUR = 'Intérieur du pays';
  function zonesParDefaut(devise) {
    return devise === 'GNF' ? ['Kaloum', 'Dixinn', 'Matam', 'Ratoma', 'Matoto', 'Coyah', 'Dubréka', INTERIEUR].map((nom) => ({ nom })) : [];
  }

  // Suppression d'une boutique (commerçant et administrateur) : le lien recopié sert de confirmation.
  function supprimerBoutique(b, perdu, apres) {
    const zone = h('div', { role: 'alert' });
    const champ = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' });
    const btn = h('button', { type: 'submit', class: 'btn btn-danger', disabled: true }, 'Supprimer définitivement');
    const fermer = () => dlg.close();
    const dire = (texte) => vider(zone).append(h('div', { class: 'message message-erreur' }, texte));
    const form = h('form', { novalidate: true },
      h('div', { class: 'dialog-tete' }, h('h2', null, 'Supprimer la boutique ?'), h('button', { type: 'button', class: 'fermer', 'aria-label': 'Fermer', onclick: fermer }, '×')),
      h('div', { class: 'dialog-corps' }, zone,
        h('p', { style: { margin: '0 0 12px' } }, h('strong', null, b.nom + '. '), perdu),
        h('p', { style: { margin: '0 0 16px' } }, h('strong', null, 'On ne peut pas revenir en arrière.')),
        h('label', { class: 'champ' }, h('span', null, 'Pour confirmer, écrivez : ' + b.slug), champ)),
      h('div', { class: 'dialog-pied' }, h('button', { type: 'button', class: 'btn btn-ligne', onclick: fermer }, 'Annuler'), btn));
    const dlg = h('dialog', { 'aria-label': 'Supprimer la boutique' }, form);
    const exact = () => champ.value.trim().toLowerCase() === b.slug;
    champ.addEventListener('input', () => { btn.disabled = !exact(); });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!exact() || btn.disabled) return;
      btn.disabled = true; btn.textContent = 'Un instant…';
      const { error } = await sb.rpc('supprimer_boutique', { p_boutique: b.id, p_slug: b.slug });
      btn.disabled = false; btn.textContent = 'Supprimer définitivement';
      if (error) return dire(error.code === 'PGRST202' ? "La suppression n'est pas encore activée. Écrivez à Yomi Store." : "La boutique n'a pas été supprimée. Vérifiez la connexion et réessayez.");
      dlg.close();
      await apres();
    });
    dlg.addEventListener('close', () => dlg.remove());
    document.body.append(dlg);
    dlg.showModal();
  }

  function delai(ms) { return new Promise((r) => setTimeout(r, ms)); }

  const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
  const dateCourte = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const dateLongue = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

  window.Y = { sb, cfg, DEVISES, COULEURS, symbole, argent, nombre, h, s, vider, urlSure, slugifier, normaliserWhatsapp, RE_WHATSAPP, chiffres, toast, supprimerBoutique, delai, habiller, INTERIEUR, zonesParDefaut, JOURS, dateCourte, dateLongue };
})();
