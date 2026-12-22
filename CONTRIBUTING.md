# Contributing to Herald

Thank you for contributing to Herald.

## Local Setup

1. Clone the repository and activate git hooks:
   ```bash
   git clone https://github.com/ancure-2004/herald-agent.git
   cd herald-agent
   ./setup
   ```
2. Copy `.env.example` to `.env` (or use `docker compose up -d --build` for a containerized environment).

## Quality Checks

Run these before opening a pull request:

```bash
# Backend tests & lint
cd backend
.venv/bin/python -m pytest -v
.venv/bin/python -m ruff check .

# Frontend typecheck & lint (zero warnings enforced)
cd ../frontend
npx tsc --noEmit
npm run lint -- --max-warnings=0
```

## Pull Request Guidelines

- Keep changes focused and scoped to one logical task per commit.
- Never commit `.env` files, API keys, or local `.db` files.
- Include a clear summary and verification evidence in your PR description.
