# Single-container image for hosts that run one service (Render free tier):
# builds the React app, then FastAPI serves both /api and the UI.
# Local/VM deploys keep using docker-compose (backend + nginx frontend).
FROM node:22-alpine AS ui
WORKDIR /ui
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ .
RUN npm run build

FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 \
    CACHE_DIR=/data/cache DB_PATH=/data/zaiqa.db STATIC_DIR=/app/static IP_HEADER=x-forwarded-for
WORKDIR /app
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/app ./app
COPY --from=ui /ui/dist ./static
EXPOSE 10000
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-10000}"]
