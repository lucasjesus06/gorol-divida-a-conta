// Runs before the build on Vercel. In production the database migrations go first, so a deploy never reaches
// people before the columns it reads exist; if they fail, the build stops and the app in the air stays as it was.
// Preview deploys never migrate: an open pull request must not change the production database before its merge.
import { spawnSync } from "node:child_process";

if (process.env.VERCEL_ENV !== "production") {
  console.log("Migrações: só no deploy de produção; este build segue sem migrar.");
  process.exit(0);
}

if (!process.env.DATABASE_MIGRATION_URL) {
  console.error("Migrações: DATABASE_MIGRATION_URL não está nas variáveis de produção da Vercel. O deploy parou para não publicar sem as migrações.");
  process.exit(1);
}

const result = spawnSync("npx", ["drizzle-kit", "migrate"], { stdio: "inherit" });
if (result.status !== 0) {
  console.error("Migrações: falharam. O deploy parou e o app no ar continua o anterior.");
  process.exit(result.status ?? 1);
}
