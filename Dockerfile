FROM node:26-alpine

ENV NODE_ENV=production
WORKDIR /app

RUN echo "os-refresh 2026-12-01" && apk upgrade --no-cache

COPY package*.json ./
RUN npm install --omit=dev

COPY server.js ./
COPY public ./public

ENV PORT=3000
EXPOSE 3000

RUN addgroup -S app && adduser -S app -G app && chown -R app:app /app
USER app

CMD ["npm", "start"]
