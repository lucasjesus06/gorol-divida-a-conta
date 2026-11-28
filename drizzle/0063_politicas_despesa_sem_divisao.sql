create or replace function app.assert_expense_balanced() returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  paid bigint;
  shared bigint;
begin
  select coalesce(sum(amount_cents), 0) into paid from expense_payers where expense_id = new.id;
  select coalesce(sum(amount_cents), 0) into shared from expense_shares where expense_id = new.id;
  -- An expense noted before it is divided has no shares yet; the shares must match the total once it has them.
  if paid <> new.total_cents or shared <> (case when new.split_method = 'pending' then 0 else new.total_cents end) then
    raise exception 'expense_not_balanced' using errcode = '23514';
  end if;
  if exists (
    select 1
    from (select person_id from expense_payers where expense_id = new.id union select person_id from expense_shares where expense_id = new.id) involved
    where not exists (
      select 1 from outing_participants op
      where op.outing_id = new.outing_id and op.person_id = involved.person_id and op.confirmed_at is not null
    )
  ) then
    raise exception 'expense_person_not_in_outing' using errcode = '23514';
  end if;
  if exists (
    select 1 from expense_payers ep
    where ep.expense_id = new.id
      and not exists (select 1 from outing_participants op where op.outing_id = new.outing_id and op.person_id = ep.person_id and op.role = 'admin')
      and not exists (select 1 from outing_payers p where p.outing_id = new.outing_id and p.person_id = ep.person_id)
  ) then
    raise exception 'expense_payer_not_declared' using errcode = '23514';
  end if;
  return null;
end
$$;
