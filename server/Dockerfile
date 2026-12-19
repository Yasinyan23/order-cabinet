# Собирается из корня репозитория: docker build -f server/Dockerfile .
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev
COPY server/db ./db
COPY server/src ./src
# Учебные данные для SEED_DEMO=1 — те же файлы, что у фронтенда.
COPY src/order.json ./seed/order.json
COPY public/invoice-demo.pdf ./seed/invoice-demo.pdf
ENV SEED_ORDER_PATH=/app/seed/order.json SEED_INVOICE_PATH=/app/seed/invoice-demo.pdf
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --retries=5 CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "src/main.ts"]
