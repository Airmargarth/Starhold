FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
# Saves live in DATA_DIR. On a host, mount a persistent volume at /data.
ENV DATA_DIR=/data
RUN mkdir -p /data
EXPOSE 2567
CMD ["npm", "start"]
