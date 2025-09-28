FROM node:18-alpine AS base # Use lightweight Node 18 image as build/runtime base
WORKDIR /app # Set working directory for subsequent commands

COPY package*.json ./ # Copy package manifests first for better caching
RUN npm ci --omit=dev # Install production dependencies using clean install

COPY . . # Copy the rest of the project files into the image

ENV PORT=3000 # Expose default application port via environment variable
ENV NODE_ENV=production # Set Node environment to production inside container
EXPOSE 3000 # Document port 3000 as the service port

CMD ["node", "src/server.js"] # Start the Node server when the container runs
