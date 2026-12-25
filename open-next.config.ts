import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssets from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

export default {
  // Vorgerendert ist nur, was sich zwischen zwei Builds nie ändert. Dafür reichen
  // die mit ausgelieferten Dateien, ein Speicherdienst (R2, KV) ist unnötig.
  ...defineCloudflareConfig({ incrementalCache: staticAssets }),
  // Ohne Angabe riefe OpenNext `npm run build` auf, also sich selbst.
  buildCommand: "npx next build",
};
