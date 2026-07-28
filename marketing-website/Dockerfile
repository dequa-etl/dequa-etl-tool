FROM nginx:1.25-alpine

LABEL maintainer="Dequa ETL Team" \
      description="Dequa ETL SaaS Marketing Website"

# Install curl for healthcheck
RUN apk add --no-cache curl

# Remove default Nginx configuration
RUN rm /etc/nginx/conf.d/default.conf

# Copy custom Nginx configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy static website assets to Nginx html directory
COPY . /usr/share/nginx/html

# Expose HTTP port 80
EXPOSE 80

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD curl -sf http://localhost:80/health || exit 1

# Run Nginx in foreground
CMD ["nginx", "-g", "daemon off;"]
