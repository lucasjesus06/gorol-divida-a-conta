drop trigger payment_receipt_readings_forbid_change on payment_receipt_readings;--> statement-breakpoint
create function app.guard_receipt_reading_update() returns trigger language plpgsql as $$
begin
  -- The only change allowed is to erase the name that was read, when the person it names asks to delete their account.
  if new.recipient_name is not null
    or (to_jsonb(new) - 'recipient_name') is distinct from (to_jsonb(old) - 'recipient_name') then
    raise exception 'financial_history_is_immutable' using errcode = '23514';
  end if;
  return new;
end
$$;--> statement-breakpoint
create trigger payment_receipt_readings_guard_update before update on payment_receipt_readings for each row execute function app.guard_receipt_reading_update();--> statement-breakpoint
create trigger payment_receipt_readings_forbid_delete before delete on payment_receipt_readings for each row execute function app.forbid_change();
