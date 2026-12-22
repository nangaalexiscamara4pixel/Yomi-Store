-- Yomi Store · contenu personnalisé des boutiques.
-- À coller une seule fois dans Supabase → SQL Editor → Run. Peut être relancé sans risque.
begin;

alter table public.boutiques add column if not exists vitrine jsonb not null default '{}'::jsonb;
alter table public.boutiques drop constraint if exists boutiques_vitrine_valide;
alter table public.boutiques add constraint boutiques_vitrine_valide
  check (jsonb_typeof(vitrine) = 'object' and length(vitrine::text) <= 20000);

alter table public.produits add column if not exists vedette boolean not null default false;
alter table public.produits add column if not exists stock text;
alter table public.produits drop constraint if exists produits_stock_valide;
alter table public.produits add constraint produits_stock_valide
  check (stock is null or stock in ('en_stock', 'limite', 'rupture'));

-- Les droits de cette base sont donnés colonne par colonne. Les règles RLS existantes restent en place :
-- chaque commerçant ne modifie que sa propre boutique et ses propres produits.
grant select (vitrine) on public.boutiques to anon, authenticated;
grant update (vitrine) on public.boutiques to authenticated;
grant select (vedette, stock) on public.produits to anon, authenticated;
grant insert (vedette, stock), update (vedette, stock) on public.produits to authenticated;

commit;

notify pgrst, 'reload schema';
