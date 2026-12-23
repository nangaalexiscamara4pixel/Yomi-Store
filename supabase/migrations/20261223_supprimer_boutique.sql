-- Yomi Store · supprimer une boutique (par son propriétaire ou par un administrateur).
-- À coller une seule fois dans Supabase → SQL Editor → Run. Peut être relancé sans risque.
-- Ce script ne supprime aucune boutique : il ajoute seulement la possibilité de le faire.
begin;

-- Garde la fin de l'essai et de l'abonnement : supprimer puis recréer ne donne pas un nouvel essai
-- gratuit, et un mois déjà payé n'est pas perdu.
create table if not exists public.boutiques_supprimees (
  proprietaire uuid primary key references auth.users(id) on delete cascade,
  essai_jusqu_au timestamptz not null,
  paye_jusqu_au timestamptz,
  supprimee_le timestamptz not null default now()
);
alter table public.boutiques_supprimees enable row level security;
revoke all on public.boutiques_supprimees from anon, authenticated;

create or replace function public.reprendre_abonnement()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_s public.boutiques_supprimees%rowtype;
begin
  select * into v_s from public.boutiques_supprimees where proprietaire = new.proprietaire;
  if found then
    new.essai_jusqu_au := v_s.essai_jusqu_au;
    new.paye_jusqu_au := v_s.paye_jusqu_au;
  end if;
  return new;
end $$;
revoke all on function public.reprendre_abonnement() from public, anon, authenticated;
drop trigger if exists reprendre_abonnement on public.boutiques;
create trigger reprendre_abonnement before insert on public.boutiques
  for each row execute function public.reprendre_abonnement();

-- Supprime la boutique, ses produits et ses commandes. Le lien (slug) sert de confirmation.
create or replace function public.supprimer_boutique(p_boutique uuid, p_slug text)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_b public.boutiques%rowtype; v_admin boolean := public.est_admin();
begin
  select * into v_b from public.boutiques where id = p_boutique for update;
  if not found or auth.uid() is null or not (v_b.proprietaire = auth.uid() or v_admin) then
    raise exception 'boutique_introuvable';
  end if;
  if p_slug is distinct from v_b.slug then raise exception 'confirmation_invalide'; end if;

  insert into public.boutiques_supprimees (proprietaire, essai_jusqu_au, paye_jusqu_au)
  values (v_b.proprietaire, v_b.essai_jusqu_au, v_b.paye_jusqu_au)
  on conflict (proprietaire) do update
    set essai_jusqu_au = excluded.essai_jusqu_au, paye_jusqu_au = excluded.paye_jusqu_au, supprimee_le = now();
  if v_admin then
    insert into public.admin_journal (admin_id, boutique_id, action, ancienne_fin)
    values (auth.uid(), null, 'supprimer ' || v_b.slug, greatest(v_b.essai_jusqu_au, v_b.paye_jusqu_au));
  end if;

  delete from public.commandes where boutique_id = v_b.id;
  delete from public.boutiques where id = v_b.id;  -- les produits partent avec elle
end $$;
revoke all on function public.supprimer_boutique(uuid, text) from public, anon;
grant execute on function public.supprimer_boutique(uuid, text) to authenticated;

-- Effacer ses propres photos demande aussi le droit de les lister.
drop policy if exists "commercant liste son dossier" on storage.objects;
create policy "commercant liste son dossier" on storage.objects
  for select to authenticated
  using (bucket_id = 'produits' and (storage.foldername(name))[1] = (select auth.uid())::text);

commit;

notify pgrst, 'reload schema';
