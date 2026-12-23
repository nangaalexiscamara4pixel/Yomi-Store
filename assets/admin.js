// Yomi Store · espace administrateur (admin.html)
// Les droits sont vérifiés dans la base (fonctions admin_*) : cette page ne fait qu'afficher.
(function () {
  const { sb, cfg, argent, nombre, h, vider, chiffres, toast, supprimerBoutique, dateLongue } = window.Y;
  const $ = (sel) => document.querySelector(sel);
  const JOUR = 86400000;

  const etat = { boutiques: [], filtre: 'toutes', recherche: '', email: '' };

  const FILTRES = [
    ['toutes', 'Toutes'],
    ['bientot', 'Finit bientôt'],
    ['payante', 'Payantes'],
    ['essai', 'En essai'],
    ['expiree', 'En pause'],
  ];

  const ERREURS = {
    acces_refuse: "Ce compte n'est pas administrateur.",
    boutique_introuvable: 'Cette boutique n\'existe plus.',
    mois_invalide: 'Nombre de mois invalide.',
  };
  function texteErreur(e) {
    const m = (e && e.message) || '';
    for (const k of Object.keys(ERREURS)) if (m.includes(k)) return ERREURS[k];
    return 'Une erreur est survenue. Vérifiez la connexion et réessayez.';
  }

  function ecran(id) {
    for (const e of ['ecran-chargement', 'ecran-connexion', 'ecran-refuse', 'ecran-admin']) $('#' + e).hidden = e !== id;
  }

  // ------------------------------------------------------------ état d'une boutique
  function situation(b) {
    const maintenant = Date.now();
    const fin = new Date(b.fin).getTime();
    const jours = Math.ceil((fin - maintenant) / JOUR);
    const payee = b.paye_jusqu_au && new Date(b.paye_jusqu_au).getTime() > maintenant;
    if (fin <= maintenant) return { cle: 'expiree', libelle: 'En pause', jours: 0, bientot: false };
    return { cle: payee ? 'payante' : 'essai', libelle: payee ? 'Payante' : 'En essai', jours, bientot: jours <= 3 };
  }

  // ------------------------------------------------------------ connexion
  async function demarrer() {
    const { data } = await sb.auth.getSession();
    if (!data.session) return ecran('ecran-connexion');
    etat.email = data.session.user.email || '';
    const { data: admin, error } = await sb.rpc('est_admin');
    if (error) { ecran('ecran-connexion'); return message(texteErreur(error)); }
    if (!admin) { $('#refuse-email').textContent = etat.email; return ecran('ecran-refuse'); }
    $('#admin-email').textContent = 'Connecté avec ' + etat.email;
    ecran('ecran-admin');
    construireFiltres();
    await charger();
  }

  function message(texte) {
    const zone = vider($('#connexion-message'));
    if (texte) zone.append(h('div', { class: 'message message-erreur', role: 'alert' }, texte));
  }

  $('#form-connexion').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    const btn = f.querySelector('button[type=submit]');
    const email = f.email.value.trim();
    const mdp = f.mdp.value;
    if (!email || !mdp) return message('Entrez votre e-mail et votre mot de passe.');
    btn.disabled = true;
    const { error } = await sb.auth.signInWithPassword({ email, password: mdp });
    btn.disabled = false;
    if (error) return message(/invalid/i.test(error.message) ? 'E-mail ou mot de passe incorrect.' : 'Connexion impossible. Réessayez.');
    message('');
    f.reset();
    demarrer();
  });

  document.addEventListener('click', async (e) => {
    if (!e.target.closest('[data-deconnexion]')) return;
    await sb.auth.signOut();
    etat.boutiques = [];
    ecran('ecran-connexion');
  });

  // ------------------------------------------------------------ données
  async function charger() {
    const { data, error } = await sb.rpc('admin_boutiques');
    if (error) { toast(texteErreur(error), 'erreur'); return; }
    etat.boutiques = data || [];
    afficher();
  }

  $('#btn-actualiser').addEventListener('click', charger);
  $('#recherche').addEventListener('input', (e) => { etat.recherche = e.target.value.trim().toLowerCase(); construireFiltres(); afficherListe(); });

  // ------------------------------------------------------------ affichage
  function afficher() {
    const liste = etat.boutiques.map(situation);
    const payantes = liste.filter((s) => s.cle === 'payante').length;
    $('#k-total').textContent = nombre(etat.boutiques.length);
    $('#k-payantes').textContent = nombre(payantes);
    $('#k-essai').textContent = nombre(liste.filter((s) => s.cle === 'essai').length);
    $('#k-expirees').textContent = nombre(liste.filter((s) => s.cle === 'expiree').length);
    const prix = parseInt(String(cfg.PRIX_MENSUEL || '10').replace(/\D/g, ''), 10) || 10;
    $('#k-revenu').textContent = nombre(payantes * prix) + ' $';
    $('#k-commandes').textContent = nombre(etat.boutiques.reduce((t, b) => t + Number(b.commandes_30j || 0), 0));
    construireFiltres();
    afficherListe();
  }

  function correspond(b, s, filtre = etat.filtre) {
    if (filtre === 'bientot' && !s.bientot) return false;
    if (['payante', 'essai', 'expiree'].includes(filtre) && s.cle !== filtre) return false;
    if (!etat.recherche) return true;
    return [b.nom, b.slug, b.email, b.whatsapp, b.ville].some((v) => String(v || '').toLowerCase().includes(etat.recherche));
  }

  function construireFiltres() {
    const zone = vider($('#filtres'));
    const sits = etat.boutiques.map((b) => [b, situation(b)]);
    for (const [cle, lib] of FILTRES) {
      const n = sits.filter(([b, s]) => correspond(b, s, cle)).length;
      zone.append(h('button', {
        type: 'button', 'aria-pressed': String(etat.filtre === cle),
        onclick: () => { etat.filtre = cle; construireFiltres(); afficherListe(); },
      }, `${lib} (${n})`));
    }
  }

  function afficherListe() {
    const zone = vider($('#liste-boutiques'));
    const lignes = etat.boutiques
      .map((b) => [b, situation(b)])
      .filter(([b, s]) => correspond(b, s));
    if (!lignes.length) {
      zone.append(h('div', { class: 'vide' },
        h('strong', null, etat.boutiques.length ? 'Aucune boutique ici' : 'Aucune boutique pour le moment'),
        etat.boutiques.length ? 'Changez de filtre ou de recherche.' : 'Les boutiques créées par les commerçants apparaîtront ici.'));
      return;
    }
    for (const [b, s] of lignes) zone.append(carte(b, s));
  }

  function carte(b, s) {
    const lienVitrine = location.origin + '/b/' + b.slug;
    const wa = b.whatsapp ? 'https://wa.me/' + chiffres(b.whatsapp) : null;
    const echeance = s.cle === 'expiree'
      ? 'En pause depuis le ' + dateLongue.format(new Date(b.fin))
      : (s.cle === 'payante' ? 'Payée jusqu\'au ' : 'Essai jusqu\'au ') + dateLongue.format(new Date(b.fin)) +
        ' · ' + (s.jours <= 1 ? 'dernier jour' : s.jours + ' jours restants');

    return h('article', { class: 'commande carte-boutique-admin' + (s.bientot ? ' bientot' : '') },
      h('div', { class: 'haut' },
        h('div', null,
          h('p', { class: 'client', style: { margin: '0' } }, b.nom),
          h('a', { class: 'lien-slug', href: lienVitrine, target: '_blank', rel: 'noopener' }, '/b/' + b.slug)),
        h('span', { class: 'statut etat-' + s.cle }, s.libelle)),
      h('p', { class: 'echeance' + (s.bientot || s.cle === 'expiree' ? ' alerte' : '') }, echeance),
      h('p', { class: 'coord' },
        b.email ? h('a', { href: 'mailto:' + b.email }, b.email) : 'E-mail inconnu',
        wa ? [' · ', h('a', { href: wa, target: '_blank', rel: 'noopener' }, b.whatsapp)] : null,
        b.ville ? ' · ' + b.ville : null),
      h('ul', { class: 'stats-admin' },
        h('li', null, h('span', null, 'Produits'), h('span', null, nombre(b.nb_produits))),
        h('li', null, h('span', null, 'Commandes (30 jours)'), h('span', null, nombre(b.commandes_30j))),
        h('li', null, h('span', null, 'Ventes (30 jours)'), h('span', null, argent(b.ventes_30j, b.devise))),
        h('li', null, h('span', null, 'Dernière commande'), h('span', null, b.derniere_commande ? dateLongue.format(new Date(b.derniere_commande)) : 'aucune')),
        h('li', null, h('span', null, 'Créée le'), h('span', null, dateLongue.format(new Date(b.cree_le))))),
      h('div', { class: 'actions' },
        [1, 3, 12].map((m) => h('button', {
          type: 'button', class: 'btn btn-ligne btn-petit',
          onclick: (e) => prolonger(b, m, e.currentTarget),
        }, '+ ' + (m === 12 ? '1 an' : m + ' mois'))),
        s.cle !== 'expiree' ? h('button', {
          type: 'button', class: 'btn btn-danger btn-petit',
          onclick: (e) => suspendre(b, e.currentTarget),
        }, 'Mettre en pause') : null,
        h('button', {
          type: 'button', class: 'btn btn-texte btn-petit texte-danger',
          onclick: () => supprimerBoutique(b,
            `La page, les produits (${nombre(b.nb_produits)}) et les commandes (${nombre(b.nb_commandes)}) seront effacés. Le commerçant garde son compte et pourra recréer une boutique. Pour un simple arrêt, choisissez plutôt « Mettre en pause ».`,
            () => { toast(b.nom + ' est supprimée.'); return charger(); }),
        }, 'Supprimer')));
  }

  // ------------------------------------------------------------ actions
  async function prolonger(b, mois, btn) {
    const duree = mois === 12 ? '1 an' : mois + ' mois';
    if (!confirm(`Ajouter ${duree} à « ${b.nom} » ?\n\nÀ faire seulement après avoir reçu le paiement.`)) return;
    btn.disabled = true;
    const { data, error } = await sb.rpc('admin_prolonger', { p_boutique: b.id, p_mois: mois });
    btn.disabled = false;
    if (error) return toast(texteErreur(error), 'erreur');
    toast(`${b.nom} : payée jusqu'au ${dateLongue.format(new Date(data))}`);
    charger();
  }

  async function suspendre(b, btn) {
    if (!confirm(`Mettre « ${b.nom} » en pause maintenant ?\n\nSes clients ne pourront plus commander. Les produits et les commandes restent gardés, et la boutique repart dès que vous ajoutez un mois.`)) return;
    btn.disabled = true;
    const { error } = await sb.rpc('admin_suspendre', { p_boutique: b.id });
    btn.disabled = false;
    if (error) return toast(texteErreur(error), 'erreur');
    toast(`${b.nom} est en pause.`);
    charger();
  }

  demarrer();
})();
