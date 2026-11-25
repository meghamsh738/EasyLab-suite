import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import labNotebookIcon from './assets/module-icons/labnotebook.svg'
import labNotebookBenchIcon from './assets/module-icons/bench/labnotebook.svg'
import cdnaIcon from './assets/module-icons/cdna.svg'
import cdnaBenchIcon from './assets/module-icons/bench/cdna.svg'
import qpcrPlannerIcon from './assets/module-icons/qpcr-planner.svg'
import qpcrPlannerBenchIcon from './assets/module-icons/bench/qpcr-planner.svg'
import qpcrAnalysisIcon from './assets/module-icons/qpcr-analysis.svg'
import qpcrAnalysisBenchIcon from './assets/module-icons/bench/qpcr-analysis.svg'
import elisaIcon from './assets/module-icons/elisa-analysis.svg'
import elisaBenchIcon from './assets/module-icons/bench/elisa-analysis.svg'
import animalPairingIcon from './assets/module-icons/animal-pairing.svg'
import animalPairingBenchIcon from './assets/module-icons/bench/animal-pairing.svg'
import breedingIcon from './assets/module-icons/breeding.svg'
import breedingBenchIcon from './assets/module-icons/bench/breeding.svg'
import ymazeIcon from './assets/module-icons/ymaze.svg'
import ymazeBenchIcon from './assets/module-icons/bench/ymaze.svg'
import gelIcon from './assets/module-icons/gel.svg'
import gelBenchIcon from './assets/module-icons/bench/gel.svg'
import inventoryIcon from './assets/module-icons/inventory.svg'
import inventoryBenchIcon from './assets/module-icons/bench/inventory.svg'
import toolAccents from '../../desktop/electron/tool-accents.json'
import PracticeExperience, { type BuiltInPracticeId } from './PracticeExperience'
import { BUILTIN_LESSONS } from './tools/practice-builtins'

const GelLabeler = lazy(() => import('./tools/gel/GelLabeler'))
const LabInventory = lazy(() => import('./tools/inventory/LabInventory'))

type ModuleId =
  | 'labnotebook'
  | 'cdna'
  | 'qpcr-planner'
  | 'qpcr-analysis'
  | 'elisa-analysis'
  | 'animal-pairing'
  | 'breeding'
  | 'ymaze'

type SuiteInfo = {
  name: string
  version: string
  platform: string
  isPackaged?: boolean
}

type ElectronAPI = {
  launchModule: (moduleId: ModuleId) => Promise<void>
  openModuleInSuite?: (moduleId: ModuleId) => Promise<void>
  prewarmModule?: (moduleId: ModuleId) => Promise<boolean>
  getSuiteInfo?: () => Promise<SuiteInfo>
  getAppInfo?: () => Promise<SuiteInfo>
  setZoomFactor?: (value: number) => Promise<number>
  startPractice?: (toolId: ToolId) => Promise<void>
  getPracticeTool?: () => Promise<string | null>
  getCompletedPractice?: () => Promise<string[]>
  completePractice?: () => Promise<void>
  exitPractice?: () => Promise<void>
}

type BuiltInToolId = 'gel-labeler' | 'lab-inventory'
type ToolId = ModuleId | BuiltInToolId
type ModuleGroup = 'Notebook' | 'Planning' | 'Analysis' | 'Colony' | 'Behaviour' | 'Supplies'

type ModuleDefinition<Id extends ToolId = ModuleId> = {
  id: Id
  name: string
  group: ModuleGroup
  summary: string
  workflow: string
  inputs: string
  outputs: string
  accent: string
  icon: string
  benchIcon: string
  tags: string[]
}

function getBenchPosition(index: number, visibleToolCount: number): { left: string; top: string } {
  const row = Math.floor(index / 5)
  const column = index % 5
  const rowToolCount = row === 0 ? Math.min(visibleToolCount, 5) : visibleToolCount - 5
  const centeredColumn = column + (5 - rowToolCount) / 2
  return {
    left: `${2 + centeredColumn * 20}%`,
    top: row === 0 ? '15%' : '49%',
  }
}

const getElectronAPI = (): ElectronAPI | null => {
  const api = (window as Window & { electronAPI?: ElectronAPI }).electronAPI
  return api ?? null
}

