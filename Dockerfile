FROM node:22-alpine

WORKDIR /app

COPY package.json ./
COPY lib ./lib
COPY bin ./bin
COPY assets ./assets
COPY css ./css
COPY js ./js
COPY *.html ./

ENV NODE_ENV=production
ENV PORT=8123
ENV DATA_DIR=/var/data

RUN mkdir -p /var/data && chown -R node:node /app /var/data
USER node

EXPOSE 8123
CMD ["node", "bin/server.js"]

