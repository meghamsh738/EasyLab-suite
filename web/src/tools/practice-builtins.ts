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
        instruction: 'Place a lane header above one visible lane in the public practice photograph.',
        hint: 'Choose Lane label, then click near the lane centre. The label appears in its own row above the image.',
        selector: '[data-practice-anchor="gel-place-lane"]',
      },
      {
        instruction: 'Label a bright DNA band and add a base-pair practice label.',
        hint: 'Choose Band label and click next to a bright band. Enter “500 bp” as an example label only; it is not a measured or known size from this photograph.',
        selector: '[data-practice-anchor="gel-place-band"]',
      },
      {
        instruction: 'Show its source pointer and move the label away from the band.',
        hint: 'Turn on “Show pointer to source band”. Drag the dot to the band and drag the label box to clear the image. They move independently.',
        selector: '[data-practice-anchor="gel-enable-pointer"]',
      },
      {
        instruction: 'Save the editable project with the original photograph, lane header and band pointer.',
        hint: 'The editable project keeps the exact public image and your labels, size unit and pointer position.',
        selector: '[data-practice-anchor="gel-save-project"]',
      },
      {
        instruction: 'Reopen your saved practice project and check the pointer and original photo.',
        hint: 'Choose the saved .gel.json file. Check that the pointer still starts at the band and that the original photo is unchanged. Practice accepts only this credited training photo.',
        selector: '[data-practice-anchor="gel-open-project"]',
      },
      {
        instruction: 'Review the output dimensions, then export the labeled PNG.',
        hint: 'At 0 px margin, export keeps the exact original dimensions. Lane header and photo credit are inside the image; extra white margin moves them into the margin.',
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
