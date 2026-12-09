# Hyer Local

Hyer Local is a community lost-and-found application built as two independent packages: a Next.js App Router frontend and an Express API backed by MongoDB and GridFS.

## Requirements

- Node.js 20.9 or newer
- MongoDB Atlas connection string (or a MongoDB server with GridFS support)

## Run locally

1. Configure the API:

   ```powershell
   cd backend
   Copy-Item .env.example .env
   npm install
   ```

   Set `MONGODB_URI` and a long random `JWT_SECRET` in `backend/.env`, then run:

   ```powershell
   npm run dev
   ```

2. In a separate terminal, configure and run the website:

   ```powershell
   cd frontend
   Copy-Item .env.example .env.local
   npm install
   npm run dev
   ```

3. Open http://localhost:3000. The API runs at http://localhost:5000.

The frontend uses sample reports when the API is unavailable and identifies them as sample data. Creating reports, signing in, registering, and submitting ownership claims require a running API and a MongoDB connection.

## Image handling

Only JPG/JPEG and PNG uploads are accepted. The browser compresses each selected image to JPEG at or below 100 KB before upload, and the API independently checks the file type, signature, and size. Images are stored in the `images` GridFS bucket; no external image-hosting service is used. Up to five images can be attached to a report. Contact details are stored privately and omitted from public reports.

## API overview

- `GET /api/health` — API and database status
- `POST /api/auth/register`, `POST /api/auth/login` — account registration and login
- `GET /api/reports?type=lost|found` — browse and filter reports
- `POST /api/reports` — authenticated multipart report creation
- `GET /api/reports/:id` — report details
- `GET /api/images/:id` — stream a GridFS image
- `POST /api/reports/:id/claims` — authenticated ownership claim for a lost report

Report creation and claim submission require a bearer token from the login or registration response.