const MODULES: ModuleDefinition[] = [
  {
    id: 'labnotebook',
    name: 'Lab Notebook',
    group: 'Notebook',
    summary: 'Daily entries, attachments, signatures, WhatsApp and Telegram captures.',
    workflow: 'Write, import, review',
    inputs: 'Notes, images, files',
    outputs: 'Notebook state, exports',
    accent: toolAccents['labnotebook'],
    icon: labNotebookIcon,
    benchIcon: labNotebookBenchIcon,
    tags: ['Daily logs', 'Intake', 'Attachments', 'write experiment notes', 'attach files', 'review captured messages'],
  },
  {
    id: 'cdna',
    name: 'cDNA Calculator',
    group: 'Planning',
    summary: 'Reaction setup and dilution calculations for cDNA runs.',
    workflow: 'Plan reactions',
    inputs: 'RNA/sample table',
    outputs: 'Master mix table',
    accent: toolAccents['cdna'],
    icon: cdnaIcon,
    benchIcon: cdnaBenchIcon,
    tags: ['Dilutions', 'Volumes', 'Export', 'prepare cDNA', 'calculate RNA input', 'pipetting instructions'],
  },
  {
    id: 'qpcr-planner',
    name: 'qPCR Planner',
    group: 'Planning',
    summary: '96- and 384-well layouts, controls, recipes and template checks.',
    workflow: 'Build plate map',
    inputs: 'Sample list',
    outputs: 'Reviewed plate layout, master mix and Analysis handoff',
    accent: toolAccents['qpcr-planner'],
    icon: qpcrPlannerIcon,
    benchIcon: qpcrPlannerBenchIcon,
    tags: ['Layout', 'Controls', 'Overrides', 'place samples', 'plan qPCR plate', 'prepare master mix', 'handoff labels'],
  },
  {
    id: 'qpcr-analysis',
    name: 'qPCR Analysis',
    group: 'Analysis',
    summary: 'Ct normalization, comparisons, figures, and report exports.',
    workflow: 'Analyze run',
    inputs: 'Ct tables',
    outputs: 'Plots, report',
    accent: toolAccents['qpcr-analysis'],
    icon: qpcrAnalysisIcon,
    benchIcon: qpcrAnalysisBenchIcon,
    tags: ['Normalization', 'Plots', 'Report', 'normalize Cq', 'compare groups', 'export figures'],
  },
  {
    id: 'elisa-analysis',
    name: 'ELISA Analysis',
    group: 'Analysis',
    summary: 'Plate-reader absorbance analysis with standard curve QC.',
    workflow: 'Fit curve',
    inputs: 'Plate data',
    outputs: 'Concentrations',
    accent: toolAccents['elisa-analysis'],
    icon: elisaIcon,
    benchIcon: elisaBenchIcon,
    tags: ['Standards', 'QC', 'Quantification', 'check ELISA standard curve', 'review absorbance', 'calculate sample concentration'],
  },
  {
    id: 'animal-pairing',
    name: 'Animal Pairing',
    group: 'Colony',
    summary: 'Cohort balancing and animal pairing from colony sheets.',
    workflow: 'Group animals',
    inputs: 'CSV/XLSX',
    outputs: 'Cohort export',
    accent: toolAccents['animal-pairing'],
    icon: animalPairingIcon,
    benchIcon: animalPairingBenchIcon,
    tags: ['Cohorts', 'Genotypes', 'Excel', 'balance animal groups', 'pair animals', 'match group sizes'],
  },
  {
    id: 'breeding',
    name: 'Breeding Pair Selector',
    group: 'Colony',
    summary: 'Breeder matching from gene targets and probability thresholds.',
    workflow: 'Select pairs',
    inputs: 'Gene catalog',
    outputs: 'Pair list',
    accent: toolAccents['breeding'],
    icon: breedingIcon,
    benchIcon: breedingBenchIcon,
    tags: ['Breeding', 'Genes', 'Probability', 'choose breeding pairs', 'compare genotypes', 'offspring ratios'],
  },
  {
    id: 'ymaze',
    name: 'Y-Maze Randomizer',
    group: 'Behaviour',
    summary: 'Balanced learning/reversal schedules and exit-arm assignments.',
    workflow: 'Randomize schedule',
    inputs: 'Animal rows',
    outputs: 'CSV/Excel',
    accent: toolAccents['ymaze'],
    icon: ymazeIcon,
    benchIcon: ymazeBenchIcon,
    tags: ['Schedule', 'Randomize', 'Export', 'create Y-maze schedule', 'assign arms', 'learning reversal'],
  },
]

