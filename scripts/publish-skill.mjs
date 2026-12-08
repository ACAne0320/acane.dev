// Copies the bot-facing docs into the static build: skill/acane-dev/ →
// dist/skill/acane-dev/, skill/openapi.json → dist/openapi.json.
import { cpSync, existsSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = join(ROOT, "dist");
if (!existsSync(DIST)) throw new Error("dist/ is missing; run `vite build` first");

const target = join(DIST, "skill/acane-dev");
rmSync(target, { recursive: true, force: true });
cpSync(join(ROOT, "skill/acane-dev"), target, { recursive: true });
cpSync(join(ROOT, "skill/openapi.json"), join(DIST, "openapi.json"));
console.log("published skill/acane-dev and openapi.json");
