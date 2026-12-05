# VYPR Gaming

**YOUR SKILL. YOUR RIVAL. YOUR ARENA.**

VYPR Gaming is a Next.js 15 esports-community application backed by Supabase and deployed at https://vypr-gaming.vercel.app. The site is publicly reachable, but the competition and payment systems are not yet cleared for unrestricted production use.

## Implemented in the current codebase

- Supabase email/password sign-up and sign-in
- Password-reset request and recovery flow (the production token-hash recovery link has been tested successfully)
- Player profiles, public player directory, and public gaming-account details
- Game catalog with game-specific challenge modes
- Private free challenges
- Private Match Points challenges with server-side stake handling
- Challenge acceptance and decline
- Player result reports, opponent confirmation, and dispute status
- Live administrator dispute queue and challenge resolution with audited Match Points settlement
- Admin-only simulated challenge test lab
- Free solo tournament creation, player registration, and single-elimination bracket generation
- Team creation, public recruitment listings, join requests, captain approvals, and team membership management
- Admin-published VYPR announcements shown on the player dashboard, with player notifications
- In-app notifications for announcements, new events, support tickets, and tournament result disputes
- Admin-published Events calendar with free registration, Match Points event configuration, Match Points prizes, VYPR-funded or entry-funded prize planning, and admin-controlled winner selection with idempotent Match Points awards
- Wallet ledger foundation with available/held balances, transaction history, KYC state, and withdrawal-request records; live money movement remains disabled pending processor approval
- Direct player-to-player messaging and a persistent, minimizable community chat dock
- Six built-in free player avatars (three masculine-presenting and three feminine-presenting styles)
- Admin-controlled seasonal theme setting
- Tournament result reporting with two-sided confirmation, automatic winner advancement, loser elimination, and an admin dispute-resolution queue
- Published Refund & Cancellation, Terms & Conditions, and Privacy Policy pages
- Leaderboard based on completed, verified solo tournament wins
- Player Rewards Center with balance, transaction history, and tournament-entry credit display
- First-20 founding-member promotion awarded after a paid Premium subscription becomes active
- 50 Match Points automatically awarded to first place in a completed, verified free solo tournament
- Stripe Premium subscription Checkout, 7-day trial configuration, Billing Portal, and webhook-to-Supabase entitlement sync
- Defensive handling for incomplete public player profiles
- Responsive dashboard styling and VYPR branding

## Not yet production-ready

The following areas are still incomplete or require further backend work and live testing:

- Team tournament registration and team roster workflows
- Double-elimination, round-robin, and Swiss tournament formats
- Evidence file uploads (match result submissions currently accept an evidence URL or path)
- Expanded skill ratings, game-specific ranking calculations, and team leaderboard support
- Team-vs-team challenges and team tournament registration
- Full tournament moderation and end-to-end tournament settlement verification
- Evidence file uploads and moderation tools
- Announcement scheduling and richer publishing controls
- Support ticket email alerts (in-app admin alerts are implemented; email delivery still requires a configured mail provider)
- Rewards redemption fulfillment (Premium discounts and major-tournament credits)
- Completed live subscription, renewal, cancellation, refund, and webhook end-to-end tests
- Live real-money deposits, escrow, wagers, payouts, and withdrawals (wallet schema/UI are prepared but live processing remains disabled pending written processor approval)
- Production security review, abuse prevention, monitoring, backups, and full end-to-end tests

The Admin Test Lab is a browser-only simulation. It does not create database records or move Match Points.

**Current billing blocker:** recent production logs show Stripe rejecting the configured `STRIPE_SECRET_KEY` because the supplied value is an API-key ID rather than a usable secret API key. Live Checkout must be considered unavailable until a valid live secret key is configured in Vercel and a real subscription plus webhook delivery are successfully tested. Never paste secret keys into source control or public chat.

## Environment variables

Configure these in Vercel for the production deployment:

- `NEXT_PUBLIC_SUPABASE_URL`
- Either `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (recommended for new projects) or `NEXT_PUBLIC_SUPABASE_ANON_KEY` (legacy key name)
- `SUPABASE_SERVICE_ROLE_KEY` (server-side only; never expose to the browser)
- `STRIPE_SECRET_KEY` (a live secret API key beginning with `sk_live_`; server-side only)
- `STRIPE_WEBHOOK_SECRET` (the signing secret for the production Stripe webhook endpoint)
- `STRIPE_PREMIUM_PRICE_ID` (the live recurring Premium price ID)
- `NEXT_PUBLIC_APP_URL` (canonical production origin: `https://vypr-gaming.vercel.app`)

Never place a Supabase service-role key, Stripe secret key, or webhook signing secret in a `NEXT_PUBLIC_*` variable or browser code.

## Supabase authentication setup

The production password-recovery email template uses a token-hash callback link:

```html
<a href="{{ .SiteURL }}/auth/callback?next=/auth/reset-password&token_hash={{ .TokenHash }}&type=recovery">
  Reset Your Password
</a>
```

In Supabase Authentication URL configuration:

1. Set the Site URL to `https://vypr-gaming.vercel.app`.
2. Add the production callback URL `https://vypr-gaming.vercel.app/auth/callback` to the allowed redirect URLs. Add preview callback URLs only if preview deployments are intentionally used.
3. Keep the password-recovery email template's token-hash link above. This flow has been successfully tested against the production site.
4. Keep the Supabase project URL and public client key in Vercel environment variables, then redeploy after changing them.

The email template and Supabase project settings are outside this Git repository and must be verified in the connected Supabase project.

## VYPR special reward codes

- Personal invite codes track referrals only.
- The first 20 eligible new accounts receive the one-time founding-member offer. The founder and designated test account are excluded from the count.
- The database allocates each eligible slot atomically during account creation and stores the original registered email address. The redemption function checks that exact email address and rejects accounts whose email has since changed.
- The actual promotional code is not stored in player-readable metadata or exposed through the public website. The signup confirmation email template conditionally includes it using the server-assigned `first20_claim_number` marker. The code is never shown in the signup UI.
- Install the HTML from `FIRST20_EMAIL_TEMPLATE.html` in Supabase Authentication → Email Templates → Confirm signup. This template setting is managed in Supabase and is not deployed by GitHub. Supabase's built-in mailer is restricted to team-authorized addresses; configure custom SMTP (or a Send Email Hook) and keep Confirm email enabled to deliver to ordinary players. Existing eligible accounts created before this template was configured need a separate transactional email send once the mail provider is configured.

## Local development

Requires Node.js 20 or later.

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

A GitHub Actions build workflow is included at `.github/workflows/ci.yml` and runs on pushes to `main` and pull requests targeting `main`.

## Important security boundary

Match Points are VYPR's single points balance. Points earned in matches, events, tournaments, and eligible promotions can be redeemed for discounts, Premium rewards, and tournament-entry credits. There is no separate Rewards Points balance. Real-money features must remain disabled until payment processing, server-side controls, security review, and all applicable legal and publisher requirements are independently verified. Never trust client-side balances or client-submitted match outcomes to move money.


## Published policy pages

The following public policy routes are published and available for payment-provider diligence:

- /refund-policy — Refund & Cancellation Policy
- /terms — Terms & Conditions
- /privacy — Privacy Policy

A shared site footer links to these pages and Help & Support. Real-money deposits, wagers, paid entries, cash prizes, and withdrawals remain disabled until the selected payment provider has approved VYPR’s complete model and the production integration is configured.
