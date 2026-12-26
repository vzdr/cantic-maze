FROM node:24-alpine
WORKDIR /shop
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY shop.js ./
USER node
CMD ["node", "shop.js"]
