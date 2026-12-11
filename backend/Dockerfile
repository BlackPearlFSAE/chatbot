FROM node:20-alpine

WORKDIR /app

# Install wget for container healthcheck
RUN apk add --no-cache wget

# Copy package manifests and install production dependencies
COPY package*.json ./
RUN npm install --omit=dev

# Copy application source
COPY src ./src

# Prepare non-root user and upload directory
RUN mkdir -p /app/uploads && chown -R node:node /app
USER node

EXPOSE 4000

CMD ["node", "src/server.js"]
