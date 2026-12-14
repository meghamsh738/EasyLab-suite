module.exports = {
  'animal-pairing': {
    title: 'Keep an animal in its assigned group',
    steps: [
      {
        instruction: 'Generate groups from the fictional sample animals.',
        hint: 'The sample list is loaded for this practice session. Generate the allocation to see where E101 is placed.',
        setup: () => {
          const groups = document.querySelector('[data-testid="mode-distribute"]')
          const sample = document.querySelector('[data-testid="pairing-use-example-toggle"]')
          if (!groups || !sample) return false
          if (!groups.classList.contains('active')) {
            groups.click()
            return false
          }
          if (!sample.checked) {
            sample.click()
            return false
          }
          const input = document.querySelector('[data-testid="animal-data-input"]')
          if (!input?.value.includes('E101,')) return false
          sessionStorage.removeItem('easylab-practice-original-e101-group')
          return undefined
        },
        target: () => document.querySelector('[data-testid="process-btn"]'),
        done: () => {
          const panel = document.querySelector('[data-testid="pairing-results-panel"]')
          const summary = panel?.querySelector('[data-testid="allocation-review-summary"]')?.textContent || ''
          const groups = Array.from(panel?.querySelectorAll('.today-card') || [])
          const e101Group = groups.find(card => /^Group\s+\d+/i.test(card.querySelector('h2')?.textContent.trim() || '')
            && Array.from(card.querySelectorAll('code, .animal-tile-id')).some(code => code.textContent.trim() === 'E101'))
          return Boolean(summary.includes('Eligible pool: 14') && e101Group)
        },
      },
      {
        instruction: 'Lock E101 in its current group.',
        hint: 'Select E101, then choose Lock in this group. In Table view, choose Lock here on the E101 row.',
        target: () => {
          const panel = document.querySelector('[data-testid="pairing-results-panel"]')
          const row = Array.from(panel?.querySelectorAll('tr, .animal-tile') || []).find(item =>
            Array.from(item.querySelectorAll('code, .animal-tile-id')).some(code => code.textContent.trim() === 'E101'))
          if (row?.matches('.animal-tile')) {
            if (row.getAttribute('aria-pressed') !== 'true') return row
            return Array.from(panel.querySelectorAll('button')).find(button => button.textContent.trim() === 'Lock in this group') || null
          }
          return Array.from(row?.querySelectorAll('button') || []).find(button => button.textContent.trim() === 'Lock here') || null
        },
        done: () => {
          const panel = document.querySelector('[data-testid="pairing-results-panel"]')
          const groupCards = Array.from(panel?.querySelectorAll('.today-card') || [])
          const group = groupCards.find(card => /^Group\s+\d+/i.test(card.querySelector('h2')?.textContent.trim() || '')
            && Array.from(card.querySelectorAll('code, .animal-tile-id')).some(code => code.textContent.trim() === 'E101'))
          const row = Array.from(group?.querySelectorAll('tr, .animal-tile') || []).find(item =>
            Array.from(item.querySelectorAll('code, .animal-tile-id')).some(code => code.textContent.trim() === 'E101'))
          const locked = Boolean(row?.querySelector('.animal-lock')) || Array.from(row?.querySelectorAll('button') || []).some(button => button.textContent.trim() === 'Locked · unlock')
          const groupName = group?.querySelector('h2')?.textContent.trim()
          if (!locked || !groupName) return false
          sessionStorage.setItem('easylab-practice-original-e101-group', groupName)
          return true
        },
      },
      {
        instruction: 'Change the seed, generate again, and confirm E101 stayed in the same group.',
        hint: 'Use a new seed such as 73. Check the new result: E101 should still show Locked and its group name should match the first run.',
        target: () => {
          const settings = document.querySelector('[data-testid="allocation-settings"]')
          const seedLabel = Array.from(settings?.querySelectorAll('label') || []).find(label => label.textContent.includes('Random seed'))
          const seed = seedLabel?.querySelector('input[type="number"]')
          if (seed?.value !== '73') return seed || null
          return document.querySelector('[data-testid="process-btn"]')
        },
        done: () => {
          const settings = document.querySelector('[data-testid="allocation-settings"]')
          const seedLabel = Array.from(settings?.querySelectorAll('label') || []).find(label => label.textContent.includes('Random seed'))
          const panel = document.querySelector('[data-testid="pairing-results-panel"]')
          const summary = panel?.querySelector('[data-testid="allocation-review-summary"]')?.textContent || ''
          const groupCards = Array.from(panel?.querySelectorAll('.today-card') || [])
          const group = groupCards.find(card => /^Group\s+\d+/i.test(card.querySelector('h2')?.textContent.trim() || '')
            && Array.from(card.querySelectorAll('code, .animal-tile-id')).some(code => code.textContent.trim() === 'E101'))
          const row = Array.from(group?.querySelectorAll('tr, .animal-tile') || []).find(item =>
            Array.from(item.querySelectorAll('code, .animal-tile-id')).some(code => code.textContent.trim() === 'E101'))
          const currentGroup = group?.querySelector('h2')?.textContent.trim()
          const locked = Boolean(row?.querySelector('.animal-lock')) || Array.from(row?.querySelectorAll('button') || []).some(button => button.textContent.trim() === 'Locked · unlock')
          return seedLabel?.querySelector('input[type="number"]')?.value === '73'
            && summary.includes('Seed 73')
            && currentGroup === sessionStorage.getItem('easylab-practice-original-e101-group')
            && locked
        },
      },
    ],
  },

  breeding: {
    title: 'Compare breeder pairs and save an eligible choice',
    steps: [
      {
        instruction: 'Set the fictional target to cre +/+ reporter +/+ and confirm the two-allele inheritance model.',
        hint: 'This sample has two eligible candidate pairs. The stated model predicts possible offspring genotypes; it does not guarantee a litter outcome.',
        setup: () => {
          const input = document.querySelector('[data-testid="breeders-upload-field"]')
          if (!input) return false
          const fileName = 'easylab-practice-pedigree.csv'
          const csv = [
            'breeder_id,breeder_name,gender,strain,sire_id,dam_id,cre,reporter,age',
            'P101,Practice Male A,male,C57BL/6J,SIRE-A,DAM-A,+/-,+/+,12',
            'P102,Practice Male B,male,C57BL/6J,SIRE-B,DAM-B,+/+,+/+,11',
            'P201,Practice Female,female,C57BL/6J,SIRE-C,DAM-C,+/+,+/+,10',
          ].join('\n')
          if (input.files?.[0]?.name !== fileName) {
            const transfer = new DataTransfer()
            transfer.items.add(new File([csv], fileName, { type: 'text/csv' }))
            input.files = transfer.files
            input.dispatchEvent(new Event('change', { bubbles: true }))
            return false
          }
          const loaded = Array.from(document.querySelectorAll('.pill')).find(item => item.textContent.includes('Loaded breeders:'))
          const process = document.querySelector('[data-testid="process-btn"]')
          return loaded?.textContent.includes('Loaded breeders: 3') && process && !process.disabled ? undefined : false
        },
        target: () => {
          const desired = document.querySelector('[data-testid="desired-genotype-input"]')
          if (desired?.value.trim() !== 'cre +/+ reporter +/+') return desired || null
          const label = Array.from(document.querySelectorAll('label')).find(item => item.textContent.includes('Use a simple two-allele inheritance model for each gene'))
          return label?.querySelector('input[type="checkbox"]') || null
        },
        done: () => {
          const desired = document.querySelector('[data-testid="desired-genotype-input"]')
          const label = Array.from(document.querySelectorAll('label')).find(item => item.textContent.includes('Use a simple two-allele inheritance model for each gene'))
          const loaded = Array.from(document.querySelectorAll('.pill')).find(item => item.textContent.includes('Loaded breeders:'))
          return desired?.value.trim() === 'cre +/+ reporter +/+'
            && Boolean(label?.querySelector('input[type="checkbox"]')?.checked)
            && loaded?.textContent.includes('Loaded breeders: 3')
        },
      },
      {
        instruction: 'Find pairs and compare the two eligible candidates.',
        hint: 'Compare each candidate’s per-gene probabilities and relationship. Both fictional pairs have complete, separate parent records.',
        target: () => document.querySelector('[data-testid="process-btn"]'),
        done: () => {
          const panel = document.querySelector('[data-testid="breeding-results-panel"]')
          const direct = panel?.querySelector('.candidate-pane')
          const rows = Array.from(direct?.querySelectorAll('.pair-candidate') || [])
          return rows.length === 2
            && rows.every(row => row.textContent.includes('No shared parent identified')
              && Array.from(row.querySelectorAll('.candidate-loci .pill')).some(pill => /^cre\s/i.test(pill.textContent))
              && Array.from(row.querySelectorAll('.candidate-loci .pill')).some(pill => /^reporter\s/i.test(pill.textContent)))
        },
      },
      {
        instruction: 'Choose Compare pair for the higher estimate. Check both animals’ parent records.',
        hint: 'Check the sire and dam under each animal, then match the IDs to Breeder Preview.',
        target: () => {
          const panel = document.querySelector('[data-testid="breeding-results-panel"]')
          const direct = panel?.querySelector('.candidate-pane')
          return Array.from(direct?.querySelectorAll('button') || []).find(button => button.textContent.trim() === 'Compare pair') || null
        },
        done: () => {
          const panel = document.querySelector('[data-testid="breeding-results-panel"]')
          const selectedNames = panel?.querySelector('.selected-pair-pane .selected-heading h2')?.textContent.trim() || ''
          const direct = panel?.querySelector('.candidate-pane')
          const topRow = direct?.querySelector('.pair-candidate')
          const headers = Array.from(panel?.querySelectorAll('table') || []).find(table =>
            Array.from(table.querySelectorAll('th')).some(th => th.textContent.trim() === 'breeder_name'))
          const headerNames = Array.from(headers?.querySelectorAll('thead th') || []).map(th => th.textContent.trim())
          const rows = Array.from(headers?.querySelectorAll('tbody tr') || [])
          const breederIndex = headerNames.indexOf('breeder_name')
          const sireIndex = headerNames.indexOf('sire_id')
          const damIndex = headerNames.indexOf('dam_id')
          const idIndex = headerNames.indexOf('breeder_id')
          const chosen = selectedNames.split(' × ')
          const male = rows.find(row => row.querySelectorAll('td')[breederIndex]?.textContent.trim() === chosen[0])
          const female = rows.find(row => row.querySelectorAll('td')[breederIndex]?.textContent.trim() === chosen[1])
          const knownParents = row => Boolean(row
            && row.querySelectorAll('td')[idIndex]?.textContent.trim()
            && row.querySelectorAll('td')[sireIndex]?.textContent.trim()
            && row.querySelectorAll('td')[damIndex]?.textContent.trim())
          return selectedNames === 'Practice Male B × Practice Female'
            && topRow?.dataset.selected === 'true'
            && topRow.textContent.includes('100.00%')
            && knownParents(male) && knownParents(female)
            && headerNames.includes('sire_id') && headerNames.includes('dam_id')
        },
      },
      {
        instruction: 'Lock the selected pair to save this review on the practice device.',
        hint: 'The selection is saved with its target, inheritance assumption, parent review, and pair IDs. It stays inside this practice session.',
        target: () => {
          const panel = document.querySelector('[data-testid="breeding-results-panel"]')
          return Array.from(panel?.querySelectorAll('button') || []).find(button => button.textContent.trim() === 'Lock selected pair') || null
        },
        done: () => {
          const panel = document.querySelector('[data-testid="breeding-results-panel"]')
          const saved = JSON.parse(localStorage.getItem('easylab-next:breeding:review:v1') || '{}')
          return Boolean(panel?.querySelector('.selected-pair-pane')?.textContent.includes('Selection locked'))
            && Boolean(saved.selectedPairId && saved.lockedPairId === saved.selectedPairId)
            && saved.desiredGenotypeText === 'cre +/+ reporter +/+'
            && saved.confirmSimpleInheritance === true
        },
      },
    ],
  },

  ymaze: {
    title: 'Lock and export a Y-maze assignment',
    steps: [
      {
        instruction: 'Generate a schedule from the fictional sample animals.',
        hint: 'The sample includes A1. The standard schedule uses three Learning days, two Reversal days, and ten trials per day.',
        setup: () => {
          const sample = document.querySelector('[data-testid="ymaze-use-example-toggle"]')
          const input = document.querySelector('[data-testid="ymaze-animal-input"]')
          if (!sample || !input) return false
          if (!sample.checked) {
            sample.click()
            return false
          }
          const preset = document.querySelector('[data-testid="ymaze-preset-select"]')
          const learning = document.querySelector('[data-testid="ymaze-learning-days-input"]')
          const reversal = document.querySelector('[data-testid="ymaze-reversal-days-input"]')
          const trials = document.querySelector('[data-testid="ymaze-trials-input"]')
          const repeats = document.querySelector('[data-testid="ymaze-max-repeats-input"]')
          const balance = ['genotype', 'sex', 'cage'].map(field => document.querySelector(`[data-testid="ymaze-balance-${field}"]`))
          const lockedArm = document.querySelector('select[aria-label="Lock exit arm for A1"]')
          const correct = preset?.value === 'standard-learning-reversal'
            && learning?.value === '3' && reversal?.value === '2' && trials?.value === '10'
            && repeats?.value === '2' && balance.every(item => item?.checked)
            && document.querySelector('[data-testid="ymaze-seed-toggle"]')?.checked === false
            && !lockedArm?.value
          if (!correct) {
            document.querySelector('[data-testid="ymaze-reset-settings-btn"]')?.click()
            return false
          }
          return input.value.includes('A1,101') ? undefined : false
        },
        target: () => document.querySelector('[data-testid="generate-btn"]'),
        done: () => {
          const panel = document.querySelector('[data-testid="ymaze-results-panel"]')
          const dayTable = panel?.querySelector('[data-testid="ymaze-day-table"]')
          const days = panel?.querySelectorAll('.day-timeline button')
          return days?.length === 5
            && document.querySelector('[data-testid="ymaze-trials-input"]')?.value === '10'
            && Array.from(dayTable?.querySelectorAll('tbody tr') || []).some(row => row.querySelector('td')?.textContent.trim() === 'A1')
        },
      },
      {
        instruction: 'Lock A1 to Arm 3 for its learning exit arm.',
        hint: 'Choose Arm 3 in the Lock learning exit arms list beside A1.',
        target: () => document.querySelector('select[aria-label="Lock exit arm for A1"]'),
        done: () => document.querySelector('select[aria-label="Lock exit arm for A1"]')?.value === '3',
      },
      {
        instruction: 'Regenerate, then open Assignments to check that A1 is locked to Arm 3.',
        hint: 'The assignment table should list A1 · Arm 3 · Locked after the new schedule is generated.',
        target: () => document.querySelector('.review-notice')
          ? document.querySelector('[data-testid="generate-btn"]')
          : Array.from(document.querySelectorAll('.schedule-view-tabs button')).find(tab => tab.textContent.trim() === 'Assignments'),
        done: () => {
          const panel = document.querySelector('[data-testid="ymaze-results-panel"]')
          if (panel?.querySelector('.review-notice')) return false
          const row = Array.from(panel?.querySelectorAll('[data-testid="ymaze-assignment-table"] tbody tr') || [])
            .find(item => item.querySelector('td')?.textContent.trim() === 'A1')
          const cells = Array.from(row?.querySelectorAll('td') || []).map(cell => cell.textContent.trim())
          return cells[1] === 'Arm 3' && cells[2] === 'Locked'
        },
      },
      {
        instruction: 'Review the schedule, export it, and confirm the workbook records A1 on Arm 3 as locked.',
        hint: 'The Excel workbook has a Protocol sheet listing the locked exit arms and day sheets listing each animal’s exit arm.',
        target: () => {
          const review = document.querySelector('[data-testid="ymaze-review-lock-btn"]')
          if (review && !review.disabled) return review
          return document.querySelector('[data-testid="ymaze-export-excel-btn"]')
        },
        done: () => {
          const panel = document.querySelector('[data-testid="ymaze-results-panel"]')
          const downloads = Array.isArray(window.__easyPracticeDownloads) ? window.__easyPracticeDownloads : []
          return Boolean(panel?.textContent.includes('Reviewed and locked')
            && downloads.includes('ymaze_reviewed_schedule.xlsx'))
        },
      },
    ],
  },
}
