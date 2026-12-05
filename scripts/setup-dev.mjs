// Runs automatically before `npm run dev`.
// Creates a local .dev.vars file with random PINs the first time.
// .dev.vars is ignored by git, so the PINs never end up in the repo.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomInt } from "node:crypto";

const file = ".dev.vars";
const pin = () => String(randomInt(100000, 1000000));

if (!existsSync(file)) {
  writeFileSync(
    file,
    `# Local PINs for npm run dev. Not used in production.\n` +
      `KITCHEN_PIN=${pin()}\nADMIN_PIN=${pin()}\n`,
  );
  console.log("\nCreated .dev.vars with new local PINs.");
}

const vars = Object.fromEntries(
  readFileSync(file, "utf8")
    .split(/\r?\n/)
    .filter((l) => l.includes("=") && !l.trim().startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]),
);

console.log("\n  Saffron Table (local)");
console.log("  Guest menu:   http://localhost:5173/?table=5");
console.log(`  Kitchen:      http://localhost:5173/kitchen   PIN ${vars.KITCHEN_PIN ?? "(missing)"}`);
console.log(`  Admin:        http://localhost:5173/admin     PIN ${vars.ADMIN_PIN ?? "(missing)"}`);
console.log("  (Change the PINs by editing the .dev.vars file.)\n");
