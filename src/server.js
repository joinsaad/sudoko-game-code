import http from 'node:http'; // Node's HTTP module for creating the web server
import fs from 'node:fs/promises'; // Promisified filesystem APIs for serving static files
import path from 'node:path'; // Path utilities for safe path handling
import { fileURLToPath } from 'node:url'; // Convert module URL to filesystem path resolution
import { // Import shared Sudoku logic utilities
  getInitialBoard, // Function to retrieve the starting board state
  getFixedMask, // Function to compute which cells are immutable clues
  validateMove, // Function that validates a move against Sudoku rules
  isBoardComplete, // Function that checks if the board equals the solution
  getSolutionValue, // Function that returns the solution value for specific coordinates
  puzzleId, // ID of the puzzle loaded from disk
} from './game.js';

const __filename = fileURLToPath(import.meta.url); // Determine current module's filename
const __dirname = path.dirname(__filename); // Derive directory name of current module
const publicDir = path.resolve(__dirname, '../public'); // Resolve absolute path to static public directory
const PORT = Number(process.env.PORT) || 3000; // Read port from env or default to 3000

const defaultHeaders = { // Base headers applied to most responses
  'Access-Control-Allow-Origin': '*', // Allow cross-origin requests (simplifies local testing)
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', // Permit GET/POST/API preflight methods
  'Access-Control-Allow-Headers': 'Content-Type', // Permit Content-Type header for JSON payloads
};

const sendJson = (res, statusCode, payload) => { // Convenience helper to respond with JSON
  const body = JSON.stringify(payload); // Serialize payload to JSON string
  res.writeHead(statusCode, { // Write headers and status code
    ...defaultHeaders, // Apply CORS defaults
    'Content-Type': 'application/json', // Indicate JSON body
    'Content-Length': Buffer.byteLength(body), // Provide body length for efficiency
  });
  res.end(body); // Send response body and finish the request
};

const sendNotFound = (res) => { // Send a standard 404 text response
  res.writeHead(404, { // Set not-found status
    ...defaultHeaders, // Apply shared headers
    'Content-Type': 'text/plain; charset=utf-8', // Plain text response type
  });
  res.end('Not found'); // Emit simple message body
};

const parseRequestBody = (req) => new Promise((resolve, reject) => { // Consume and parse JSON request body
  let data = ''; // Buffer incoming chunks
  req.on('data', (chunk) => { // Listen for data events
    data += chunk; // Append chunk to buffer
    if (data.length > 1e6) { // Guard against excessively large payloads (~1MB)
      reject(new Error('payload_too_large')); // Reject promise with custom error
      req.destroy(); // Terminate the connection to stop receiving data
    }
  });
  req.on('end', () => { // When request ends
    if (!data) { // If no payload was sent
      resolve({}); // Resolve with empty object
      return; // Exit handler
    }
    try { // Attempt JSON parsing
      const parsed = JSON.parse(data); // Parse string into object
      resolve(parsed); // Resolve promise with parsed object
    } catch (error) { // Handle JSON parsing errors
      reject(new Error('invalid_json')); // Reject with custom invalid JSON error
    }
  });
  req.on('error', reject); // Forward stream errors to rejection handler
});

const mimeTypes = { // Lookup table for basic MIME types
  '.html': 'text/html; charset=utf-8', // HTML pages
  '.css': 'text/css; charset=utf-8', // Stylesheets
  '.js': 'application/javascript; charset=utf-8', // JavaScript modules
  '.json': 'application/json; charset=utf-8', // JSON files
  '.svg': 'image/svg+xml', // SVG images
  '.png': 'image/png', // PNG images
  '.jpg': 'image/jpeg', // JPEG images
  '.jpeg': 'image/jpeg', // JPEG aliases
  '.ico': 'image/x-icon', // Favicons
};

const getContentType = (filePath) => mimeTypes[path.extname(filePath).toLowerCase()] || 'application/octet-stream'; // Determine appropriate content type for file

