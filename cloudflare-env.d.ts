import type { D1Database } from "@cloudflare/workers-types";

/** Nur, was worker.ts davon benutzt. Die vollen Typen beißen sich mit denen des Browsers. */
type Namespace = {
  idFromName(name: string): unknown;
  get(id: unknown, options: { locationHint: string }): { fetch(request: Request): Promise<Response> };
};

declare global {
  /** Was wrangler.jsonc dem Worker mitgibt. */
  interface CloudflareEnv {
    DB: D1Database;
    APP: Namespace;
  }
}
