FROM node:20-alpine

WORKDIR /app

# Install dependencies
COPY package*.json ./
RUN npm install

# Copy Angular frontend source code
COPY . .

EXPOSE 5173

ENV PORT=5173
ENV NG_CLI_ANALYTICS=false

CMD ["npm", "run", "dev"]
