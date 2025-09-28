const state = { // Track mutable game state shared across handlers
  board: [], // Current board values (numbers/nulls) for each row
  fixed: [], // Boolean mask marking immutable clue cells
  puzzleId: null, // Identifier for the loaded puzzle
  cells: [], // Cache of DOM references for quick lookup
};

const boardEl = document.getElementById('board'); // Reference to the board container element
const statusEl = document.getElementById('status'); // Reference to the status message element
const resetBtn = document.getElementById('reset'); // Reference to the reset button

const toneClass = { // Mapping of tone names to CSS modifier classes
  info: 'status--info', // Informational styling class
  success: 'status--success', // Success styling class
  error: 'status--error', // Error styling class
};

function setStatus(message, tone = 'info') { // Update the status banner text and tone
  statusEl.textContent = message; // Inject the message content into the status element
  statusEl.className = `status ${toneClass[tone] ?? toneClass.info}`; // Apply the base class plus tone modifier
}

function clearBoardUI() { // Remove any existing board cells from the DOM
  boardEl.innerHTML = ''; // Clear the container markup
  state.cells = []; // Reset cell reference cache for future renders
}

function initCellState(rowIndex) { // Ensure the cell cache has a row array for the given index
  if (!state.cells[rowIndex]) { // Check if the row is missing
    state.cells[rowIndex] = []; // Create an empty row array in the cache
  }
}

function createCell(row, col, value, isFixed) { // Construct a single cell DOM element for the grid
  const wrapper = document.createElement('div'); // Create the wrapper div for the cell
  wrapper.classList.add('cell'); // Apply base cell styling
  wrapper.setAttribute('role', 'gridcell'); // Mark for accessibility as a grid cell
  wrapper.dataset.row = String(row); // Store row index as data attribute
  wrapper.dataset.col = String(col); // Store column index as data attribute

  if (row % 3 === 0) wrapper.classList.add('subgrid-top'); // Mark top border for subgrid boundaries
  if ((row + 1) % 3 === 0) wrapper.classList.add('subgrid-bottom'); // Mark bottom border for subgrid boundaries
  if (col % 3 === 0) wrapper.classList.add('subgrid-left'); // Mark left border for subgrid boundaries
  if ((col + 1) % 3 === 0) wrapper.classList.add('subgrid-right'); // Mark right border for subgrid boundaries

  if (isFixed) { // If the cell is a fixed clue
    wrapper.classList.add('cell-fixed'); // Add styling for fixed cells
    wrapper.textContent = String(value); // Render the clue number directly in the wrapper
    state.cells[row][col] = { wrapper, input: null }; // Cache the wrapper with no input element
  } else { // For mutable cells
    wrapper.classList.add('cell-editable'); // Apply editable styling
    const input = document.createElement('input'); // Create an input element for user entry
    input.type = 'text'; // Use text input to allow digits
    input.inputMode = 'numeric'; // Hint to mobile keyboards to show numeric pad
    input.maxLength = 1; // Limit input length to a single character
    input.autocomplete = 'off'; // Disable browser autocomplete suggestions
    input.dataset.row = String(row); // Store row index on input for event handlers
    input.dataset.col = String(col); // Store column index on input for event handlers
    input.value = value ?? ''; // Populate with existing value or leave blank
    input.addEventListener('input', handleCellInput); // React to user edits
    input.addEventListener('focus', () => setCellState(row, col, null)); // Clear state highlights when focused
    wrapper.appendChild(input); // Insert the input into the cell wrapper
    state.cells[row][col] = { wrapper, input }; // Cache both wrapper and input for later use
  }

  return wrapper; // Return the finished cell element to the caller
}

function renderBoard() { // Render the entire Sudoku grid based on current state
  clearBoardUI(); // Reset the DOM board before drawing
  boardEl.setAttribute('aria-busy', 'false'); // Indicate the board is interactive again

  state.board.forEach((row, rowIndex) => { // Iterate over each row of board values
    initCellState(rowIndex); // Ensure the cache row exists
    row.forEach((value, colIndex) => { // Iterate over each column within the row
      const isFixed = state.fixed[rowIndex][colIndex]; // Determine if this cell is immutable
      const cell = createCell(rowIndex, colIndex, value, isFixed); // Build the DOM element for the cell
      boardEl.appendChild(cell); // Append the cell to the board container
      if (isFixed) { // For fixed cells, ensure cache contains wrapper reference
        if (!state.cells[rowIndex]) state.cells[rowIndex] = []; // Safeguard cache row existence
        state.cells[rowIndex][colIndex] = { wrapper: cell, input: null }; // Store wrapper + null input representation
      }
    });
  });
}

function sanitizeValue(raw) { // Clean user input to a single numeric digit
  if (raw === undefined || raw === null) return ''; // Treat undefined/null as empty string
  const digits = raw.replace(/[^1-9]/g, ''); // Strip any characters that are not 1-9 digits
  return digits.slice(0, 1); // Limit to the first digit only
}

