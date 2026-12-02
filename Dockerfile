# FTHM image. Mode-agnostic: set FTHM_DEMO=1 at deploy for the no-database demo
# (baked board + stateless sense-check), or leave it unset and provide DATABASE_URL
# for the full app. The AI env (AI_BASE_URL / AI_API_KEY / AI_MODEL) is supplied at
# deploy as secrets, never baked into the image.
FROM node:20-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

FROM node:20-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
COPY public ./public
COPY db ./db
EXPOSE 3000
CMD ["node", "dist/index.js"]
