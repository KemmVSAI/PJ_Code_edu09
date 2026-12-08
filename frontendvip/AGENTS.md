# Frontend repository guide

`frontendvip/` is the Vite/React client for LitReview Agent. Follow the root
`AGENTS.md` for repository-wide conventions.

## Structure

- `client/App.tsx` defines SPA routes, authentication guards, and providers.
- `client/pages/` contains route pages; `client/components/` contains UI and
  feature components; `client/lib/` contains API, auth, and theme helpers.
- `client/global.css` and `tailwind.config.ts` define shared light/dark tokens.
- `server/` is the small Express server used by Vite and the production bundle.
  LitReview APIs live in the Python backend under the repository's `src/`.
- `netlify/functions/` hosts the Express adapter for Netlify.

## Commands

Use pnpm and `pnpm-lock.yaml` as the dependency source of truth.

```bash
pnpm install
pnpm dev
pnpm typecheck
pnpm test
pnpm build
```

The Vite dev server proxies `/api/v1` to the Python backend on port 8000.
Start that backend from the repository root with
`uvicorn src.main:app --reload --port 8000`.

## Changes

- Follow nearby React/TypeScript patterns and `.prettierrc`.
- Use shared theme tokens for both light and dark mode; verify contrast for
  regular, hover, selected, and disabled control states.
- Add focused Vitest coverage for behavior changes. Run `pnpm typecheck` and
  `pnpm build` before handing off UI or configuration changes.
- Keep local secrets in ignored `.env` files. Do not commit generated `dist/`,
  `node_modules/`, or a second package-manager lockfile.
