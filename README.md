# MultiKT

**Watch Kick & Twitch Together** — a sleek, dark-mode multistream viewer built with Next.js that lets you watch multiple Kick and Twitch livestreams side-by-side with integrated live chat and instant shareable URLs.

## Features

- **Cross-Platform Multistreaming**: Mix and match **Kick** (`#53FC18`) and **Twitch** (`#9146FF`) channels in the same viewport.
- **Flexible Layouts**: Switch between `Auto`, `2-Up`, `4-Up`, `Focus`, and `Single` layouts to match any stream count.
- **Integrated Live Chat**: Switch between each active channel's embedded live chat without leaving the page.
- **Smart Input Parsing**: Paste full URLs (`kick.com/user`, `twitch.tv/user`), platform prefixes (`kick:user`, `twitch:user`), or plain channel names.
- **Shareable URLs**: Active streams sync to the URL query string so you can bookmark or share your exact multistream setup.
- **Dark Streaming UI**: Built on a deep `#09090b` / `#0f0f13` palette with subtle zinc borders and sleek scrollbars.

## Tech Stack

- [Next.js](https://nextjs.org/) (App Router) + React 19
- TypeScript
- Tailwind CSS v4
- [Lucide Icons](https://lucide.dev/)

## Local Development

Install dependencies and start the development server:

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

### Other Commands

```bash
npm run build   # Create production build
npm run start   # Run production server
npm run lint    # Run ESLint
```

## Shareable URLs

MultiKT encodes active streams in the `streams` query parameter as a comma-separated list of `platform:channel` pairs:

```text
/?streams=kick:xqc,twitch:ibai
```

Opening a shared link automatically loads all valid, deduplicated channels in order.

## Kick OAuth 2.1 Setup (Native Kick Chat)

MultiKT supports sending messages directly to Kick chats via the official **Kick OAuth 2.1 (PKCE)** flow and Kick Public API v1.

1. Create a Kick Developer application in your [Kick Developer Settings](https://kick.com/settings/developer).
2. Add your Redirect URI:
   - Local development: `http://localhost:3000/api/auth/kick/callback`
   - Production: `https://<your-domain>/api/auth/kick/callback`
3. Enable the scopes `user:read`, `channel:read`, and `chat:write`.
4. Copy `.env.example` to `.env.local` and fill in your credentials:

```bash
cp .env.example .env.local
```

```env
KICK_CLIENT_ID=your_kick_client_id
KICK_CLIENT_SECRET=your_kick_client_secret
# Optional override (defaults to <origin>/api/auth/kick/callback)
# KICK_REDIRECT_URI=http://localhost:3000/api/auth/kick/callback
```

5. Restart `npm run dev`. OAuth tokens are stored securely in `httpOnly`, `SameSite=Lax` cookies and refreshed automatically on the server.

## Twitch OAuth 2.0 Setup (Followed Live Streams & Autocomplete)

MultiKT integrates with the official **Twitch OAuth 2.0** flow and Twitch Helix API to display your live followed channels, check live status, and power live channel autocomplete search.

1. Register an application in the [Twitch Developer Console](https://dev.twitch.tv/console/apps).
2. Add your OAuth Redirect URL:
   - Local development: `http://localhost:3000/api/auth/twitch/callback`
   - Production: `https://<your-domain>/api/auth/twitch/callback`
3. Add your credentials to `.env.local`:

```env
TWITCH_CLIENT_ID=your_twitch_client_id
TWITCH_CLIENT_SECRET=your_twitch_client_secret
# Optional override (defaults to <origin>/api/auth/twitch/callback)
# TWITCH_REDIRECT_URI=http://localhost:3000/api/auth/twitch/callback
```

4. Restart `npm run dev`. User OAuth tokens (`user:read:follows`) are stored in `httpOnly`, `SameSite=Lax` cookies with automatic refresh, and public live status / search endpoints automatically fall back to a cached Twitch App Access Token.

## License

See [LICENSE](./LICENSE) for details.
