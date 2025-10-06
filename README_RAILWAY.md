Railway deployment notes

This repo contains a WhatsApp reminder bot. To deploy on Railway with persistent storage follow these steps:

1. Create a new project on Railway and connect your GitHub repo (or deploy via Docker).

2. Use Docker deployment (recommended) and ensure the Dockerfile is used from the repo root.

3. Create a Persistent Volume in Railway and set it to mount at `/data`.

4. Set environment variables in Railway:
- `STORAGE_DIR` = `/data`
- `PORT` (Railway usually sets this automatically)
- Optionally set `CHROME_PATH` if you have custom chromium location

5. Deploy. The bot will save session files and `tasks.json` into the mounted `/data` directory so sessions persist across restarts.

Notes:
- Railway free tier may sleep containers; ensure you understand free tier limits.
- If Puppeteer/Chromium fails, consider building a custom image with a compatible Chromium binary or use a VM/VPS.