const BUILT_IN_TOOLS: ModuleDefinition<BuiltInToolId>[] = [
  {
    id: 'gel-labeler',
    name: 'Gel Labeler',
    group: 'Analysis',
    summary: 'Add lane and band labels to gel and blot images.',
    workflow: 'Annotate images',
    inputs: 'Gel or blot photo',
    outputs: 'Labeled PNG, editable project',
    accent: toolAccents['gel-labeler'],
    icon: gelIcon,
    benchIcon: gelBenchIcon,
    tags: ['Gels', 'Blots', 'Lanes', 'Annotations', 'label a gel', 'label a blot', 'mark bands'],
  },
  {
    id: 'lab-inventory',
    name: 'Lab Inventory',
    group: 'Supplies',
    summary: 'Track lab stock, locations, lots and expiration dates.',
    workflow: 'Record stock movements',
    inputs: 'Reagents and supplies',
    outputs: 'Stock list and backup',
    accent: toolAccents['lab-inventory'],
    icon: inventoryIcon,
    benchIcon: inventoryBenchIcon,
    tags: ['Reagents', 'Stock', 'Restock', 'Freezer', 'find a reagent', 'check low stock', 'track lot and expiry'],
  },
]
const TOOL_LIBRARY = [...MODULES, ...BUILT_IN_TOOLS]
const isBuiltInTool = (id: ToolId): id is BuiltInToolId => id === 'gel-labeler' || id === 'lab-inventory'
const isBuiltInPracticeId = (value: string | null): value is BuiltInPracticeId => value === 'gel-labeler' || value === 'lab-inventory'
const isToolId = (value: string | null): value is ToolId => value !== null && TOOL_LIBRARY.some(tool => tool.id === value)

const GROUPS: Array<'All' | ModuleGroup> = ['All', 'Notebook', 'Planning', 'Analysis', 'Colony', 'Behaviour', 'Supplies']
const SUMMARIES: Record<ToolId, string> = {
  labnotebook: 'Write dated experiment notes, attach files, and review captured lab messages.',
  cdna: 'Calculate RNA input, dilution volumes, reaction mixes, and pipetting instructions for cDNA prep.',
  'qpcr-planner': 'Place samples and controls on 96- or 384-well plates, then review mixes and handoff labels.',
  'qpcr-analysis': 'Review Ct data, choose reference sets, inspect sample-level results, and export figures or reports.',
  'elisa-analysis': 'Review standards and plate readings, check the curve range, and inspect sample concentrations.',
  'animal-pairing': 'Balance animal cohorts using the group sizes and matching rules you choose.',
  breeding: 'Compare eligible breeder pairs, review genotype assumptions, and record selected pairs.',
  ymaze: 'Create a balanced Y-maze schedule and review each animal’s assigned arms.',
  'gel-labeler': 'Open a gel or blot image, place lane and band labels, then save an editable project or PNG.',
  'lab-inventory': 'Find reagents and supplies by name, lot, and location; track low stock and expiry dates.',
}
const PRACTICE_LESSON_LABELS: Record<ToolId, string> = {
  labnotebook: 'Create and revisit a lab note',
  cdna: 'Choose a feasible RNA sample',
  'qpcr-planner': 'Place and review a qPCR plate plan',
  'qpcr-analysis': 'Choose a qPCR reference and compare groups',
  'elisa-analysis': 'Find and report an out-of-range ELISA result',
  'animal-pairing': 'Balance and constrain animal groups',
  breeding: 'Review parentage before choosing a breeding pair',
  ymaze: 'Save and review a Y-maze protocol',
  'gel-labeler': BUILTIN_LESSONS['gel-labeler'].title,
  'lab-inventory': BUILTIN_LESSONS['lab-inventory'].title,
}
const PRACTICE_LESSON_SUMMARIES: Record<ToolId, string> = {
  labnotebook: 'Create a dated example entry, attach a sample image, then find it again.',
  cdna: 'Check whether a sample can meet the input target and review its pipetting recipe.',
  'qpcr-planner': 'Place samples and controls on a plate, then review the handoff.',
  'qpcr-analysis': 'Choose a reference set, compare groups, and inspect sample-level results.',
  'elisa-analysis': 'Review a standard curve, spot an out-of-range result, and prepare a report.',
  'animal-pairing': 'Balance a fictional cohort and apply group-matching rules.',
  breeding: 'Review parentage and genotype assumptions before selecting a pair.',
  ymaze: 'Build a balanced schedule, then save and review the protocol.',
  'gel-labeler': 'Add lane and band labels to a fictional gel and save both outputs.',
  'lab-inventory': 'Use the sample stock, find it under Low stock, and download a backup.',
}
const VIEW_KEY = 'easylab.suite.library-view'
const CATEGORY_KEY = 'easylab.next.library-category'
const COMPLETED_PRACTICE_KEY = 'easylab.next.practice.completed'
const FIRST_USE_CHOICE_KEY = 'easylab.next.practice-choice-seen'
type LibraryView = { query: string; activeGroup: 'All' | ModuleGroup }
const readView = (): LibraryView => {
  try {
    const view = JSON.parse(sessionStorage.getItem(VIEW_KEY) || 'null')
    if (view && typeof view.query === 'string' && GROUPS.includes(view.activeGroup)) return view
    const category = localStorage.getItem(CATEGORY_KEY)
    const activeGroup = GROUPS.find(group => group === category)
    if (activeGroup) return { query: '', activeGroup }
  } catch { /* The library also works when storage is unavailable. */ }
  return { query: '', activeGroup: 'All' }
}

