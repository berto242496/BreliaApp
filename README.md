# SCORM MVP

## Arranque
1. `docker compose up -d`
2. Backend:
   - `cd backend && cp .env.example .env`
   - `npm i`
   - `npx prisma migrate dev --name init`
   - `npx prisma db seed`
   - `npm run dev`
3. Frontend:
   - `cd frontend && cp .env.example .env.local`
   - `npm i`
   - `npm run dev`

## Credenciales seed (password: `Test1234!`)
- admin@demo.local
- fundae@demo.local
- tutor@demo.local
- usuario@demo.local
