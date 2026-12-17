async function openWorkspaceDestination(moduleId, actionId) {
  const textOf = (element) => (element?.innerText || element?.textContent || '').replace(/\s+/g, ' ').trim();
  const opened = (message = '', activeId = actionId) => {
    const result = { ok: true, activeId };
    if (message) result.message = message;
    return result;
  };
  const findVisible = (selector, predicate = () => true, includeDisabled = false) =>
    Array.from(document.querySelectorAll(selector)).find((element) => {
      if (!element || element.hidden || (!includeDisabled && element.disabled) || element.getAttribute('aria-hidden') === 'true') return false;
      const style = window.getComputedStyle ? window.getComputedStyle(element) : null;
      if (style && (style.display === 'none' || style.visibility === 'hidden')) return false;
      return predicate(element);
    }) || null;
  const focusAndScroll = (element) => {
    if (!element) return false;
    const gridInput = element.querySelector?.('[data-paste-grid] tbody input:not(:disabled), [data-paste-grid] .easylab-paste-grid__formula-input:not(:disabled)');
    const target = gridInput || (element.matches?.('input,textarea,select,button,a,[tabindex]')
      ? element
      : element.querySelector?.('h1,h2,h3,[role="status"],input,textarea,select,button') || element);
    if (!target.hasAttribute?.('tabindex') && !target.matches?.('input,textarea,select,button,a')) {
      target.setAttribute?.('tabindex', '-1');
    }
    target.focus?.({ preventScroll: true });
    element.scrollIntoView?.({ block: 'center', inline: 'nearest', behavior: 'auto' });
    return true;
  };
  const clickIfNeeded = (element) => {
    if (!element) return false;
    element.click();
    return true;
  };
  const clickNavText = async (selector, matcher) => {
    const button = findVisible(selector, (element) => matcher(textOf(element)));
    if (!clickIfNeeded(button)) return false;
    await new Promise((resolve) => setTimeout(resolve, 80));
    return true;
  };
  const pasteGrid = (label) => findVisible('[data-paste-grid]', (element) =>
    element.querySelector?.('table[role="grid"]')?.getAttribute?.('aria-label') === label);
  const editableValue = (element) => {
    if (!element) return '';
    if (typeof element.value === 'string') return element.value;
    if (typeof element.dataset?.gridValue === 'string') return element.dataset.gridValue;
    const valueHost = element.closest?.('[data-grid-value]');
    if (typeof valueHost?.dataset?.gridValue === 'string') return valueHost.dataset.gridValue;
    return Array.from(element.querySelectorAll?.('tbody tr') || []).map((row) =>
      Array.from(row.querySelectorAll?.('td[data-column] input') || []).map((input) => input.value ?? '').join('\t')
    ).join('\n');
  };

  let target = null;
  let message = '';
  let activeId = actionId;

  if (moduleId === 'labnotebook') {
    if (actionId === 'today') {
      const now = new Date();
      const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      // Selecting a dated entry is read-only. The notebook's Today button can
      // create a new daily entry, so it is deliberately not clicked here.
      target = findVisible('[data-workspace-entry-date]', (element) => element.getAttribute('data-workspace-entry-date') === date);
      if (!target) {
        const calendar = findVisible('[data-testid="calendar"]');
        if (calendar) focusAndScroll(calendar);
        return {
          ok: false,
          message: "No saved entry for today is visible. Use the notebook's Today control when you are ready to create one, or clear filters to find an existing entry.",
        };
      }
      clickIfNeeded(target);
      await new Promise((resolve) => setTimeout(resolve, 80));
      return opened('Opened the saved entry for today.');
    }
    if (actionId === 'calendar') {
      const toggle = findVisible('[data-testid="sidebar-calendar-toggle"]');
      if (toggle?.getAttribute('aria-expanded') === 'false') clickIfNeeded(toggle);
      await new Promise((resolve) => setTimeout(resolve, 40));
      const calendar = findVisible('[data-testid="calendar"]');
      if (!calendar) return { ok: false, message: 'Open the notebook sidebar to see the calendar.' };
      focusAndScroll(calendar);
      return opened();
    }
    const filesTab = findVisible('.entry-navigator [role="tab"]', element => textOf(element) === 'Files') || findVisible('[data-testid="mobile-nav-files"]') || findVisible('[data-testid="editor-tab-files"]');
    if (!clickIfNeeded(filesTab)) return { ok: false, message: 'The notebook Files destination is not available.' };
    await new Promise((resolve) => setTimeout(resolve, 80));
    target = findVisible('[data-testid="file-hub-pane"]') || findVisible('#entry-panel-files');
  }

  if (moduleId === 'cdna') {
    const navNames = { recipe: 'Recipe', samples: 'Samples', preparation: 'Preparation' };
    const sampleField = () => pasteGrid('Samples') || findVisible('textarea[aria-label="Sample table"]');
    // Samples unmounts on the Recipe and Review steps. Reveal it before
    // checking the draft, without triggering its calculation button.
    if (actionId === 'preparation' && !sampleField()
        && !await clickNavText('nav[aria-label="Preparation steps"] button', (text) => text.includes(navNames.samples))) {
      return { ok: false, message: 'The cDNA sample step is not available.' };
    }
    if (actionId === 'preparation' && !editableValue(sampleField()).trim()) {
      target = sampleField();
      if (!target) target = findVisible('h2', (element) => textOf(element).includes(navNames.samples));
      activeId = 'samples';
      message = 'Add or load a sample list before preparing the reaction.';
    } else if (!await clickNavText('nav[aria-label="Preparation steps"] button', (text) => text.includes(navNames[actionId]))) {
      return { ok: false, message: 'The cDNA preparation step is not available.' };
    } else {
      target = actionId === 'samples' ? sampleField() : null;
      target = target || findVisible('h2', (element) => textOf(element).includes(navNames[actionId]))
        || findVisible('nav[aria-label="Preparation steps"] button[aria-current="step"]');
      if (actionId === 'preparation') {
        const pageText = textOf(document.body);
        if (/results need recalculation after the latest changes/i.test(pageText)) {
          target = findVisible('button', (element) => textOf(element) === 'Recalculate') || target;
          message = 'Recalculate the current sample list before reviewing the preparation.';
        } else if (/need correction|do not prepare until this sample/i.test(pageText)) {
          if (await clickNavText('nav[aria-label="Preparation steps"] button', (text) => text.includes(navNames.samples))) {
            target = sampleField() || findVisible('h2', (element) => textOf(element).includes(navNames.samples));
            activeId = 'samples';
            message = 'Resolve the flagged sample details in the sample list before preparing the reaction.';
          }
        }
      }
    }
  }

  if (moduleId === 'qpcr-planner') {
    // The Focus planner owns its active step, scroll position and recipe pane.
    // Dispatch only navigation controls. Computing and approving remain explicit.
    const steps = { samples: 'step-samples', plate: 'plate-tab', mix: 'recipe-tab', export: 'step-export' };
    const usesSteps = Boolean(findVisible('[data-testid="step-samples"]'));
    if (usesSteps && steps[actionId]) {
      await clickNavText(`[data-testid="${steps[actionId]}"]`, () => true);
      if (actionId === 'mix' && findVisible('#focus-mix')) return opened();
      if (actionId === 'samples' && findVisible('[data-testid="samples-card"]')) {
        target = pasteGrid('Samples') || findVisible('[data-testid="samples-card"]');
        focusAndScroll(target);
        return opened();
      }
    } else if (findVisible('[data-testid="plate-tab"][aria-pressed="false"]')) {
      await clickNavText('[data-testid="plate-tab"]', () => true);
    }
    const selectors = {
      samples: '[data-testid="samples-card"]',
      plate: '[data-testid="preview-card"]',
      mix: '[data-testid="master-card"]',
      export: '[data-testid="output-card"]',
    };
    target = findVisible(selectors[actionId]);
    if (actionId === 'samples') target = findVisible('[data-testid="planner-start"]') || target;
    const reviewGate = findVisible('[data-testid="plan-review-gate"]');
    const computeButton = findVisible('[data-testid="calculate-btn"]');
    // The review gate is mounted inside Export, which is hidden on the plate step.
    const needsLayout = usesSteps ? !document.querySelector('[data-testid="plan-review-gate"]') : !reviewGate;
    const routeToCompute = (text, nextId = 'plate') => {
      target = computeButton || target;
      activeId = nextId;
      message = text;
    };
    if (actionId === 'plate' && usesSteps && target) {
      return opened(needsLayout ? 'Compute the plan to create its plate layout.' : '');
    }
    if ((actionId === 'plate' || actionId === 'mix') && needsLayout) {
      routeToCompute(actionId === 'plate'
        ? 'Compute the plan to create its plate layout.'
        : 'Compute the plan to see its master mix totals.');
    }
    if (actionId === 'export' && target) {
      const recipeBlock = findVisible('[data-testid="recipe-finalization-block"]');
      const templateBlock = findVisible('[data-testid="template-finalization-block"]');
      const templateField = findVisible('[data-testid="template-available-volume"]');
      const reviewCheck = findVisible('[data-testid="plan-review-confirmation"]');
      if (needsLayout) {
        if (usesSteps) await clickNavText('[data-testid="plate-tab"]', () => true);
        routeToCompute('Compute the plan before exporting it.');
      } else if (recipeBlock) {
        target = findVisible('[data-testid="genes-card"]') || recipeBlock;
        activeId = 'plate';
        message = 'Resolve the reaction recipe or transfer issues, then compute the plan again.';
      } else if (templateBlock) {
        target = templateField || templateBlock;
        activeId = 'export';
        message = 'Correct the template availability values shown here, recompute, and review the updated totals.';
      } else if (reviewCheck && !reviewCheck.checked) {
        target = reviewCheck.closest('label') || reviewCheck;
        activeId = 'export';
        message = 'Review the sample IDs, recipe, plate layout, and available stock, then confirm the review before exporting.';
      } else if (findVisible('[data-testid="analysis-handoff-btn"]', () => true, true)?.disabled) {
        routeToCompute('Recompute the current plan before exporting it.');
      }
    }
  }

  if (moduleId === 'qpcr-analysis') {
    const steps = {
      import: { name: 'Import', number: '1' },
      wells: { name: 'Review wells', number: '3' },
      methods: { name: 'Methods', number: '4' },
      results: { name: 'Results', number: '5' },
    };
    const selectQpcrStep = async (name, number) => {
      let radio = findVisible('[data-testid="stSidebar"] [role="radiogroup"] label', (element) => textOf(element).includes(name));
      if (!radio) {
        const expand = findVisible('button[data-testid="stExpandSidebarButton"]');
        if (expand) {
          clickIfNeeded(expand);
          await new Promise((resolve) => setTimeout(resolve, 80));
          radio = findVisible('[data-testid="stSidebar"] [role="radiogroup"] label', (element) => textOf(element).includes(name));
        }
      }
      if (!clickIfNeeded(radio)) return false;
      for (let attempt = 0; attempt < 30; attempt += 1) {
        target = findVisible('.qpcr-active-step');
        if (target?.getAttribute('data-step') === number) return true;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      return false;
    };
    const importTarget = () => findVisible('[data-testid="stFileUploader"]', (element) => textOf(element).includes('Instrument Results or well tables'))
      || findVisible('label', (element) => textOf(element).includes('Instrument Results or well tables'))
      || findVisible('.qpcr-active-step');
    const focusQpcrStep = (stepName) => {
      if (stepName === 'Import') return importTarget();
      if (stepName === 'Map samples' || stepName === 'Review wells') {
        return findVisible('[data-testid="stDataFrame"]') || findVisible('[role="grid"]') || findVisible('.qpcr-active-step');
      }
      if (stepName === 'Methods') {
        return findVisible('[data-testid="stMain"] select') || findVisible('main select') || findVisible('.qpcr-active-step');
      }
      return findVisible('.qpcr-active-step');
    };
    if (!await selectQpcrStep(steps[actionId].name, steps[actionId].number)) {
      return { ok: false, message: 'qPCR Analysis is still opening that step. Try again when it has finished loading.' };
    }
    if (actionId === 'import') {
      target = importTarget();
    } else if (/Import and confirm a well table first/i.test(textOf(document.body))) {
      await selectQpcrStep('Import', '1');
      target = importTarget();
      activeId = 'import';
      message = 'Import and confirm a well table before continuing.';
    } else if (actionId === 'results' && findVisible('button', (element) => textOf(element) === 'Calculate reviewed results', true)?.disabled) {
      const sidebar = findVisible('[data-testid="stSidebar"]');
      const summary = textOf(sidebar).match(/Approved steps:\s*(.*?)(?:Undo|Reset|Open saved experiment|Local storage|Practice data|$)/i);
      const approved = new Set((summary?.[1] || '').split('·').map((item) => item.trim()).filter(Boolean));
      const missing = ['Import', 'Map samples', 'Review wells', 'Methods'].find((name) => !approved.has(name)) || 'Methods';
      const step = missing === 'Import' ? { name: 'Import', number: '1', id: 'import' }
        : missing === 'Map samples' ? { name: 'Map samples', number: '2', id: 'wells' }
          : missing === 'Review wells' ? { name: 'Review wells', number: '3', id: 'wells' }
            : { name: 'Methods', number: '4', id: 'methods' };
      if (!await selectQpcrStep(step.name, step.number)) {
        return { ok: false, message: 'qPCR Analysis is still opening the required review step.' };
      }
      target = focusQpcrStep(step.name);
      activeId = step.id;
      message = `Complete the ${missing} step before calculating results.`;
    } else if (actionId === 'results') {
      const resultsTable = findVisible('[data-testid="stDataFrame"]') || findVisible('[role="grid"]');
      const calcButton = findVisible('button', (element) => textOf(element) === 'Calculate reviewed results');
      if (!resultsTable && calcButton) {
        target = calcButton;
        message = 'Review the earlier steps, then calculate the results here.';
      } else {
        target = resultsTable || findVisible('.qpcr-active-step');
      }
    } else {
      target = focusQpcrStep(steps[actionId].name);
    }
  }

  if (moduleId === 'elisa-analysis') {
    const steps = {
      plate: { nav: 'Import & map', heading: '96-well plate' },
      standards: { nav: 'Standards & blanks', heading: 'Standards and retained replicates' },
      curve: { nav: 'Review fit', heading: 'Standard curve' },
      results: { nav: 'Concentrations', heading: 'Review concentrations' },
    };
    const selectElisaStep = async (stepName) => clickNavText('nav[aria-label="Analysis steps"] button', (text) => text.includes(stepName));
    const approvalComplete = (index) => {
      const button = findVisible('nav[aria-label="Analysis steps"] button', (element) => textOf(element).includes(steps[Object.keys(steps)[index]].nav));
      return textOf(button?.querySelector?.('.step-number')) === '✓';
    };
    const focusElisaConfirm = (stepName) => {
      const labels = {
        'Import & map': 'Confirm import and mapping',
        'Standards & blanks': 'Confirm standards and blanks',
        'Review fit': 'Approve reviewed fit',
        Concentrations: 'Confirm concentration review',
      };
      return findVisible('button', (element) => (element.getAttribute?.('aria-label') || textOf(element)) === labels[stepName])
        || findVisible('h2,h3', (element) => textOf(element).includes(stepName));
    };
    const focusElisaImport = () => pasteGrid('Reader output') || findVisible('textarea[aria-label="Reader output"]')
      || findVisible('label.file-button', (element) => textOf(element).includes('Choose reader file'))
      || findVisible('h3', (element) => textOf(element) === 'Import reader output');
    const importDataPresent = () => {
      const input = pasteGrid('Reader output') || document.querySelector('textarea[aria-label="Reader output"]');
      return Boolean(editableValue(input).trim());
    };
    const routeElisaImport = async (why) => {
      if (!await selectElisaStep('Import & map')) return false;
      target = focusElisaImport();
      activeId = 'plate';
      message = why;
      return true;
    };
    const routeElisaReview = async (stepName, id, why) => {
      if (!await selectElisaStep(stepName)) return false;
      target = focusElisaConfirm(stepName);
      activeId = id;
      message = why;
      return true;
    };
    if (actionId === 'plate') {
      if (!await selectElisaStep('Import & map')) return { ok: false, message: 'The ELISA import and plate step is not available.' };
      if (!importDataPresent()) {
        target = focusElisaImport();
        message = 'Import reader output before arranging the plate wells.';
      } else {
        const summary = findVisible('details > summary', (element) => textOf(element).includes('Arrange samples, standards and blanks on the plate'));
        if (summary && summary.parentElement?.open !== true) clickIfNeeded(summary);
        await new Promise((resolve) => setTimeout(resolve, 60));
        target = findVisible('[data-testid="plate-card"]') || focusElisaConfirm('Import & map');
      }
    } else if (!approvalComplete(0)) {
      if (!await selectElisaStep('Import & map')) return { ok: false, message: 'The ELISA import step is not available.' };
      target = importDataPresent() ? focusElisaConfirm('Import & map') : focusElisaImport();
      activeId = 'plate';
      message = importDataPresent()
        ? 'Confirm the imported reader rows and well mapping before continuing.'
        : 'Import reader output before reviewing standards, curves, or concentrations.';
    } else if (actionId !== 'standards' && !approvalComplete(1)) {
      if (!await routeElisaReview('Standards & blanks', 'standards', 'Confirm the standard levels and blank choices before reviewing the curve.')) {
        return { ok: false, message: 'The ELISA standards step is not available.' };
      }
    } else if (actionId === 'results' && !approvalComplete(2)) {
      if (!await routeElisaReview('Review fit', 'curve', 'Review and approve the fitted curve before reviewing concentrations.')) {
        return { ok: false, message: 'The ELISA curve review step is not available.' };
      }
    } else if (!await selectElisaStep(steps[actionId].nav)) {
      return { ok: false, message: 'The ELISA review step is not available.' };
    } else if (actionId === 'plate') {
      const summary = findVisible('details > summary', (element) => textOf(element).includes('Arrange samples, standards and blanks on the plate'));
      if (summary && summary.parentElement?.open !== true) clickIfNeeded(summary);
      await new Promise((resolve) => setTimeout(resolve, 60));
      target = findVisible('[data-testid="plate-card"]');
    } else {
      target = findVisible('h2,h3', (element) => textOf(element) === steps[actionId].heading)?.closest('section')
        || findVisible('h2,h3', (element) => textOf(element) === steps[actionId].heading);
      if (actionId === 'results' && !approvalComplete(3)) {
        target = focusElisaConfirm('Concentrations') || target;
        message = 'Confirm the concentration review before finalizing this results step.';
      }
    }
  }

  if (moduleId === 'animal-pairing') {
    const roster = () => findVisible('[data-testid="animal-data-input"]');
    const hasRoster = () => Boolean(editableValue(roster()).trim());
    if (actionId === 'roster') target = roster();
    if (actionId === 'groups') {
      const groupsTab = findVisible('[data-testid="mode-distribute"]');
      if (!clickIfNeeded(groupsTab)) return { ok: false, message: 'The Groups view is not available.' };
      await new Promise((resolve) => setTimeout(resolve, 60));
      if (!hasRoster()) {
        target = roster();
        activeId = 'roster';
        message = 'Add or load animal rows before setting up groups.';
      } else {
        target = findVisible('[data-testid="allocation-settings"]') || findVisible('[data-testid="mode-distribute"]');
      }
    }
    if (actionId === 'review') {
      const results = findVisible('[data-testid="pairing-results-panel"]');
      if (!hasRoster()) {
        target = roster();
        activeId = 'roster';
        message = 'Add or load an animal roster before processing it for review.';
      } else if (results && /Results will appear here after processing|Start with a small cohort/i.test(textOf(results))) {
        target = findVisible('[data-testid="process-btn"]');
        message = 'Process this roster to create its group or pairing review.';
      } else {
        target = results;
      }
    }
  }

  if (moduleId === 'breeding') {
    if (actionId === 'parents') {
      const input = findVisible('[data-testid="breeders-upload-field"]', () => true);
      target = input?.closest('.sidebar-section') || findVisible('[data-testid="breeding-use-example-toggle"]')?.closest('.sidebar-section');
    }
    if (actionId === 'targets') target = findVisible('[data-testid="desired-genotype-input"]');
    if (actionId === 'candidates') {
      target = findVisible('[data-testid="breeding-results-panel"]');
      const parentCount = textOf(document.body).match(/Loaded breeders:\s*(\d+)/i);
      if (Number(parentCount?.[1] || 0) === 0) {
        target = findVisible('[data-testid="breeding-use-example-toggle"]')?.closest('.sidebar-section')
          || findVisible('[data-testid="breeders-upload-field"]')?.closest('.sidebar-section')
          || target;
        activeId = 'parents';
        message = 'Load parent records before reviewing breeding candidates.';
      } else if (target && !target.querySelector('.pair-review-layout, .review-assumptions')) {
        target = findVisible('[data-testid="process-btn"]') || target;
        message = 'Review the target conditions and run the pairing step to create candidates.';
      }
    }
  }

  if (moduleId === 'ymaze') {
    const animalInput = () => findVisible('[data-testid="ymaze-animal-input"]');
    const hasAnimals = () => Boolean(editableValue(animalInput()).trim());
    const hasSchedule = () => Boolean(findVisible('.schedule-view-tabs') || findVisible('[data-testid="ymaze-day-table"]') || findVisible('[data-testid="ymaze-assignment-table"]'));
    const routeToAnimals = () => {
      target = animalInput();
      activeId = null;
      message = 'Enter animal data before generating and reviewing a schedule.';
    };
    const routeToGenerate = () => {
      target = findVisible('[data-testid="generate-btn"]');
      activeId = 'schedule';
      message = 'Generate a schedule before reviewing its arms and day tables.';
    };
    if (!hasAnimals()) {
      routeToAnimals();
    } else if (!hasSchedule()) {
      routeToGenerate();
    } else if (actionId === 'arms') {
      await clickNavText('.schedule-view-tabs button', text => text === 'Assignments');
      target = findVisible('[data-testid="ymaze-assignment-table"]') || findVisible('[aria-label="Learning exit arm counts"]');
    } else if (actionId === 'schedule') {
      await clickNavText('.schedule-view-tabs button', text => text === 'Schedule');
      const dayHeading = findVisible('h2', (element) => textOf(element) === 'Days');
      target = dayHeading?.closest('.today-card') || findVisible('[data-testid="ymaze-day-table"]');
    } else if (actionId === 'review') {
      const review = document.querySelector('[data-testid="ymaze-review-lock-btn"]');
      if (review?.disabled && /Inputs changed\. Generate again|schedule uses earlier inputs/i.test(textOf(document.body))) {
        routeToGenerate();
        message = 'The roster or settings changed. Generate the schedule again before reviewing it.';
      } else {
        target = findVisible('[data-testid="ymaze-review-lock-btn"]') || findVisible('[data-testid="ymaze-results-panel"]');
      }
    }
  }

  if (!target) return { ok: false, message: 'This destination is not available in the current screen.' };
  focusAndScroll(target);
  return opened(message, activeId);
}

function recoverableWorkspaceDestination(moduleId, actionId) {
  try {
    const parse = (key) => {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    };
    const hasText = (value) => typeof value === 'string' && value.trim().length > 0;

    if (moduleId === 'labnotebook') {
      const now = new Date();
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      if (actionId === 'today') return Boolean(document.querySelector(`[data-workspace-entry-date="${today}"]`));
      if (actionId === 'calendar') return Boolean(document.querySelector('[data-testid="entry-list"] button'));
      if (actionId === 'attachments') {
        return Object.keys(window.localStorage).filter(key => key === 'labnote.attachments' || key.endsWith('.labnote.attachments')).some(key => {
          try { const items = parse(key); return Array.isArray(items) && items.length > 0; } catch { return false; }
        });
      }
      return false;
    }
    if (moduleId === 'cdna') {
      const experiment = parse('easylab-next:cdna:experiment:v1');
      if (!experiment || typeof experiment !== 'object') return false;
      if (actionId === 'samples') return hasText(experiment.raw_text) || (Array.isArray(experiment.source_copies) && experiment.source_copies.length > 0);
      if (actionId === 'recipe') return Number(experiment.revision) > 1 && Boolean(experiment.recipe);
      // The calculation record is session memory and is not included in local autosave.
      return false;
    }
    if (moduleId === 'qpcr-planner') {
      // Plans and imports need an explicit Open action. Recipes/settings alone are not a restorable draft.
      return false;
    }
    if (moduleId === 'qpcr-analysis') {
      // Streamlit session state is volatile; saved run files require explicit user selection.
      return false;
    }
    if (moduleId === 'elisa-analysis') {
      const experiment = parse('easylab-next:elisa:experiment:v1');
      if (!experiment || typeof experiment !== 'object') return false;
      const wells = Object.values(experiment.wells || {});
      const hasAssignedWells = wells.some((well) => well && well.type && well.type !== 'Empty');
      const hasReader = hasText(experiment.readerText) || (Array.isArray(experiment.sources) && experiment.sources.length > 0);
      const hasSamples = hasText(experiment.sampleText);
      if (actionId === 'plate') return hasAssignedWells || hasSamples || hasReader;
      if (actionId === 'standards') return hasReader || hasAssignedWells || Object.keys(experiment.settings?.standards || {}).length > 0;
      if (actionId === 'curve' || actionId === 'results') return hasReader || hasAssignedWells;
      return false;
    }
    if (moduleId === 'animal-pairing') {
      const workspace = parse('easylab-next:animal-pairing:workspace:v1');
      if (!workspace || typeof workspace !== 'object') return false;
      const hasRoster = hasText(workspace.animal_text) || workspace.use_example_data === true;
      if (actionId === 'roster') return hasRoster;
      if (actionId === 'groups') return hasRoster && (Array.isArray(workspace.reviewed_allocation?.result?.groups) || hasText(workspace.animal_text));
      if (actionId === 'review') return Array.isArray(workspace.pairs) && workspace.pairs.length > 0 || Boolean(workspace.reviewed_allocation?.result);
      return false;
    }
    if (moduleId === 'breeding') {
      const review = parse('easylab-next:breeding:review:v1');
      if (!review || typeof review !== 'object') return false;
      const hasParents = Array.isArray(review.breeders) && review.breeders.length > 0;
      if (actionId === 'parents') return hasParents;
      if (actionId === 'targets') return hasParents && hasText(review.desiredGenotypeText);
      if (actionId === 'candidates') return Boolean(review.results && hasParents);
      return false;
    }
    if (moduleId === 'ymaze') {
      const run = parse('easylab-next:ymaze:reviewed-run:v1');
      if (!run || run.format !== 'easylab-ymaze-run' || run.version !== 1 || run.reviewed !== true || !run.schedule) return false;
      return actionId === 'arms' || actionId === 'schedule' || actionId === 'review';
    }
  } catch {
    return false;
  }
  return false;
}

module.exports = { openWorkspaceDestination, recoverableWorkspaceDestination };
