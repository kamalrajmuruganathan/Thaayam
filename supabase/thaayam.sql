-- =====================================================================
-- Thaayam en ligne — à exécuter UNE fois dans Supabase (SQL Editor).
-- Tout est préfixé thaayam_ : aucun conflit avec les tables existantes.
-- Pas de compte nécessaire : chaque joueur reçoit un jeton secret
-- (gardé sur son appareil) qui prouve sa place dans la partie.
-- =====================================================================

create table if not exists public.thaayam_parties (
  code      text primary key,
  regles    jsonb not null,
  joueurs   jsonb not null default '[]'::jsonb,  -- [{ "nom": "..." }]
  etat      jsonb,                               -- état complet du jeu
  version   integer not null default 0,
  statut    text not null default 'attente'
            check (statut in ('attente', 'en_cours', 'finie')),
  cree_le   timestamptz not null default now(),
  maj_le    timestamptz not null default now()
);

-- Colonnes ajoutées après la première version (ré-exécutable)
alter table public.thaayam_parties add column if not exists revanche   text;        -- code de la revanche
alter table public.thaayam_parties add column if not exists reaction   jsonb;       -- { place, texte, n }
alter table public.thaayam_parties add column if not exists reaction_le timestamptz;

create table if not exists public.thaayam_jetons (
  code   text not null references public.thaayam_parties(code) on delete cascade,
  place  integer not null,
  jeton  uuid not null default gen_random_uuid(),
  primary key (code, place)
);

-- Profils (amis, classement, notifications). Pas de compte : un identifiant
-- et un secret gardés sur l'appareil, et un « code ami » de 6 caractères à partager.
create table if not exists public.thaayam_joueurs (
  id       uuid primary key default gen_random_uuid(),
  secret   uuid not null default gen_random_uuid(),
  code_ami text not null unique,
  pseudo   text not null,
  cree_le  timestamptz not null default now(),
  vu_le    timestamptz not null default now()
);
alter table public.thaayam_jetons add column if not exists joueur uuid references public.thaayam_joueurs(id) on delete set null;
-- Cote en ligne (comme aux échecs), mise à jour à la fin de chaque partie en ligne (thaayam_coter)
alter table public.thaayam_joueurs add column if not exists cote integer not null default 1000;
alter table public.thaayam_joueurs add column if not exists parties_cote integer not null default 0;

