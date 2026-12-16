FROM node:22-alpine
WORKDIR /app
COPY apps/market-data/package.json ./package.json
RUN npm install --omit=dev
COPY apps/market-data/server.js ./server.js
ENV NODE_ENV=production
EXPOSE 8080
CMD ["npm","start"]
