// Boutique de démonstration (/b/demo). Tout est fictif et dessiné : aucun vrai client, aucune vraie commande.
(function () {
  const im = (n) => '/assets/demo/' + n + '.svg';
  const p = (n, nom, categorie, prix, photo, stock, vedette, description) => ({ id: 'demo-' + n, nom, categorie, prix, photo_url: im(photo), stock, vedette, description, created_at: '2026-12-' + String(10 + n) });
  window.YOMI_DEMO = {
    boutique: {
      id: 'demo', slug: 'demo', nom: 'Maison Kadiatou', whatsapp: '+224 620 00 00 00', devise: 'GNF', ville: 'Conakry · Kipé',
      description: 'Vêtements, sacs et bijoux choisis avec soin. Des pièces simples et bien cousues, à porter tous les jours comme les jours de fête.',
      logo_url: null, theme_couleur: '#E05A0C', theme_mode: 'clair',
      vitrine: {
        couverture: im('boutique'), slogan: 'L\'élégance, cousue pour vous', depuis: '2019', livraison: 'Livraison à Conakry',
        histoire: 'Ici, le commerçant raconte son histoire : comment la boutique a commencé, qui la tient, ce qui compte pour elle.\n\nMaison Kadiatou est un exemple imaginé par Yomi Store. Les textes, les prix et les dessins servent à montrer à quoi ressemble une boutique bien remplie.',
        histoire_photo: im('atelier'), citation: 'Une phrase du commerçant, avec ses propres mots.', signature: 'Kadiatou', role: 'Fondatrice (exemple)',
        galerie: [im('comptoir'), im('tissus'), im('sac'), im('collier'), im('foulard')],
        lieux: [
          { nom: 'Boutique de Kipé', adresse: 'Kipé, Conakry, Guinée', horaires: 'Lundi à samedi, 9 h à 19 h' },
          { nom: 'Boutique de Kaloum', adresse: 'Kaloum, Conakry, Guinée', horaires: 'Lundi à vendredi, 9 h à 18 h' },
        ],
        avis: [
          { texte: 'Exemple : ici s\'affiche l\'avis d\'une vraie cliente, recopié par le commerçant.', nom: 'Nom de la cliente', ville: 'Sa ville' },
          { texte: 'Exemple : sans avis enregistré, cette partie n\'apparaît pas dans la boutique.', nom: 'Nom du client', ville: 'Sa ville' },
        ],
        horaires: 'Lundi à samedi, 9 h à 19 h', instagram: 'exemple', facebook: 'exemple',
      },
    },
    produits: [
      p(1, 'Grand boubou indigo', 'Vêtements', 650000, 'boubou', 'en_stock', true, 'Boubou ample en bazin, col brodé couleur or.\n\nCoupe droite, taille unique. Se porte avec ou sans ceinture.'),
      p(2, 'Robe longue Mangue', 'Vêtements', 420000, 'robe', 'limite', true, 'Robe évasée en coton léger, ceinture claire à la taille. Du S au XL.'),
      p(3, 'Chemise en lin', 'Vêtements', 280000, 'chemise', 'en_stock', false, 'Chemise blanche en lin, manches courtes, une poche.'),
      p(4, 'Sac en cuir Latérite', 'Sacs', 380000, 'sac', 'en_stock', true, 'Sac à main rigide, fermoir doré, deux poches intérieures.'),
      p(5, 'Sandales tressées', 'Chaussures', 180000, 'sandales', 'en_stock', false, 'Sandales plates en cuir, du 36 au 42.'),
      p(6, 'Collier de perles', 'Bijoux', 95000, 'collier', 'limite', true, 'Deux rangs de perles et un pendentif, fermoir réglable.'),
      p(7, 'Foulards unis', 'Accessoires', 60000, 'foulard', 'en_stock', false, 'Foulard doux, 180 × 70 cm. Trois couleurs au choix : dites-la dans la note.'),
      p(8, 'Bougie parfumée', 'Maison', 75000, 'bougie', 'rupture', false, 'Bougie coulée à la main, environ 40 heures.'),
    ],
  };
})();
