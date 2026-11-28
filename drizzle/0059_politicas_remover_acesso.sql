revoke all on access_removals from authenticated;--> statement-breakpoint
create trigger access_removals_forbid_change before update or delete on access_removals for each row execute function app.forbid_change();
