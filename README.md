# Chat App

This project is ready to deploy on Render as a Node web service.

## Render

1. Push this repository to GitHub.
2. In Render, create a new Blueprint deployment from the repo, or create a Web Service manually.
3. Use these settings if you create it manually:
   - Build Command: `npm install`
   - Start Command: `npm start`
4. Set these environment variables:
   - `NODE_ENV=production`
   - `MONGODB_URI=<your mongodb atlas connection string>`
   - `MONGODB_DB_NAME=ChatApp`
   - `JWT_SECRET=<strong secret>`
   - `SESSION_SECRET=<strong secret>`

Important:
- Do not use `mongodb://127.0.0.1:27017` on Render or Railway.
- In production, this app now requires `MONGODB_URI` to be set explicitly.
- If you use MongoDB Atlas, allow network access for your deployed app.

## Local

1. Copy `.env.example` to `.env`
2. Fill in your values
3. Run `npm start`
