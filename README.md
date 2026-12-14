# Hyper Local

Hyper Local is a community lost-and-found application built as two independent packages: a Next.js App Router frontend and an Express API backed by MongoDB and GridFS.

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

## Dashboard and account recovery

Signed-in users can open `/dashboard` to review their post totals and recent activity, `/dashboard/posts` to filter and delete their own reports, and `/dashboard/profile` to update their name and view account details. `/dashboard/settings` lets users change their password or update their email/mobile after verifying a one-time code sent to the new contact. Profile photos are not supported by the current account model.

Password recovery is available from the sign-in page at `/forgot-password`. Reset links are sent through the existing SMTP email configuration and expire after 15 minutes. The API stores only a hash of each reset token, rate-limits recovery requests, and invalidates prior JWT and Socket.IO sessions after a successful password change. Password changes from Settings require the current password and also invalidate other sessions and outstanding reset links. No additional environment variables are required; set the existing `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`, `FRONTEND_URL`, and MSG91 settings to enable the respective contact verification methods.

The user schema adds a `sessionVersion` field with a default of zero. Mongoose creates a `passwordresettokens` collection with unique user/token indexes and a TTL index; no manual migration is required.

## Email and mobile verification

New registrations may provide email, mobile, or both, and must verify one provided contact method before activation. When both are provided, registration does not send an OTP until the user chooses a method. Login accepts either email or mobile. Existing accounts remain active; no existing password or record is changed. Successful registration returns a short-lived verification-only token and does not issue a normal login token.

MongoDB adds `emailVerified`, `phoneVerified`, `verificationMethod`, and `accountStatus` to users, plus an `otpchallenges` collection with a unique user/channel/purpose index and an expiry TTL index. Startup safely replaces the old email uniqueness index with a partial unique index so accounts without email can be stored; it does not delete or rewrite user records.

The same OTP challenge collection also stores the pending contact during an authenticated contact change; the user record is updated only after verification. The existing OTP challenge purpose enum is extended to include `contact-change`. No manual data migration or new environment variables are required.

Configure these values in `backend/.env` to deliver verification codes:

- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `EMAIL_FROM` for email. The default SMTP port is 587; port 465 uses implicit TLS.
- `MSG91_AUTH_KEY` and `MSG91_TEMPLATE_ID` for MSG91 Flow API. The approved template must accept the six-digit code as its first variable (`var1`) and be configured for the recipients' country.
- `OTP_EXPIRY_MINUTES`, `OTP_RESEND_SECONDS`, and `OTP_MAX_ATTEMPTS` default to 5, 60, and 5.

The backend sends email or SMS only to the selected channel; it never includes an OTP in API responses. If the selected provider is not configured or delivery fails, the account remains pending and the user can retry. Real provider delivery requires valid SMTP credentials and an approved MSG91 template.

Verification API routes (all under `/api/auth`):

- `POST /register` — create a pending account; body: `name`, optional `email`, optional `phone` (E.164, e.g. `+15551234567`), `password`, and `confirmPassword`. At least one contact is required.
- `POST /send-otp` — select and send a code to one provided channel; body: `{ "channel": "email" | "phone" }`.
- `POST /resend-otp` — resend to the already-selected channel; body: `{ "channel": "email" | "phone" }`.
- `POST /verify-otp` — verify the selected channel; body: `{ "channel": "email" | "phone", "otp": "123456" }`.
- `GET /verification-status` — get verification progress.

The verification routes require the short-lived bearer token returned by registration. Keep it only for the current browser session; it is not an access token and cannot be used for reports, chat, or other protected APIs.

## Image handling

Only JPG/JPEG and PNG uploads are accepted. The browser compresses each selected image to JPEG at or below 100 KB before upload, and the API independently checks the file type, signature, and size. Images are stored in the `images` GridFS bucket; no external image-hosting service is used. Up to five images can be attached to a report. Contact details are stored privately and omitted from public reports.

## API overview

- `GET /api/health` — API and database status
- `POST /api/auth/register`, `POST /api/auth/login` — account registration and login
- `GET/PATCH /api/auth/me` — read/update the authenticated user's profile name
- `PATCH /api/auth/password` — change password after checking the current password; returns a replacement access token
- `POST /api/auth/contact-change`, `POST /api/auth/contact-change/verify` — request and verify a contact update; both require authentication
- `POST /api/auth/forgot-password`, `POST /api/auth/reset-password` — request and consume password reset links
- `/api/chat/conversations` — start/list conversations and manage messages, receipts, blocks, and reports
- `GET /api/reports?type=lost|found` — browse and filter reports
- `GET /api/reports/mine` — authenticated user's reports and dashboard totals
- `DELETE /api/reports/:id` — delete an owned report and its associated data
- `POST /api/reports` — authenticated multipart report creation
- `GET /api/reports/:id` — report details
- `GET /api/images/:id` — stream a GridFS image
- `POST /api/reports/:id/claims` — authenticated ownership claim for a lost report

Report creation and claim submission require a bearer token from a successful login response.
