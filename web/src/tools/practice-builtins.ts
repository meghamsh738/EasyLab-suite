export type BuiltinPracticeStep = {
  instruction: string
  hint: string
  selector: string
}

export type BuiltinPracticeLesson = {
  title: string
  steps: BuiltinPracticeStep[]
}

export type BuiltinPracticeId = 'gel-labeler' | 'lab-inventory'

export const BUILTIN_LESSONS: Record<BuiltinPracticeId, BuiltinPracticeLesson> = {
  'gel-labeler': {
    title: 'Label a gel image',
    steps: [
      {
        instruction: 'Add a lane label with the keyboard: choose Lane label, then press Enter or Space when the canvas is focused.',
        hint: 'The generated image is fictional. Keyboard placement puts the new lane label at the center; arrow keys can move it later.',
        selector: '[data-practice-anchor="gel-place-lane"]',
      },
      {
        instruction: 'Add a band label to the generated gel.',
        hint: 'Click to place it, or use the same keyboard placement shortcut.',
        selector: '[data-practice-anchor="gel-place-band"]',
      },
      {
        instruction: 'Save the editable project with both labels in place.',
        hint: 'This project keeps the generated sample image and the editable lane and band labels.',
        selector: '[data-practice-anchor="gel-save-project"]',
      },
      {
        instruction: 'Export a labeled PNG copy.',
        hint: 'The PNG is a separate image copy; the editable project remains available too.',
        selector: '[data-practice-anchor="gel-export-png"]',
      },
    ],
  },
  'lab-inventory': {
    title: 'Back up and export inventory',
    steps: [
      {
        instruction: 'Use 40 mL from Practice PBS to bring the 50 mL sample down to its 10 mL reorder point.',
        hint: 'This is fictional training stock. The practice window never reads or writes your regular inventory.',
        selector: '[data-practice-anchor="inventory-practice-use"]',
      },
      {
        instruction: 'Filter the inventory list to Low stock and find Practice PBS.',
        hint: 'The Low stock badge means the amount on hand is at or below the reorder point.',
        selector: '[data-practice-anchor="inventory-low-filter"]',
      },
      {
        instruction: 'Download a restorable JSON backup of the practice inventory.',
        hint: 'The backup contains only this fictional sample and its practice history.',
        selector: '[data-practice-anchor="inventory-export-backup"]',
      },
    ],
  },
}
