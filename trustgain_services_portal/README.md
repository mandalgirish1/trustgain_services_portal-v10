# TRUSTGAIN SERVICES PRIVATE LIMITED — High-Scale Dual-Portal Platform

## Quick Start in Visual Studio Code (Windows 10 / Node v24.20.0)
1. Extract this ZIP folder and open `trustgain_services_portal` in **Visual Studio Code**.
2. Open the VS Code Terminal (`Ctrl + ~`) and run:
   ```bash
   npm install
   npm start
   ```
   *(For multi-core cluster mode across CPU cores, run `npm run start:cluster`.)*

## High-Traffic & Live Scaling Capabilities Included
- **Multi-Core Cluster Mode (`cluster.js`):** Spawns parallel worker processes (`WEB_CONCURRENCY`) behind `trust proxy` so load balancers (Nginx / Cloudflare) can distribute traffic across workers.
- **High-Throughput Rate Limiting:** Configurable via `.env` (`RATE_LIMIT_MAX_REQUESTS`, `AUTH_RATE_LIMIT_MAX`) so legitimate high traffic is not blocked while abusive floods are throttled.
- **Cloud Storage Hook (`STORAGE_DRIVER=S3`):** Supports local uploads out of the box plus AWS S3 / Cloudflare R2 object storage sync configuration in `.env`.
- **Security & Payment Protections:** AES-256-GCM KYC encryption, Duplicate UTR block, rolling hourly database backups (`data/backups/`), and Cashfree UPI/Webhook/Payouts integration.
