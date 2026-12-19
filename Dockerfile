FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
ENV PORT=2567 DATA_DIR=/data
VOLUME /data
EXPOSE 2567
CMD ["npm", "start"]
