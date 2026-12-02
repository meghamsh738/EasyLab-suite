async function openWorkspaceDestination(moduleId, actionId) {
  const textOf = (element) => (element?.innerText || element?.textContent || '').replace(/\s+/g, ' ').trim();
  const findVisible = (selector, predicate = () => true) =>
    Array.from(document.querySelectorAll(selector)).find((element) => {
      if (!element || element.hidden || element.disabled || element.getAttribute('aria-hidden') === 'true') return false;
      const style = window.getComputedStyle ? window.getComputedStyle(element) : null;
      if (style && (style.display === 'none' || style.visibility === 'hidden')) return false;
      return predicate(element);
    }) || null;
  const focusAndScroll = (element) => {
    if (!element) return false;
    const target = element.matches?.('input,textarea,select,button,a,[tabindex]')
      ? element
      : element.querySelector?.('h1,h2,h3,[role="status"],input,textarea,select,button') || element;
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

  let target = null;
  let message = '';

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
      return { ok: true, message: 'Opened the saved entry for today.' };
    }
    if (actionId === 'calendar') {
      const calendar = findVisible('[data-testid="calendar"]');
      if (!calendar) return { ok: false, message: 'The notebook calendar is not available on this screen.' };
      const toggle = findVisible('[data-testid="sidebar-calendar-toggle"]');
      if (toggle?.getAttribute('aria-expanded') === 'false') clickIfNeeded(toggle);
      await new Promise((resolve) => setTimeout(resolve, 40));
      focusAndScroll(calendar);
      return { ok: true };
    }
    const filesTab = findVisible('[role="tab"][aria-label="Files"]') || findVisible('[data-testid="mobile-nav-files"]');
    if (!clickIfNeeded(filesTab)) return { ok: false, message: 'The notebook Files destination is not available.' };
    await new Promise((resolve) => setTimeout(resolve, 80));
    target = findVisible('[data-testid="file-hub-pane"]');
  }

  if (moduleId === 'cdna') {
    const navNames = { recipe: '1. Recipe', samples: '2. Samples', preparation: '3. Review & export' };
    if (!await clickNavText('.workflow-nav nav button', (text) => text.startsWith(navNames[actionId]))) {
      return { ok: false, message: 'The cDNA preparation step is not available.' };
    }
    const headingNames = { recipe: '1. Recipe', samples: '2. Samples', preparation: '3. Review & export' };
    target = findVisible('h2', (element) => textOf(element).startsWith(headingNames[actionId]))
      || findVisible('.workflow-nav nav button[aria-current="step"]');
    if (actionId === 'preparation') {
      const text = textOf(document.body);
      if (/results need recalculation after the latest changes/i.test(text)) {
        message = 'Preparation review is not ready yet. Review the current sample list and calculate it in the app.';
      }
    }
  }

  if (moduleId === 'qpcr-planner') {
    const selectors = {
      samples: '[data-testid="samples-card"]',
      plate: '[data-testid="preview-card"]',
      mix: '[data-testid="master-card"]',
      export: '[data-testid="output-card"]',
    };
    target = findVisible(selectors[actionId]);
    if (target && actionId === 'mix' && findVisible('[data-testid="template-budget-empty"]')) {
      message = 'Recompute the plan to see its master mix totals.';
    }
    if (target && actionId === 'export') {
      const disabledExport = ['[data-testid="analysis-handoff-btn"]', '[data-testid="export-mix-csv-btn"]']
        .some((selector) => Array.from(document.querySelectorAll(selector)).some((element) => element.disabled));
      if (disabledExport) message = 'Finish and review the plan before exporting.';
    }
  }

  if (moduleId === 'qpcr-analysis') {
    const names = { import: 'Import', wells: 'Review wells', methods: 'Methods', results: 'Results' };
    let radio = findVisible('[data-testid="stSidebar"] [role="radiogroup"] label', (element) =>
      textOf(element).includes(names[actionId]),
    );
    if (!radio) {
      const expand = findVisible('button[data-testid="stExpandSidebarButton"]');
      if (expand) {
        clickIfNeeded(expand);
        await new Promise((resolve) => setTimeout(resolve, 80));
        radio = findVisible('[data-testid="stSidebar"] [role="radiogroup"] label', (element) =>
          textOf(element).includes(names[actionId]),
        );
      }
    }
    if (!clickIfNeeded(radio)) return { ok: false, message: 'The qPCR Analysis step selector is not available.' };
    const expectedStep = { import: '1', wells: '3', methods: '4', results: '5' }[actionId];
    let stepReady = false;
    for (let attempt = 0; attempt < 30; attempt += 1) {
      target = findVisible('.qpcr-active-step');
      if (target?.getAttribute('data-step') === expectedStep) {
        stepReady = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    if (!stepReady) return { ok: false, message: 'qPCR Analysis is still opening that step. Try again when it has finished loading.' };
    if (actionId !== 'import' && /Import and confirm a well table first/i.test(textOf(document.body))) {
      message = 'Import and confirm a well table before continuing to this step.';
    }
  }

  if (moduleId === 'elisa-analysis') {
    const steps = {
      plate: { nav: 'Import & map', heading: '96-well plate' },
      standards: { nav: 'Standards & blanks', heading: 'Standards and retained replicates' },
      curve: { nav: 'Review fit', heading: 'Review the curve' },
      results: { nav: 'Concentrations', heading: 'Review concentrations' },
    };
    if (!await clickNavText('.workflow-nav nav button', (text) => text.includes(steps[actionId].nav))) {
      return { ok: false, message: 'The ELISA review step is not available.' };
    }
    if (actionId === 'plate') {
      const summary = findVisible('details > summary', (element) => textOf(element).includes('Arrange samples, standards and blanks on the plate'));
      if (summary && summary.parentElement?.open !== true) clickIfNeeded(summary);
      await new Promise((resolve) => setTimeout(resolve, 60));
      target = findVisible('[data-testid="plate-card"]');
    } else {
      const heading = findVisible('h2,h3', (element) => textOf(element) === steps[actionId].heading);
      target = heading?.closest('section') || heading;
    }
    if (actionId === 'standards' && /Confirm the imported rows and mapping first/i.test(textOf(document.body))) {
      message = 'Import and map the reader rows first. You can inspect the standards settings now.';
    }
    if (actionId === 'curve' || actionId === 'results') {
      const approvalLabel = actionId === 'curve' ? 'Approve reviewed fit' : 'Confirm concentration review';
      const approvalButton = Array.from(document.querySelectorAll('button')).find((element) => textOf(element) === approvalLabel);
      if (approvalButton?.disabled) message = actionId === 'curve'
        ? 'Review the reader rows and confirm standards and blanks before approving this fit.'
        : 'Complete the earlier reviews before confirming concentrations.';
    }
  }

  if (moduleId === 'animal-pairing') {
    if (actionId === 'roster') target = findVisible('[data-testid="animal-data-input"]');
    if (actionId === 'groups') {
      const groupsTab = findVisible('[data-testid="mode-distribute"]');
      if (!clickIfNeeded(groupsTab)) return { ok: false, message: 'The Groups view is not available.' };
      await new Promise((resolve) => setTimeout(resolve, 60));
      target = findVisible('[data-testid="allocation-settings"]') || findVisible('[data-testid="mode-distribute"]');
    }
    if (actionId === 'review') {
      target = findVisible('[data-testid="pairing-results-panel"]');
      if (target && /Results will appear here after processing|No valid allocation found/i.test(textOf(target))) {
        message = 'Load or paste a roster, then process it to create a review.';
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
      if (target && /Waiting|Review candidates/i.test(textOf(target)) && !/Pairs that can produce/i.test(textOf(target))) {
        message = 'Load parent records and review the target before candidates can be shown.';
      }
    }
  }

  if (moduleId === 'ymaze') {
    if (actionId === 'arms') {
      target = findVisible('[data-testid="ymaze-assignment-table"]') || findVisible('[data-testid="ymaze-settings-section"]');
      if (!findVisible('[data-testid="ymaze-assignment-table"]')) message = 'Generate a schedule to see each animal’s assigned exit arm.';
    }
    if (actionId === 'schedule') {
      const dayHeading = findVisible('h2', (element) => textOf(element) === 'Days');
      target = dayHeading?.closest('.today-card') || findVisible('[data-testid="ymaze-results-panel"]');
      if (!findVisible('[data-testid="ymaze-day-table"]')) message = 'Enter animal data and generate a schedule to view the day tables.';
    }
    if (actionId === 'review') {
      target = findVisible('[data-testid="ymaze-review-lock-btn"]') || findVisible('[data-testid="ymaze-results-panel"]') || findVisible('[data-testid="generate-btn"]');
      if (!findVisible('[data-testid="ymaze-review-lock-btn"]')) message = 'Generate a schedule before reviewing it. The review button is never pressed by this shortcut.';
    }
  }

  if (!target) return { ok: false, message: 'This destination is not available in the current screen.' };
  focusAndScroll(target);
  return message ? { ok: true, message } : { ok: true };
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
      if (actionId === 'attachments') return Array.from(document.querySelectorAll('[data-testid^="entry-list-item-"]')).some((element) => /\b\d+\s+files?\b/i.test(element.textContent || ''));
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
