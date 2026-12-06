# Imagen de produccion ligera. Requiere Node >= 22.13 (SQLite integrado: node:sqlite).
FROM node:22-alpine

ENV NODE_ENV=production \
    PORT=3000 \
    DB_PATH=/app/data/tareas.db \
    LOG_DIR=/app/logs

WORKDIR /app

# Se copia primero package.json para aprovechar la cache de capas de Docker.
COPY package.json ./
RUN npm install --omit=dev && npm cache clean --force

COPY backend ./backend
COPY frontend ./frontend

# Directorios de datos y logs con permisos del usuario no-root (los volumenes heredan este propietario).
RUN mkdir -p /app/data /app/logs && chown -R node:node /app
USER node

VOLUME ["/app/data", "/app/logs"]
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/health || exit 1

CMD ["node", "backend/server.js"]
