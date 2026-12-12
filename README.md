# Ace

Ace is an AI-powered interview practice experience. It helps candidates rehearse role-specific questions, improve their answers, and build confidence before a real interview.

This repository contains the responsive landing page, Clerk-powered authentication, and a protected dashboard for Ace.

## Author

- **Aryan**
- GitHub: [istmX](https://github.com/istmX)
- Contact: `xparyan68@gmail.com`

The source is proprietary. See [LICENSE.md](./LICENSE.md) for the usage terms.

## What is included

- Landing page with:
  - Hero section and call-to-action
  - Interview practice demo
  - Feature and workflow explanations
  - Testimonials
  - Free, Practice, and Career pricing plans
  - Frequently asked questions
- Responsive navigation with desktop and mobile layouts
- Clerk-powered login, signup, and forgot-password routes
- Google and GitHub OAuth sign-in
- Email verification and protected dashboard access
- Motion effects that respect the user's reduced-motion preference
- Shared UI primitives for buttons, inputs, icons, and branding

## Routes

| Route | Purpose |
| --- | --- |
| `/` | Ace marketing page |
| `/login` | Sign in with email/password or Google/GitHub |
| `/signup` | Create an account and verify email |
| `/forgot-password` | Reset account password |
| `/dashboard` | Protected dashboard |

Clerk provides authentication and session management. Configure the Clerk development keys before running the app; the dashboard requires an active session.

## Tech stack

- Next.js 16 with the App Router
- React 19
- TypeScript
- Tailwind CSS 4
- Motion for React animations
- Tabler Icons
- pnpm

## Getting started

### Prerequisites

- Node.js 20 or newer
- pnpm

### Install dependencies

```bash
pnpm install
```

### Start the development server

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Available scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Start the development server |
| `pnpm lint` | Run ESLint |
| `pnpm build` | Create a production build |
| `pnpm start` | Serve the production build |

## Project structure

```text
app/                 Next.js routes and global styles
components/          Marketing, auth, and shared UI components
lib/                 Shared utilities
public/              Images, video, and other static assets
```

## Design documentation

- [Design tokens](./DESIGN_TOKENS.md)
- [Theming](./THEMING.md)
- [Color audit](./COLOR_AUDIT.md)
