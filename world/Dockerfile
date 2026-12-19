# syntax=docker/dockerfile:1
# Build from the repository root:
#   docker build -f world/Dockerfile -t fieldwork-world .
#   docker run --rm -p 8787:8787 fieldwork-world
FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /app

COPY --chown=node:node fieldwork-core.js ./
COPY --chown=node:node world/server.js world/index.html world/world.js world/favicon.svg ./world/
COPY --chown=node:node world/vendor ./world/vendor

ENV PORT=8787 HOST=0.0.0.0
EXPOSE 8787
USER node

CMD ["node", "world/server.js"]