function getBoardPayload() { // Build the payload sent to the server for validation
  return state.board.map((row) => row.map((value) => (value == null ? null : Number(value)))); // Convert board values to numbers/nulls
}

function setCellState(row, col, stateName) { // Update the visual state classes for a particular cell
  const cell = state.cells[row]?.[col]; // Retrieve cached cell reference
  if (!cell) return; // Exit if cell reference is missing
  const { wrapper } = cell; // Extract wrapper element
  wrapper.classList.remove('cell-valid', 'cell-invalid', 'cell-pending'); // Clear existing state classes
  if (stateName) { // If a new state is provided
    wrapper.classList.add(`cell-${stateName}`); // Apply the corresponding class
  }
}

async function validateMove(row, col, value) { // Call the backend to check whether the move is valid
  try { // Handle network or server errors gracefully
    setCellState(row, col, 'pending'); // Display pending state while awaiting response
    setStatus('Checking move…', 'info'); // Inform the user validation is in progress
    const response = await fetch('/api/validate', { // Submit the move to the validation endpoint
      method: 'POST', // Use POST for sending payload
      headers: { // Provide JSON content headers
        'Content-Type': 'application/json', // Indicate JSON body format
      },
      body: JSON.stringify({ // Serialize the move payload
        row, // Include row index
        col, // Include column index
        value, // Include candidate value
        board: getBoardPayload(), // Include the current board snapshot
      }),
    });

    if (!response.ok) { // Check for HTTP errors
      throw new Error(`Server responded with status ${response.status}`); // Propagate an error for non-200 responses
    }

    const result = await response.json(); // Parse JSON result from the server

    if (!result.valid) { // If the move is invalid according to the server
      setCellState(row, col, 'invalid'); // Mark the cell as invalid visually
      setStatus('That number does not fit there.', 'error'); // Inform the user about the invalid move
      return; // Stop further processing
    }

    setCellState(row, col, 'valid'); // Mark the cell as valid
    const message = result.completed // Determine which message to show based on completion flag
      ? 'Congratulations! You solved the puzzle.' // Success message when puzzle solved
      : 'Great move! Keep going.'; // Encouragement for intermediate moves
    setStatus(message, result.completed ? 'success' : 'info'); // Show appropriate status tone
  } catch (error) { // Handle exceptions from fetch or JSON parsing
    console.error(error); // Log the error for debugging
    setCellState(row, col, 'invalid'); // Indicate an issue by marking the cell as invalid
    setStatus('Unable to validate move. Please try again.', 'error'); // Notify the user about the failure
  }
}

function handleCellInput(event) { // Respond to user typing in a cell input field
  const input = event.target; // Identify which input triggered the event
  const row = Number(input.dataset.row); // Extract the row index from data attributes
  const col = Number(input.dataset.col); // Extract the column index from data attributes
  const sanitized = sanitizeValue(input.value); // Sanitize the raw input value

  if (sanitized !== input.value) { // If sanitization altered the input
    input.value = sanitized; // Update the input with the cleaned value
  }

  if (sanitized === '') { // If the cell was cleared
    state.board[row][col] = null; // Set the board entry to null
    setCellState(row, col, null); // Remove any validation classes
    setStatus('Cell cleared.', 'info'); // Inform the user the cell is empty
    return; // Skip validation when nothing is entered
  }

  const value = Number(sanitized); // Convert the sanitized string to a number
  state.board[row][col] = value; // Update the board state with the new value
  validateMove(row, col, value); // Trigger server-side validation for the move
}

async function loadPuzzle() { // Retrieve puzzle data from the backend API
  const response = await fetch('/api/puzzle'); // Request puzzle data
  if (!response.ok) { // Verify the response succeeded
    throw new Error('Unable to load puzzle'); // Throw error if request failed
  }
  const payload = await response.json(); // Parse the JSON payload
  state.puzzleId = payload.id; // Store the puzzle identifier
  state.board = payload.board.map((row) => row.map((value) => (value == null || value === 0 ? null : Number(value)))); // Normalize board values to numbers/nulls
  state.fixed = payload.fixed.map((row) => row.map(Boolean)); // Convert fixed mask entries to booleans
}

async function init() { // Initialize or reset the entire UI experience
  setStatus('Loading puzzle…', 'info'); // Show loading message to the user
  boardEl.setAttribute('aria-busy', 'true'); // Mark the board as busy for assistive tech
  try { // Attempt to load and render the puzzle
    await loadPuzzle(); // Fetch puzzle data
    renderBoard(); // Draw the grid using the fetched data
    setStatus('Puzzle ready. Select an empty cell to begin.', 'info'); // Inform that the puzzle is ready to play
  } catch (error) { // Handle any failure during initialization
    console.error(error); // Log the error to console
    clearBoardUI(); // Ensure the board is cleared if loading failed
    setStatus('Failed to load the puzzle. Please try again later.', 'error'); // Notify the user about the failure
  }
}

resetBtn.addEventListener('click', () => { // Reinitialize the puzzle when the reset button is clicked
  init(); // Trigger the initialization sequence
});

init(); // Kick off the application immediately when the script loads
