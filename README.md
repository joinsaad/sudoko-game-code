# Sudoku Game

This project implements a simple Sudoku game with a Node.js backend and a vanilla JavaScript frontend. The backend validates moves server-side, while the frontend provides immediate feedback to the player. The codebase is framework-free to keep the implementation transparent and easy to follow.

## Project Structure

```
├── data/              # Static puzzle and solution data
├── public/            # Frontend HTML, CSS, and JS assets
├── src/               # Backend server and shared game logic
├── tests/             # Unit and end-to-end tests using node:test
├── Dockerfile         # Container image definition
└── docs/deployment.md # Cloud deployment walkthrough
```

## Prerequisites

- Node.js 18 or newer

## Local Development

```bash
npm install
npm start
```

The server listens on `http://localhost:3000` and serves both the API and static frontend assets. Set the `PORT` environment variable (e.g. `PORT=3004 npm start`) if you need to avoid a clash with another service. For development you can keep the server running with `npm start` and refresh the browser as you make changes.

## Running Tests

- `npm run test:unit` – validates core Sudoku logic
- `npm run test:e2e` – exercises the HTTP layer end-to-end (without opening sockets)
- `npm run test:playwright` – drives the browser UI with Playwright
- `npm test` – runs the full suite (unit, API, and UI)

## Docker

Build and run the application in a container:

```bash
docker build -t sudoku-app .
docker run -p 3000:3000 sudoku-app
```

This uses the provided `Dockerfile`, which installs dependencies, copies the source, and starts the server.

## Deployment

Instructions for deploying the containerised app to AWS Elastic Beanstalk (without Kubernetes) are available in [`docs/deployment.md`](docs/deployment.md).
