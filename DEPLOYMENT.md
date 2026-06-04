# Production Deployment

## 1. Prepare Environment

Copy the production example on the server:

```bash
cp .env.production.example .env.production
```

Edit `.env.production`:

```env
NODE_ENV=production
PORT=5000
DOMAIN=https://your-domain.com
CLIENT_URL=https://your-domain.com
MONGODB_URI=mongodb://mongodb:27017/mtruyenhay
JWT_SECRET=<strong-random-secret>
JWT_EXPIRE=7d
```

Generate a strong JWT secret:

```bash
openssl rand -base64 48
```

## 2. Start Services

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

Production compose exposes only the frontend on port `80`. MongoDB is internal to the Docker network.

## 3. Restore Data

Restore MongoDB from a dump:

```bash
docker compose -f docker-compose.prod.yml exec -T mongodb mongorestore --drop --db mtruyenhay /path/to/dump/mtruyenhay
```

Copy cover images into the `covers_data` volume before going live. Example:

```bash
docker cp backend/public/covers/. mtruyenhay-backend:/app/public/covers/
```

## 4. HTTPS

Put a reverse proxy such as Caddy or Nginx in front of the frontend container.

Caddy example:

```caddy
your-domain.com {
  reverse_proxy localhost:80
}
```

## 5. Verify

```bash
curl http://localhost/api/health
curl http://localhost/robots.txt
curl http://localhost/sitemap.xml
```