const serveStatic = async (req, res) => { // Handle serving static assets from /public
  const { url = '/' } = req; // Extract requested URL path (default root)
  const [pathname] = url.split('?'); // Remove query string for file resolution
  const relativePath = pathname === '/' ? 'index.html' : pathname.replace(/^\//, ''); // Map root to index.html and strip leading slash
  const sanitized = path.normalize(relativePath).replace(/^\.\.(?:[\\/]|$)/, ''); // Normalize and prevent directory traversal
  const filePath = path.join(publicDir, sanitized); // Build absolute path to target file

  try { // Attempt to retrieve and send the file
    const stats = await fs.stat(filePath); // Check file metadata
    if (stats.isDirectory()) { // Reject directory access
      sendNotFound(res); // Return 404 for directories
      return; // Exit handler
    }
    const file = await fs.readFile(filePath); // Read file contents
    const contentType = getContentType(filePath); // Determine MIME type
    res.writeHead(200, { // Write success status and headers
      ...defaultHeaders, // Include shared headers
      'Content-Type': contentType, // Provide MIME type
      'Content-Length': file.length, // Provide content length
    });
    res.end(file); // Send file contents to client
  } catch (error) { // Handle filesystem errors
    if (error.code === 'ENOENT') { // File not found
      sendNotFound(res); // Respond with 404
    } else { // Any other error
      res.writeHead(500, { // Internal server error status
        ...defaultHeaders, // Include shared headers
        'Content-Type': 'text/plain; charset=utf-8', // Plain text error body
      });
      res.end('Internal Server Error'); // Send generic error message
    }
  }
};

const handlePuzzleRequest = (res) => { // Respond to GET /api/puzzle
  sendJson(res, 200, { // Send success JSON response
    id: puzzleId, // Include puzzle identifier
    board: getInitialBoard(), // Provide initial board array
    fixed: getFixedMask(), // Provide fixed cell mask
  });
};

const handleValidateRequest = async (req, res) => { // Handle POST /api/validate
  try { // Wrap in try/catch for parsing/validation errors
    const payload = await parseRequestBody(req); // Parse request body JSON
    const { row, col } = payload; // Extract row and column indices
    const value = Number(payload.value); // Convert value to number
    const board = payload.board; // Extract current board snapshot

    const result = validateMove({ row, col, value, board }); // Run move validation using shared logic

    if (!result.valid) { // If move is invalid
      sendJson(res, 200, { valid: false, reason: result.reason }); // Return invalid response with reason
      return; // Exit handler
    }

    const completed = Array.isArray(board) ? isBoardComplete(board) : false; // Determine completion state if board structure is valid
    sendJson(res, 200, { // Respond with success payload
      valid: true, // Indicate move is valid
      reason: result.reason, // Provide reason code (e.g., 'ok')
      solutionValue: getSolutionValue(row, col), // Provide solution digit for convenience
      completed, // Include whether puzzle is complete
    });
  } catch (error) { // Handle parsing or payload errors
    if (error.message === 'invalid_json') { // Detect invalid JSON parsing
      sendJson(res, 400, { error: 'invalid_json' }); // Respond with bad request
      return; // Exit handler
    }
    if (error.message === 'payload_too_large') { // Detect oversized payload
      sendJson(res, 413, { error: 'payload_too_large' }); // Respond with payload too large
      return; // Exit handler
    }
    sendJson(res, 500, { error: 'server_error' }); // Fallback to generic server error
  }
};

const handleOptions = (res) => { // Respond to HTTP OPTIONS preflight requests
  res.writeHead(204, { // No-content status code
    ...defaultHeaders, // Apply shared headers
  });
  res.end(); // Finish response with no body
};

export async function requestHandler(req, res) { // Central HTTP request router
  const { method, url = '' } = req; // Extract request method and URL (default empty string)

  if (method === 'OPTIONS') { // Handle CORS preflight early
    handleOptions(res); // Invoke helper to respond
    return; // Exit handler
  }

  if (url.startsWith('/api/puzzle') && method === 'GET') { // Match puzzle retrieval endpoint
    handlePuzzleRequest(res); // Send puzzle data
    return; // Exit handler
  }

  if (url.startsWith('/api/validate') && method === 'POST') { // Match validation endpoint
    await handleValidateRequest(req, res); // Process validation request asynchronously
    return; // Exit handler
  }

  if (method === 'GET') { // Fallback to static serving for GET requests
    await serveStatic(req, res); // Serve file from public directory
    return; // Exit handler
  }

  res.writeHead(405, { // For any other method, send method-not-allowed
    ...defaultHeaders, // Apply shared headers
    'Content-Type': 'text/plain; charset=utf-8', // Plain text response body
  });
  res.end('Method Not Allowed'); // Inform client method is unsupported
}

export function buildServer() { // Factory that constructs the HTTP server instance
  return http.createServer((req, res) => { // Create server with request listener
    requestHandler(req, res).catch((error) => { // Delegate to async handler and catch promise rejections
      console.error('Unhandled request error', error); // Log unexpected errors
      res.writeHead(500, { // Respond with server error status
        ...defaultHeaders, // Include shared headers
        'Content-Type': 'text/plain; charset=utf-8', // Plain text error message
      });
      res.end('Internal Server Error'); // Send fallback error body
    });
  });
}

if (process.env.NODE_ENV !== 'test') { // Only start listening when not running tests
  const server = buildServer(); // Create server instance
  server.listen(PORT, () => { // Begin listening on configured port
    console.log(`Server listening on http://localhost:${PORT}`); // Log startup message for developers
  });
}
