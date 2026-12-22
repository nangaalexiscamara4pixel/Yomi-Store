-- Yomi Store · livraison (commune, quartier, repère), moyen de paiement et plusieurs photos par produit.
-- À coller une seule fois dans Supabase → SQL Editor → Run. Peut être relancé sans risque.
begin;

-- Photos d'un produit : [{ "url": "…", "nom": "Rouge" }] ; « nom » (couleur ou modèle) est facultatif.
alter table public.produits add column if not exists photos jsonb not null default '[]'::jsonb;
alter table public.produits drop constraint if exists produits_photos_valide;
alter table public.produits add constraint produits_photos_valide
  check (case when jsonb_typeof(photos) = 'array' then jsonb_array_length(photos) <= 6 and length(photos::text) <= 5000 else false end);
grant select (photos), insert (photos), update (photos) on public.produits to authenticated;
grant select (photos) on public.produits to anon;

alter table public.commandes add column if not exists zone text;
alter table public.commandes add column if not exists quartier text;
alter table public.commandes add column if not exists repere text;
alter table public.commandes add column if not exists frais_livraison bigint;
alter table public.commandes add column if not exists paiement text;
alter table public.commandes add column if not exists paye boolean not null default false;
alter table public.commandes drop constraint if exists commandes_paiement_valide;
alter table public.commandes add constraint commandes_paiement_valide
  check (paiement is null or paiement in ('livraison', 'orange_money'));
grant select (zone, quartier, repere, frais_livraison, paiement, paye) on public.commandes to authenticated;
grant update (paye) on public.commandes to authenticated;

-- Passe la commande avec passer_commande (prix et contrôles inchangés), puis ajoute livraison, paiement et modèles.
-- Les frais viennent toujours des réglages de la boutique, jamais du navigateur du client.
create or replace function public.commander(
  p_slug text, p_articles jsonb, p_nom text, p_tel text,
  p_zone text, p_quartier text, p_repere text default null,
  p_paiement text default 'livraison', p_note text default null
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_b public.boutiques%rowtype;
  v_zone text := btrim(coalesce(p_zone, ''));
  v_quartier text := btrim(coalesce(p_quartier, ''));
  v_repere text := nullif(btrim(coalesce(p_repere, '')), '');
  v_frais bigint;
  v_r jsonb;
  v_lignes jsonb;
begin
  select * into v_b from public.boutiques where slug = lower(btrim(p_slug));
  if not found then raise exception 'boutique_introuvable'; end if;
  if char_length(v_zone) not between 2 and 80 or char_length(v_quartier) not between 2 and 80
     or char_length(coalesce(v_repere, '')) > 120 then
    raise exception 'adresse_invalide';
  end if;
  if p_paiement is null or p_paiement not in ('livraison', 'orange_money')
     or (p_paiement = 'orange_money' and coalesce(v_b.vitrine->>'om_numero', '') = '') then
    raise exception 'paiement_invalide';
  end if;

  if jsonb_typeof(p_articles) = 'array' and exists (
    select 1 from jsonb_array_elements(p_articles) a
    join public.produits p on p.id::text = a->>'id' and p.boutique_id = v_b.id
    where p.stock = 'rupture'
       or (coalesce(a->>'modele', '') <> '' and not exists (
             select 1 from jsonb_array_elements(p.photos) f where f->>'nom' = a->>'modele'))
  ) then
    raise exception 'produit_indisponible';
  end if;

  if jsonb_typeof(v_b.vitrine->'zones') = 'array' then
    select (z->>'prix')::bigint into v_frais
      from jsonb_array_elements(v_b.vitrine->'zones') z
     where z->>'nom' = v_zone and z->>'prix' ~ '^[0-9]{1,11}$'
     limit 1;
  end if;

  v_r := public.passer_commande(p_slug, p_articles, p_nom, p_tel, concat_ws(', ', v_quartier, v_zone, v_repere), p_note);

  -- passer_commande rend une ligne par article, dans le même ordre : on y ajoute le modèle choisi.
  select jsonb_agg(
           case when coalesce(a.x->>'modele', '') <> ''
                then l.x || jsonb_build_object('nom', (l.x->>'nom') || ' (' || (a.x->>'modele') || ')')
                else l.x end order by l.n)
    into v_lignes
    from jsonb_array_elements(v_r->'articles') with ordinality l(x, n)
    join jsonb_array_elements(p_articles) with ordinality a(x, n) on a.n = l.n;

  update public.commandes
     set zone = v_zone, quartier = v_quartier, repere = v_repere,
         frais_livraison = v_frais, paiement = p_paiement, articles = v_lignes
   where boutique_id = v_b.id and numero = v_r->>'numero';

  return v_r || jsonb_build_object('articles', v_lignes, 'frais', v_frais, 'paiement', p_paiement);
end;
$$;
revoke all on function public.commander(text, jsonb, text, text, text, text, text, text, text) from public;
grant execute on function public.commander(text, jsonb, text, text, text, text, text, text, text) to anon, authenticated;

commit;

notify pgrst, 'reload schema';
