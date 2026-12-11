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

## Real-time messages

The Messages page lets signed-in neighbors contact the reporter of an open lost or found item. Conversations are private to the two participants and the item report; the chat does not reveal the report's private contact field. Messages support plain text and up to three JPG/PNG attachments per message (5 MB each). Attachments are stored in a separate private GridFS bucket and are served only after checking conversation membership.

Run the frontend and API in separate terminals from the project root:

```powershell
npm run dev
npm run dev:backend
```

The frontend is available at http://localhost:3000 and the API/Socket.IO server at http://localhost:5000. Configure `backend/.env` with the existing `MONGODB_URI`, `JWT_SECRET` (at least 32 characters), and `FRONTEND_URL` values before starting the API. Set `frontend/.env.local`'s `NEXT_PUBLIC_API_URL` to the API's `/api` URL when it differs from the local default. No new environment variables are required.

Chat data uses MongoDB's `conversations`, `messages`, `chatreports`, and `userblocks` collections plus the `chatAttachments` GridFS bucket. Mongoose creates the required indexes; this feature does not alter or remove existing records. API routes are under `/api/chat`, and Socket.IO authenticates with the existing JWT via the connection auth payload.

The current Socket.IO presence and rate-limit stores are process-local. Run one API instance for consistent presence and limits; multi-instance deployments need a shared Socket.IO adapter and shared rate-limit store.

## Image handling

Only JPG/JPEG and PNG uploads are accepted. The browser compresses each selected image to JPEG at or below 100 KB before upload, and the API independently checks the file type, signature, and size. Images are stored in the `images` GridFS bucket; no external image-hosting service is used. Up to five images can be attached to a report. Contact details are stored privately and omitted from public reports.

## API overview

- `GET /api/health` — API and database status
- `POST /api/auth/register`, `POST /api/auth/login` — account registration and login
- `/api/chat/conversations` — start/list conversations and manage messages, receipts, blocks, and reports
- `GET /api/reports?type=lost|found` — browse and filter reports
- `POST /api/reports` — authenticated multipart report creation
- `GET /api/reports/:id` — report details
- `GET /api/images/:id` — stream a GridFS image
- `POST /api/reports/:id/claims` — authenticated ownership claim for a lost report

Report creation and claim submission require a bearer token from the login or registration response.
