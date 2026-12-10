# Production image for self-hosting (homelab k3s "shipyard"): static site + guestbook API on :8080.
# Build: docker build -t starsbit-moe .   Run: docker run -p 8080:8080 starsbit-moe
FROM python:3.12-alpine AS changelog
RUN apk add --no-cache git
WORKDIR /app
COPY .git ./.git
COPY server ./server
RUN python3 -m server.build_updates

FROM python:3.12-alpine

RUN addgroup -g 10001 -S appuser \
    && adduser -u 10001 -S -D -H -G appuser appuser \
    && mkdir -p /app /data \
    && chown -R 10001:10001 /app /data

WORKDIR /app

ENV DATA_DIR=/data \
    HOST=0.0.0.0 \
    PORT=8080 \
    STATIC_DIR=/app/site \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

COPY --chown=10001:10001 server ./server
COPY --chown=10001:10001 site ./site
COPY --from=changelog --chown=10001:10001 /app/site/content/updates.json ./site/content/updates.json

USER 10001:10001
EXPOSE 8080

CMD ["python3", "-m", "server"]
