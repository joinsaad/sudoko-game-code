# Sudoku Application Architecture

This document explains how the Sudoku project is wired together and outlines the runtime flow from the browser to the server and back again.

## High-Level Overview

The application is split into three layers:

1. **Frontend (public/)** – A vanilla JavaScript single-page interface renders the Sudoku grid, captures user input, and requests validation from the server.
2. **API server (src/server.js)** – A small HTTP server built on Node's core `http` module serves static assets and exposes two JSON endpoints: `/api/puzzle` and `/api/validate`.
3. **Shared game logic (src/game.js)** – A pure logic module loads the puzzle data, enforces Sudoku rules, and checks board completion. Both the server and tests use this module.

Static puzzle data lives in `data/puzzle.json`. Automated unit tests exercise the shared logic; an end-to-end test drives the HTTP handler without opening network sockets.

## Request Flow

1. **Initial load**
   - The browser requests `/`, which the Node server serves from `public/index.html`.
   - `public/main.js` immediately fetches `/api/puzzle` to retrieve the starting board and fixed-cell mask.
   - The frontend renders the 9×9 grid. Fixed cells are shown as read-only; empty cells become text inputs.

2. **Entering a move**
   - When a user types a digit into an editable cell, `main.js` sanitizes the input and updates the in-memory board state.
   - The frontend calls `POST /api/validate` with the proposed move (`row`, `col`, `value`) and the current board snapshot.
   - The server parses the body, passes the request to `validateMove` in `game.js`, and returns whether the move conflicts with Sudoku rules. If valid, the response also includes the canonical solution value and whether the board is solved.
   - The frontend highlights the cell accordingly (green for valid, red for invalid) and updates the status message.

3. **Completion**
   - Once every cell matches the solution, the server reports `completed: true`, prompting the UI to display a success message.

## Key Modules

### `src/game.js`
- Loads puzzle/solution matrices at startup.
- Normalizes board payloads to defensive copies.
- Performs validation checks: bounds, fixed cells, Sudoku row/column/subgrid constraints.
- Provides helpers to compute fixed-cell masks and full-board completion.

### `src/server.js`
- Creates a Node HTTP server without external frameworks.
- Serves static assets from `public/` and handles two JSON endpoints.
- Uses shared logic for validation and completion checks while responding to clients.

### `public/main.js`
- Manages UI state in an in-memory representation of the board.
- Renders the DOM grid, wires events, issues fetch requests, and reacts to server feedback.

## Tests

- `tests/unit/game.test.js` covers core logic (mutability, Sudoku conflicts, completion).
- `tests/e2e/app.test.js` stubs HTTP requests against `requestHandler` to ensure API correctness without binding sockets.
- `tests/playwright/sudoku.spec.js` opens the real UI in Chromium, validating rendering and server-driven feedback. The suite now covers grid rendering, validation states, clearing cells, reset flows, pending UI, and full-solve success messaging.

## Deployment Flow

1. Build and test locally (`npm test`).
2. Package Docker assets or push to ECR, depending on whether Elastic Beanstalk builds from source or pulls an image.
3. Deploy to Elastic Beanstalk single-instance environment – this keeps costs within the AWS Free Tier while serving the Node app.

Refer to `docs/deployment.md` for the deployment commands and cleanup steps.
