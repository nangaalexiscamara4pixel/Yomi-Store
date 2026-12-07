// Edge Function « notifier » · Yomi Store
// Appelée par la base (pg_net) après la création d'une boutique ou d'une commande.
// Elle ne fait confiance à rien de ce qu'on lui envoie, sauf l'id : elle relit tout dans la base
// et n'envoie chaque e-mail qu'une fois (colonnes bienvenue_le / notifie_le).
// La clé Resend vient UNIQUEMENT du secret RESEND_API_KEY (Supabase → Edge Functions → Secrets).
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
const EMAIL_FROM = Deno.env.get('EMAIL_FROM') ?? 'Yomi Store <onboarding@resend.dev>';
const SITE_URL = (Deno.env.get('SITE_URL') ?? 'https://yomi-store.vercel.app').replace(/\/$/, '');

const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

const SYMBOLES: Record<string, string> = {
  GNF: 'GNF', USD: '$', EUR: '€', XOF: 'FCFA', SLE: 'Le', LRD: 'L$',
  CDF: 'FC', XAF: 'FCFA', KES: 'KSh', RWF: 'FRw',
  UGX: 'USh', TZS: 'TSh', BIF: 'FBu', NGN: '₦', GHS: 'GH₵',
};
const nf = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const argent = (n: number, d: string) => nf.format(n).replace(/[  \s]/g, ' ') + ' ' + (SYMBOLES[d] ?? d);

function esc(t: unknown): string {
  return String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

// Gabarit sobre : texte, logo, un seul bouton.
function gabarit(titre: string, corps: string, bouton: { texte: string; url: string }) {
  return `<!DOCTYPE html><html lang="fr"><body style="margin:0;background:#F8F6F1;font-family:Arial,Helvetica,sans-serif;color:#121514">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F8F6F1;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid #E7E3DB;border-radius:14px;border-top:6px solid #D63A72">
<tr><td style="padding:24px 28px 0">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td style="width:32px;height:32px;background:#17583F;border-radius:8px;color:#F8F6F1;font-weight:bold;font-size:17px;text-align:center;vertical-align:middle">Y</td>
    <td style="padding-left:10px;font-weight:bold;font-size:17px;letter-spacing:-0.3px">Yomi Store</td>
  </tr></table>
</td></tr>
<tr><td style="padding:24px 28px 8px"><h1 style="margin:0;font-size:24px;line-height:1.2;letter-spacing:-0.4px">${titre}</h1></td></tr>
<tr><td style="padding:8px 28px 8px;font-size:16px;line-height:1.55">${corps}</td></tr>
<tr><td style="padding:16px 28px 28px">
  <a href="${esc(bouton.url)}" style="display:inline-block;background:#17583F;color:#ffffff;text-decoration:none;font-weight:bold;font-size:16px;padding:14px 22px;border-radius:10px">${esc(bouton.texte)}</a>
</td></tr>
</table>
<p style="font-size:12px;color:#67706B;margin:16px 0 0">Yomi Store · Vos commandes arrivent sur WhatsApp.</p>
</td></tr></table></body></html>`;
}

async function envoyer(a: string, sujet: string, html: string) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: EMAIL_FROM, to: [a], subject: sujet, html }),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${await r.text()}`);
}

async function emailProprietaire(proprietaire: string): Promise<string | null> {
  const { data, error } = await db.auth.admin.getUserById(proprietaire);
  if (error || !data?.user?.email) return null;
  return data.user.email;
}

async function bienvenue(id: string) {
  // On « réserve » l'envoi d'abord : un deuxième appel ne trouvera plus rien.
  const { data: b } = await db.from('boutiques')
    .update({ bienvenue_le: new Date().toISOString() })
    .eq('id', id).is('bienvenue_le', null)
    .select('id, nom, slug, proprietaire, essai_jusqu_au').maybeSingle();
  if (!b) return 'deja_envoye';
  const email = await emailProprietaire(b.proprietaire);
  if (!email) return 'sans_email';
  const lien = `${SITE_URL}/b/${b.slug}`;
  const corps = `<p style="margin:0 0 14px">Votre boutique <b>${esc(b.nom)}</b> est en ligne. Voici votre lien à partager :</p>
