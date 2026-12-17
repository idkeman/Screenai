# Screen AI

A standalone browser-based screen-analysis website. The full AI menu is the home page and opens automatically; there is no chat interface, launcher, or separate welcome screen.

## Features
- Browser-native screen capture with automatic Document Picture-in-Picture floating when supported.
- Ten-provider automatic fallback cycle: Z.AI, Groq, OpenRouter, Cohere, Mixlayer, SenseNova, Moondream, VLM Run, UnoRouter, then Cloudflare.
- Document extraction for PDF, DOCX, XLS/XLSX, CSV, TXT, Markdown, JSON, XML, HTML, and LOG.
- Up to six additional image attachments.
- Optional automatic screen analysis every five seconds.
- Supabase Edge Function backend; provider credentials remain in Supabase secrets.

## Deployment
Enable GitHub Pages for the `main` branch and repository root. The site is static and requires no build step.

Screen sharing requires HTTPS or localhost. Automatic floating uses the browser's Document Picture-in-Picture support; unsupported browsers keep the menu on the main page.

## Privacy
Screen capture begins only after the user clicks **Start screen share** and approves the browser's sharing prompt. Captured frames and selected attachments are sent to the configured Supabase Edge Function for AI processing. Provider API keys and Supabase secrets are not stored in this repository.