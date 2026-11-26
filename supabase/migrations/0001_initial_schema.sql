-- ============================================================================
-- Futeboladas - Schema Inicial + Row Level Security (RLS) + RPCs Atómicas
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. Tabelas
-- ----------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  avatar_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) >= 2),
  description text,
  invite_code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 10),
  default_min_players int not null default 14 check (default_min_players >= 2),
  default_max_players int not null default 18 check (default_max_players >= default_min_players),
  default_location text,
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now()
);

create table if not exists public.group_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  nickname text,
  is_gk_only boolean not null default false,
  joined_at timestamptz not null default now(),
  unique (group_id, user_id)
);

-- Tabela ESTRITAMENTE PRIVADA para admins do grupo (níveis ocultos dos restantes)
create table if not exists public.member_ratings (
  group_member_id uuid primary key references public.group_members (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  skill_rating numeric(3, 1) not null default 5.0 check (skill_rating >= 1.0 and skill_rating <= 10.0),
  admin_notes text,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  title text not null check (char_length(trim(title)) >= 2),
  location text,
  match_at timestamptz not null,
  min_players int not null check (min_players >= 2),
  max_players int not null check (max_players >= min_players),
  confirmations_open_at timestamptz not null,
  confirmations_close_at timestamptz not null check (
    confirmations_close_at > confirmations_open_at
    and confirmations_close_at <= match_at
  ),
  status text not null default 'scheduled' check (
    status in ('scheduled', 'teams_generated', 'completed', 'cancelled')
  ),
  team_a_name text not null default 'Equipa A',
  team_b_name text not null default 'Equipa B',
  score_a int check (score_a is null or score_a >= 0),
  score_b int check (score_b is null or score_b >= 0),
  teams_generated_at timestamptz,
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now()
);

create table if not exists public.match_participants (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete cascade,
  guest_name text,
  guest_is_gk_only boolean not null default false,
  added_by uuid not null references public.profiles (id) on delete restrict,
  status text not null default 'confirmed' check (status in ('confirmed', 'waitlist', 'declined')),
  waitlist_position int,
  team text check (team is null or team in ('A', 'B')),
  registered_at timestamptz not null default now(),
  check ((user_id is not null) <> (guest_name is not null))
);

create unique index if not exists idx_match_participants_unique_user
  on public.match_participants (match_id, user_id)
  where user_id is not null;

create index if not exists idx_match_participants_match_status
  on public.match_participants (match_id, status, waitlist_position, registered_at);

-- Tabela ESTRITAMENTE PRIVADA para níveis de jogadores convidados
create table if not exists public.guest_ratings (
  participant_id uuid primary key references public.match_participants (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  skill_rating numeric(3, 1) not null default 5.0 check (skill_rating >= 1.0 and skill_rating <= 10.0)
);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.notification_logs (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches (id) on delete cascade,
  event_type text not null check (
    event_type in ('confirmations_open', 'confirmations_closing_soon', 'teams_ready', 'waitlist_promoted')
  ),
  target_user_id uuid references public.profiles (id) on delete cascade,
  sent_at timestamptz not null default now()
);

create unique index if not exists idx_notification_logs_dedup
  on public.notification_logs (
    match_id,
    event_type,
    coalesce(target_user_id, '00000000-0000-0000-0000-000000000000'::uuid)
  );

-- ----------------------------------------------------------------------------
-- 2. Triggers Automáticos
-- ----------------------------------------------------------------------------

-- Cria perfil automaticamente quando um utilizador se regista no Supabase Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
begin
  v_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    split_part(coalesce(new.email, 'Jogador'), '@', 1)
  );

  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    v_name,
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Quando um grupo é criado, adiciona automaticamente o criador como admin
create or replace function public.handle_group_created()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.group_members (group_id, user_id, role)
  values (new.id, new.created_by, 'admin')
  on conflict (group_id, user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_group_created on public.groups;
create trigger on_group_created
  after insert on public.groups
  for each row execute function public.handle_group_created();

-- Quando um membro entra num grupo, inicializa a sua linha de avaliação privada (5.0)
create or replace function public.handle_group_member_created()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.member_ratings (group_member_id, group_id, skill_rating)
  values (new.id, new.group_id, 5.0)
  on conflict (group_member_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_group_member_created on public.group_members;
create trigger on_group_member_created
  after insert on public.group_members
  for each row execute function public.handle_group_member_created();

-- ----------------------------------------------------------------------------
-- 3. Funções Auxiliares de Segurança (RLS Helpers)
-- ----------------------------------------------------------------------------

create or replace function public.is_group_member(p_group_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.group_members
    where group_id = p_group_id and user_id = p_user_id
  );
$$;

create or replace function public.is_group_admin(p_group_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.group_members
    where group_id = p_group_id and user_id = p_user_id and role = 'admin'
  );
$$;

create or replace function public.is_match_group_member(p_match_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.matches m
    join public.group_members gm on gm.group_id = m.group_id
    where m.id = p_match_id and gm.user_id = p_user_id
  );
$$;

create or replace function public.is_match_group_admin(p_match_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.matches m
    join public.group_members gm on gm.group_id = m.group_id
    where m.id = p_match_id and gm.user_id = p_user_id and gm.role = 'admin'
  );
$$;

-- ----------------------------------------------------------------------------
-- 4. Row Level Security (RLS)
-- ----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.member_ratings enable row level security;
alter table public.matches enable row level security;
alter table public.match_participants enable row level security;
alter table public.guest_ratings enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.notification_logs enable row level security;

-- profiles: utilizadores autenticados podem ver nomes/avatares de colegas de grupo e editar o próprio perfil
create policy "profiles_select_authenticated"
  on public.profiles for select
  to authenticated
  using (
    id = auth.uid()
    or exists (
      select 1
      from public.group_members gm1
      join public.group_members gm2 on gm1.group_id = gm2.group_id
      where gm1.user_id = auth.uid() and gm2.user_id = profiles.id
    )
  );

create policy "profiles_update_self"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- groups: apenas membros veem; qualquer utilizador autenticado pode criar; só admins atualizam/apagam
create policy "groups_select_members"
  on public.groups for select
  to authenticated
  using (public.is_group_member(id, auth.uid()) or created_by = auth.uid());

create policy "groups_insert_authenticated"
  on public.groups for insert
  to authenticated
  with check (created_by = auth.uid());

create policy "groups_update_admins"
  on public.groups for update
  to authenticated
  using (public.is_group_admin(id, auth.uid()))
  with check (public.is_group_admin(id, auth.uid()));

create policy "groups_delete_admins"
  on public.groups for delete
  to authenticated
  using (public.is_group_admin(id, auth.uid()));

-- group_members: membros veem o plantel; só admins alteram papéis/flags/removem; o próprio pode sair
create policy "group_members_select_members"
  on public.group_members for select
  to authenticated
  using (public.is_group_member(group_id, auth.uid()));

create policy "group_members_update_admins"
  on public.group_members for update
  to authenticated
  using (public.is_group_admin(group_id, auth.uid()))
  with check (public.is_group_admin(group_id, auth.uid()));

create policy "group_members_delete_admin_or_self"
  on public.group_members for delete
  to authenticated
  using (public.is_group_admin(group_id, auth.uid()) or user_id = auth.uid());

-- member_ratings: EXCLUSIVO PARA ADMINS DO GRUPO (invisível para membros normais!)
create policy "member_ratings_admin_all"
  on public.member_ratings for all
  to authenticated
  using (public.is_group_admin(group_id, auth.uid()))
  with check (public.is_group_admin(group_id, auth.uid()));

-- matches: membros leem; admins criam/editam/apagam
create policy "matches_select_members"
  on public.matches for select
  to authenticated
  using (public.is_group_member(group_id, auth.uid()));

create policy "matches_insert_admins"
  on public.matches for insert
  to authenticated
  with check (public.is_group_admin(group_id, auth.uid()) and created_by = auth.uid());

create policy "matches_update_admins"
  on public.matches for update
  to authenticated
  using (public.is_group_admin(group_id, auth.uid()))
  with check (public.is_group_admin(group_id, auth.uid()));

create policy "matches_delete_admins"
  on public.matches for delete
  to authenticated
  using (public.is_group_admin(group_id, auth.uid()));

-- match_participants: membros leem; admins gerem diretamente; membros usam RPCs atómicas
create policy "match_participants_select_members"
  on public.match_participants for select
  to authenticated
  using (public.is_match_group_member(match_id, auth.uid()));

create policy "match_participants_admin_all"
  on public.match_participants for all
  to authenticated
  using (public.is_match_group_admin(match_id, auth.uid()))
  with check (public.is_match_group_admin(match_id, auth.uid()));

-- guest_ratings: EXCLUSIVO PARA ADMINS DO GRUPO
create policy "guest_ratings_admin_all"
  on public.guest_ratings for all
  to authenticated
  using (public.is_group_admin(group_id, auth.uid()))
  with check (public.is_group_admin(group_id, auth.uid()));

-- push_subscriptions: cada utilizador gere as suas subscrições
create policy "push_subscriptions_own_all"
  on public.push_subscriptions for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- notification_logs: leitura apenas por admins do grupo do jogo
create policy "notification_logs_select_admins"
  on public.notification_logs for select
  to authenticated
  using (public.is_match_group_admin(match_id, auth.uid()));

-- ----------------------------------------------------------------------------
-- 5. RPCs Atómicas (Convites + Inscrições + Lista de Espera)
-- ----------------------------------------------------------------------------

-- Pré-visualizar grupo por código de convite (antes de entrar)
create or replace function public.get_group_preview_by_invite(p_invite_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_group record;
  v_count int;
  v_is_member boolean := false;
begin
  select id, name, description
  into v_group
  from public.groups
  where invite_code = trim(p_invite_code);

  if not found then
    return null;
  end if;

  select count(*) into v_count from public.group_members where group_id = v_group.id;

  if auth.uid() is not null then
    v_is_member := public.is_group_member(v_group.id, auth.uid());
  end if;

  return jsonb_build_object(
    'id', v_group.id,
    'name', v_group.name,
    'description', v_group.description,
    'member_count', v_count,
    'is_member', v_is_member
  );
end;
$$;

-- Entrar num grupo usando código de convite
create or replace function public.join_group_by_invite(p_invite_code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_group_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Autenticação necessária.';
  end if;

  select id into v_group_id
  from public.groups
  where invite_code = trim(p_invite_code);

  if not found then
    raise exception 'Código de convite inválido.';
  end if;

  insert into public.group_members (group_id, user_id, role)
  values (v_group_id, auth.uid(), 'member')
  on conflict (group_id, user_id) do nothing;

  return v_group_id;
end;
$$;

-- Confirmar presença (ou entrar em lista de espera) de forma atómica
create or replace function public.register_for_match(p_match_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_match record;
  v_is_admin boolean;
  v_existing record;
  v_confirmed_count int;
  v_next_waitlist int;
  v_new_status text;
  v_new_pos int := null;
  v_participant_id uuid;
begin
  if v_user_id is null then
    raise exception 'Autenticação necessária.';
  end if;

  -- Lock na linha do jogo para serializar confirmações simultâneas
  select * into v_match
  from public.matches
  where id = p_match_id
  for update;

  if not found then
    raise exception 'Jogo não encontrado.';
  end if;

  if not public.is_group_member(v_match.group_id, v_user_id) then
    raise exception 'Não pertences a este grupo.';
  end if;

  v_is_admin := public.is_group_admin(v_match.group_id, v_user_id);

  if v_match.status in ('completed', 'cancelled') then
    raise exception 'Este jogo já não aceita inscrições.';
  end if;

  if v_match.status = 'teams_generated' and not v_is_admin then
    raise exception 'As equipas já foram geradas. Contacta um administrador.';
  end if;

  if not v_is_admin then
    if now() < v_match.confirmations_open_at then
      raise exception 'As confirmações ainda não abriram.';
    end if;
    if now() > v_match.confirmations_close_at then
      raise exception 'O prazo de confirmações já terminou.';
    end if;
  end if;

  select * into v_existing
  from public.match_participants
  where match_id = p_match_id and user_id = v_user_id;

  if found and v_existing.status in ('confirmed', 'waitlist') then
    return jsonb_build_object(
      'participant_id', v_existing.id,
      'status', v_existing.status,
      'waitlist_position', v_existing.waitlist_position
    );
  end if;

  select count(*) into v_confirmed_count
  from public.match_participants
  where match_id = p_match_id and status = 'confirmed';

  if v_confirmed_count < v_match.max_players then
    v_new_status := 'confirmed';
    v_new_pos := null;
  else
    v_new_status := 'waitlist';
    select coalesce(max(waitlist_position), 0) + 1 into v_next_waitlist
    from public.match_participants
    where match_id = p_match_id and status = 'waitlist';
    v_new_pos := v_next_waitlist;
  end if;

  if found then
    update public.match_participants
    set status = v_new_status,
        waitlist_position = v_new_pos,
        team = null,
        registered_at = now()
    where id = v_existing.id
    returning id into v_participant_id;
  else
    insert into public.match_participants (
      match_id, user_id, added_by, status, waitlist_position
    )
    values (
      p_match_id, v_user_id, v_user_id, v_new_status, v_new_pos
    )
    returning id into v_participant_id;
  end if;

  return jsonb_build_object(
    'participant_id', v_participant_id,
    'status', v_new_status,
    'waitlist_position', v_new_pos
  );
end;
$$;

-- Cancelar presença e promover automaticamente o próximo da lista de espera
create or replace function public.cancel_match_registration(
  p_match_id uuid,
  p_participant_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_match record;
  v_is_admin boolean;
  v_target record;
  v_confirmed_count int;
  v_promoted record;
  v_promoted_user_id uuid := null;
  v_promoted_participant_id uuid := null;
begin
  if v_user_id is null then
    raise exception 'Autenticação necessária.';
  end if;

  select * into v_match
  from public.matches
  where id = p_match_id
  for update;

  if not found then
    raise exception 'Jogo não encontrado.';
  end if;

  if not public.is_group_member(v_match.group_id, v_user_id) then
    raise exception 'Não pertences a este grupo.';
  end if;

  v_is_admin := public.is_group_admin(v_match.group_id, v_user_id);

  if v_match.status in ('completed', 'cancelled') then
    raise exception 'Este jogo já foi encerrado.';
  end if;

  if p_participant_id is null then
    select * into v_target
    from public.match_participants
    where match_id = p_match_id and user_id = v_user_id;
  else
    select * into v_target
    from public.match_participants
    where id = p_participant_id and match_id = p_match_id;
  end if;

  if not found then
    raise exception 'Inscrição não encontrada.';
  end if;

  if not v_is_admin and v_target.user_id is distinct from v_user_id then
    raise exception 'Sem permissão para remover este jogador.';
  end if;

  if not v_is_admin and (now() > v_match.confirmations_close_at or v_match.status = 'teams_generated') then
    raise exception 'As confirmações já fecharam. Avisa um administrador para cancelar.';
  end if;

  -- Convidados são removidos; membros ficam marcados como 'declined'
  if v_target.user_id is null then
    delete from public.match_participants where id = v_target.id;
  else
    update public.match_participants
    set status = 'declined',
        waitlist_position = null,
        team = null
    where id = v_target.id;
  end if;

  -- Se saiu um jogador confirmado, promove automaticamente o 1.º da lista de espera
  if v_target.status = 'confirmed' then
    select count(*) into v_confirmed_count
    from public.match_participants
    where match_id = p_match_id and status = 'confirmed';

    if v_confirmed_count < v_match.max_players then
      select * into v_promoted
      from public.match_participants
      where match_id = p_match_id and status = 'waitlist'
      order by waitlist_position asc nulls last, registered_at asc
      limit 1;

      if found then
        update public.match_participants
        set status = 'confirmed',
            waitlist_position = null
        where id = v_promoted.id;

        v_promoted_user_id := v_promoted.user_id;
        v_promoted_participant_id := v_promoted.id;
      end if;
    end if;
  end if;

  -- Reordena posições restantes da lista de espera (1, 2, 3...)
  with ranked as (
    select id, row_number() over (order by waitlist_position asc nulls last, registered_at asc) as rn
    from public.match_participants
    where match_id = p_match_id and status = 'waitlist'
  )
  update public.match_participants mp
  set waitlist_position = ranked.rn
  from ranked
  where mp.id = ranked.id;

  return jsonb_build_object(
    'cancelled_id', v_target.id,
    'promoted_user_id', v_promoted_user_id,
    'promoted_participant_id', v_promoted_participant_id
  );
end;
$$;
