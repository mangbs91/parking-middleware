FROM node:22-alpine

WORKDIR /app

COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --omit=dev

COPY --chown=node:node public ./public
COPY --chown=node:node src ./src
RUN mkdir -p /app/data && chown node:node /app/data

ENV NODE_ENV=production
EXPOSE 3001

USER node
CMD ["node", "src/server.js"]