function readBrowserCompletedLessons(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(COMPLETED_PRACTICE_KEY) || '[]')
    return Array.isArray(value) ? [...new Set(value.filter((id): id is string => isBuiltInPracticeId(id)))] : []
  } catch {
    return []
  }
}

function saveBrowserCompletedLesson(id: BuiltInPracticeId): void {
  const completed = new Set(readBrowserCompletedLessons())
  completed.add(id)
  localStorage.setItem(COMPLETED_PRACTICE_KEY, JSON.stringify([...completed]))
}

function hasSeenFirstUseChoice(): boolean {
  try { return localStorage.getItem(FIRST_USE_CHOICE_KEY) === '1' }
  catch { return true }
}

function rememberFirstUseChoice(): void {
  try { localStorage.setItem(FIRST_USE_CHOICE_KEY, '1') } catch { /* This session still remembers the choice in component state. */ }
}

function DesktopNotice({ module, purpose, onClose, returnFocusTo }: { module: ModuleDefinition<ToolId>; purpose: 'open' | 'practice'; onClose: () => void; returnFocusTo: HTMLElement | null }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = dialogRef.current
    const opener = returnFocusTo ?? document.activeElement
    dialog?.showModal()
    return () => {
      dialog?.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [returnFocusTo])
  const close = () => { dialogRef.current?.close(); onClose() }
  return (
    <dialog ref={dialogRef} className="desktop-notice" aria-labelledby="notice-title" aria-describedby="notice-detail"
      data-testid="web-modal" onCancel={event => { event.preventDefault(); close() }}
      onKeyDown={event => { if (event.key === 'Tab') { event.preventDefault(); dialogRef.current?.querySelector('button')?.focus() } }}
      onClick={event => { if (event.target === event.currentTarget) close() }}>
      <img src={module.icon} alt="" width="48" height="48" />
      <h2 id="notice-title">{purpose === 'practice' ? 'Practise in the desktop app' : 'Open in the desktop app'}</h2>
      <p id="notice-detail">{purpose === 'practice'
        ? `${module.name} practice uses a separate local workspace. Open Easylab Suite Next on your computer to practise safely.`
        : `${module.name} runs inside Easylab Suite Next. Open the desktop app to use this tool with your local files.`}</p>
      <button className="primary" onClick={close}>Got it</button>
    </dialog>
  )
}

