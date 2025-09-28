import test from 'node:test'; // Node's built-in test runner API
import assert from 'node:assert/strict'; // Assertion library with strict equality
import { // Import game logic functions under test
  BOARD_SIZE, // Constant board dimension (9)
  getInitialBoard, // Retrieves the starting board
  getFixedMask, // Retrieves fixed-cell mask
  isCellMutable, // Determines if a cell can be edited
  validateMove, // Validates candidate moves
  getSolutionValue, // Returns solution digit for a cell
  isBoardComplete, // Checks if board matches solution
} from '../../src/game.js';

const cloneBoard = (board) => board.map((row) => row.slice()); // Helper to clone board arrays for isolation

test('initial board has correct dimensions and nulls for empty cells', () => { // Verify board structure & null handling
  const board = getInitialBoard(); // Fetch initial board
  assert.equal(board.length, BOARD_SIZE); // Ensure correct row count
  board.forEach((row) => { // Inspect each row
    assert.equal(row.length, BOARD_SIZE); // Ensure column count
    row.forEach((cell) => { // Inspect each cell
      assert.ok(cell === null || (Number.isInteger(cell) && cell >= 1 && cell <= 9)); // Validate nulls or digits 1-9
    });
  });
});

test('fixed mask prevents editing original numbers', () => { // Ensure clue cells are immutable
  const mask = getFixedMask(); // Fetch fixed mask
  for (let row = 0; row < BOARD_SIZE; row += 1) { // Iterate rows
    for (let col = 0; col < BOARD_SIZE; col += 1) { // Iterate columns
      const fixed = mask[row][col]; // Read mask value
      const mutable = isCellMutable(row, col); // Check mutability
      assert.equal(mutable, !fixed); // Ensure mask matches mutability
    }
  }
});

test('validateMove rejects out of bounds coordinates', () => { // Ensure coordinates are validated
  const board = getInitialBoard(); // Use initial board for context
  assert.deepEqual(validateMove({ row: -1, col: 0, value: 5, board }), { valid: false, reason: 'out_of_bounds' }); // Row < 0 invalid
  assert.deepEqual(validateMove({ row: 0, col: 9, value: 5, board }), { valid: false, reason: 'out_of_bounds' }); // Col >= 9 invalid
});

test('validateMove rejects edits to fixed cells', () => { // Prevent overwriting clues
  const board = getInitialBoard(); // Use initial board
  assert.deepEqual(validateMove({ row: 0, col: 0, value: 5, board }), { valid: false, reason: 'fixed_cell' }); // Cell (0,0) is fixed
});

test('validateMove rejects numbers outside 1-9', () => { // Ensure value range enforcement
  const board = getInitialBoard(); // Use initial board
  assert.deepEqual(validateMove({ row: 0, col: 2, value: 0, board }), { valid: false, reason: 'invalid_value' }); // Zero invalid
  assert.deepEqual(validateMove({ row: 0, col: 2, value: 12, board }), { valid: false, reason: 'invalid_value' }); // >9 invalid
});

test('validateMove accepts move that respects Sudoku rules', () => { // Accept correct move
  const board = cloneBoard(getInitialBoard()); // Clone board to mutate
  const row = 0; // Row index
  const col = 2; // Column index (empty spot)
  const value = getSolutionValue(row, col); // Solution digit for this cell
  const result = validateMove({ row, col, value, board }); // Run validation
  assert.deepEqual(result, { valid: true, reason: 'ok' }); // Expect success
});

test('validateMove detects row conflicts', () => { // Reject duplicate in row
  const board = cloneBoard(getInitialBoard()); // Clone board
  const result = validateMove({ row: 0, col: 2, value: 5, board }); // 5 already in row 0
  assert.deepEqual(result, { valid: false, reason: 'conflict_row' }); // Expect row conflict
});

test('validateMove detects column conflicts', () => { // Reject duplicate in column
  const board = cloneBoard(getInitialBoard()); // Clone board
  const result = validateMove({ row: 0, col: 3, value: 1, board }); // 1 already in column 3
  assert.deepEqual(result, { valid: false, reason: 'conflict_column' }); // Expect column conflict
});

test('validateMove detects subgrid conflicts', () => { // Reject duplicate in subgrid
  const board = cloneBoard(getInitialBoard()); // Clone board
  const result = validateMove({ row: 6, col: 3, value: 9, board }); // 9 exists in same 3x3 box
  assert.deepEqual(result, { valid: false, reason: 'conflict_subgrid' }); // Expect subgrid conflict
});

test('validateMove rejects malformed board payloads', () => { // Ensure payload structure is validated
  const malformed = [[1, 2, 3]]; // Incorrect board shape
  const result = validateMove({ row: 0, col: 2, value: 4, board: malformed }); // Use malformed board
  assert.deepEqual(result, { valid: false, reason: 'invalid_board' }); // Expect invalid board reason
});

test('isBoardComplete recognises solved board', () => { // Confirm solved board detection
  const board = Array.from({ length: BOARD_SIZE }, (_, row) => ( // Build board using solution values
    Array.from({ length: BOARD_SIZE }, (__unused, col) => getSolutionValue(row, col)) // Fill with solution digits
  ));
  assert.equal(isBoardComplete(board), true); // Should report complete
});

test('isBoardComplete rejects incomplete board', () => { // Confirm incomplete board returns false
  const board = getInitialBoard(); // Use starting board (has blanks)
  assert.equal(isBoardComplete(board), false); // Should report not complete
});
