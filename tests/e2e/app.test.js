import test from 'node:test'; // Node test runner for asynchronous tests
import assert from 'node:assert/strict'; // Strict assertion library
import { Readable, Writable } from 'node:stream'; // Stream utilities to mock HTTP req/res
import { requestHandler } from '../../src/server.js'; // Import server request handler directly
import { BOARD_SIZE, getSolutionValue } from '../../src/game.js'; // Game constants/utilities needed for expectations

function createMockRequest({ method, url, body = null, headers = {} }) { // Fabricate mock request/response objects
  const payload = typeof body === 'string' ? body : body == null ? null : JSON.stringify(body); // Encode payload to string
  const req = new Readable({ // Create readable stream to simulate request body
    read() { // Implement read method
      if (payload) { // If payload exists
        this.push(payload); // Push payload data into stream
      }
      this.push(null); // Signal EOF
    },
  });
  req.method = method; // Assign HTTP method
  req.url = url; // Assign request URL
  req.headers = { // Merge headers with default content type
    'content-type': 'application/json', // Default JSON content type
    ...headers, // Allow overrides
  };

  const chunks = []; // Collect response data chunks
  const res = new Writable({ // Create writable stream for response body
    write(chunk, _encoding, callback) { // Write handler for response
      chunks.push(Buffer.from(chunk)); // Accumulate chunk
      callback(); // Acknowledge write completion
    },
    final(callback) { // Called when stream finishes
      callback(); // Simply acknowledge finalization
    },
  });
  res.statusCode = 200; // Default status code
  res.headers = {}; // Storage for headers
  res.writeHead = (statusCode, headersMap = {}) => { // Mock writeHead method
    res.statusCode = statusCode; // Store status
    res.headers = headersMap; // Store headers
    return res; // Allow chaining
  };
  res.end = (data) => { // Mock end method to finalize response
    if (data) { // If final data provided
      chunks.push(Buffer.from(data)); // Append to chunks
    }
    res.body = Buffer.concat(chunks).toString(); // Combine chunks into string body
    res.emit('finish'); // Emit finish event to resolve awaiting code
  };

  return { req, res }; // Return mock request and response objects
}

async function dispatch(options) { // Helper to execute request handler with mocks
  const { req, res } = createMockRequest(options); // Create mock req/res streams
  const responsePromise = new Promise((resolve, reject) => { // Promise resolves when response finishes
    res.once('finish', () => { // Listen for finish event
      resolve({ // Resolve with response details
        statusCode: res.statusCode, // HTTP status code
        headers: res.headers, // Response headers
        body: res.body ? JSON.parse(res.body) : null, // Attempt JSON parse of response body
      });
    });
    res.once('error', reject); // Reject on response errors
    req.once('error', reject); // Reject on request stream errors
  });

  await requestHandler(req, res); // Invoke server handler with mock streams
  return responsePromise; // Await and return parsed response
}

test('Sudoku API supports fetching puzzle and validating moves', async () => { // Integration test for puzzle API
  const puzzleResponse = await dispatch({ method: 'GET', url: '/api/puzzle' }); // Request puzzle data
  assert.equal(puzzleResponse.statusCode, 200); // Ensure successful status
  assert.equal(Array.isArray(puzzleResponse.body.board), true); // Body should contain board array
  assert.equal(puzzleResponse.body.board.length, BOARD_SIZE); // Board should match standard size

  const board = puzzleResponse.body.board.map((row) => row.map((value) => (value == null ? null : Number(value)))); // Normalize board values

  const row = 0; // Sample row index for test move
  const col = 2; // Sample column index for test move
  const solutionValue = getSolutionValue(row, col); // Obtain correct value from solution

  const validBoard = board.map((r) => r.slice()); // Clone board for valid move scenario
  validBoard[row][col] = solutionValue; // Apply correct digit to clone

  const validResponse = await dispatch({ // Validate move with correct value
    method: 'POST',
    url: '/api/validate',
    body: { row, col, value: solutionValue, board: validBoard }, // Include board snapshot
  });

  assert.equal(validResponse.statusCode, 200); // Expect success status
  assert.equal(validResponse.body.valid, true); // Move should be accepted
  assert.equal(validResponse.body.completed, false); // Puzzle should remain incomplete

  const invalidRowBoard = board.map((r) => r.slice()); // Clone board for invalid scenario
  invalidRowBoard[row][col] = 5; // Insert incorrect value (creates row conflict)

  const invalidRowResponse = await dispatch({ // Validate move with incorrect value
    method: 'POST',
    url: '/api/validate',
    body: { row, col, value: 5, board: invalidRowBoard }, // Use conflicting value
  });

  assert.equal(invalidRowResponse.statusCode, 200); // Still HTTP 200
  assert.equal(invalidRowResponse.body.valid, false); // Move should be rejected
  assert.equal(invalidRowResponse.body.reason, 'conflict_row'); // Reason should indicate row conflict

  const solvedBoard = Array.from({ length: BOARD_SIZE }, (_, r) => ( // Build solved board
    Array.from({ length: BOARD_SIZE }, (__unused, c) => getSolutionValue(r, c)) // Fill with solution digits
  ));

  const solvedResponse = await dispatch({ // Validate move when board is solved
    method: 'POST',
    url: '/api/validate',
    body: { row: 4, col: 4, value: getSolutionValue(4, 4), board: solvedBoard }, // Provide solved board
  });

  assert.equal(solvedResponse.statusCode, 200); // Success status
  assert.equal(solvedResponse.body.valid, true); // Move still valid
  assert.equal(solvedResponse.body.completed, true); // Server should mark board complete
});
