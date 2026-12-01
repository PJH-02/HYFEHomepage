import { verifyDesign } from "./lib/design-pipeline";

const result = verifyDesign();
for (const check of result.checks) {
  if (check.ok) console.log("PASS " + check.message);
  else console.error("FAIL " + check.message);
}

if (!result.ok) {
  process.exitCode = 1;
} else {
  console.log("Verified exact authored source preservation.");
}
