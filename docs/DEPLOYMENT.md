# Production Deployment & Hosting Guide
## S.B. PUBLIC SCHOOL (v2.0)

This guide covers deployment procedures for deploying the S.B. Public School website to production environments.

---

## Option 1: Docker Compose (Recommended for VPS / Dedicated Server)

The repository provides a complete production-grade `docker-compose.yml` and multi-stage `Dockerfile`.

### Step 1: Clone Repository & Configure Environment
```bash
git clone https://github.com/your-org/sb-public-school.git
cd sb-public-school
cp .env.example .env
```
Edit `.env` and set:
```ini
NODE_ENV=production
SESSION_SECRET="your-high-entropy-64-char-secret-string"
POSTGRES_USER=sb_user
POSTGRES_PASSWORD=YourStrongDatabasePassword123!
POSTGRES_DB=sb_school
DATABASE_URL="postgresql://sb_user:YourStrongDatabasePassword123!@db:5432/sb_school?schema=public"
```

### Step 2: Build and Launch Containers
```bash
docker compose up -d --build
```

### Step 3: Run Database Migrations & Initial Seed
```bash
docker compose exec web npx prisma db push --schema=prisma/schema.postgresql.prisma
docker compose exec web node scripts/seed.mjs
```

The application is now running at `http://localhost:4321`.

---

## Option 2: Linux VPS (Ubuntu 22.04 / 24.04 LTS) with PM2 & Nginx

### 1. Install Node.js & PM2
```bash
# Install Node.js 20 LTS
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs nginx

# Install PM2 process manager
sudo npm install -g pm2
```

### 2. Build the Application
```bash
cd /var/www/sb-public-school
npm install --production=false
npm run build
```

### 3. Start Application with PM2
Create `ecosystem.config.cjs`:
```javascript
module.exports = {
  apps: [{
    name: 'sb-school',
    script: './dist/server/entry.mjs',
    instances: 'max',
    exec_mode: 'cluster',
    env: {
      NODE_ENV: 'production',
      PORT: 4321,
      HOST: '127.0.0.1'
    }
  }]
};
```

Start the service:
```bash
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup
```

### 4. Configure Nginx Reverse Proxy with SSL
Create `/etc/nginx/sites-available/sbpublicschool.in`:
```nginx
server {
    server_name sbpublicschool.in www.sbpublicschool.in;

    location / {
        proxy_pass http://127.0.0.1:4321;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }

    # Static assets caching
    location /_astro/ {
        proxy_pass http://127.0.0.1:4321;
        proxy_cache_valid 200 365d;
        add_header Cache-Control "public, max-age=31536000, immutable";
    }
}
```

Enable site & install Let's Encrypt SSL:
```bash
sudo ln -s /etc/nginx/sites-available/sbpublicschool.in /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx

# Free SSL certificate
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d sbpublicschool.in -d www.sbpublicschool.in
```

---

## Option 3: Cloud PaaS (Railway / Render / Fly.io)

### Railway:
1. Connect your GitHub repository.
2. Add a **PostgreSQL** database service in Railway.
3. Link the `DATABASE_URL` environment variable from PostgreSQL to the web service.
4. Set build command: `npm install && npx prisma db push --schema=prisma/schema.postgresql.prisma && npm run build`
5. Set start command: `node ./dist/server/entry.mjs`
6. Add custom domain `sbpublicschool.in`.
