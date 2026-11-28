import { requireReadyAccount } from "@/server/auth";
import { exportPersonalData } from "@/server/account";

/** The person's own data, as a file. Only the logged-in person gets theirs. */
export async function GET() {
  const { profile } = await requireReadyAccount();
  const data = await exportPersonalData(profile.personId);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="gorole-meus-dados.json"',
      "Cache-Control": "no-store",
    },
  });
}
