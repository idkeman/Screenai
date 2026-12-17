# Screen AI

A standalone browser-based AI screen assistant, migrated from the Screen AI implementation in [Stocktelligence](https://github.com/idkeman/Stocktelligence).

## Features

- Browser-native screen capture using `getDisplayMedia()`.
- Automatic floating assistant using the Document Picture-in-Picture API where supported.
- Full-screen chat mode with **Alt + P**.
- Automatic provider rotation and fallback in this order:
  1. Z.AI
  2. Groq
  3. OpenRouter
  4. Cohere
  5. Mixlayer
  6. SenseNova
  7. Moondream
  8. VLM Run
  9. UnoRouter
  10. Cloudflare
- Manual provider selection.
- Document extraction for PDF, DOCX, XLSX/XLS, CSV, TXT, Markdown, JSON, XML, HTML, and LOG files.
- Image attachments and screen-frame analysis.
- Chat history and provider rotation persistence in browser storage.

## Architecture

- `index.html`: standalone landing page.
- `screen-ai.js`: complete browser-side Screen AI implementation, including the floating panel, screen capture, chat, file/image handling, provider cycling, and shortcuts.
- `supabase/functions/smooth-service/index.ts`: source snapshot of the existing deployed Supabase Edge Function (version 34) that routes requests to the providers. Provider API credentials stay in Supabase secrets and are never placed in this repository.

## Run / deploy

This is a static website. It can be hosted with GitHub Pages; no build step or package installation is required. Enable Pages for the repository's `main` branch and root folder.

Screen sharing requires a secure context (HTTPS or localhost). Automatic floating uses the browser's Document Picture-in-Picture support; browsers without it keep the compact assistant on the page.

## Limits

The browser implementation retains its existing attachment limits, extraction behavior, and server-side validation. Provider availability, quotas, model access, and free-tier limits are controlled by the upstream providers and are not guaranteed by this website.

## Security

Never put provider API keys, Supabase service-role keys, or other secrets in frontend files or commit them to this repository. The browser sends requests to the existing Supabase Edge Function; all provider credentials are read server-side from Supabase secrets.
