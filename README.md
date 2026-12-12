# PadhAI

> **Learn differently. Think independently.**

PadhAI is a conversational AI tutor designed to make learning intuitive, interactive, and personalized. Instead of simply providing answers, it aims to guide students through concepts, reasoning, and problem-solving at their own pace.

[Live Demo](https://padh-ai-ashen.vercel.app/) · [Development Roadmap](ROADMAP.md)

## Current Experience

- Conversation-first interface for educational questions and coding doubts.
- Premium light and dark themes with smooth animations and responsive layouts.
- Discussion-first learning with an explicit Get Solution option when the on-device tutor is ready.
- Browser-local personalization defaults on where supported, with privacy controls in Settings.
- Experimental on-device AI tutoring requires a compatible WebGPU browser and an explicit first download of about 1.44 GB.

## What's Next

- Reliable, adaptive AI tutoring across academic subjects.
- Automatic live sketches with visible marker movement and natural handwriting, directly within relevant chat replies.
- Step-by-step visual tracing of algorithms, trees, recursion, equations, and scientific concepts.
- Personalized practice, misconception-aware explanations, and revision.
- Natural multilingual interaction in English, Hindi, and Hinglish, including voice.

The goal is to let students simply ask questions while PadhAI chooses the most useful teaching approach — without separate drawing modes or fixed lessons.

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js, React, TypeScript |
| Styling | Tailwind CSS, CSS animations |
| Backend | Next.js Route Handlers, Zod |
| AI | Experimental browser-local inference; Gemini and Cloudflare Workers AI development/evaluation |
| Testing | Vitest, React Testing Library |
| Deployment | Vercel, GitHub Actions |

## Getting Started

Requires Node.js 22+.

```bash
git clone https://github.com/Krishna-12-git/PadhAI.git
cd PadhAI
npm ci
npm run dev -- --hostname 127.0.0.1
```

Open [http://localhost:3000](http://localhost:3000).

The default interface does not require a hosted AI API key. Keep credentials in ignored local environment files and never commit them.

## Development Checks

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## Project Status

PadhAI UI 2.0 is live. AI tutoring remains experimental, and hosted inference is disabled in the public deployment while teaching quality, privacy, eligibility, and usage safeguards are evaluated.

See the [roadmap](ROADMAP.md) for development progress and remaining work.

---

Built by [Krishna Gupta](https://github.com/Krishna-12-git).
