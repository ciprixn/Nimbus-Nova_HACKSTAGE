# Repertus web app

The Romanian interface uses Next.js, React and the Go API. See the [project README](../README.md) for the full setup and demo walkthrough.

For the local judges’ demo, run `python3 scripts/demo.py` from the repository root, then open [the screen picker](http://localhost:3186/demo).

For regular development, start the Go API, run `npm ci` and `npm run dev` here, then open [localhost:3000](http://localhost:3000). The client reads `NEXT_PUBLIC_API` at build time and defaults to `http://localhost:8000/api/v1`. Production uses `/api/v1`.

Run `npm run lint` and `npm run build` before publishing. The local demo requires the launcher's development environment and is disabled in production.
