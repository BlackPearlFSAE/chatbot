FROM timescale/timescaledb:latest-pg16

RUN apk add --no-cache --virtual .build-deps build-base git \
    && git clone --branch v0.8.0 https://github.com/pgvector/pgvector.git /tmp/pgvector \
    && cd /tmp/pgvector \
    && make USE_PGXS=1 with_llvm=no \
    && make USE_PGXS=1 with_llvm=no install \
    && rm -rf /tmp/pgvector \
    && apk del .build-deps
