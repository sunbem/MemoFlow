import path from "node:path";
import { defineConfig } from "prisma/config";

// Prisma 7 no longer loads .env implicitly. Node's built-in loader is enough
// and keeps dotenv out of the dependency list.
try {
  process.loadEnvFile(path.join(process.cwd(), ".env"));
} catch {
  // No .env on disk (e.g. CI or Vercel) — real environment variables are used.
}

export default defineConfig({
  schema: path.join("prisma", "schema.prisma"),
  migrations: {
    path: path.join("prisma", "migrations"),
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Migrations run over the direct (non-pooled) connection: Neon's
    // transaction-mode pooler cannot hold the advisory locks Migrate needs.
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL,
  },
});
