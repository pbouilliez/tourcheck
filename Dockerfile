FROM node:26.15-alpine
WORKDIR /app
# There is nothing to install or build: no runtime dependencies, and Node runs TypeScript directly.
COPY package.json ./
COPY src ./src
USER node
ENTRYPOINT ["node", "/app/src/main.ts"]
