# Schlankes Abbild fuer beliebige Hoster (Railway, Fly, Coolify, Hetzner).
# Auf Vercel wird es nicht gebraucht, dort genuegt das Repository.

FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Der Build braucht keine Datenbank: alle Seiten sind dynamisch.
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
RUN addgroup -g 1001 -S nodejs && adduser -S nextjs -u 1001

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# Fuer npm run seed im Container: Wissensbasis, Migrationen und Skripte.
COPY --from=builder --chown=nextjs:nodejs /app/knowledge ./knowledge
COPY --from=builder --chown=nextjs:nodejs /app/drizzle ./drizzle
COPY --from=builder --chown=nextjs:nodejs /app/scripts ./scripts
COPY --from=builder --chown=nextjs:nodejs /app/src ./src

USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
