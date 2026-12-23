# Yomi Store

Boutique en ligne pour commerçants : les clients commandent depuis un lien, la commande arrive sur WhatsApp et dans le tableau de bord.

- `index.html` : page de vente
- `app.html` + `assets/app.js` : inscription, connexion, tableau de bord du commerçant
- `b.html` + `assets/vitrine.js` : vitrine publique, servie à l'adresse `/b/nom-de-la-boutique` (réécriture dans `vercel.json`)
- `assets/boutique.css` : style des boutiques, aussi utilisé par l'aperçu du tableau de bord
- `assets/demo.js` + `assets/demo/` : boutique de démonstration fictive, servie à `/b/demo` sans toucher à la base
- `supabase/migrations/20261222_vitrine_personnalisee.sql` : champs personnalisés (colonne `vitrine`, produit vedette, stock), à passer une fois dans le SQL Editor
- `supabase/migrations/20261222_livraison_paiement_photos.sql` : commune, quartier, repère, moyen de paiement et jusqu'à 6 photos par produit (fonction `commander`), à passer une fois dans le SQL Editor après le précédent
- `supabase/migrations/20261223_supprimer_boutique.sql` : suppression d'une boutique par son propriétaire ou un administrateur (fonction `supprimer_boutique`), à passer une fois dans le SQL Editor ; la fin de l'essai et de l'abonnement est gardée si le commerçant recrée une boutique
- `assets/commun.js` : outils partagés (aucun texte utilisateur ne passe par `innerHTML`)
- `assets/config.js` : URL Supabase et clé **publique** uniquement
- `supabase/functions/notifier` : Edge Function des e-mails (bienvenue et nouvelle commande) via Resend

## Pile

Supabase (PostgreSQL, Auth, RLS, Storage, Realtime, Edge Functions) · HTML/CSS/JS sans framework · supabase-js depuis jsDelivr · Vercel.

## Secrets

Aucune clé secrète dans ce dépôt. La clé Resend se colle dans
Supabase → Edge Functions → Secrets → `RESEND_API_KEY`.
Secrets facultatifs : `EMAIL_FROM` (ex. `Yomi Store <commandes@votre-domaine.com>`) et `SITE_URL` (adresse du site).

## Logo

`assets/symbole.svg` est un symbole provisoire. Remplacez-le par le vrai logo (même nom de fichier).

## En ligne

https://yomi-store.vercel.app · chaque envoi sur `main` redéploie le site automatiquement.

## Administration

Page : `/admin` (fichiers `admin.html`, `assets/admin.js`).
Les droits sont vérifiés dans la base : table `admins` (id de compte, jamais l'e-mail seul),
fonctions `est_admin`, `admin_boutiques`, `admin_prolonger`, `admin_suspendre`, journal `admin_journal`
(migration Supabase `espace_admin`). Pour ajouter un administrateur, dans le SQL Editor :

    insert into public.admins(user_id) select id from auth.users where email = 'adresse@exemple.com';
