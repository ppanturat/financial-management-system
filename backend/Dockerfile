# Backend image (spec section 10). The live site runs on Vercel (D14); this is for local or self-hosted runs.
# Env vars come at run time (docker compose env_file backend/.env). Migrations are not run on start.

# Build: install all deps, generate the Prisma client, compile to dist/.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
# Skip postinstall here; prisma generate runs below once the schema is copied.
RUN npm ci --ignore-scripts
COPY . .
RUN npx prisma generate && npx nest build

# Run: production deps and dist/ only. The generated Prisma client is compiled into dist/generated.
FROM node:22-alpine AS run
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
# --ignore-scripts: postinstall needs the prisma CLI, which is a dev dependency.
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=build --chown=node:node /app/dist ./dist
USER node
EXPOSE 3001
CMD ["node", "dist/main"]