<p style="margin:0 0 14px"><a href="${esc(lien)}" style="color:#17583F;font-weight:bold">${esc(lien.replace(/^https?:\/\//, ''))}</a></p>
<p style="margin:0 0 14px">Ajoutez maintenant vos produits avec une photo et un prix. Chaque commande arrivera sur votre WhatsApp et dans votre tableau de bord.</p>
<p style="margin:0;color:#67706B">Vous avez 14 jours gratuits. Ensuite, c'est 10 $ par mois.</p>`;
  await envoyer(email, `Bienvenue sur Yomi Store, ${b.nom}`, gabarit('Votre boutique est prête', corps, { texte: 'Ajouter mes produits', url: `${SITE_URL}/app.html#produits` }));
  return 'envoye';
}

async function commande(id: string) {
  const { data: c } = await db.from('commandes')
    .update({ notifie_le: new Date().toISOString() })
    .eq('id', id).is('notifie_le', null)
    .select('id, numero, client_nom, client_tel, adresse, note, articles, total, boutique_id').maybeSingle();
  if (!c) return 'deja_envoye';
  const { data: b } = await db.from('boutiques').select('nom, devise, proprietaire').eq('id', c.boutique_id).single();
  if (!b) return 'boutique_absente';
  const email = await emailProprietaire(b.proprietaire);
  if (!email) return 'sans_email';
  const lignes = (Array.isArray(c.articles) ? c.articles : []).map((a: { qte: number; nom: string; sous_total: number }) =>
    `<tr><td style="padding:4px 0">${esc(a.qte)} × ${esc(a.nom)}</td><td style="padding:4px 0;text-align:right;white-space:nowrap">${esc(argent(a.sous_total, b.devise))}</td></tr>`).join('');
  const corps = `<p style="margin:0 0 14px"><b>${esc(c.client_nom)}</b> · ${esc(c.client_tel)}${c.adresse ? '<br>' + esc(c.adresse) : ''}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:15px;border-top:1px dashed #D2CCC1;padding-top:8px">${lignes}
<tr><td style="padding:10px 0 0;font-weight:bold;border-top:1px solid #E7E3DB">Total</td><td style="padding:10px 0 0;text-align:right;font-weight:bold;border-top:1px solid #E7E3DB;white-space:nowrap">${esc(argent(c.total, b.devise))}</td></tr></table>
${c.note ? `<p style="margin:14px 0 0;padding:10px 12px;background:#F8F6F1;border-radius:8px">${esc(c.note)}</p>` : ''}`;
  await envoyer(email, `Nouvelle commande ${c.numero} · ${argent(c.total, b.devise)}`,
    gabarit(`Nouvelle commande <span style="font-family:'Courier New',monospace">${esc(c.numero)}</span>`, corps, { texte: 'Voir la commande', url: `${SITE_URL}/app.html#commandes` }));
  return 'envoye';
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Méthode refusée', { status: 405 });
  if (!RESEND_API_KEY) {
    console.error('RESEND_API_KEY manquant : ajoutez-le dans Supabase → Edge Functions → Secrets.');
    return Response.json({ ok: false, raison: 'resend_non_configure' }, { status: 503 });
  }
  let corps: { type?: string; id?: string };
  try { corps = await req.json(); } catch { return Response.json({ ok: false }, { status: 400 }); }
  const id = String(corps.id ?? '');
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ ok: false }, { status: 400 });
  try {
    const resultat = corps.type === 'bienvenue' ? await bienvenue(id)
      : corps.type === 'commande' ? await commande(id)
      : 'type_inconnu';
    return Response.json({ ok: true, resultat });
  } catch (e) {
    console.error(e);
    // L'envoi a échoué : on libère la réservation pour pouvoir réessayer.
    if (corps.type === 'bienvenue') await db.from('boutiques').update({ bienvenue_le: null }).eq('id', id);
    if (corps.type === 'commande') await db.from('commandes').update({ notifie_le: null }).eq('id', id);
    return Response.json({ ok: false }, { status: 500 });
  }
});
