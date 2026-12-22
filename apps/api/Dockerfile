# Construir desde la raíz del repo: docker build -f apps/api/Dockerfile .
FROM node:24-alpine AS base
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/package.json
COPY apps/api/package.json apps/api/package.json
COPY packages/contratos/package.json packages/contratos/package.json

FROM base AS build
RUN npm ci -w @ga/api -w @ga/contratos
COPY packages/contratos packages/contratos
COPY apps/api apps/api
RUN npm run build -w @ga/api
# @ga/contratos se publica como TypeScript (main: src/index.ts); Node no lo carga en runtime.
# Se compila a CommonJS y en la imagen final reemplaza al paquete.
RUN npx tsc packages/contratos/src/index.ts --outDir /contratos --module commonjs --target es2022 \
      --moduleResolution node10 --skipLibCheck --declaration false \
 && printf '{"name":"@ga/contratos","version":"0.1.0","main":"index.js"}' > /contratos/package.json

FROM base AS deps
RUN npm ci -w @ga/api --omit=dev

FROM node:24-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app/apps/api
COPY --from=deps --chown=node:node /app/node_modules /app/node_modules
RUN rm -rf /app/node_modules/@ga && mkdir -p /app/node_modules/@ga
COPY --from=build --chown=node:node /contratos /app/node_modules/@ga/contratos
COPY --from=build --chown=node:node /app/apps/api/dist ./dist
COPY --chown=node:node apps/api/package.json ./package.json
USER node
EXPOSE 3100
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3100)+'/api/v1/salud').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/main.js"]
