# Yomin Store

Boutique en ligne pour commerçants : les clients commandent depuis un lien, la commande arrive sur WhatsApp et dans le tableau de bord.

- `index.html` : page de vente
- `app.html` + `assets/app.js` : inscription, connexion, tableau de bord du commerçant
- `b.html` + `assets/vitrine.js` : vitrine publique, servie à l'adresse `/b/nom-de-la-boutique` (réécriture dans `vercel.json`)
- `assets/commun.js` : outils partagés (aucun texte utilisateur ne passe par `innerHTML`)
- `assets/config.js` : URL Supabase et clé **publique** uniquement
- `supabase/functions/notifier` : Edge Function des e-mails (bienvenue et nouvelle commande) via Resend

## Pile

Supabase (PostgreSQL, Auth, RLS, Storage, Realtime, Edge Functions) · HTML/CSS/JS sans framework · supabase-js depuis jsDelivr · Vercel.

## Secrets

Aucune clé secrète dans ce dépôt. La clé Resend se colle dans
Supabase → Edge Functions → Secrets → `RESEND_API_KEY`.
Secrets facultatifs : `EMAIL_FROM` (ex. `Yomin Store <commandes@votre-domaine.com>`) et `SITE_URL` (adresse du site).

## Logo

`assets/symbole.svg` est un symbole provisoire. Remplacez-le par le vrai logo (même nom de fichier).

## En ligne

https://yomin-store.vercel.app · chaque envoi sur `main` redéploie le site automatiquement.