function SuiteLauncher() {
  const electron = getElectronAPI()
  const [suiteInfo, setSuiteInfo] = useState<SuiteInfo | null>(null)
  const [errorMessage, setErrorMessage] = useState('')
  const [failedModule, setFailedModule] = useState<ModuleId | null>(null)
  const [failedPractice, setFailedPractice] = useState<ToolId | null>(null)
  const [webNotice, setWebNotice] = useState<ToolId | null>(null)
  const [noticePurpose, setNoticePurpose] = useState<'open' | 'practice'>('open')
  const noticeReturnFocus = useRef<HTMLElement | null>(null)
  const [builtInTool, setBuiltInTool] = useState<BuiltInToolId | null>(null)
  const returnFocus = useRef<BuiltInToolId | null>(null)
  const [{ query, activeGroup }, setView] = useState<LibraryView>(readView)
  const [launchingModule, setLaunchingModule] = useState<ToolId | null>(null)
  const [startingPractice, setStartingPractice] = useState<ToolId | null>(null)
  const [showFirstUseInvite, setShowFirstUseInvite] = useState(() => !hasSeenFirstUseChoice())
  const [practicePickerOpen, setPracticePickerOpen] = useState(false)
  const practicePickerTriggerRef = useRef<HTMLButtonElement>(null)
  const wasPracticePickerOpen = useRef(false)
  const [completedLessons, setCompletedLessons] = useState<Set<string>>(new Set())
  const searchRef = useRef<HTMLInputElement>(null)
  const launchingRef = useRef(false)

  const loadSuiteInfo = useCallback(async () => {
    if (!electron) return
    try {
      const info = electron.getSuiteInfo ? await electron.getSuiteInfo() : await electron.getAppInfo?.()
      if (info) setSuiteInfo(info)
      setErrorMessage('')
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to load suite information.')
    }
  }, [electron])

  const loadCompletedLessons = useCallback(async () => {
    try {
      const values = electron?.getCompletedPractice
        ? await electron.getCompletedPractice()
        : readBrowserCompletedLessons()
      setCompletedLessons(new Set(values.filter(id => isToolId(id))))
    } catch {
      setCompletedLessons(new Set(readBrowserCompletedLessons()))
    }
  }, [electron])

  useEffect(() => { void loadSuiteInfo() }, [loadSuiteInfo])
  useEffect(() => {
    void loadCompletedLessons()
    const refresh = () => { void loadCompletedLessons() }
    const onStorage = (event: StorageEvent) => {
      if (event.key === COMPLETED_PRACTICE_KEY) refresh()
    }
    window.addEventListener('focus', refresh)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('focus', refresh)
      window.removeEventListener('storage', onStorage)
    }
  }, [loadCompletedLessons])
  useEffect(() => {
    try { sessionStorage.setItem(VIEW_KEY, JSON.stringify({ query, activeGroup })) } catch { /* Optional session state. */ }
    try { localStorage.setItem(CATEGORY_KEY, activeGroup) } catch { /* Optional display preference. */ }
  }, [query, activeGroup])
  useEffect(() => {
    const focusSearch = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k' && !webNotice && !builtInTool) {
        event.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', focusSearch)
    return () => window.removeEventListener('keydown', focusSearch)
  }, [webNotice, builtInTool])

  useEffect(() => {
    if (builtInTool || !returnFocus.current) return
    document.querySelector<HTMLButtonElement>(`[data-testid="module-launch-${returnFocus.current}"]`)?.focus()
    returnFocus.current = null
  }, [builtInTool])

  useEffect(() => {
    if (practicePickerOpen) {
      wasPracticePickerOpen.current = true
      const firstLessonButton = document.querySelector<HTMLButtonElement>('[data-testid^="practice-lesson-start-"]')
      if (firstLessonButton) firstLessonButton.focus()
      else searchRef.current?.focus()
    } else if (wasPracticePickerOpen.current) {
      wasPracticePickerOpen.current = false
      practicePickerTriggerRef.current?.focus()
    }
  }, [practicePickerOpen])

  const filteredModules = useMemo(() => {
    const term = query.trim().toLowerCase()
    return TOOL_LIBRARY.filter(module => (activeGroup === 'All' || module.group === activeGroup) &&
      [module.name, module.group, module.summary, SUMMARIES[module.id], module.workflow, module.inputs, module.outputs, ...module.tags].join(' ').toLowerCase().includes(term))
  }, [activeGroup, query])

  const filteredPracticeLessons = useMemo(() => {
    const term = query.trim().toLowerCase()
    return TOOL_LIBRARY.filter(module => [module.name, module.group, PRACTICE_LESSON_LABELS[module.id], PRACTICE_LESSON_SUMMARIES[module.id], SUMMARIES[module.id], ...module.tags]
      .join(' ').toLowerCase().includes(term))
  }, [query])

  const openTool = async (moduleId: ToolId) => {
    if (launchingRef.current) return
    rememberFirstUseChoice()
    setShowFirstUseInvite(false)
    setPracticePickerOpen(false)
    setErrorMessage('')
    setFailedModule(null)
    setFailedPractice(null)
    if (isBuiltInTool(moduleId)) {
      returnFocus.current = moduleId
      setBuiltInTool(moduleId)
      return
    }
    if (!electron) {
      noticeReturnFocus.current = document.querySelector(`[data-testid="module-launch-${moduleId}"]`)
      setNoticePurpose('open')
      setWebNotice(moduleId)
      return
    }
    launchingRef.current = true
    setLaunchingModule(moduleId)
    setErrorMessage('')
    setFailedModule(null)
    try {
      if (electron.openModuleInSuite) await electron.openModuleInSuite(moduleId)
      else await electron.launchModule(moduleId)
    } catch (err) {
      setFailedModule(moduleId)
      setErrorMessage(err instanceof Error ? err.message : 'Unable to open this tool. Please try again.')
    } finally {
      launchingRef.current = false
      setLaunchingModule(null)
    }
  }

  const handleStartPractice = async (toolId: ToolId) => {
    if (launchingRef.current) return
    rememberFirstUseChoice()
    setShowFirstUseInvite(false)
    setPracticePickerOpen(false)
    setErrorMessage('')
    setFailedPractice(null)
    setFailedModule(null)
    if (electron) {
      if (!electron.startPractice) {
        setFailedPractice(toolId)
        setErrorMessage('Practice mode is not available in this desktop build yet.')
        return
      }
      launchingRef.current = true
      setStartingPractice(toolId)
      try {
        await electron.startPractice(toolId)
      } catch (err) {
        setFailedPractice(toolId)
        setErrorMessage(err instanceof Error ? err.message : 'Unable to start practice. Please try again.')
      } finally {
        launchingRef.current = false
        setStartingPractice(null)
      }
      return
    }
    if (!isBuiltInTool(toolId)) {
      const rowPracticeButton = document.querySelector<HTMLElement>(`[data-testid="module-practice-${toolId}"]`)
      const activeElement = document.activeElement
      noticeReturnFocus.current = activeElement instanceof HTMLElement && activeElement.closest('#practice-picker')
        ? practicePickerTriggerRef.current
        : rowPracticeButton ?? practicePickerTriggerRef.current
      setNoticePurpose('practice')
      setWebNotice(toolId)
      return
    }
    const practiceUrl = new URL(window.location.href)
    practiceUrl.searchParams.set('practice', toolId)
    const practiceWindow = window.open(practiceUrl.toString(), '_blank', 'popup,width=1420,height=980,resizable=yes,scrollbars=yes')
    if (!practiceWindow) {
      setFailedPractice(toolId)
      setErrorMessage('Your browser blocked the practice window. Allow pop-ups for this page, then try again.')
      return
    }
    practiceWindow.opener = null
    practiceWindow.focus()
  }

  const handlePrewarm = (moduleId: ToolId) => {
    if (isBuiltInTool(moduleId) || !electron?.prewarmModule || launchingRef.current) return
    void electron.prewarmModule(moduleId).catch(() => { /* Opening the tool reports startup failures. */ })
  }
  const openPracticePicker = () => {
    rememberFirstUseChoice()
    setShowFirstUseInvite(false)
    setPracticePickerOpen(true)
  }
  const dismissFirstUseInvite = () => {
    rememberFirstUseChoice()
    setShowFirstUseInvite(false)
  }
  const activeNotice = TOOL_LIBRARY.find(module => module.id === webNotice)
  const resetView = () => { setView({ query: '', activeGroup: 'All' }); searchRef.current?.focus() }

  if (builtInTool) {
    const Tool = builtInTool === 'gel-labeler' ? GelLabeler : LabInventory
    return (
      <div className="built-in-tool-workspace">
        <Suspense fallback={<p className="launch-status" role="status">Opening tool…</p>}>
          <Tool onBack={() => setBuiltInTool(null)} onStartPractice={() => void handleStartPractice(builtInTool)} />
        </Suspense>
      </div>
    )
  }

  return (
    <div className="suite" data-testid="suite-root">
      <a className="skip-link" href="#tool-library">Skip to tools</a>
      <aside className="suite-rail" aria-label="Suite navigation">
        <div className="brand-lockup"><span className="suite-mark" aria-hidden="true">EL</span><h1>Easylab Suite Next</h1></div>
        <p className="nav-label">Browse</p>
        <nav className="rail-nav" aria-label="Tool categories">
          {GROUPS.map(group => (
            <button key={group} type="button" aria-pressed={activeGroup === group}
              onClick={() => {
                if (practicePickerOpen) wasPracticePickerOpen.current = false
                setPracticePickerOpen(false)
                setView(view => ({ ...view, activeGroup: group }))
              }}>
              <span>{group === 'All' ? 'All tools' : group}</span>
              <span className="nav-count">{group === 'All' ? TOOL_LIBRARY.length : TOOL_LIBRARY.filter(module => module.group === group).length}</span>
            </button>
          ))}
        </nav>
        <footer className="rail-signature" data-testid="suite-signature">
          <p className="build-label">{electron ? (suiteInfo ? `Version ${suiteInfo.version}` : 'Desktop app') : 'Web preview'}</p>
          <span>Made by Meghamsh Teja Konda</span>
          <a href="mailto:meghamshteja555@gmail.com">Contact</a>
        </footer>
      </aside>

      <main className="suite-workspace" id="tool-library" tabIndex={-1}>
        <header className="suite-header">
          <h2>Your lab workspace</h2>
          <p>Choose a tool for your next task.</p>
        </header>
        {showFirstUseInvite && <section className="first-use-invite" data-testid="first-use-practice-invite" aria-labelledby="first-use-invite-title">
          <div><h2 id="first-use-invite-title">Practise with a sample or start your own work</h2><p>Practice uses fictional data in a separate workspace.</p></div>
          <div className="first-use-invite-actions">
            <button type="button" className="first-use-practice" onClick={openPracticePicker}>Practise with an example</button>
            <button type="button" className="first-use-work" onClick={dismissFirstUseInvite}>Start my work</button>
          </div>
        </section>}
        <div className="search-row" role="search">
          <label htmlFor="module-search" className="sr-only">Search tools and tasks</label>
          <input id="module-search" ref={searchRef} type="search" value={query} autoComplete="off"
            placeholder="Search by task, tool, or workflow" onChange={event => setView(view => ({ ...view, query: event.target.value }))} />
          {query ? <button className="clear-search" aria-label="Clear search" onClick={() => { setView(view => ({ ...view, query: '' })); searchRef.current?.focus() }}>Clear</button>
            : <kbd aria-hidden="true">⌘ / Ctrl K</kbd>}
        </div>

        {errorMessage && <div className="suite-banner error" role="alert" data-testid="suite-error">
          <div><strong>{failedPractice ? 'Practice could not open' : failedModule ? 'Tool could not open' : 'Suite information unavailable'}</strong><p>{errorMessage}</p></div>
          <button onClick={() => failedPractice ? void handleStartPractice(failedPractice) : failedModule ? void openTool(failedModule) : void loadSuiteInfo()}>Try again</button>
        </div>}
        {launchingModule && <p className="launch-status" role="status">Opening {TOOL_LIBRARY.find(module => module.id === launchingModule)?.name}…</p>}
        {startingPractice && <p className="launch-status" role="status">Opening a separate practice window for {TOOL_LIBRARY.find(module => module.id === startingPractice)?.name}…</p>}

        {practicePickerOpen ? <section className="practice-picker" id="practice-picker" data-testid="practice-picker" aria-labelledby="practice-picker-title" aria-busy={Boolean(startingPractice)}>
          <div className="practice-picker-heading">
            <div><p className="practice-picker-kicker">FICTIONAL EXAMPLES</p><h2 id="practice-picker-title">Choose a practice lesson</h2><p>Each lesson uses sample information kept separate from your normal workspace.</p><p className="practice-picker-count" role="status">{filteredPracticeLessons.length} of {TOOL_LIBRARY.length} lessons</p></div>
            <button type="button" className="practice-picker-close" onClick={() => setPracticePickerOpen(false)}>Close</button>
          </div>
          <div className="practice-picker-list">
            {filteredPracticeLessons.map(module => (
              <article className="practice-picker-row" key={module.id} data-testid={`practice-lesson-${module.id}`}>
                <img src={module.icon} alt="" width="38" height="38" />
                <div className="practice-picker-copy"><p>{module.name} · {module.group}</p><h3>{PRACTICE_LESSON_LABELS[module.id]}</h3><span>{PRACTICE_LESSON_SUMMARIES[module.id]}</span></div>
                {completedLessons.has(module.id) && <span className="practice-complete-badge">Practice complete</span>}
                <button type="button" className="practice-picker-start" data-testid={`practice-lesson-start-${module.id}`}
                  aria-label={`Practice: ${PRACTICE_LESSON_LABELS[module.id]}`}
                  disabled={Boolean(startingPractice)} onClick={() => void handleStartPractice(module.id)}>
                  {startingPractice === module.id ? 'Opening…' : 'Practice'}
                </button>
              </article>
            ))}
            {filteredPracticeLessons.length === 0 && <div className="practice-picker-empty" role="status">
              <h3>No matching practice lessons</h3><p>Try another task, tool name, or category.</p>
              <button type="button" className="practice-picker-close" onClick={() => { setView(view => ({ ...view, query: '' })); searchRef.current?.focus() }}>Clear search</button>
            </div>}
          </div>
        </section> : <>
          <div className="launcher-layout">
            <section className="bench-workspace" aria-labelledby="bench-title">
              <header className="bench-heading">
                <div><h2 id="bench-title">{query.trim() ? 'Search results' : activeGroup === 'All' ? 'The bench' : activeGroup}</h2>
                  <p>{query.trim() ? filteredModules.length + (filteredModules.length === 1 ? ' tool for “' : ' tools for “') + query.trim() + '”' : ''}</p></div>
                <button ref={practicePickerTriggerRef} type="button" className="practice-picker-trigger" onClick={openPracticePicker}>Practice lessons</button>
              </header>
              <div className="bench-deck" data-testid="tool-bench">
                <div className="bench-grid" role="group" aria-label="Tools on the lab bench" aria-busy={Boolean(launchingModule || startingPractice)}>
                  {filteredModules.map((module, index) => (
                    <button className="bench-tool" key={module.id} type="button"
                      data-testid={'bench-tool-' + module.id} data-tool-id={module.id}
                      style={{ '--tool-accent': module.accent, ...getBenchPosition(index, filteredModules.length) } as React.CSSProperties}
                      aria-label={'Open ' + module.name + ' from the lab bench'}
                      onMouseEnter={() => handlePrewarm(module.id)} onFocus={() => handlePrewarm(module.id)}
                      onClick={() => void openTool(module.id)} disabled={Boolean(launchingModule || startingPractice)}>
                      <span className="bench-object">
                        <img className="bench-illustration" src={module.benchIcon} alt="" width="112" height="112" />
                        {module.id === 'labnotebook' && <span className="bench-motion bench-motion--page" aria-hidden="true" />}
                        {module.id === 'qpcr-planner' && <span className="bench-motion bench-motion--wells" aria-hidden="true">
                          {Array.from({ length: 12 }, (_, well) => <i key={well} />)}
                        </span>}
                        {module.id === 'gel-labeler' && <span className="bench-motion bench-motion--bands" aria-hidden="true">
                          <i /><i /><i />
                        </span>}
                        {module.id === 'qpcr-analysis' && <span className="bench-motion bench-motion--screen" aria-hidden="true" />}
                        {module.id === 'elisa-analysis' && <span className="bench-motion bench-motion--reader" aria-hidden="true" />}
                        {module.id === 'animal-pairing' && <span className="bench-motion bench-motion--mouse" aria-hidden="true" />}
                        {module.id === 'breeding' && <span className="bench-motion bench-motion--pedigree" aria-hidden="true" />}
                        {module.id === 'ymaze' && <span className="bench-motion bench-motion--maze" aria-hidden="true" />}
                        {module.id === 'cdna' && <span className="bench-motion bench-motion--tube" aria-hidden="true" />}
                        {module.id === 'lab-inventory' && <span className="bench-motion bench-motion--inventory" aria-hidden="true" />}
                      </span>
                      <span className="bench-tool-name">{module.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            </section>
            <section className="tool-list" aria-label="Suite tools" aria-busy={Boolean(launchingModule || startingPractice)}>
              <div className="tool-list-heading">
                <h2>Tool list</h2>
                <p role="status">{filteredModules.length}{query.trim() ? ' matching' : ' tools'}</p>
              </div>
              <div className="module-library">
                {filteredModules.map(module => (
                  <article className="module-row" key={module.id} data-testid={'module-card-' + module.id}
                    style={{ '--tool-accent': module.accent } as React.CSSProperties}>
                    <img className="module-icon" src={module.icon} alt="" width="40" height="40" />
                    <div className="module-row-copy"><h3>{module.name}</h3><p className="module-summary">{SUMMARIES[module.id]}</p>
                      {completedLessons.has(module.id) && <span className="practice-complete-badge">Practice complete</span>}
                    </div>
                    <div className="module-actions">
                      <button className="primary" data-testid={'module-launch-' + module.id} aria-label={'Open ' + module.name}
                        onMouseEnter={() => handlePrewarm(module.id)} onFocus={() => handlePrewarm(module.id)}
                        onClick={() => void openTool(module.id)} disabled={Boolean(launchingModule || startingPractice)}>
                        {launchingModule === module.id ? 'Opening…' : 'Open'}
                      </button>
                      <button className="practice-picker-button" data-testid={'module-practice-' + module.id} aria-label={'Practice: ' + PRACTICE_LESSON_LABELS[module.id]}
                        onClick={() => void handleStartPractice(module.id)} disabled={Boolean(launchingModule || startingPractice)}>
                        {startingPractice === module.id ? 'Opening…' : 'Practice'}
                      </button>
                    </div>
                  </article>
                ))}
                {filteredModules.length === 0 && <div className="empty" data-testid="suite-empty">
                  <h3>No matching tools</h3><p>Try a tool name, a workflow, or another category.</p>
                  <button className="primary" onClick={resetView}>Show all tools</button>
                </div>}
              </div>
            </section>
          </div>
        </>}
      </main>
      {activeNotice && <DesktopNotice module={activeNotice} purpose={noticePurpose} returnFocusTo={noticeReturnFocus.current} onClose={() => setWebNotice(null)} />}
    </div>
  )
}

function App() {
  const electron = getElectronAPI()
  const hasPracticeLookup = typeof electron?.getPracticeTool === 'function'
  const queryPracticeId = new URLSearchParams(window.location.search).get('practice')
  const [practiceId, setPracticeId] = useState<BuiltInPracticeId | null>(() =>
    !hasPracticeLookup && isBuiltInPracticeId(queryPracticeId) ? queryPracticeId : null)
  const [practiceRouteReady, setPracticeRouteReady] = useState(!hasPracticeLookup)

  useEffect(() => {
    if (!electron?.getPracticeTool) return
    let active = true
    void electron.getPracticeTool().then(value => {
      if (active) setPracticeId(isBuiltInPracticeId(value) ? value : null)
    }).catch(() => {
      if (active) setPracticeId(null)
    }).finally(() => {
      if (active) setPracticeRouteReady(true)
    })
    return () => { active = false }
  }, [electron])

  if (!practiceRouteReady) return <p className="launch-status" role="status">Opening practice…</p>
  if (!practiceId) return <SuiteLauncher />

  const Tool = practiceId === 'gel-labeler' ? GelLabeler : LabInventory
  const exitPractice = () => {
    if (electron?.exitPractice) {
      void electron.exitPractice()
      return
    }
    const url = new URL(window.location.href)
    url.searchParams.delete('practice')
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`)
    setPracticeId(null)
  }
  const completePractice = async () => {
    if (electron) {
      if (!electron.completePractice) throw new Error('Practice completion is not available in this desktop build yet.')
      await electron.completePractice()
      return
    }
    saveBrowserCompletedLesson(practiceId)
  }
  const replayPractice = async () => {
    if (!electron) return false
    if (!electron.startPractice) throw new Error('A fresh practice window could not be opened.')
    await electron.startPractice(practiceId)
    return true
  }

  return <PracticeExperience
    id={practiceId}
    Tool={Tool}
    onExit={exitPractice}
    onComplete={completePractice}
    onReplay={replayPractice}
  />
}

export default App
