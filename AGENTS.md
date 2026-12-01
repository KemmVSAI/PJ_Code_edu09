# Repository Guidelines

## Project Structure

The Python backend lives in `src/`: `api/` contains routes, `agents/` contains workflow nodes and tools, `services/` holds integrations and business logic, and `models/` defines data models. Backend tests are under `tests/`, grouped by API, agents, and services. `frontendvip/` is the Vite/React client and its server; it has its own `AGENTS.md`. Evaluation scripts and datasets are in `eval/`, helper scripts in `scripts/`, and product documentation in `docs/` (including the maintained guidebook at `docs/guide/`).

## Build, Test, and Development

- `uvicorn src.main:app --reload --port 8000` runs the backend locally.
- `pytest` or `make test` runs the Python suite; `ruff check src/ tests/` checks Python style.
- `make eval` runs the evaluation regression suite; `make eval-strict` fails on unmet thresholds.
- In `frontendvip/`, run `pnpm dev` for local development, `pnpm build` to build client and server, `pnpm test` for Vitest, and `pnpm typecheck` for TypeScript checks.

## Style and Naming

Python targets 3.11, uses four-space indentation, double quotes, and a 120-character configured line length. Follow Ruff’s rules in `ruff.toml`; use `snake_case` for modules/functions and `PascalCase` for classes. Frontend formatting uses Prettier (`frontendvip/.prettierrc`); follow existing TypeScript/React naming and component patterns.

## Testing

Name Python tests `test_*.py` and test functions `test_*`; place new tests alongside the relevant area under `tests/`. Add focused regression coverage for behavior changes. Frontend tests use Vitest and should follow existing conventions. No repository-wide coverage threshold is configured.

## Commits and Pull Requests

Use Conventional Commit prefixes such as `feat:`, `fix:`, `docs:`, `test:`, `refactor:`, or `chore:`. PRs should explain the change and its rationale, complete the checklist in `.github/PULL_REQUEST_TEMPLATE.md`, and report relevant checks. Changes under `docs/guide/**` require review from the book maintainers; describe the chapter and reason for the edit. Never commit credentials; keep real values in ignored `.env` files and placeholders in `.env.example`.
