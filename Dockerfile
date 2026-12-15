# Game server (backend WebSocket) image for Fly.io. The frontend is deployed separately.

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.json ./
COPY types/package.json types/
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci --workspace types --workspace backend --include-workspace-root
COPY types types
COPY backend/src backend/src
COPY backend/tsconfig.json backend/
RUN npm run build -w types && npm run build -w backend

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
COPY types/package.json types/
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci --omit=dev --workspace types --workspace backend
COPY --from=build /app/types/dist types/dist
COPY --from=build /app/backend/dist backend/dist
USER node
EXPOSE 8080
CMD ["node", "backend/dist/main.js"]
