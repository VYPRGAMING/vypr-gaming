# VYPR Gaming — Starter Project

A responsive Next.js development starter for VYPR Gaming, an independent competitive gaming platform.

## Current status
This is an early development foundation with a clickable frontend preview:
- Purple/black VYPR visual identity
- Discover dashboard
- Game catalog: Call of Duty, Fortnite, NBA 2K, Madden, Rocket League, Apex Legends, Other Games
- Practice challenge creation
- Search and game filtering
- Placeholder navigation for tournaments, leaderboards and players
- Explicit preview-mode notice

**This is not a production-ready application.** Authentication, database policies, real-time matchmaking, tournament engine, moderation tooling, and operational controls still need implementation and testing.

**No real-money functionality exists.** No deposits, wagers, cash prizes, escrow, wallet ledger, or withdrawals are implemented. Do not add or activate money movement before the legal, regulatory, publisher, and payment-provider gates are cleared.

## Run locally
1. Install Node.js 20 or later.
2. Extract this project.
3. In the project folder run `npm install`.
4. Run `npm run dev`.
5. Open `http://localhost:3000`.

The frontend preview runs without Supabase credentials. Supabase integration is the next backend milestone.

## Connect Supabase
1. Create a Supabase project.
2. Copy `.env.example` to `.env.local`.
3. Add your project URL and anon key.
4. Review `supabase/schema.sql` and apply it in a development project only.
5. Write and test Row Level Security policies before connecting user-facing data.

Never put a Supabase service-role key in frontend code.

## Suggested next build steps
1. Confirm business entity and name/domain clearance.
2. Create Supabase project and authentication flow.
3. Implement profile onboarding and tested RLS.
4. Implement challenge lifecycle and real-time updates.
5. Implement result evidence, dispute and admin workflows.
6. Build tournaments and rankings.
7. Complete legal and publisher approval work before any paid competition.

See `docs/ARCHITECTURE.md` and `docs/LEGAL_AND_PUBLISHER_GATES.md`.
