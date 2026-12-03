# Julebal voting

Guests pick up to 3 songs (from Deezer) every 10 minutes, never the same song twice. No login; an anonymous signed voter token lives in localStorage, and cooldown and duplicates are enforced on the server. Admin at `/admin` lists voted songs oldest first with vote counts.

- `web/`: Vite, Vue, TypeScript, Tailwind, axios. Served by nginx, which proxies `/api`.
- `api/`: Express, TypeScript, MongoDB.

## Develop

```sh
docker run -d -p 27017:27017 mongo:8.0
cd api && MONGO_URL=mongodb://localhost/julebal ADMIN_EMAIL=a@b.no ADMIN_PASSWORD=x APP_SECRET=dev npm run dev
cd web && npm run dev
```

## Deploy

On the apps VM (behind the blinkelys Proxmox node):

```sh
cp .env.example .env   # fill in, chmod 600
docker compose up -d --build --wait
```

The Cloudflare Tunnel public hostname points at `http://web:8080`. Nothing is published on the host.
