FROM node:24-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build
RUN npm prune --omit=dev && rm -rf web/.next/cache

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
ENV SHEAF_DOCKER=1 SHEAF_HOST=0.0.0.0 PORT=8080
ENV SHEAF_DATA_DIR=/data SHEAF_CONFIG_DIR=/config

RUN mkdir /data /config && chown node:node /data /config
COPY package.json LICENSE THIRD_PARTY_NOTICES.txt ./
COPY docs ./docs
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/server/dist ./server/dist
COPY web/next.config.mjs web/login.html ./web/
COPY web/app/theme.css ./web/app/
COPY --from=build --chown=node:node /app/web/.next ./web/.next

USER node
VOLUME ["/data", "/config"]
EXPOSE 8080
HEALTHCHECK --start-period=15s CMD wget -q -T 5 -O /dev/null http://127.0.0.1:$PORT/api/health
CMD ["node", "server/dist/main.js", "--production"]