create table if not exists public.thaayam_amis (
  joueur uuid not null references public.thaayam_joueurs(id) on delete cascade,
  ami    uuid not null references public.thaayam_joueurs(id) on delete cascade,
  primary key (joueur, ami)
);
create table if not exists public.thaayam_invitations (
  pour    uuid not null references public.thaayam_joueurs(id) on delete cascade,
  code    text not null references public.thaayam_parties(code) on delete cascade,
  de      uuid not null references public.thaayam_joueurs(id) on delete cascade,
  cree_le timestamptz not null default now(),
  primary key (pour, code)
);
-- Résultats des parties en ligne terminées (gardés après le ménage des parties)
create table if not exists public.thaayam_resultats (
  code    text not null,
  joueur  uuid not null references public.thaayam_joueurs(id) on delete cascade,
  gagne   boolean not null,
  fini_le timestamptz not null default now(),
  primary key (code, joueur)
);
-- Abonnements aux notifications (navigateur ou téléphone), un par appareil
create table if not exists public.thaayam_notifs (
  joueur     uuid not null references public.thaayam_joueurs(id) on delete cascade,
  appareil   text not null,
  type       text not null check (type in ('web', 'expo', 'fcm')),
  abonnement jsonb not null,
  langue     text not null default 'fr',
  maj_le     timestamptz not null default now(),
  primary key (joueur, appareil)
);
-- Notifications Android directes par Firebase (jeton FCM de l'appareil)
alter table public.thaayam_notifs drop constraint if exists thaayam_notifs_type_check;
alter table public.thaayam_notifs add constraint thaayam_notifs_type_check check (type in ('web', 'expo', 'fcm'));
-- Réglages privés (adresse et secret du notificateur, clés des notifications web)
create table if not exists public.thaayam_config (
  cle    text primary key,
  valeur text not null
);

alter table public.thaayam_parties enable row level security;
alter table public.thaayam_jetons  enable row level security;
alter table public.thaayam_joueurs enable row level security;
alter table public.thaayam_amis enable row level security;
alter table public.thaayam_invitations enable row level security;
alter table public.thaayam_resultats enable row level security;
alter table public.thaayam_notifs enable row level security;
alter table public.thaayam_config enable row level security;
revoke all on public.thaayam_joueurs, public.thaayam_amis, public.thaayam_invitations,
  public.thaayam_resultats, public.thaayam_notifs, public.thaayam_config from anon, authenticated;

-- Lecture des parties ouverte (il faut connaître le code de 5 lettres).
-- Aucune écriture directe : tout passe par les fonctions ci-dessous.
drop policy if exists thaayam_parties_lecture on public.thaayam_parties;
create policy thaayam_parties_lecture on public.thaayam_parties
  for select to anon, authenticated using (true);

revoke all on public.thaayam_parties from anon, authenticated;
grant select on public.thaayam_parties to anon, authenticated;
revoke all on public.thaayam_jetons from anon, authenticated;

-- ---------------------------------------------------------------------
-- Ménage automatique : efface les vieilles parties (et leurs jetons).
--   * terminées depuis plus d'un jour ;
--   * jamais commencées après un jour ;
--   * en cours mais sans aucun coup depuis 7 jours.
-- Appelé à chaque création de partie, et chaque nuit si pg_cron est actif.
-- Renvoie le nombre de parties effacées.
-- ---------------------------------------------------------------------
create or replace function public.thaayam_menage()
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v_nb integer;
begin
  delete from thaayam_parties
   where (statut = 'finie'    and maj_le < now() - interval '1 day')
      or (statut = 'attente'  and maj_le < now() - interval '1 day')
      or (statut = 'en_cours' and maj_le < now() - interval '7 days');
  get diagnostics v_nb = row_count;
  return v_nb;
end $$;

-- ---------------------------------------------------------------------
-- Créer une partie : renvoie { code, place, jeton }
-- ---------------------------------------------------------------------
create or replace function public.thaayam_creer(p_regles jsonb, p_nom text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_code  text;
  v_jeton uuid;
  v_nom   text := left(btrim(coalesce(p_nom, '')), 20);
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  if v_nom = '' then raise exception 'Pseudo obligatoire'; end if;
  perform thaayam_menage();
  if p_regles is null or jsonb_typeof(p_regles) <> 'object' or pg_column_size(p_regles) > 4000 then
    raise exception 'Règles invalides';
  end if;
  loop
    v_code := '';
    for i in 1..5 loop
      v_code := v_code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from thaayam_parties where code = v_code);
  end loop;
  insert into thaayam_parties (code, regles, joueurs)
    values (v_code, p_regles, jsonb_build_array(jsonb_build_object('nom', v_nom)));
  insert into thaayam_jetons (code, place) values (v_code, 0) returning jeton into v_jeton;
  return jsonb_build_object('code', v_code, 'place', 0, 'jeton', v_jeton);
end $$;

-- ---------------------------------------------------------------------
-- Rejoindre une partie en attente (4 joueurs maximum)
-- ---------------------------------------------------------------------
create or replace function public.thaayam_rejoindre(p_code text, p_nom text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_partie thaayam_parties%rowtype;
  v_place  integer;
  v_jeton  uuid;
  v_nom    text := left(btrim(coalesce(p_nom, '')), 20);
begin
  if v_nom = '' then raise exception 'Pseudo obligatoire'; end if;
  select * into v_partie from thaayam_parties where code = upper(btrim(p_code)) for update;
  if not found then raise exception 'Partie introuvable'; end if;
  if v_partie.statut <> 'attente' then raise exception 'La partie a déjà commencé'; end if;
  v_place := jsonb_array_length(v_partie.joueurs);
  if v_place >= 4 then raise exception 'La partie est complète (4 joueurs)'; end if;
  update thaayam_parties
     set joueurs = joueurs || jsonb_build_array(jsonb_build_object('nom', v_nom)),
         maj_le = now()
   where code = v_partie.code;
  insert into thaayam_jetons (code, place) values (v_partie.code, v_place) returning jeton into v_jeton;
  return jsonb_build_object('code', v_partie.code, 'place', v_place, 'jeton', v_jeton);
end $$;

-- ---------------------------------------------------------------------
-- Démarrer (créateur seulement) avec l'état initial calculé par l'appli
-- ---------------------------------------------------------------------
create or replace function public.thaayam_demarrer(p_code text, p_jeton uuid, p_etat jsonb)
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v_partie thaayam_parties%rowtype;
begin
  select * into v_partie from thaayam_parties where code = p_code for update;
  if not found then raise exception 'Partie introuvable'; end if;
  if not exists (select 1 from thaayam_jetons where code = p_code and place = 0 and jeton = p_jeton) then
    raise exception 'Seul le créateur peut lancer la partie';
  end if;
  if v_partie.statut <> 'attente' then raise exception 'La partie a déjà commencé'; end if;
  if jsonb_array_length(v_partie.joueurs) < 2 then raise exception 'Il faut au moins 2 joueurs'; end if;
  if jsonb_array_length(p_etat -> 'joueurs') <> jsonb_array_length(v_partie.joueurs) then
    raise exception 'État invalide';
  end if;
  update thaayam_parties
     set etat = p_etat, statut = 'en_cours', version = 1, maj_le = now()
   where code = p_code;
  return 1;
end $$;

-- ---------------------------------------------------------------------
-- Jouer une action : seul le joueur dont c'est le tour peut écrire,
-- et seulement sur la dernière version (évite les coups en double).
-- ---------------------------------------------------------------------
create or replace function public.thaayam_jouer(p_code text, p_jeton uuid, p_version integer, p_etat jsonb)
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v_partie thaayam_parties%rowtype;
  v_place  integer;
begin
  select * into v_partie from thaayam_parties where code = p_code for update;
  if not found then raise exception 'Partie introuvable'; end if;
  select place into v_place from thaayam_jetons where code = p_code and jeton = p_jeton;
  if v_place is null then raise exception 'Tu ne fais pas partie de cette partie'; end if;
  if v_partie.statut <> 'en_cours' then raise exception 'La partie n''est pas en cours'; end if;
  if v_partie.version <> p_version then raise exception 'Partie modifiée entre-temps, réessaie'; end if;
  if (v_partie.etat ->> 'tour')::int <> v_place then raise exception 'Ce n''est pas ton tour'; end if;
  if pg_column_size(p_etat) > 60000 then raise exception 'État trop gros'; end if;
  update thaayam_parties
     set etat = p_etat,
         version = version + 1,
         statut = case when p_etat ->> 'phase' = 'fini' then 'finie' else 'en_cours' end,
         maj_le = now()
   where code = p_code;
  -- Fin de partie : résultat de chaque joueur qui a un profil (classement entre amis)
  if p_etat ->> 'phase' = 'fini' then
    -- Par équipes (4 joueurs), le partenaire du gagnant (en face) gagne aussi
    insert into thaayam_resultats (code, joueur, gagne)
      select p_code, j.joueur, j.place = (p_etat ->> 'gagnant')::int
             or (coalesce((p_etat -> 'regles' ->> 'equipes')::boolean, false) and jsonb_array_length(p_etat -> 'joueurs') = 4
                 and (j.place + 2) % 4 = (p_etat ->> 'gagnant')::int)
        from thaayam_jetons j where j.code = p_code and j.joueur is not null
      on conflict do nothing;
    perform thaayam_coter(p_code, (p_etat ->> 'gagnant')::int);
    perform thaayam_tournoi_fin(p_code, (p_etat ->> 'gagnant')::int);
    perform thaayam_saison_partie(p_code);
  end if;
  return v_partie.version + 1;
end $$;

-- ---------------------------------------------------------------------
-- Cote en ligne (Elo) : le gagnant bat chacun des autres joueurs qui ont un profil (gain partagé entre eux),
-- chaque perdant perd contre le gagnant. K = 40 pendant les 10 premières parties, puis 24.
-- ---------------------------------------------------------------------
create or replace function public.thaayam_coter(p_code text, p_gagnant integer)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_g    uuid;
  v_cg   integer;
  v_kg   integer;
  v_n    integer;
  v_gain numeric := 0;
  v_e    numeric;
  r      record;
  v_eq   boolean;
  v_cw   numeric;
  v_cl   numeric;
begin
  -- Par équipes : moyenne des cotes de chaque camp, même gain pour les deux gagnants
  select coalesce((etat -> 'regles' ->> 'equipes')::boolean, false) and jsonb_array_length(etat -> 'joueurs') = 4
    into v_eq from thaayam_parties where code = p_code;
  if coalesce(v_eq, false) then
    select avg(j.cote) into v_cw from thaayam_jetons t join thaayam_joueurs j on j.id = t.joueur
     where t.code = p_code and t.place in (p_gagnant, (p_gagnant + 2) % 4);
    select avg(j.cote) into v_cl from thaayam_jetons t join thaayam_joueurs j on j.id = t.joueur
     where t.code = p_code and t.place not in (p_gagnant, (p_gagnant + 2) % 4);
    if v_cw is null or v_cl is null then return; end if;
    v_e := 1 / (1 + power(10, (v_cl - v_cw) / 400.0)); -- chance de victoire attendue des gagnants
    update thaayam_joueurs j
       set cote = case when t.place in (p_gagnant, (p_gagnant + 2) % 4)
                       then j.cote + round((case when j.parties_cote < 10 then 40 else 24 end) * (1 - v_e))::int
                       else greatest(100, j.cote - round((case when j.parties_cote < 10 then 40 else 24 end) * (1 - v_e))::int) end,
           parties_cote = j.parties_cote + 1
      from thaayam_jetons t
     where t.code = p_code and t.joueur = j.id;
    return;
  end if;
  select joueur into v_g from thaayam_jetons where code = p_code and place = p_gagnant;
  select count(distinct joueur) into v_n from thaayam_jetons where code = p_code and joueur is not null;
  if v_g is null or v_n < 2 then return; end if;
  select cote, case when parties_cote < 10 then 40 else 24 end into v_cg, v_kg from thaayam_joueurs where id = v_g;
  for r in select distinct j.id, j.cote, j.parties_cote
             from thaayam_jetons t join thaayam_joueurs j on j.id = t.joueur
            where t.code = p_code and t.joueur <> v_g loop
    v_e := 1 / (1 + power(10, (v_cg - r.cote) / 400.0)); -- chance de victoire attendue du perdant
    update thaayam_joueurs
       set cote = greatest(100, cote - round((case when r.parties_cote < 10 then 40 else 24 end) * v_e)::int),
           parties_cote = parties_cote + 1
     where id = r.id;
    v_gain := v_gain + (v_kg::numeric / (v_n - 1)) * v_e;
  end loop;
  update thaayam_joueurs set cote = cote + round(v_gain)::int, parties_cote = parties_cote + 1 where id = v_g;
end $$;
revoke all on function public.thaayam_coter(text, integer) from public;

-- ---------------------------------------------------------------------
-- Revanche : à la fin d'une partie, n'importe quel joueur crée une
-- nouvelle partie avec les mêmes joueurs (même ordre, mêmes jetons) et
-- les mêmes règles. Si elle existe déjà, renvoie simplement son code.
-- ---------------------------------------------------------------------
create or replace function public.thaayam_revanche(p_code text, p_jeton uuid)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_partie thaayam_parties%rowtype;
  v_code   text;
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  select * into v_partie from thaayam_parties where code = p_code for update;
  if not found then raise exception 'Partie introuvable'; end if;
  if not exists (select 1 from thaayam_jetons where code = p_code and jeton = p_jeton) then
    raise exception 'Tu ne fais pas partie de cette partie';
  end if;
  if v_partie.statut <> 'finie' then raise exception 'La partie n''est pas terminée'; end if;
  if v_partie.revanche is not null and exists (select 1 from thaayam_parties where code = v_partie.revanche) then
    return v_partie.revanche;
  end if;
  loop
    v_code := '';
    for i in 1..5 loop
      v_code := v_code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from thaayam_parties where code = v_code);
  end loop;
  insert into thaayam_parties (code, regles, joueurs) values (v_code, v_partie.regles, v_partie.joueurs);
  insert into thaayam_jetons (code, place, jeton, joueur)
    select v_code, place, jeton, joueur from thaayam_jetons where code = p_code;
  update thaayam_parties set revanche = v_code, maj_le = now() where code = p_code;
  return v_code;
end $$;

-- ---------------------------------------------------------------------
-- Messages rapides : un joueur envoie une réaction choisie dans une liste
-- fixe (pas de texte libre). Au plus une par seconde et par partie.
-- ---------------------------------------------------------------------
create or replace function public.thaayam_reagir(p_code text, p_jeton uuid, p_texte text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_place integer;
  v_n     integer;
begin
  if p_texte is null or not (p_texte = any (array['👏', '😂', '😮', '😡', '🔥', '🙏',
      'Bien joué !', 'Pas de chance !', 'Vite !', 'Bravo !', 'Oh non !', 'Merci !'])) then
    raise exception 'Message non autorisé';
  end if;
  select place into v_place from thaayam_jetons where code = p_code and jeton = p_jeton;
  if v_place is null then raise exception 'Tu ne fais pas partie de cette partie'; end if;
  select coalesce((reaction ->> 'n')::int, 0) + 1 into v_n from thaayam_parties
   where code = p_code and (reaction_le is null or reaction_le < now() - interval '1 second') for update;
  if not found then raise exception 'Doucement : un message par seconde'; end if;
  update thaayam_parties
     set reaction = jsonb_build_object('place', v_place, 'texte', p_texte, 'n', v_n),
         reaction_le = now()
   where code = p_code;
end $$;


-- =====================================================================
-- Amis, invitations, classement et notifications
-- =====================================================================

-- Vérifie le couple (identifiant, secret) d'un profil (usage interne).
create or replace function public.thaayam_moi(p_joueur uuid, p_secret uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if p_joueur is null or not exists (select 1 from thaayam_joueurs where id = p_joueur and secret = p_secret) then
    raise exception 'Profil inconnu';
  end if;
end $$;

-- Crée le profil de l'appareil (ou met à jour son pseudo) : renvoie { id, secret, code_ami }
create or replace function public.thaayam_profil(p_joueur uuid, p_secret uuid, p_pseudo text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_nom  text := left(btrim(coalesce(p_pseudo, '')), 20);
  v_j    thaayam_joueurs%rowtype;
  v_code text;
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  if v_nom = '' then raise exception 'Pseudo obligatoire'; end if;
  select * into v_j from thaayam_joueurs where id = p_joueur and secret = p_secret;
  if found then
    update thaayam_joueurs set pseudo = v_nom, vu_le = now() where id = v_j.id;
    return jsonb_build_object('id', v_j.id, 'secret', v_j.secret, 'code_ami', v_j.code_ami);
  end if;
  loop
    v_code := '';
    for i in 1..6 loop
      v_code := v_code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from thaayam_joueurs where code_ami = v_code);
  end loop;
  insert into thaayam_joueurs (code_ami, pseudo) values (v_code, v_nom) returning * into v_j;
  return jsonb_build_object('id', v_j.id, 'secret', v_j.secret, 'code_ami', v_j.code_ami);
end $$;

-- Relie la place d'un joueur dans une partie à son profil (pour le classement et les notifications)
create or replace function public.thaayam_lier(p_code text, p_jeton uuid, p_joueur uuid, p_secret uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  perform thaayam_moi(p_joueur, p_secret);
  update thaayam_jetons set joueur = p_joueur where code = p_code and jeton = p_jeton;
  delete from thaayam_invitations where pour = p_joueur and code = p_code;
end $$;

-- Ajoute un ami avec son code ami (l'amitié va dans les deux sens)
create or replace function public.thaayam_ajouter_ami(p_joueur uuid, p_secret uuid, p_code_ami text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_ami thaayam_joueurs%rowtype;
begin
  perform thaayam_moi(p_joueur, p_secret);
  select * into v_ami from thaayam_joueurs where code_ami = upper(btrim(coalesce(p_code_ami, '')));
  if not found then raise exception 'Code ami introuvable'; end if;
  if v_ami.id = p_joueur then raise exception 'C''est ton propre code ami'; end if;
  if (select count(*) from thaayam_amis where joueur = p_joueur) >= 50 then
    raise exception 'Trop d''amis (50 au maximum)';
  end if;
  insert into thaayam_amis (joueur, ami) values (p_joueur, v_ami.id), (v_ami.id, p_joueur) on conflict do nothing;
  return jsonb_build_object('id', v_ami.id, 'pseudo', v_ami.pseudo);
end $$;

create or replace function public.thaayam_retirer_ami(p_joueur uuid, p_secret uuid, p_ami uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  perform thaayam_moi(p_joueur, p_secret);
  delete from thaayam_amis where (joueur = p_joueur and ami = p_ami) or (joueur = p_ami and ami = p_joueur);
end $$;

-- Invite un ami dans une partie en attente
create or replace function public.thaayam_inviter(p_joueur uuid, p_secret uuid, p_ami uuid, p_code text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  perform thaayam_moi(p_joueur, p_secret);
  if not exists (select 1 from thaayam_amis where joueur = p_joueur and ami = p_ami) then
    raise exception 'Ce joueur n''est pas dans tes amis';
  end if;
  if not exists (select 1 from thaayam_parties where code = p_code and statut = 'attente') then
    raise exception 'La partie a déjà commencé';
  end if;
  if not exists (select 1 from thaayam_jetons where code = p_code and joueur = p_joueur) then
    raise exception 'Tu ne fais pas partie de cette partie';
  end if;
  insert into thaayam_invitations (pour, code, de) values (p_ami, p_code, p_joueur) on conflict do nothing;
end $$;

-- Tout ce qu'affiche l'accueil : amis, invitations reçues, classement (moi + mes amis)
create or replace function public.thaayam_social(p_joueur uuid, p_secret uuid)
returns jsonb
language plpgsql security definer set search_path = public
as $$
begin
  perform thaayam_moi(p_joueur, p_secret);
  update thaayam_joueurs set vu_le = now() where id = p_joueur;
  return jsonb_build_object(
    'amis', coalesce((
      select jsonb_agg(jsonb_build_object('id', j.id, 'pseudo', j.pseudo, 'code_ami', j.code_ami, 'vu_le', j.vu_le)
                       order by lower(j.pseudo))
        from thaayam_amis a join thaayam_joueurs j on j.id = a.ami
       where a.joueur = p_joueur), '[]'::jsonb),
    'invitations', coalesce((
      select jsonb_agg(jsonb_build_object('code', i.code, 'de', j.pseudo, 'cree_le', i.cree_le) order by i.cree_le desc)
        from thaayam_invitations i
        join thaayam_joueurs j on j.id = i.de
        join thaayam_parties p on p.code = i.code
       where i.pour = p_joueur and p.statut = 'attente'), '[]'::jsonb),
    -- Parties en cours de mes amis (à regarder), sauf celles où je joue
    'en_direct', coalesce((
      select jsonb_agg(jsonb_build_object('code', x.code, 'amis', x.amis, 'joueurs', x.nb) order by x.maj_le desc)
        from (select p.code, p.maj_le, jsonb_array_length(p.joueurs) as nb, jsonb_agg(distinct j.pseudo) as amis
                from thaayam_parties p
                join thaayam_jetons tj on tj.code = p.code
                join thaayam_amis a on a.joueur = p_joueur and a.ami = tj.joueur
                join thaayam_joueurs j on j.id = tj.joueur
               where p.statut = 'en_cours' and p.maj_le > now() - interval '6 hours'
                 and not exists (select 1 from thaayam_jetons m where m.code = p.code and m.joueur = p_joueur)
               group by p.code, p.maj_le, p.joueurs
               order by p.maj_le desc limit 10) x), '[]'::jsonb),
    'classement', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', x.id, 'pseudo', x.pseudo, 'moi', x.id = p_joueur, 'cote', x.cote,
               'parties', (select count(*) from thaayam_resultats r where r.joueur = x.id),
               'victoires', (select count(*) from thaayam_resultats r where r.joueur = x.id and r.gagne)))
        from (select id, pseudo, cote from thaayam_joueurs where id = p_joueur
              union
              select j.id, j.pseudo, j.cote from thaayam_amis a join thaayam_joueurs j on j.id = a.ami where a.joueur = p_joueur) x
    ), '[]'::jsonb)
  );
end $$;

-- Abonnement aux notifications d'un appareil (p_abonnement null = se désabonner)
create or replace function public.thaayam_abonner(p_joueur uuid, p_secret uuid, p_appareil text, p_type text,
                                                  p_abonnement jsonb, p_langue text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  perform thaayam_moi(p_joueur, p_secret);
  if p_abonnement is null then
    delete from thaayam_notifs where joueur = p_joueur and appareil = p_appareil;
    return;
  end if;
  if p_type not in ('web', 'expo', 'fcm') or pg_column_size(p_abonnement) > 4000 or length(coalesce(p_appareil, '')) not between 1 and 64 then
    raise exception 'Abonnement invalide';
  end if;
  insert into thaayam_notifs (joueur, appareil, type, abonnement, langue)
    values (p_joueur, p_appareil, p_type, p_abonnement, coalesce(nullif(left(p_langue, 5), ''), 'fr'))
    on conflict (joueur, appareil) do update
      set type = excluded.type, abonnement = excluded.abonnement, langue = excluded.langue, maj_le = now();
end $$;

-- Clé publique des notifications web (créée par la fonction Edge au premier envoi)
create or replace function public.thaayam_cle_notifs()
returns text
language sql security definer set search_path = public
as $$ select valeur from thaayam_config where cle = 'vapid_public' $$;

-- Réglages du notificateur (adresse de la fonction Edge et secret partagé), créés une fois
insert into public.thaayam_config (cle, valeur) values
  ('url_notifier', 'https://zxhxevucpuudknyfidla.supabase.co/functions/v1/thaayam-notifier'),
  ('secret_notifier', gen_random_uuid()::text)
on conflict (cle) do nothing;

-- Appelle la fonction Edge « thaayam-notifier » (extension pg_net). Ne bloque jamais le jeu.
create or replace function public.thaayam_envoyer_notif(p_corps jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_url    text;
  v_secret text;
begin
  select valeur into v_url from thaayam_config where cle = 'url_notifier';
  select valeur into v_secret from thaayam_config where cle = 'secret_notifier';
  if v_url is null or v_secret is null then return; end if;
  if not exists (select 1 from pg_extension where extname = 'pg_net') then return; end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3)'
    using v_url, p_corps, jsonb_build_object('Content-Type', 'application/json', 'x-thaayam', v_secret);
exception when others then
  raise notice 'Notification non envoyée : %', sqlerrm;
end $$;

-- « C'est ton tour » : quand le tour passe à un autre joueur
create or replace function public.thaayam_trig_tour()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_tour   integer;
  v_joueur uuid;
begin
  if new.statut <> 'en_cours' or new.etat is null then return new; end if;
  v_tour := (new.etat ->> 'tour')::int;
  if old.statut = 'en_cours' and old.etat is not null and (old.etat ->> 'tour')::int = v_tour then return new; end if;
  select joueur into v_joueur from thaayam_jetons where code = new.code and place = v_tour;
  if v_joueur is null or not exists (select 1 from thaayam_notifs where joueur = v_joueur) then return new; end if;
  perform thaayam_envoyer_notif(jsonb_build_object('type', 'tour', 'joueur', v_joueur, 'code', new.code));
  return new;
end $$;
drop trigger if exists thaayam_tour on public.thaayam_parties;
create trigger thaayam_tour after update on public.thaayam_parties
  for each row execute function public.thaayam_trig_tour();

-- « X t'invite » : quand un ami envoie une invitation
create or replace function public.thaayam_trig_invitation()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if exists (select 1 from thaayam_notifs where joueur = new.pour) then
    perform thaayam_envoyer_notif(jsonb_build_object('type', 'invitation', 'joueur', new.pour, 'code', new.code, 'de', new.de));
  end if;
  return new;
end $$;
drop trigger if exists thaayam_invitation on public.thaayam_invitations;
create trigger thaayam_invitation after insert on public.thaayam_invitations
  for each row execute function public.thaayam_trig_invitation();

-- Extension pg_net (envoi des notifications). Si elle n'est pas disponible, le jeu marche quand même.
do $$
begin
  create extension if not exists pg_net;
exception when others then
  raise notice 'pg_net non activée : %', sqlerrm;
end $$;

revoke all on function public.thaayam_menage() from public, anon, authenticated;
revoke all on function public.thaayam_creer(jsonb, text) from public;
revoke all on function public.thaayam_rejoindre(text, text) from public;
revoke all on function public.thaayam_demarrer(text, uuid, jsonb) from public;
revoke all on function public.thaayam_jouer(text, uuid, integer, jsonb) from public;
revoke all on function public.thaayam_revanche(text, uuid) from public;
revoke all on function public.thaayam_reagir(text, uuid, text) from public;
grant execute on function public.thaayam_creer(jsonb, text) to anon, authenticated;
grant execute on function public.thaayam_rejoindre(text, text) to anon, authenticated;
grant execute on function public.thaayam_demarrer(text, uuid, jsonb) to anon, authenticated;
grant execute on function public.thaayam_jouer(text, uuid, integer, jsonb) to anon, authenticated;
grant execute on function public.thaayam_revanche(text, uuid) to anon, authenticated;
grant execute on function public.thaayam_reagir(text, uuid, text) to anon, authenticated;
revoke all on function public.thaayam_moi(uuid, uuid) from public, anon, authenticated;
revoke all on function public.thaayam_envoyer_notif(jsonb) from public, anon, authenticated;
revoke all on function public.thaayam_trig_tour() from public, anon, authenticated;
revoke all on function public.thaayam_trig_invitation() from public, anon, authenticated;
revoke all on function public.thaayam_profil(uuid, uuid, text) from public;
revoke all on function public.thaayam_lier(text, uuid, uuid, uuid) from public;
revoke all on function public.thaayam_ajouter_ami(uuid, uuid, text) from public;
revoke all on function public.thaayam_retirer_ami(uuid, uuid, uuid) from public;
revoke all on function public.thaayam_inviter(uuid, uuid, uuid, text) from public;
revoke all on function public.thaayam_social(uuid, uuid) from public;
revoke all on function public.thaayam_abonner(uuid, uuid, text, text, jsonb, text) from public;
revoke all on function public.thaayam_cle_notifs() from public;
grant execute on function public.thaayam_profil(uuid, uuid, text) to anon, authenticated;
grant execute on function public.thaayam_lier(text, uuid, uuid, uuid) to anon, authenticated;
grant execute on function public.thaayam_ajouter_ami(uuid, uuid, text) to anon, authenticated;
grant execute on function public.thaayam_retirer_ami(uuid, uuid, uuid) to anon, authenticated;
grant execute on function public.thaayam_inviter(uuid, uuid, uuid, text) to anon, authenticated;
grant execute on function public.thaayam_social(uuid, uuid) to anon, authenticated;
grant execute on function public.thaayam_abonner(uuid, uuid, text, text, jsonb, text) to anon, authenticated;
grant execute on function public.thaayam_cle_notifs() to anon, authenticated;

-- Temps réel : les autres joueurs voient chaque coup instantanément.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'thaayam_parties'
  ) then
    alter publication supabase_realtime add table public.thaayam_parties;
  end if;
end $$;

-- Ménage chaque nuit (3 h 17) si l'extension pg_cron est activée
-- (Supabase : Database → Extensions → pg_cron). Sinon, rien ne se passe :
-- le ménage se fait quand même à chaque création de partie.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('thaayam-menage', '17 3 * * *', 'select public.thaayam_menage()');
  end if;
exception when others then
  raise notice 'Ménage de nuit non programmé : %', sqlerrm;
end $$;

-- =====================================================================
-- Discussion pendant la partie (messages écrits et emojis)
-- =====================================================================
create table if not exists public.thaayam_messages (
  id      bigint generated always as identity primary key,
  code    text not null references public.thaayam_parties(code) on delete cascade,
  place   integer not null,
  texte   text not null check (char_length(texte) between 1 and 300),
  cree_le timestamptz not null default now()
);
create index if not exists thaayam_messages_code on public.thaayam_messages (code, id);
alter table public.thaayam_messages enable row level security;
-- Lecture ouverte à qui connaît le code de la partie (comme la partie elle-même) ; écriture par la fonction seulement
drop policy if exists thaayam_messages_lecture on public.thaayam_messages;
create policy thaayam_messages_lecture on public.thaayam_messages for select to anon, authenticated using (true);
revoke all on public.thaayam_messages from anon, authenticated;
grant select on public.thaayam_messages to anon, authenticated;

-- Écrire un message : seulement un joueur de la partie, au plus un message par seconde.
-- On garde les 200 derniers messages de chaque partie.
create or replace function public.thaayam_ecrire(p_code text, p_jeton uuid, p_texte text)
returns bigint
language plpgsql security definer set search_path = public
as $$
declare
  v_place integer;
  v_texte text := left(btrim(regexp_replace(coalesce(p_texte, ''), '[[:cntrl:]]', ' ', 'g')), 300);
  v_id    bigint;
begin
  if v_texte = '' then raise exception 'Message vide'; end if;
  select place into v_place from thaayam_jetons where code = p_code and jeton = p_jeton;
  if v_place is null then raise exception 'Tu ne fais pas partie de cette partie'; end if;
  if exists (select 1 from thaayam_messages where code = p_code and place = v_place and cree_le > now() - interval '1 second') then
    raise exception 'Doucement : un message par seconde';
  end if;
  insert into thaayam_messages (code, place, texte) values (p_code, v_place, v_texte) returning id into v_id;
  delete from thaayam_messages where code = p_code and id <= v_id - 200;
  return v_id;
end $$;
revoke all on function public.thaayam_ecrire(text, uuid, text) from public;
grant execute on function public.thaayam_ecrire(text, uuid, text) to anon, authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') and not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'thaayam_messages'
  ) then
    alter publication supabase_realtime add table public.thaayam_messages;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Partie du jour : même dés pour tous ; résultat du premier essai de chaque joueur, classement entre amis.
-- ---------------------------------------------------------------------
create table if not exists public.thaayam_jour (
  joueur  uuid not null references public.thaayam_joueurs(id) on delete cascade,
  jour    date not null,
  gagne   boolean not null,
  lancers integer not null check (lancers between 1 and 5000),
  cree_le timestamptz not null default now(),
  primary key (joueur, jour)
);
alter table public.thaayam_jour enable row level security;
revoke all on public.thaayam_jour from anon, authenticated;

create or replace function public.thaayam_noter_jour(p_joueur uuid, p_secret uuid, p_jour date, p_gagne boolean, p_lancers integer)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  perform thaayam_moi(p_joueur, p_secret);
  -- Le jour du joueur peut différer d'un jour de celui du serveur (fuseaux horaires)
  if p_jour is null or p_jour not between current_date - 1 and current_date + 1 then raise exception 'Jour invalide'; end if;
  if p_lancers is null or p_lancers not between 1 and 5000 then raise exception 'Résultat invalide'; end if;
  insert into thaayam_jour (joueur, jour, gagne, lancers) values (p_joueur, p_jour, coalesce(p_gagne, false), p_lancers)
    on conflict do nothing; -- seul le premier essai compte
  if found then
    perform thaayam_saison_ajouter(p_joueur, case when p_gagne then 5 else 1 end, coalesce(p_gagne, false), false);
  end if;
end $$;

create or replace function public.thaayam_jour_classement(p_joueur uuid, p_secret uuid, p_jour date)
returns jsonb
language plpgsql security definer set search_path = public
as $$
begin
  perform thaayam_moi(p_joueur, p_secret);
  return coalesce((
    select jsonb_agg(jsonb_build_object('pseudo', j.pseudo, 'moi', j.id = p_joueur, 'gagne', r.gagne, 'lancers', r.lancers))
      from thaayam_jour r join thaayam_joueurs j on j.id = r.joueur
     where r.jour = p_jour
       and (r.joueur = p_joueur or r.joueur in (select ami from thaayam_amis where joueur = p_joueur))
  ), '[]'::jsonb);
end $$;

revoke all on function public.thaayam_noter_jour(uuid, uuid, date, boolean, integer) from public;
revoke all on function public.thaayam_jour_classement(uuid, uuid, date) from public;
grant execute on function public.thaayam_noter_jour(uuid, uuid, date, boolean, integer) to anon, authenticated;
grant execute on function public.thaayam_jour_classement(uuid, uuid, date) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Tournoi entre amis : 4 ou 8 joueurs, élimination directe, chaque match = une partie en ligne à 2.
-- ---------------------------------------------------------------------
create table if not exists public.thaayam_tournois (
  code     text primary key,
  createur uuid not null references public.thaayam_joueurs(id) on delete cascade,
  taille   integer not null check (taille in (4, 8)),
  regles   jsonb not null,
  statut   text not null default 'inscription' check (statut in ('inscription', 'en_cours', 'fini')),
  gagnant  uuid references public.thaayam_joueurs(id) on delete set null,
  cree_le  timestamptz not null default now()
);
create table if not exists public.thaayam_tournoi_joueurs (
  code    text not null references public.thaayam_tournois(code) on delete cascade,
  joueur  uuid not null references public.thaayam_joueurs(id) on delete cascade,
  entre_le timestamptz not null default now(),
  primary key (code, joueur)
);
create table if not exists public.thaayam_tournoi_matchs (
  code    text not null references public.thaayam_tournois(code) on delete cascade,
  tour    integer not null,
  numero  integer not null,
  j1      uuid references public.thaayam_joueurs(id) on delete set null,
  j2      uuid references public.thaayam_joueurs(id) on delete set null,
  partie  text,
  gagnant uuid references public.thaayam_joueurs(id) on delete set null,
  primary key (code, tour, numero)
);
create index if not exists thaayam_tournoi_matchs_partie on public.thaayam_tournoi_matchs (partie);
alter table public.thaayam_tournois enable row level security;
alter table public.thaayam_tournoi_joueurs enable row level security;
alter table public.thaayam_tournoi_matchs enable row level security;
revoke all on public.thaayam_tournois, public.thaayam_tournoi_joueurs, public.thaayam_tournoi_matchs from anon, authenticated;

create or replace function public.thaayam_tournoi_creer(p_joueur uuid, p_secret uuid, p_taille integer, p_regles jsonb)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_code text;
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  perform thaayam_moi(p_joueur, p_secret);
  if p_taille not in (4, 8) then raise exception 'Taille invalide'; end if;
  if p_regles is null or jsonb_typeof(p_regles) <> 'object' or pg_column_size(p_regles) > 4000 then raise exception 'Règles invalides'; end if;
  if (select count(*) from thaayam_tournois where createur = p_joueur and statut <> 'fini') >= 3 then
    raise exception 'Trop de tournois en cours';
  end if;
  loop
    v_code := 'T';
    for i in 1..5 loop v_code := v_code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1); end loop;
    exit when not exists (select 1 from thaayam_tournois where code = v_code);
  end loop;
  insert into thaayam_tournois (code, createur, taille, regles) values (v_code, p_joueur, p_taille, p_regles);
  insert into thaayam_tournoi_joueurs (code, joueur) values (v_code, p_joueur);
  return v_code;
end $$;

create or replace function public.thaayam_tournoi_rejoindre(p_joueur uuid, p_secret uuid, p_code text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_t thaayam_tournois%rowtype;
begin
  perform thaayam_moi(p_joueur, p_secret);
  select * into v_t from thaayam_tournois where code = upper(btrim(p_code)) for update;
  if not found then raise exception 'Tournoi introuvable'; end if;
  if exists (select 1 from thaayam_tournoi_joueurs where code = v_t.code and joueur = p_joueur) then return; end if;
  if v_t.statut <> 'inscription' then raise exception 'Le tournoi a déjà commencé'; end if;
  if (select count(*) from thaayam_tournoi_joueurs where code = v_t.code) >= v_t.taille then raise exception 'Le tournoi est complet'; end if;
  insert into thaayam_tournoi_joueurs (code, joueur) values (v_t.code, p_joueur);
end $$;

create or replace function public.thaayam_tournoi_demarrer(p_joueur uuid, p_secret uuid, p_code text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_t thaayam_tournois%rowtype;
  v_ids uuid[];
  i integer;
begin
  perform thaayam_moi(p_joueur, p_secret);
  select * into v_t from thaayam_tournois where code = p_code for update;
  if not found then raise exception 'Tournoi introuvable'; end if;
  if v_t.createur <> p_joueur then raise exception 'Seul le créateur peut lancer le tournoi'; end if;
  if v_t.statut <> 'inscription' then return; end if;
  select array_agg(joueur order by random()) into v_ids from thaayam_tournoi_joueurs where code = p_code;
  if coalesce(array_length(v_ids, 1), 0) <> v_t.taille then raise exception 'Il manque des joueurs'; end if;
  for i in 1..(v_t.taille / 2) loop
    insert into thaayam_tournoi_matchs (code, tour, numero, j1, j2) values (p_code, 1, i, v_ids[2 * i - 1], v_ids[2 * i]);
  end loop;
  update thaayam_tournois set statut = 'en_cours' where code = p_code;
end $$;

-- Associe la partie en ligne créée pour mon match (la première créée est gardée) ; renvoie le code de la partie du match.
create or replace function public.thaayam_tournoi_lier(p_joueur uuid, p_secret uuid, p_code text, p_partie text)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_m thaayam_tournoi_matchs%rowtype;
begin
  perform thaayam_moi(p_joueur, p_secret);
  select * into v_m from thaayam_tournoi_matchs
   where code = p_code and gagnant is null and (j1 = p_joueur or j2 = p_joueur)
   order by tour desc limit 1 for update;
  if not found then raise exception 'Pas de match à jouer'; end if;
  if v_m.partie is null and exists (select 1 from thaayam_parties where code = p_partie) then
    update thaayam_tournoi_matchs set partie = p_partie where code = v_m.code and tour = v_m.tour and numero = v_m.numero;
    return p_partie;
  end if;
  return v_m.partie;
end $$;

-- Fin d'une partie en ligne : si c'est un match de tournoi, le gagnant passe au tour suivant (appelée par thaayam_jouer).
create or replace function public.thaayam_tournoi_fin(p_partie text, p_gagnant integer)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_m thaayam_tournoi_matchs%rowtype;
  v_g uuid;
  v_restants integer;
  v_gagnants uuid[];
  i integer;
begin
  select * into v_m from thaayam_tournoi_matchs where partie = p_partie and gagnant is null for update;
  if not found then return; end if;
  select joueur into v_g from thaayam_jetons where code = p_partie and place = p_gagnant;
  if v_g is null or v_g not in (v_m.j1, v_m.j2) then return; end if; -- partie jouée par d'autres : ignorée
  update thaayam_tournoi_matchs set gagnant = v_g where code = v_m.code and tour = v_m.tour and numero = v_m.numero;
  select count(*) into v_restants from thaayam_tournoi_matchs where code = v_m.code and tour = v_m.tour and gagnant is null;
  if v_restants > 0 then return; end if;
  select array_agg(gagnant order by numero) into v_gagnants from thaayam_tournoi_matchs where code = v_m.code and tour = v_m.tour;
  if array_length(v_gagnants, 1) = 1 then
    update thaayam_tournois set statut = 'fini', gagnant = v_gagnants[1] where code = v_m.code;
    return;
  end if;
  for i in 1..(array_length(v_gagnants, 1) / 2) loop
    insert into thaayam_tournoi_matchs (code, tour, numero, j1, j2) values (v_m.code, v_m.tour + 1, i, v_gagnants[2 * i - 1], v_gagnants[2 * i])
      on conflict do nothing;
  end loop;
end $$;

-- État d'un tournoi (pour un de ses joueurs) : joueurs, matchs, mon match à jouer.
create or replace function public.thaayam_tournoi_etat(p_joueur uuid, p_secret uuid, p_code text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_t thaayam_tournois%rowtype;
begin
  perform thaayam_moi(p_joueur, p_secret);
  select * into v_t from thaayam_tournois where code = upper(btrim(p_code));
  if not found then raise exception 'Tournoi introuvable'; end if;
  if not exists (select 1 from thaayam_tournoi_joueurs where code = v_t.code and joueur = p_joueur) then
    raise exception 'Tu ne fais pas partie de ce tournoi';
  end if;
  return jsonb_build_object(
    'code', v_t.code, 'taille', v_t.taille, 'statut', v_t.statut, 'regles', v_t.regles,
    'createur', v_t.createur = p_joueur,
    'gagnant', (select pseudo from thaayam_joueurs where id = v_t.gagnant),
    'joueurs', coalesce((select jsonb_agg(jsonb_build_object('pseudo', j.pseudo, 'moi', j.id = p_joueur) order by tj.entre_le)
        from thaayam_tournoi_joueurs tj join thaayam_joueurs j on j.id = tj.joueur where tj.code = v_t.code), '[]'::jsonb),
    'matchs', coalesce((select jsonb_agg(jsonb_build_object(
        'tour', m.tour, 'numero', m.numero,
        'j1', (select pseudo from thaayam_joueurs where id = m.j1), 'j2', (select pseudo from thaayam_joueurs where id = m.j2),
        'gagnant', (select pseudo from thaayam_joueurs where id = m.gagnant),
        'moi', p_joueur in (m.j1, m.j2), 'partie', case when p_joueur in (m.j1, m.j2) then m.partie end,
        'aJouer', p_joueur in (m.j1, m.j2) and m.gagnant is null) order by m.tour, m.numero)
      from thaayam_tournoi_matchs m where m.code = v_t.code), '[]'::jsonb));
end $$;

-- Mes tournois (pas encore finis, ou finis depuis moins de 7 jours).
create or replace function public.thaayam_mes_tournois(p_joueur uuid, p_secret uuid)
returns jsonb
language plpgsql security definer set search_path = public
as $$
begin
  perform thaayam_moi(p_joueur, p_secret);
  return coalesce((select jsonb_agg(jsonb_build_object('code', t.code, 'statut', t.statut, 'taille', t.taille,
      'joueurs', (select count(*) from thaayam_tournoi_joueurs x where x.code = t.code)) order by t.cree_le desc)
    from thaayam_tournois t join thaayam_tournoi_joueurs tj on tj.code = t.code and tj.joueur = p_joueur
   where t.statut <> 'fini' or t.cree_le > now() - interval '7 days'), '[]'::jsonb);
end $$;

revoke all on function public.thaayam_tournoi_creer(uuid, uuid, integer, jsonb) from public;
revoke all on function public.thaayam_tournoi_rejoindre(uuid, uuid, text) from public;
revoke all on function public.thaayam_tournoi_demarrer(uuid, uuid, text) from public;
revoke all on function public.thaayam_tournoi_lier(uuid, uuid, text, text) from public;
revoke all on function public.thaayam_tournoi_fin(text, integer) from public, anon, authenticated;
revoke all on function public.thaayam_tournoi_etat(uuid, uuid, text) from public;
revoke all on function public.thaayam_mes_tournois(uuid, uuid) from public;
grant execute on function public.thaayam_tournoi_creer(uuid, uuid, integer, jsonb) to anon, authenticated;
grant execute on function public.thaayam_tournoi_rejoindre(uuid, uuid, text) to anon, authenticated;
grant execute on function public.thaayam_tournoi_demarrer(uuid, uuid, text) to anon, authenticated;
grant execute on function public.thaayam_tournoi_lier(uuid, uuid, text, text) to anon, authenticated;
grant execute on function public.thaayam_tournoi_etat(uuid, uuid, text) to anon, authenticated;
grant execute on function public.thaayam_mes_tournois(uuid, uuid) to anon, authenticated;


-- ---------------------------------------------------------------- partager une partie terminée (lien « revoir »)
create table if not exists public.thaayam_partages (
  code    text primary key,
  etat    jsonb not null,
  joueur  uuid references public.thaayam_joueurs(id) on delete cascade,
  cree_le timestamptz not null default now()
);
alter table public.thaayam_partages enable row level security;
revoke all on public.thaayam_partages from anon, authenticated;

create or replace function public.thaayam_partager(p_joueur uuid, p_secret uuid, p_etat jsonb)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_code text;
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  perform thaayam_moi(p_joueur, p_secret);
  if p_etat is null or jsonb_typeof(p_etat) <> 'object' or p_etat->>'phase' <> 'fini'
     or jsonb_typeof(p_etat->'histo') <> 'array' then raise exception 'Partie invalide'; end if;
  if pg_column_size(p_etat) > 300000 then raise exception 'Partie trop longue'; end if;
  if (select count(*) from thaayam_partages where joueur = p_joueur and cree_le > now() - interval '1 day') >= 30 then
    raise exception 'Trop de partages aujourd''hui';
  end if;
  delete from thaayam_partages where cree_le < now() - interval '180 days';
  loop
    v_code := 'R';
    for i in 1..6 loop v_code := v_code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1); end loop;
    exit when not exists (select 1 from thaayam_partages where code = v_code);
  end loop;
  insert into thaayam_partages (code, etat, joueur) values (v_code, p_etat, p_joueur);
  return v_code;
end $$;

create or replace function public.thaayam_partage(p_code text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v jsonb;
begin
  select etat into v from thaayam_partages where code = upper(btrim(coalesce(p_code, '')));
  if not found then raise exception 'Partage introuvable'; end if;
  return v;
end $$;

revoke all on function public.thaayam_partager(uuid, uuid, jsonb) from public;
revoke all on function public.thaayam_partage(text) from public;
grant execute on function public.thaayam_partager(uuid, uuid, jsonb) to anon, authenticated;
grant execute on function public.thaayam_partage(text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Supprimer mes données en ligne (exigé par Google Play) : profil, amis, invitations, résultats,
-- notifications, parties du jour, parties partagées. Les tournois que j'ai créés passent à un autre
-- participant (sinon ils sont supprimés). Les parties en cours gardent seulement le pseudo affiché,
-- effacé avec elles par thaayam_menage.
-- ---------------------------------------------------------------------
create or replace function public.thaayam_supprimer(p_joueur uuid, p_secret uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  perform thaayam_moi(p_joueur, p_secret);
  update thaayam_tournois t
     set createur = (select tj.joueur from thaayam_tournoi_joueurs tj
                      where tj.code = t.code and tj.joueur <> p_joueur order by tj.joueur limit 1)
   where t.createur = p_joueur
     and exists (select 1 from thaayam_tournoi_joueurs tj where tj.code = t.code and tj.joueur <> p_joueur);
  delete from thaayam_joueurs where id = p_joueur;
end $$;
revoke all on function public.thaayam_supprimer(uuid, uuid) from public;
grant execute on function public.thaayam_supprimer(uuid, uuid) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Saisons et classement mondial : une saison = un mois (UTC, « AAAA-MM »), remise à zéro chaque mois.
-- Points : partie en ligne gagnée +3, perdue +1 (au moins 2 profils dans la partie, 10 parties comptées par jour) ;
-- partie du jour (premier essai) gagnée +5, perdue +1. Badges : 1er, 2e, 3e et top 10 des saisons terminées.
-- ---------------------------------------------------------------------
create table if not exists public.thaayam_saisons (
  joueur       uuid not null references public.thaayam_joueurs(id) on delete cascade,
  saison       text not null check (saison ~ '^\d{4}-\d{2}$'),
  points       integer not null default 0,
  victoires    integer not null default 0,
  parties      integer not null default 0,
  jour         date,
  parties_jour integer not null default 0,
  maj_le       timestamptz not null default now(),
  primary key (joueur, saison)
);
create index if not exists thaayam_saisons_rang on public.thaayam_saisons (saison, points desc, victoires desc, maj_le);
alter table public.thaayam_saisons enable row level security;
revoke all on public.thaayam_saisons from anon, authenticated;

create or replace function public.thaayam_saison_actuelle()
returns text
language sql stable
as $$ select to_char(now() at time zone 'utc', 'YYYY-MM') $$;

-- Ajoute des points de saison (usage interne). p_en_ligne : limité à 10 parties comptées par jour.
create or replace function public.thaayam_saison_ajouter(p_joueur uuid, p_points integer, p_victoire boolean, p_en_ligne boolean)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_s   text := thaayam_saison_actuelle();
  v_auj date := (now() at time zone 'utc')::date;
  v_n   integer;
begin
  if p_joueur is null then return; end if;
  insert into thaayam_saisons (joueur, saison) values (p_joueur, v_s) on conflict do nothing;
  if p_en_ligne then
    select case when jour = v_auj then parties_jour else 0 end into v_n
      from thaayam_saisons where joueur = p_joueur and saison = v_s for update;
    if v_n >= 10 then return; end if;
    update thaayam_saisons set jour = v_auj, parties_jour = v_n + 1 where joueur = p_joueur and saison = v_s;
  end if;
  update thaayam_saisons
     set points = points + p_points,
         victoires = victoires + case when p_victoire then 1 else 0 end,
         parties = parties + 1,
         maj_le = now()
   where joueur = p_joueur and saison = v_s;
end $$;
revoke all on function public.thaayam_saison_ajouter(uuid, integer, boolean, boolean) from public, anon, authenticated;

-- Fin d'une partie en ligne : points de saison de chaque joueur qui a un profil (appelé par thaayam_jouer).
create or replace function public.thaayam_saison_partie(p_code text)
returns void
language plpgsql security definer set search_path = public
as $$
declare r record;
begin
  if (select count(*) from thaayam_resultats where code = p_code) < 2 then return; end if;
  for r in select joueur, gagne from thaayam_resultats where code = p_code loop
    perform thaayam_saison_ajouter(r.joueur, case when r.gagne then 3 else 1 end, r.gagne, true);
  end loop;
end $$;
revoke all on function public.thaayam_saison_partie(text) from public, anon, authenticated;

-- Classement d'une saison (par défaut la saison en cours) : 50 premiers, ma place, nombre de joueurs, mes badges.
create or replace function public.thaayam_saison(p_joueur uuid, p_secret uuid, p_saison text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_s text := coalesce(nullif(p_saison, ''), thaayam_saison_actuelle());
begin
  perform thaayam_moi(p_joueur, p_secret);
  if v_s !~ '^\d{4}-\d{2}$' then raise exception 'Saison invalide'; end if;
  return (
    with c as (
      select s.joueur, j.pseudo, s.points, s.victoires, s.parties,
             row_number() over (order by s.points desc, s.victoires desc, s.maj_le, s.joueur) as rang
        from thaayam_saisons s join thaayam_joueurs j on j.id = s.joueur
       where s.saison = v_s and s.points > 0
    ), b as (
      select x.saison, x.rang from (
        select s.saison, s.joueur,
               row_number() over (partition by s.saison order by s.points desc, s.victoires desc, s.maj_le, s.joueur) as rang
          from thaayam_saisons s where s.saison < thaayam_saison_actuelle() and s.points > 0) x
       where x.joueur = p_joueur and x.rang <= 10
    )
    select jsonb_build_object(
      'saison', v_s,
      'actuelle', thaayam_saison_actuelle(),
      'total', (select count(*) from c),
      'joueurs', coalesce((select jsonb_agg(jsonb_build_object('rang', rang, 'pseudo', pseudo, 'points', points,
                    'victoires', victoires, 'parties', parties, 'moi', joueur = p_joueur) order by rang)
                    from c where rang <= 50), '[]'::jsonb),
      'moi', (select jsonb_build_object('rang', rang, 'points', points, 'victoires', victoires, 'parties', parties)
                from c where joueur = p_joueur),
      'badges', coalesce((select jsonb_agg(jsonb_build_object('saison', saison, 'rang', rang) order by saison desc) from b), '[]'::jsonb))
  );
end $$;
revoke all on function public.thaayam_saison(uuid, uuid, text) from public;
grant execute on function public.thaayam_saison(uuid, uuid, text) to anon, authenticated;
