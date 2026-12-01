begin;

alter table public.atendhub_team_members
  add column if not exists first_access_completed_at timestamptz,
  add column if not exists invite_last_sent_at timestamptz;

update public.atendhub_team_members as member
set first_access_completed_at = coalesce(member.updated_at, member.created_at, now())
from auth.users as auth_user
where auth_user.id = member.id
  and member.first_access_completed_at is null
  and not (
    auth_user.invited_at is not null
    and nullif(auth_user.encrypted_password, '') is null
  );

update public.atendhub_team_members as member
set invite_last_sent_at = coalesce(member.updated_at, member.created_at, now())
from auth.users as auth_user
where auth_user.id = member.id
  and member.first_access_completed_at is null
  and auth_user.invited_at is not null
  and nullif(auth_user.encrypted_password, '') is null
  and member.invite_last_sent_at is null;

commit;
