module.exports = {
  cdna: {
    title: 'Choose a feasible RNA sample',
    steps: [
      {
        instruction: 'Open the built-in fictional RNA practice experiment.',
        hint: 'This fresh practice window has no existing experiment to replace.',
        target: () => [...document.querySelectorAll('button')].find(button => (button.getAttribute('aria-label') || button.textContent.trim()) === 'Open practice experiment') || null,
        done: () => (window.__easyPracticeEvents || []).some(event => event.type === 'click' && (event.label || event.text.trim()) === 'Open practice experiment') && !!document.querySelector('.cdna-app[data-practice="true"]'),
      },
      {
        instruction: 'Check the recipe target before judging the samples.',
        hint: 'The recipe shows the reaction volume and the RNA mass target. This example is not a kit-specific protocol.',
        target: () => [...document.querySelectorAll('nav[aria-label="Preparation steps"] button')].find(button => button.textContent.includes('Recipe')) || null,
        done: () => (window.__easyPracticeEvents || []).some(event => event.type === 'click' && event.text.includes('Recipe')) && !![...document.querySelectorAll('label')].find(label => label.textContent.includes('RNA target (ng)')),
      },
      {
        instruction: 'Open Samples and calculate the fictional example.',
        hint: 'Compare the RNA concentration and available stock with the recipe target.',
        target: () => [...document.querySelectorAll('nav[aria-label="Preparation steps"] button')].find(button => button.textContent.includes('Samples')) || null,
        done: () => (window.__easyPracticeEvents || []).some(event => event.type === 'click' && event.text.includes('Samples'))
          && !!(document.querySelector('.sample-editor-wrap [data-paste-grid]') || document.querySelector('textarea[aria-label="Sample table"]')),
      },
      {
        instruction: 'Calculate the sample rows so you can review which ones are ready.',
        hint: 'The result table keeps invalid and infeasible rows visible for review.',
        target: () => [...document.querySelectorAll('button')].find(button => (button.getAttribute('aria-label') || button.textContent.trim()) === 'Review samples and calculate') || null,
        done: () => (window.__easyPracticeEvents || []).some(event => event.type === 'click' && (event.label || event.text).includes('Review samples and calculate')) && [...document.querySelectorAll('tr')].some(row => row.innerText.includes('Practice B')),
      },
      {
        instruction: 'Compare the results and select the sample marked ready.',
        hint: 'Required RNA volume depends on the target mass and concentration. Read the status and reason for every row.',
        target: () => [...document.querySelectorAll('tr')].find(row => row.innerText.includes('Practice B') && /\bready\b/i.test(row.innerText)) || null,
        done: () => (window.__easyPracticeEvents || []).some(event => event.type === 'click' && event.text.includes('Practice B') && /\bready\b/i.test(event.text)),
      },
      {
        instruction: 'Exclude the rows that cannot be prepared from these inputs, and give each a short reason.',
        hint: 'Practice A and C do not fit the recipe target; Practice D has an invalid concentration. A retained sample needs a ready status.',
        target: () => [...document.querySelectorAll('tr')].find(row => row.innerText.includes('Practice A')) || null,
        done: () => ['Practice A', 'Practice C', 'Practice D'].every(name => {
          const row = [...document.querySelectorAll('tr')].find(item => item.innerText.includes(name))
          const checkbox = row?.querySelector('input[type="checkbox"]')
          const reason = [...(row?.querySelectorAll('input') || [])].find(input => input.type !== 'checkbox')
          return !!checkbox?.checked && !!reason?.value.trim()
        }),
      },
      {
        instruction: 'Recalculate after changing the exclusion decisions.',
        hint: 'Any change to a sample or exclusion makes the earlier result stale. Recalculate to refresh the ready and excluded counts.',
        target: () => [...document.querySelectorAll('button')].find(button => button.textContent.trim() === 'Recalculate') || null,
        done: () => (window.__easyPracticeEvents || []).some(event => event.type === 'click' && event.text.trim() === 'Recalculate') && document.body.innerText.includes('1 ready') && document.body.innerText.includes('3 excluded') && document.body.innerText.includes('0 need correction'),
      },
      {
        instruction: 'Confirm that you reviewed the sample identities, limits, stock and transfers.',
        hint: 'The review checkbox enables the preparation exports only when the remaining rows are ready.',
        target: () => [...document.querySelectorAll('label')].find(label => label.textContent.includes('I checked sample IDs'))?.querySelector('input[type="checkbox"]') || null,
        done: () => {
          const label = [...document.querySelectorAll('label')].find(item => item.textContent.includes('I checked sample IDs'))
          return !!label?.querySelector('input[type="checkbox"]')?.checked
        },
      },
      {
        instruction: 'Download the reviewed sample CSV.',
        hint: 'The CSV contains the reviewed practice rows and their preparation status.',
        target: () => [...document.querySelectorAll('button')].find(button => button.textContent.trim() === 'Download CSV') || null,
        done: () => (window.__easyPracticeDownloads || []).some(name => /\.csv$/i.test(name)),
      },
    ],
  },

  'qpcr-planner': {
    title: 'Place and review a qPCR plate plan',
    steps: [
      {
        instruction: 'Enter two fictional samples with their groups.',
        hint: 'Use these two rows: Practice control, Control; Practice treatment, Treatment. RT− and RNA− are selected in this fresh plan.',
        target: () => {
          const grid = document.querySelector('[data-testid="samples-card"] [data-paste-grid]')
          return grid?.querySelector('tbody input')
            || grid
            || document.querySelector('[data-testid="samples-textarea"]')
            || document.querySelector('[data-testid="samples-mode-toggle"]')
        },
        setup: () => {
          if (!document.querySelector('[data-testid="samples-card"]')) return false
          const modal = document.querySelector('.setup-modal')
          if (!modal) return true
          if (!window.__easyPracticePlannerDefaultsChosen) {
            const defaults = [...modal.querySelectorAll('button')].find(button => button.textContent.trim() === 'Use defaults')
            if (!defaults) return false
            window.__easyPracticePlannerDefaultsChosen = true
            defaults.click()
            return false
          }
          if (!window.__easyPracticePlannerSetupSubmitted) {
            const finish = [...modal.querySelectorAll('button')].find(button => button.textContent.trim() === 'Finish setup')
            if (!finish || finish.disabled) return false
            window.__easyPracticePlannerSetupSubmitted = true
            finish.click()
            return false
          }
          return false
        },
        done: () => {
          const field = document.querySelector('[data-testid="samples-textarea"]')
          const grid = document.querySelector('[data-testid="samples-card"] [data-paste-grid]')
          const value = (grid
            ? Array.from(grid.querySelectorAll('tbody tr')).map(row =>
              Array.from(row.querySelectorAll('td[data-column] input')).map(input => input.value).join('\t')
            ).join('\n')
            : field?.value || '').replace(/\r/g, '')
          return /Practice control[\t,]Control/.test(value) && /Practice treatment[\t,]Treatment/.test(value)
        },
      },
      {
        instruction: 'Open Plate map in Your plan.',
        hint: 'You can switch steps without losing your sample list.',
        target: () => document.querySelector('[data-testid="plate-tab"]'),
        done: () => document.querySelector('[data-testid="plate-tab"]')?.getAttribute('aria-current') === 'step',
      },
      {
        instruction: 'Compute the plate layout with both negative controls included.',
        hint: 'The plate table will show the well, gene, type, label and replicate for every assigned well.',
        target: () => document.querySelector('[data-testid="calculate-btn"]'),
        done: () => {
          const table = document.querySelector('table.layout-table')
          const text = table?.innerText || ''
          return !!table && text.includes('Practice control') && text.includes('Practice treatment') && text.includes('RT−') && text.includes('RNA−')
        },
      },
      {
        instruction: 'Select View table below the plate.',
        hint: 'The Export step contains the well assignments and review controls.',
        target: () => document.querySelector('[data-testid="view-table-btn"]'),
        done: () => document.querySelector('[data-testid="step-export"]')?.getAttribute('aria-current') === 'step',
      },
      {
        instruction: 'Review the per-well rows, including an RT− row and an RNA− row.',
        hint: 'The negative controls have their own labels in the plate table. Check the sample IDs and well positions too.',
        target: () => document.querySelector('table.layout-table') || null,
        done: () => {
          const clicks = (window.__easyPracticeEvents || []).filter(event => event.type === 'click').map(event => event.text)
          return clicks.some(text => text.includes('RT−')) && clicks.some(text => text.includes('RNA−'))
        },
      },
      {
        instruction: 'Enter fictional available template volumes for both samples.',
        hint: 'For this practice only, enter 50 µL for each sample. These numbers are examples, not records of real stock.',
        target: () => document.querySelector('[data-testid="template-available-volume"]') || null,
        done: () => {
          const fields = [...document.querySelectorAll('[data-testid="template-available-volume"]')]
          return fields.length === 2 && fields.every(field => field.value.trim() === '50')
        },
      },
      {
        instruction: 'Return to Plate map.',
        hint: 'The new stock values are saved in this practice plan.',
        target: () => document.querySelector('[data-testid="plate-tab"]'),
        done: () => document.querySelector('[data-testid="plate-tab"]')?.getAttribute('aria-current') === 'step',
      },
      {
        instruction: 'Recompute the layout after entering the practice stock amounts.',
        hint: 'The earlier layout is marked stale after a stock value changes. Recomputing refreshes the well and template checks.',
        target: () => document.querySelector('[data-testid="calculate-btn"]'),
        done: () => {
          const table = document.querySelector('table.layout-table')
          const confirmation = document.querySelector('[data-testid="plan-review-confirmation"]')
          const events = window.__easyPracticeEvents || []
          return !!table && !!confirmation && !confirmation.disabled && events.some(event => event.type === 'click' && event.text.includes('Compute layout'))
        },
      },
      {
        instruction: 'Select View table to check the updated plan.',
        hint: 'Review the updated assignments before confirming.',
        target: () => document.querySelector('[data-testid="view-table-btn"]'),
        done: () => document.querySelector('[data-testid="step-export"]')?.getAttribute('aria-current') === 'step',
      },
      {
        instruction: 'Confirm you reviewed the sample IDs, recipe, controls and wells.',
        hint: 'The confirmation is enabled after the recomputed plan passes its recipe checks and the fictional stock amounts cover the planned sample wells.',
        target: () => document.querySelector('[data-testid="plan-review-confirmation"]') || null,
        done: () => !!document.querySelector('[data-testid="plan-review-confirmation"]')?.checked,
      },
      {
        instruction: 'Export the reviewed qPCR Analysis handoff CSV.',
        hint: 'This export contains the reviewed per-well plan with fictional sample labels.',
        target: () => document.querySelector('[data-testid="analysis-handoff-btn"]') || null,
        done: () => (window.__easyPracticeDownloads || []).some(name => /\.csv$/i.test(name)),
      },
    ],
  },

  'qpcr-analysis': {
    title: 'Choose a qPCR reference and compare groups',
    steps: [
      {
        instruction: 'Open the built-in fictional qPCR experiment.',
        hint: 'The example contains Target and Reference assays, with Control and Treatment groups.',
        target: () => document.querySelector('.st-key-practice_open button'),
        done: () => (window.__easyPracticeEvents || []).some(event => event.type === 'click' && (event.label || event.text.trim()) === 'Open practice experiment') && document.body.innerText.includes('Practice experiment · fictional observations'),
      },
      {
        instruction: 'Confirm the instrument columns and proposed well mapping.',
        hint: 'Check that Well, Gene, Type, Label and Cq point to the matching fictional columns.',
        target: () => [...document.querySelectorAll('button')].find(button => button.textContent.trim() === 'Confirm columns') || null,
        done: () => (window.__easyPracticeEvents || []).some(event => event.type === 'click' && event.text.includes('Confirm columns')) && !!document.querySelector('.qpcr-active-step[data-step="2"]'),
      },
      {
        instruction: 'Confirm the sample map with Control and Treatment kept as separate groups.',
        hint: 'The six fictional biological samples have stable IDs; standards and the NTC are separate well types.',
        target: () => [...document.querySelectorAll('button')].find(button => button.textContent.trim() === 'Confirm sample map') || null,
        done: () => (window.__easyPracticeEvents || []).some(event => event.type === 'click' && event.text.includes('Confirm sample map')) && !!document.querySelector('.qpcr-active-step[data-step="3"]'),
      },
      {
        instruction: 'Review the technical wells and confirm the well review.',
        hint: 'A warning calls for a look; it does not by itself prove a well is an outlier.',
        target: () => [...document.querySelectorAll('button')].find(button => button.textContent.trim() === 'Confirm well review') || null,
        done: () => (window.__easyPracticeEvents || []).some(event => event.type === 'click' && event.text.includes('Confirm well review')) && !!document.querySelector('.qpcr-active-step[data-step="4"]'),
      },
      {
        instruction: 'Choose Reference as the reference gene, Target as the assay, and Practice-1 to Practice-3 as calibrators.',
        hint: 'The three calibrators are the fictional Control samples. Leave the efficiency assumption unchecked unless you are prepared to support it for this experiment.',
        target: () => [...document.querySelectorAll('[data-testid="stMultiSelect"]')].find(widget => widget.innerText.includes('Reference genes')) || [...document.querySelectorAll('label')].find(label => label.innerText.trim() === 'Reference genes') || null,
        done: () => {
          const widgets = [...document.querySelectorAll('[data-testid="stMultiSelect"]')]
          const tags = widget => [...(widget?.querySelectorAll('[data-baseweb="tag"]') || [])].map(tag => tag.innerText.trim())
          const ref = widgets.find(widget => widget.innerText.includes('Reference genes'))
          const target = widgets.find(widget => widget.innerText.includes('Target assays'))
          const calibrators = widgets.find(widget => widget.innerText.includes('Calibrator biological samples'))
          if (tags(ref).some(tag => tag === 'Reference')) window.__easyPracticeReferenceChosen = true
          if (tags(target).some(tag => tag === 'Target')) window.__easyPracticeTargetChosen = true
          if (['Practice-1', 'Practice-2', 'Practice-3'].every(name => tags(calibrators).some(tag => tag === name))) window.__easyPracticeCalibratorsChosen = true
          const fallback = (window.__easyPracticeEvents || []).filter(event => event.type === 'click').map(event => event.text.trim())
          if (fallback.some(text => text === 'Reference')) window.__easyPracticeReferenceChosen = true
          if (fallback.some(text => text === 'Target')) window.__easyPracticeTargetChosen = true
          if (['Practice-1', 'Practice-2', 'Practice-3'].every(name => fallback.some(text => text === name))) window.__easyPracticeCalibratorsChosen = true
          const submitted = (window.__easyPracticeEvents || []).some(event => event.type === 'click' && event.text.includes('Confirm methods and standards'))
          return !!window.__easyPracticeReferenceChosen && !!window.__easyPracticeTargetChosen && !!window.__easyPracticeCalibratorsChosen && submitted && !!document.querySelector('.qpcr-active-step[data-step="5"]')
        },
      },
      {
        instruction: 'Calculate the results using the reference and calibrator choices you just reviewed.',
        hint: 'The results page keeps standard-curve and ΔΔCq results separate. This is fictional practice output, not a biological conclusion.',
        target: () => document.querySelector('.st-key-practice_calculate button'),
        done: () => (window.__easyPracticeEvents || []).some(event => event.type === 'click' && event.text.includes('Calculate reviewed results')) && document.body.innerText.includes('Standard-curve results') && document.body.innerText.includes('ΔΔCq results'),
      },
      {
        instruction: 'Open the graph view for the Control versus Treatment comparison.',
        hint: 'Each plotted dot is one fictional biological sample. The reference choice is shown beside the graph.',
        target: () => document.querySelector('.st-key-practice_graphs button'),
        done: () => (window.__easyPracticeEvents || []).some(event => event.type === 'click' && event.text.includes('Continue to graphs and statistics')) && !!document.querySelector('.qpcr-active-step[data-step="6"]') && !!document.querySelector('[data-testid="stPlotlyChart"]'),
      },
      {
        instruction: 'Inspect Control and Treatment, then switch the graph endpoint to calibrator-relative fold change.',
        hint: 'This is a standard-curve endpoint. Check the reference set and assay too; a visual difference alone does not establish a treatment effect.',
        target: () => [...document.querySelectorAll('[data-testid="stSelectbox"]')].find(widget => widget.innerText.includes('Endpoint')) || [...document.querySelectorAll('label')].find(label => label.innerText.trim() === 'Endpoint') || null,
        done: () => {
          const chart = document.querySelector('[data-testid="stPlotlyChart"]')
          const endpoint = [...document.querySelectorAll('[data-testid="stSelectbox"]')].find(widget => widget.innerText.includes('Endpoint'))
          return !!chart && !!endpoint?.innerText.includes('Calibrator-relative fold change')
        },
      },
    ],
  },

  'elisa-analysis': {
    title: 'Find and report an out-of-range ELISA result',
    steps: [
      {
        instruction: 'Open the built-in fictional ELISA plate.',
        hint: 'The example has a calibrated range and includes samples on both sides of that range.',
        target: () => [...document.querySelectorAll('button')].find(button => (button.getAttribute('aria-label') || button.textContent.trim()) === 'Open practice experiment') || null,
        done: () => (window.__easyPracticeEvents || []).some(event => event.type === 'click' && (event.label || event.text.trim()) === 'Open practice experiment') && /fictional practice experiment/i.test(document.body.innerText),
      },
      {
        instruction: 'Confirm the reader rows and plate identities.',
        hint: 'The fictional table includes five standard levels, two blanks and sample replicates.',
        target: () => [...document.querySelectorAll('button')].find(button => button.textContent.trim() === 'Confirm import and mapping') || null,
        done: () => (window.__easyPracticeEvents || []).some(event => event.type === 'click' && event.text.includes('Confirm import and mapping')) && !!document.querySelector('nav[aria-label="Analysis steps"] button:nth-child(2)[aria-current="step"]'),
      },
      {
        instruction: 'Review the standard concentrations and blank wells, then confirm them.',
        hint: 'The practice curve uses a twofold dilution and the declared H1 and H2 blanks. Review the settings before continuing.',
        target: () => [...document.querySelectorAll('button')].find(button => button.textContent.trim() === 'Confirm standards and blanks') || null,
        done: () => (window.__easyPracticeEvents || []).some(event => event.type === 'click' && event.text.includes('Confirm standards and blanks')) && !!document.querySelector('nav[aria-label="Analysis steps"] button:nth-child(3)[aria-current="step"]'),
      },
      {
        instruction: 'Review the fitted curve and approve it if the diagnostics are usable.',
        hint: 'Quality checks are advisory. Inspect the fitted range and residuals; an unusual result is not automatically an error.',
        target: () => [...document.querySelectorAll('button')].find(button => (button.getAttribute('aria-label') || button.textContent.trim()) === 'Approve reviewed fit') || null,
        done: () => (window.__easyPracticeEvents || []).some(event => event.type === 'click' && (event.label || event.text).includes('Approve reviewed fit')) && !!document.querySelector('nav[aria-label="Analysis steps"] button:nth-child(4)[aria-current="step"]'),
      },
      {
        instruction: 'Find the sample row whose result is above the calibrated range.',
        hint: 'Read the Status and Reason columns. The separate below-range result should also stay visible.',
        target: () => [...document.querySelectorAll('tr')].find(row => row.innerText.includes('Sample 7') && /above/i.test(row.innerText)) || null,
        done: () => (window.__easyPracticeEvents || []).some(event => event.type === 'click' && event.text.includes('Sample 7') && /above/i.test(event.text)),
      },
      {
        instruction: 'Confirm the concentration review, keeping the out-of-range result visible in the record.',
        hint: 'Out-of-range samples have no final concentration. Their status and reason remain in the results.',
        target: () => [...document.querySelectorAll('button')].find(button => button.textContent.trim() === 'Confirm concentration review') || null,
        done: () => (window.__easyPracticeEvents || []).some(event => event.type === 'click' && event.text.includes('Confirm concentration review')) && !!document.querySelector('nav[aria-label="Analysis steps"] button:nth-child(5)[aria-current="step"]'),
      },
      {
        instruction: 'Download the reviewed sample CSV.',
        hint: 'The sample export includes the range status and reason for each fictional sample.',
        target: () => [...document.querySelectorAll('button')].find(button => button.textContent.trim() === 'Download sample CSV') || null,
        done: () => (window.__easyPracticeDownloads || []).some(name => /samples\.csv$/i.test(name)),
      },
    ],
  },
}
