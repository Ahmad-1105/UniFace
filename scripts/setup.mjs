// Runs before `npm run dev` / `npm run build`.
// 1. Creates .env from .env.example if it is missing (so a fresh clone just works).
// 2. Syncs the Prisma schema to the local SQLite file.
import { existsSync, copyFileSync } from "node:fs";
import { execSync } from "node:child_process";

if (!existsSync(".env") && existsSync(".env.example")) {
  copyFileSync(".env.example", ".env");
  console.log("[uniface] Created .env from .env.example");
}

execSync("npx prisma db push --skip-generate", { stdio: "inherit" });
