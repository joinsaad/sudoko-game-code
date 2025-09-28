import fs from 'node:fs'; // Load Node's filesystem module to access the puzzle data file
import path from 'node:path'; // Use path utilities for cross-platform path resolution
import { fileURLToPath } from 'node:url'; // Convert module URL to a filesystem path

const __filename = fileURLToPath(import.meta.url); // Resolve the absolute filename for this module
const __dirname = path.dirname(__filename); // Derive the directory name containing this module
const dataPath = path.resolve(__dirname, '../data/puzzle.json'); // Build the absolute path to the puzzle JSON file
const raw = fs.readFileSync(dataPath, 'utf8'); // Read the JSON file contents as a UTF-8 string
const puzzleData = JSON.parse(raw); // Parse the JSON string into an object

export const BOARD_SIZE = 9; // Standard Sudoku board dimension (9x9)
export const puzzleId = puzzleData.id; // Expose the puzzle identifier for clients
const puzzle = puzzleData.puzzle; // Store the initial puzzle grid (with zeros for blanks)
const solution = puzzleData.solution; // Store the completed solution grid

const isWithinBounds = (index) => Number.isInteger(index) && index >= 0 && index < BOARD_SIZE; // Check that an index is within the grid limits
const isValidValue = (value) => Number.isInteger(value) && value >= 1 && value <= 9; // Confirm a candidate value is an integer between 1 and 9 inclusive

const normalizeBoard = (board) => { // Create a sanitized, numeric version of the supplied board
  if (!Array.isArray(board) || board.length !== BOARD_SIZE) { // Reject non-arrays or boards with incorrect row counts
    return null; // Signal invalid board structure
  }

  const normalized = []; // Prepare container for cleaned rows
  for (let row = 0; row < BOARD_SIZE; row += 1) { // Iterate over each Sudoku row
    const sourceRow = board[row]; // Pull the row from the supplied board
    if (!Array.isArray(sourceRow) || sourceRow.length !== BOARD_SIZE) { // Ensure the row is an array with correct length
      return null; // Abort if the row structure is invalid
    }

    const normalizedRow = []; // Accumulate sanitized values for this row
    for (let col = 0; col < BOARD_SIZE; col += 1) { // Walk each column in the row
      const cell = sourceRow[col]; // Read the current cell value
      if (cell === null || cell === undefined || cell === '') { // Treat null/undefined/empty string as an empty cell
        normalizedRow.push(null); // Store null for empty cells
        continue; // Skip further processing for this cell
      }
      const numeric = Number(cell); // Coerce the value to a number
      if (!Number.isInteger(numeric) || numeric < 0 || numeric > 9) { // Validate the numeric value is in range
        return null; // Reject the board if any value is invalid
      }
      normalizedRow.push(numeric === 0 ? null : numeric); // Convert zero to null or keep the digit
    }
    normalized.push(normalizedRow); // Append the sanitized row to the board copy
  }

  return normalized; // Return the sanitized clone of the board
};

export function getInitialBoard() { // Produce the initial board with nulls for blanks
  return puzzle.map((row) => row.map((cell) => (cell === 0 ? null : cell))); // Replace zeros with null for easy comparison
}

export function getFixedMask() { // Identify which cells are original clues
  return puzzle.map((row) => row.map((cell) => cell !== 0)); // Mark non-zero original entries as fixed
}

export function isCellMutable(row, col) { // Determine if a cell can be edited by the player
  if (!isWithinBounds(row) || !isWithinBounds(col)) { // Validate both coordinates
    return false; // Out-of-range cells are not editable
  }
  return puzzle[row][col] === 0; // Only original blanks (zeros) are mutable
}

export function validateMove({ row, col, value, board }) { // Evaluate whether a candidate move is legal
  if (!isWithinBounds(row) || !isWithinBounds(col)) { // Check coordinate bounds first
    return { valid: false, reason: 'out_of_bounds' }; // Flag invalid coordinates
  }

  if (!isCellMutable(row, col)) { // Prevent changes to fixed cells
    return { valid: false, reason: 'fixed_cell' }; // Report attempt on immutable cell
  }

  if (!isValidValue(value)) { // Ensure the supplied digit is within 1-9
    return { valid: false, reason: 'invalid_value' }; // Reject non-digit entries
  }

  const normalizedBoard = normalizeBoard(board); // Convert payload board to sanitized structure
  if (!normalizedBoard) { // Ensure normalization succeeded
    return { valid: false, reason: 'invalid_board' }; // Reject malformed board payloads
  }

  for (let r = 0; r < BOARD_SIZE; r += 1) { // Traverse each row to verify clues alignment
    for (let c = 0; c < BOARD_SIZE; c += 1) { // Traverse each column within the row
      if (puzzle[r][c] !== 0 && normalizedBoard[r][c] !== puzzle[r][c]) { // Detect tampering with original clues
        return { valid: false, reason: 'invalid_board' }; // Reject if a clue has been altered
      }
    }
  }

  const workingBoard = normalizedBoard.map((rowValues) => rowValues.slice()); // Clone the normalized board for mutation
  workingBoard[row][col] = value; // Apply the candidate move to the cloned board

  for (let c = 0; c < BOARD_SIZE; c += 1) { // Scan the row to detect duplicate digits
    if (c !== col && workingBoard[row][c] === value) { // Ignore the tested cell but look for same digit in row
      return { valid: false, reason: 'conflict_row' }; // Reject row conflicts
    }
  }

  for (let r = 0; r < BOARD_SIZE; r += 1) { // Scan the column for duplicates
    if (r !== row && workingBoard[r][col] === value) { // Check other rows in same column for the digit
      return { valid: false, reason: 'conflict_column' }; // Reject column conflicts
    }
  }

  const startRow = Math.floor(row / 3) * 3; // Compute the starting row of the 3x3 subgrid
  const startCol = Math.floor(col / 3) * 3; // Compute the starting column of the 3x3 subgrid
  for (let r = startRow; r < startRow + 3; r += 1) { // Iterate rows within the subgrid
    for (let c = startCol; c < startCol + 3; c += 1) { // Iterate columns within the subgrid
      if ((r !== row || c !== col) && workingBoard[r][c] === value) { // Skip the tested cell but check for duplicates
        return { valid: false, reason: 'conflict_subgrid' }; // Reject subgrid conflicts
      }
    }
  }

  return { valid: true, reason: 'ok' }; // Move is legal: report success
}

export function isBoardComplete(board) { // Determine whether the board matches the solution entirely
  const normalizedBoard = normalizeBoard(board); // Sanitize the supplied board representation
  if (!normalizedBoard) { // If normalization fails, it cannot be complete
    return false; // Invalid boards are considered incomplete
  }

  for (let row = 0; row < BOARD_SIZE; row += 1) { // Check every row index
    for (let col = 0; col < BOARD_SIZE; col += 1) { // Check every column index
      if (normalizedBoard[row][col] !== solution[row][col]) { // Compare against solution digits
        return false; // Any mismatch means the puzzle is unfinished
      }
    }
  }
  return true; // All values align with the solution, puzzle solved
}

export function getSolutionValue(row, col) { // Retrieve the solution digit for a particular cell
  if (!isWithinBounds(row) || !isWithinBounds(col)) { // Validate requested coordinates
    return null; // Return null for out-of-range queries
  }
  return solution[row][col]; // Return the solution value at the given position
}
