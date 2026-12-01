# Agent instructions

## Documentation rules

- `README.md` is a concise instruction for humans: setup, local run, Docker, and deployment.
- `specification.md` is the architecture specification for coding agents: scope, data model, API, security, configuration, and build/deploy design.
- Whenever you change code, configuration, API behaviour, deployment, or setup steps, update `specification.md` in the same change so it matches the implementation.
- Whenever a change affects setup, running, or deployment steps for humans, update `README.md` in the same change.
- Keep `README.md` short. Put architectural detail in `specification.md`, not in `README.md`.
- Do not leave either file describing behaviour that no longer exists.

## Project layout

- `backend/`: Python 3.12, FastAPI, SQLAlchemy. Tests in `backend/tests`.
- `frontend/`: React + Vite, served by nginx in Docker.
- `docker-compose.yml` and `.env.example`: deployment files. Never commit a real `.env`.
- `specification/implementation.md`: implementation plan and acceptance checks.
- `progress.md`: task progress tracker.

## Deployment

- images are built in github pipeline
- project is deployed at server named `debian` at path `/home/debian/skrypty/docker/listjj2`
- when asked to, you may access and modify it with termial ssh commands like this: `ssh debian ls /home/debian/skrypty/docker/listjj2`