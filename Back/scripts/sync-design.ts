import { syncDesign } from "./lib/design-pipeline";

const { fileCount } = syncDesign();
console.log(`Synced ${fileCount} source assets from Front/design.`);
