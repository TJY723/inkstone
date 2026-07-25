# Novel Studio

A local-first writing workspace for long-form fiction. It separates confirmed canon from ideas and AI candidates, tracks characters, rules, organizations, timelines and foreshadowing, and requires human confirmation before AI-generated content enters the story database.

## Quick start

```bash
npm install
npm run db:migrate
npm run dev
```

Open `http://localhost:3000`. AI features are optional; copy `.env.example` to `.env.local` and configure a compatible DeepSeek API key locally when needed. Never commit `.env.local`.

See [README.md](README.md) for the complete Chinese guide.
