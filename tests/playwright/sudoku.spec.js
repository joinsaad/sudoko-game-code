import { test, expect } from '@playwright/test'; // Playwright test runner and assertions

const cellLocator = (page, row, col) => page.locator(`div.cell[data-row="${row}"][data-col="${col}"]`); // Locate a cell wrapper by coordinates
const cellInput = (page, row, col) => page.locator(`input[data-row="${row}"][data-col="${col}"]`); // Locate an editable input within a cell
const statusLocator = (page) => page.locator('#status'); // Locate the status message element

const waitForPuzzleReady = async (page) => { // Wait until the puzzle has finished loading
  await expect(statusLocator(page)).toHaveText(/Puzzle ready/i, { timeout: 10_000 }); // Wait for readiness text
};

const fillCell = async (page, row, col, value) => { // Fill a cell with a specific value or clear it
  const input = cellInput(page, row, col); // Locate the input element
  await input.fill(''); // Clear current contents
  if (value !== null) { // Only type when a value is provided
    await input.type(String(value)); // Type the value as string
  }
};

test('renders the Sudoku grid with fixed and editable cells', async ({ page }) => { // Smoke test for initial render
  await page.goto('/'); // Navigate to the app root
  await waitForPuzzleReady(page); // Wait for puzzle to load

  const cells = page.locator('#board .cell'); // Query all cell elements
  await expect(cells).toHaveCount(81); // Ensure 9x9 grid is rendered

  await expect(cellLocator(page, 0, 0)).toHaveClass(/cell-fixed/); // Verify clue cell styling
  await expect(cellLocator(page, 0, 2)).toHaveClass(/cell-editable/); // Verify editable cell styling
  await expect(cellLocator(page, 0, 2).locator('input')).toBeVisible(); // Ensure input is present for editable cell
});

test('server-side validation toggles cell state and status message', async ({ page }) => { // Validate feedback cycle
  await page.goto('/'); // Load app
  await waitForPuzzleReady(page); // Ensure ready

  const status = statusLocator(page); // Reference status element

  await fillCell(page, 0, 2, 5); // Enter incorrect digit
  await expect(cellLocator(page, 0, 2)).toHaveClass(/cell-invalid/, { timeout: 5_000 }); // Expect invalid class
  await expect(status).toHaveText(/does not fit/i); // Expect error message

  await fillCell(page, 0, 2, 4); // Enter correct digit
  await expect(cellLocator(page, 0, 2)).toHaveClass(/cell-valid/, { timeout: 5_000 }); // Expect valid class
  await expect(status).toHaveText(/great move/i); // Expect success info message
});

test('clearing a cell removes validation state and updates status', async ({ page }) => { // Ensure clearing resets state
  await page.goto('/'); // Load app
  await waitForPuzzleReady(page); // Wait until ready

  const status = statusLocator(page); // Status element
  await fillCell(page, 0, 2, 4); // Enter correct digit
  await expect(cellLocator(page, 0, 2)).toHaveClass(/cell-valid/); // Check valid state

  await fillCell(page, 0, 2, null); // Clear cell content
  await expect(cellLocator(page, 0, 2)).not.toHaveClass(/cell-valid|cell-invalid/); // Should remove state classes
  await expect(status).toHaveText(/Cell cleared/i); // Status should mention cleared cell
});

test('prevent input in fixed cells', async ({ page }) => { // Ensure clue cells remain read-only
  await page.goto('/'); // Load app
  await waitForPuzzleReady(page); // Wait for readiness

  await expect(cellLocator(page, 0, 0)).toHaveClass(/cell-fixed/); // Confirm fixed class
  await expect(cellLocator(page, 0, 0).locator('input')).toHaveCount(0); // Fixed cell should not contain an input element
});

test('shows pending state while awaiting server response', async ({ page }) => { // Verify pending styling appears
  await page.goto('/'); // Load app
  await waitForPuzzleReady(page); // Wait for ready state

  const targetCell = cellLocator(page, 0, 2); // Reference cell wrapper
  await page.route('**/api/validate', async (route) => { // Intercept validation request
    await new Promise((resolve) => setTimeout(resolve, 500)); // Delay for half a second to simulate latency
    route.continue(); // Continue request after delay
  });

  await fillCell(page, 0, 2, 4); // Enter correct value triggering validation
  await expect(targetCell).toHaveClass(/cell-pending/, { timeout: 5_000 }); // Pending class should appear during delay
});

test('reset button reloads puzzle and clears progress', async ({ page }) => { // Verify reset workflow
  await page.goto('/'); // Load app
  await waitForPuzzleReady(page); // Ensure puzzle is ready

  await fillCell(page, 0, 2, 4); // Enter valid value
  await expect(cellLocator(page, 0, 2)).toHaveClass(/cell-valid/); // Confirm valid state

  await page.click('#reset'); // Click reset button
  await expect(statusLocator(page)).toHaveText(/Loading puzzle/i); // Status should revert to loading
  await waitForPuzzleReady(page); // Wait until ready after reload
  await expect(cellLocator(page, 0, 2)).not.toHaveClass(/cell-valid|cell-invalid/); // Cell states reset
});

test('completing the board triggers success state', async ({ page }) => { // Full solve scenario
  await page.goto('/'); // Load app
  await waitForPuzzleReady(page); // Wait until ready

  const solution = [ // Known solution grid for puzzle
    [5, 3, 4, 6, 7, 8, 9, 1, 2],
    [6, 7, 2, 1, 9, 5, 3, 4, 8],
    [1, 9, 8, 3, 4, 2, 5, 6, 7],
    [8, 5, 9, 7, 6, 1, 4, 2, 3],
    [4, 2, 6, 8, 5, 3, 7, 9, 1],
    [7, 1, 3, 9, 2, 4, 8, 5, 6],
    [9, 6, 1, 5, 3, 7, 2, 8, 4],
    [2, 8, 7, 4, 1, 9, 6, 3, 5],
    [3, 4, 5, 2, 8, 6, 1, 7, 9],
  ];

  for (let row = 0; row < solution.length; row += 1) { // Iterate solution rows
    for (let col = 0; col < solution[row].length; col += 1) { // Iterate solution columns
      if (await cellInput(page, row, col).count()) { // Only fill non-fixed cells
        await fillCell(page, row, col, solution[row][col]); // Input solution digit
      }
    }
  }

  await expect(statusLocator(page)).toHaveText(/solved the puzzle/i, { timeout: 10_000 }); // Success message should appear
});
