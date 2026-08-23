# Stage 1: Build static assets
FROM node:20-alpine AS builder

WORKDIR /app

# Copy dependency configs
COPY package.json package-lock.json ./

# Install packages
RUN npm ci

# Copy project files
COPY . .

# Compile and build production assets
RUN npm run build

# Stage 2: Serve static files with Nginx
FROM nginx:1.25-alpine

LABEL maintainer="Dequa ETL Team" \
      description="Dequa ETL SaaS React Frontend"

# Install curl for healthcheck probing
RUN apk add --no-cache curl

# Remove default nginx config
RUN rm /etc/nginx/conf.d/default.conf

# Copy custom nginx routing config (gzip + SPA + API proxy + security headers)
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy compiled assets from build stage
COPY --from=builder /app/dist /usr/share/nginx/html

# Expose port 80 (nginx listens on 80)
EXPOSE 80

HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
    CMD curl -sf http://localhost:80/ || exit 1

# Start Nginx server
CMD ["nginx", "-g", "daemon off;"]
