import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import './GelLabeler.css'
import easyLabMark from '../../assets/ui/easylab-flask.svg'
import sgroeyPracticePhoto from './practice/sgroey-original.jpg?inline'
import { getGelExportGeometry, labeledPngName, renderLabeledPng } from './exportPng'
import { clearGelDraft, inspectGelDraft, readGelDraft, saveGelDraft } from './draft'
import { createProjectJson, loadImageBlob, loadImageFile, readProjectFile, safeImageName } from './project'
import {
  ANNOTATION_COLORS,
  MAX_ANNOTATIONS,
  MAX_BAND_SIZE_LENGTH,
  MAX_EXPORT_MARGIN_PX,
  MAX_LABEL_LENGTH,
  MAX_NOTE_LENGTH,
  type AnnotationColor,
  type AnnotationKind,
  type GelAnnotation,
  type GelImageCredit,
  type GelSourceImage,
} from './types'

type GelLabelerProps = { onBack: () => void; onStartPractice?: () => void; practice?: boolean }
type Notice = { kind: 'error' | 'success' | 'info'; message: string }
type GelProjectSaveAPI = {
  saveGelProject?: (fileName: string, contents: ArrayBuffer) => Promise<boolean>
  onPracticeDownload?: (callback: (fileName: string) => void) => () => void
}
type DownloadOutcome = 'completed' | 'started' | 'unconfirmed'
type LocalDraftInfo = { savedAt: number; fileName: string; labelCount: number }
type DraftSaveState = 'checking' | 'idle' | 'saving' | 'saved' | 'error'
type BandSizeUnit = 'bp' | 'kDa' | 'custom'

const SGROEY_CREDIT: GelImageCredit = {
  work: 'GelDoc DNA gel electrophoresis photograph stained with ethidium bromide 07',
  author: 'Sgroey',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:GelDoc_DNA_gel_electrophoresis_photograph_stained_with_ethidium_bromide_07.jpg',
  license: 'CC BY-SA 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
}

const WORKSPACE_ART = `${import.meta.env.BASE_URL}workspace-art`

async function makePracticeGel(): Promise<GelSourceImage> {
  const response = await fetch(sgroeyPracticePhoto)
  if (!response.ok) throw new Error('The credited practice image could not be loaded.')
  return loadImageBlob(await response.blob(), 'Sgroey-DNA-gel-practice.jpg', 'image/jpeg', SGROEY_CREDIT)
}

function parseBandSize(value: string): { value: string; unit: BandSizeUnit } {
  if (!value.trim()) return { value: '', unit: 'bp' }
  const match = /^\s*([0-9]+(?:[.,][0-9]+)?)\s*(bp|kda)\s*$/i.exec(value)
  if (match) return { value: match[1], unit: match[2].toLocaleLowerCase() === 'bp' ? 'bp' : 'kDa' }
  return { value, unit: 'custom' }
}

async function sameBlobBytes(first: Blob, second: Blob): Promise<boolean> {
  if (first.size !== second.size) return false
  const [firstBytes, secondBytes] = await Promise.all([first.arrayBuffer(), second.arrayBuffer()])
  const left = new Uint8Array(firstBytes)
  const right = new Uint8Array(secondBytes)
  return left.every((byte, index) => byte === right[index])
}

function readBandMeasurement(annotation: GelAnnotation): { value: string; unit: BandSizeUnit } {
  if (annotation.bandSizeUnit) {
    return {
      value: annotation.bandSizeValue ?? (annotation.bandSizeUnit === 'custom' ? annotation.bandSize : parseBandSize(annotation.bandSize).value),
      unit: annotation.bandSizeUnit,
    }
  }
  return parseBandSize(annotation.bandSize)
}

function makeId(): string {
  return `label-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 15_000)
}

function practiceDownloadNameMatches(requestedName: string, completedName: string): boolean {
  const completedLeaf = completedName.split(/[\\/]/).pop() ?? ''
  const expectedNames = /^practice[-_ ]/i.test(requestedName) ? [requestedName] : [requestedName, `Practice-${requestedName}`]
  return expectedNames.some(expectedName => {
    const expectedExtensionStart = expectedName.lastIndexOf('.')
    const completedExtensionStart = completedLeaf.lastIndexOf('.')
    const expectedExtension = expectedExtensionStart > 0 ? expectedName.slice(expectedExtensionStart) : ''
    const completedExtension = completedExtensionStart > 0 ? completedLeaf.slice(completedExtensionStart) : ''
    if (expectedExtension.toLocaleLowerCase() !== completedExtension.toLocaleLowerCase()) return false

    const expectedStem = expectedExtensionStart > 0 ? expectedName.slice(0, expectedExtensionStart) : expectedName
    const completedStem = completedExtensionStart > 0 ? completedLeaf.slice(0, completedExtensionStart) : completedLeaf
    if (completedStem.toLocaleLowerCase() === expectedStem.toLocaleLowerCase()) return true
    if (!completedStem.toLocaleLowerCase().startsWith(`${expectedStem} (`.toLocaleLowerCase())) return false
    return /^ \(\d+\)$/i.test(completedStem.slice(expectedStem.length))
  })
}

function downloadBlob(blob: Blob, fileName: string, practice: boolean, onPracticeDownload?: GelProjectSaveAPI['onPracticeDownload']): Promise<DownloadOutcome> {
  if (!practice) {
    saveBlob(blob, fileName)
    return Promise.resolve('started')
  }

  if (!onPracticeDownload) {
    saveBlob(blob, fileName)
    return Promise.resolve('started')
  }

  return new Promise(resolve => {
    let unsubscribe = () => {}
    let settled = false
    const finish = (outcome: DownloadOutcome) => {
      if (settled) return
      settled = true
      window.clearTimeout(timeout)
      unsubscribe()
      resolve(outcome)
    }
    const timeout = window.setTimeout(() => finish('unconfirmed'), 60_000)
    unsubscribe = onPracticeDownload(file => { if (practiceDownloadNameMatches(fileName, file)) finish('completed') })
    try {
      saveBlob(blob, fileName)
    } catch {
      finish('unconfirmed')
    }
  })
}

function imageStem(fileName: string): string {
  return safeImageName(fileName).replace(/\.[^.]+$/, '') || 'gel-image'
}

export default function GelLabeler({ onBack, onStartPractice, practice = false }: GelLabelerProps) {
  const [source, setSource] = useState<GelSourceImage | null>(null)
  const [annotations, setAnnotations] = useState<GelAnnotation[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [placementMode, setPlacementMode] = useState<AnnotationKind | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [displayScale, setDisplayScale] = useState(0)
  const [taskSearch, setTaskSearch] = useState('')
  const [viewMode, setViewMode] = useState<'home' | 'work'>('home')
  const [draftInfo, setDraftInfo] = useState<LocalDraftInfo | null>(null)
  const [draftSaveState, setDraftSaveState] = useState<DraftSaveState>(practice ? 'idle' : 'checking')
  const [exportDialogOpen, setExportDialogOpen] = useState(false)
  const [exportMargin, setExportMargin] = useState(0)
  const [exportMarginEnabled, setExportMarginEnabled] = useState(false)
  const [illustrationAvailable, setIllustrationAvailable] = useState(true)
  const [panel, setPanel] = useState<'labels' | 'image'>('labels')
  const [zoom, setZoom] = useState(1)
  const [fitWidth, setFitWidth] = useState(0)
  const labelListRef = useRef<HTMLUListElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const [history, setHistory] = useState<Array<{ annotations: GelAnnotation[]; selectedId: string | null }>>([])
  const dragRecorded = useRef(false)
  const editGroup = useRef({ key: '', time: 0 })
  const stageRef = useRef<HTMLDivElement>(null)
  const imageInputRef = useRef<HTMLInputElement>(null)
  const projectInputRef = useRef<HTMLInputElement>(null)
  const dirtyRef = useRef(false)
  const skipDraftAutosaveRef = useRef<{ source: GelSourceImage; annotations: GelAnnotation[] } | null>(null)
  const pendingAnnotationFocusRef = useRef<string | null>(null)
  const practiceMilestonesRef = useRef(new Set<number>())
  const lastPracticeStepRef = useRef(-1)
  const practiceLabelMovedRef = useRef(false)
  const practicePointerMovedRef = useRef(false)

  const completePracticeMilestone = useCallback((milestone: 0 | 1 | 2 | 3 | 4 | 5) => {
    if (!practice) return
    practiceMilestonesRef.current.add(milestone)
    while (practiceMilestonesRef.current.has(lastPracticeStepRef.current + 1)) {
      const step = lastPracticeStepRef.current + 1
      lastPracticeStepRef.current = step
      window.dispatchEvent(new CustomEvent('easylab-practice-progress', { detail: { id: 'gel-labeler', step } }))
    }
  }, [practice])

  const selectedAnnotation = useMemo(
    () => annotations.find(annotation => annotation.id === selectedId) ?? null,
    [annotations, selectedId],
  )
  const laneCount = annotations.filter(annotation => annotation.kind === 'lane').length
  const bandCount = annotations.filter(annotation => annotation.kind === 'band').length

  // The source is immutable. Keep only the changed label arrays in memory,
  // and treat dragging or typing a name as one undoable gesture.
  function rememberLabels(key = '') {
    const now = performance.now()
    const previous = editGroup.current
    editGroup.current = { key, time: now }
    if (key && key === previous.key && now - previous.time < 800) return
    setHistory(stack => [...stack.slice(-49), { annotations, selectedId }])
  }

  function undoLabel() {
    const last = history.at(-1)
    if (!last || busy) return
    editGroup.current.key = ''
    setHistory(stack => stack.slice(0, -1))
    setAnnotations(last.annotations)
    setSelectedId(last.selectedId)
    setPlacementMode(null)
    setPanel('labels')
    updateDirty(true)
    setNotice({ kind: 'info', message: 'Last label change undone.' })
  }

  function startImageSession() {
    setHistory([])
    editGroup.current.key = ''
    setPanel('labels')
    setZoom(1)
    if (frameRef.current) frameRef.current.scrollTo(0, 0)
  }

  function updateDirty(value: boolean): void {
    dirtyRef.current = value
    setDirty(value)
  }

  useEffect(() => {
    const url = source?.url
    return () => { if (url) URL.revokeObjectURL(url) }
  }, [source?.url])

  useEffect(() => {
    if (practice) return
    let active = true
    void readGelDraft().then(saved => {
      if (!active) {
        if (saved) URL.revokeObjectURL(saved.project.source.url)
        return
      }
      if (!saved) {
        setDraftInfo(null)
        setDraftSaveState('idle')
        return
      }
      skipDraftAutosaveRef.current = { source: saved.project.source, annotations: saved.project.annotations }
      startImageSession()
      setSource(saved.project.source)
      setViewMode('work')
      setAnnotations(saved.project.annotations)
      setSelectedId(saved.project.annotations.find(annotation => annotation.kind === 'band')?.id ?? saved.project.annotations[0]?.id ?? null)
      setPlacementMode(null)
      dirtyRef.current = false
      setDirty(false)
      setDraftInfo(null)
      setDraftSaveState('saved')
      setNotice({ kind: 'success', message: `Local draft restored automatically from ${new Date(saved.savedAt).toLocaleString()}. The original image is still embedded.` })
    }).catch(async error => {
      if (!active) return
      const info = await inspectGelDraft().catch(() => null)
      if (!active) return
      setDraftInfo(info)
      setDraftSaveState('error')
      setNotice({ kind: 'error', message: error instanceof Error ? error.message : 'The local draft could not be restored.' })
    })
    return () => { active = false }
  }, [practice])

  // The folder host can be asked to quit before the autosave delay expires.
  useEffect(() => {
    if (practice || !source || !window.__easyLabFlush) return
    const commit = async () => {
      await saveGelDraft(source, annotations)
      setDraftSaveState('saved')
    }
    window.__easyLabCommitEdits = commit
    return () => {
      if (window.__easyLabCommitEdits === commit) delete window.__easyLabCommitEdits
    }
  }, [annotations, practice, source])

  useEffect(() => {
    if (practice || !source) return
    const restored = skipDraftAutosaveRef.current
    if (restored?.source === source && restored.annotations === annotations) {
      skipDraftAutosaveRef.current = null
      return
    }
    skipDraftAutosaveRef.current = null
    setDraftSaveState('saving')
    const timer = window.setTimeout(() => {
      void saveGelDraft(source, annotations).then(() => {
        setDraftSaveState('saved')
        setDraftInfo({ savedAt: Date.now(), fileName: source.fileName, labelCount: annotations.length })
      }).catch(() => setDraftSaveState('error'))
    }, 500)
    return () => window.clearTimeout(timer)
  }, [annotations, practice, source])

  useEffect(() => {
    if (!practice) return
    let cancelled = false
    void makePracticeGel().then(sample => {
      if (cancelled) {
        URL.revokeObjectURL(sample.url)
        return
      }
      startImageSession()
      setSource(sample)
      setViewMode('work')
      setAnnotations([])
      setSelectedId(null)
      setPlacementMode(null)
      practiceLabelMovedRef.current = false
      practicePointerMovedRef.current = false
      dirtyRef.current = false
      setDirty(false)
      setNotice({ kind: 'info', message: 'The credited public practice photo is ready. Your lab images remain private and are never used in practice.' })
    }).catch(error => {
      if (!cancelled) setNotice({ kind: 'error', message: error instanceof Error ? error.message : 'The practice image could not be created.' })
    })
    return () => { cancelled = true }
  }, [practice, completePracticeMilestone])

  useEffect(() => {
    if (placementMode) stageRef.current?.focus()
  }, [placementMode])

  useEffect(() => {
    const id = pendingAnnotationFocusRef.current
    if (!id) return
    const annotationButton = stageRef.current?.parentElement?.querySelector<HTMLButtonElement>(`[data-annotation-id="${id}"]`)
    annotationButton?.focus()
    pendingAnnotationFocusRef.current = null
  }, [annotations])

  useEffect(() => {
    const list = labelListRef.current
    const row = list?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
    if (!list || !row) return
    const bounds = list.getBoundingClientRect()
    const hit = row.getBoundingClientRect()
    if (hit.bottom > bounds.bottom) list.scrollTop += hit.bottom - bounds.bottom
    else if (hit.top < bounds.top) list.scrollTop -= bounds.top - hit.top
  }, [selectedId, panel, viewMode])

  const sourceHeight = source?.height
  useEffect(() => {
    const stage = stageRef.current
    if (!stage || !sourceHeight) return
    const measure = () => setDisplayScale(stage.getBoundingClientRect().height / sourceHeight)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(stage)
    return () => observer.disconnect()
  }, [sourceHeight, viewMode])

  const hasLanes = laneCount > 0
  useEffect(() => {
    const frame = frameRef.current
    if (!frame || !source) return
    const resize = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      const available = Math.max(1, height - (hasLanes ? 48 : 0))
      setFitWidth(Math.min(width, available * source.width / source.height))
    })
    resize.observe(frame)
    return () => resize.disconnect()
  }, [source, viewMode, hasLanes])

  useEffect(() => {
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      if (practice || !dirtyRef.current) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warnBeforeLeaving)
    return () => window.removeEventListener('beforeunload', warnBeforeLeaving)
  }, [practice])

  function confirmReplace(): boolean {
    if (dirtyRef.current) {
      return window.confirm('This gel has changes that are not in an exported project file. Your local draft is saved on this device. Replace it anyway?')
    }
    if (!source && draftInfo) {
      return window.confirm(`This replaces the saved local draft for “${draftInfo.fileName}” with the image or project you choose. Continue?`)
    }
    return true
  }

  async function handleBack(): Promise<void> {
    if (practice) {
      updateDirty(false)
      onBack()
      return
    }
    if (source) {
      try {
        await saveGelDraft(source, annotations)
        setDraftSaveState('saved')
        setDraftInfo({ savedAt: Date.now(), fileName: source.fileName, labelCount: annotations.length })
      } catch {
        setDraftSaveState('error')
        setNotice({ kind: 'error', message: 'Your local draft could not be saved. Stay here and download an editable project before leaving.' })
        return
      }
    }
    updateDirty(false)
    onBack()
  }

  async function resumeLocalDraft(): Promise<void> {
    setBusy(true)
    setNotice(null)
    try {
      const saved = await readGelDraft()
      if (!saved) {
        setDraftInfo(null)
        setNotice({ kind: 'info', message: 'There is no saved local Gel Labeler draft on this device.' })
        return
      }
      skipDraftAutosaveRef.current = { source: saved.project.source, annotations: saved.project.annotations }
      startImageSession()
      setSource(saved.project.source)
      setViewMode('work')
      setAnnotations(saved.project.annotations)
      setSelectedId(saved.project.annotations[0]?.id ?? null)
      setPlacementMode(null)
      setDraftInfo(null)
      setDraftSaveState('saved')
      updateDirty(false)
      setNotice({ kind: 'success', message: `Local draft resumed from ${new Date(saved.savedAt).toLocaleString()}. The original image is still embedded.` })
    } catch (error) {
      setDraftSaveState('error')
      setNotice({ kind: 'error', message: error instanceof Error ? error.message : 'The local draft could not be resumed.' })
    } finally {
      setBusy(false)
    }
  }

  async function forgetLocalDraft(): Promise<void> {
    if (!draftInfo || !window.confirm(`Remove the saved local draft for “${draftInfo.fileName}” from this device?`)) return
    setBusy(true)
    try {
      await clearGelDraft()
      setDraftInfo(null)
      setDraftSaveState('idle')
      setNotice({ kind: 'success', message: 'The saved local Gel Labeler draft was removed from this device.' })
    } catch (error) {
      setNotice({ kind: 'error', message: error instanceof Error ? error.message : 'The local draft could not be removed.' })
    } finally {
      setBusy(false)
    }
  }

  function toggleSelectedPointer(): void {
    const target = selectedAnnotation?.kind === 'band'
      ? selectedAnnotation
      : [...annotations].reverse().find(annotation => annotation.kind === 'band')
    if (!target) {
      setNotice({ kind: 'info', message: 'Add a band label first, then attach a pointer to its source band.' })
      return
    }
    const enabling = !target.pointer
    setPanel('labels')
    setSelectedId(target.id)
    updateAnnotation(target.id, {
      pointer: enabling,
      ...(enabling ? { anchorX: target.anchorX ?? target.x, anchorY: target.anchorY ?? target.y } : {}),
    })
  }

  function requestPngExport(): void {
    if (!source || busy) return
    setExportDialogOpen(true)
  }

  async function handleImageFile(file: File): Promise<void> {
    if (practice) return
    if (!confirmReplace()) return
    setBusy(true)
    setNotice(null)
    try {
      const nextSource = await loadImageFile(file)
      startImageSession()
      setSource(nextSource)
      setViewMode('work')
      setAnnotations([])
      setSelectedId(null)
      setPlacementMode(null)
      updateDirty(true)
      setNotice({ kind: 'success', message: `${nextSource.fileName} is ready. Add lane or band labels on the image.` })
    } catch (error) {
      setNotice({ kind: 'error', message: error instanceof Error ? error.message : 'The image could not be opened.' })
    } finally {
      setBusy(false)
    }
  }

  async function handleProjectFile(file: File): Promise<void> {
    setBusy(true)
    setNotice(null)
    let projectUrl: string | null = null
    try {
      const project = await readProjectFile(file)
      projectUrl = project.source.url
      if (practice) {
        const credit = project.source.credit
        const sameCredit = credit?.work === SGROEY_CREDIT.work
          && credit.author === SGROEY_CREDIT.author
          && credit.sourceUrl === SGROEY_CREDIT.sourceUrl
          && credit.license === SGROEY_CREDIT.license
          && credit.licenseUrl === SGROEY_CREDIT.licenseUrl
        const samePublicImage = sameCredit
          && project.source.mimeType === 'image/jpeg'
          && project.source.width === 1440
          && project.source.height === 625
          && await sameBlobBytes(project.source.blob, source?.blob ?? new Blob())
        if (!samePublicImage) {
          throw new Error('Practice can reopen only the credited training photo project. Your lab images stay private.')
        }
      } else if (!confirmReplace()) {
        URL.revokeObjectURL(project.source.url)
        return
      }
      startImageSession()
      setSource(project.source)
      setViewMode('work')
      projectUrl = null
      setAnnotations(project.annotations)
      setSelectedId(project.annotations.find(annotation => annotation.kind === 'band')?.id ?? project.annotations[0]?.id ?? null)
      setPlacementMode(null)
      updateDirty(false)
      const hasPointer = project.annotations.some(annotation => annotation.kind === 'band' && annotation.pointer)
      const hasMeasuredBand = project.annotations.some(annotation => annotation.kind === 'band' && /\bbp$/i.test(annotation.bandSize.trim()))
      const hasLaneAndBand = project.annotations.some(annotation => annotation.kind === 'lane')
        && project.annotations.some(annotation => annotation.kind === 'band')
      if (practice && hasPointer && hasMeasuredBand && hasLaneAndBand) completePracticeMilestone(4)
      setNotice({ kind: 'success', message: practice
        ? `Practice project reopened with the same original photo and ${project.annotations.length} editable labels.`
        : `Editable project opened with its original image and ${project.annotations.length} ${project.annotations.length === 1 ? 'label' : 'labels'}.` })
    } catch (error) {
      setNotice({ kind: 'error', message: error instanceof Error ? error.message : 'The project could not be opened.' })
    } finally {
      if (projectUrl) URL.revokeObjectURL(projectUrl)
      setBusy(false)
    }
  }

  async function handleSaveProject(): Promise<void> {
    if (!source) return
    setBusy(true)
    setNotice(null)
    try {
      const blob = await createProjectJson({ source, annotations })
      const fileName = `${imageStem(source.fileName)}.gel.json`
      const electronApi = (window as Window & { electronAPI?: GelProjectSaveAPI }).electronAPI
      const savedNatively = Boolean(electronApi?.saveGelProject)
      let saved = false
      if (electronApi?.saveGelProject) {
        saved = await electronApi.saveGelProject(fileName, await blob.arrayBuffer())
        if (!saved) {
          setNotice({ kind: 'info', message: 'Project save canceled. Your labels are still open and the unsaved warning remains.' })
          return
        }
      } else {
        saveBlob(blob, fileName)
        saved = true
      }
      const hasLaneAndBand = annotations.some(annotation => annotation.kind === 'lane')
        && annotations.some(annotation => annotation.kind === 'band')
      const hasPointer = annotations.some(annotation => annotation.kind === 'band' && annotation.pointer)
      const hasMeasuredBand = annotations.some(annotation => annotation.kind === 'band' && /\bbp$/i.test(annotation.bandSize.trim()))
      if (practice && hasLaneAndBand && hasPointer && hasMeasuredBand && saved) {
        completePracticeMilestone(3)
      }
      updateDirty(false)
      setNotice({
        kind: 'success',
        message: savedNatively
          ? 'Editable project saved with the original image and all labels.'
          : 'Editable project download started. Wait for the browser download to finish before leaving.',
      })
    } catch (error) {
      setNotice({ kind: 'error', message: error instanceof Error ? error.message : 'The editable project could not be saved.' })
    } finally {
      setBusy(false)
    }
  }

  async function handleExportPng(): Promise<void> {
    if (!source) return
    setBusy(true)
    setNotice(null)
    try {
      const appliedMargin = exportMarginEnabled ? exportMargin : 0
      const dimensions = getGelExportGeometry(source, annotations, appliedMargin)
      const blob = await renderLabeledPng(source, annotations, appliedMargin)
      const fileName = labeledPngName(source.fileName)
      const electronApi = (window as Window & { electronAPI?: GelProjectSaveAPI }).electronAPI
      const downloaded = await downloadBlob(blob, fileName, practice, electronApi?.onPracticeDownload)
      const hasLaneAndBand = annotations.some(annotation => annotation.kind === 'lane')
        && annotations.some(annotation => annotation.kind === 'band')
      const hasPointer = annotations.some(annotation => annotation.kind === 'band' && annotation.pointer)
      const hasMeasuredBand = annotations.some(annotation => annotation.kind === 'band' && /\bbp$/i.test(annotation.bandSize.trim()))
      if (practice && hasLaneAndBand && hasPointer && hasMeasuredBand && downloaded !== 'unconfirmed') {
        completePracticeMilestone(5)
      } else if (practice && downloaded === 'unconfirmed') {
        setNotice({ kind: 'info', message: 'The PNG export has not been confirmed yet. Your practice step remains open.' })
        return
      }
      setExportDialogOpen(false)
      setNotice({
        kind: 'success',
        message: downloaded === 'started'
          ? dirtyRef.current
            ? `Labeled PNG download started at ${dimensions.width.toLocaleString()} × ${dimensions.height.toLocaleString()} px. The editable project still has unsaved changes.`
            : `Labeled PNG download started at ${dimensions.width.toLocaleString()} × ${dimensions.height.toLocaleString()} px.`
          : dirtyRef.current
            ? `Labeled PNG saved at ${dimensions.width.toLocaleString()} × ${dimensions.height.toLocaleString()} px. The editable project still has unsaved changes.`
            : `Labeled PNG saved at ${dimensions.width.toLocaleString()} × ${dimensions.height.toLocaleString()} px.`,
      })
    } catch (error) {
      setNotice({ kind: 'error', message: error instanceof Error ? error.message : 'The labeled PNG could not be downloaded.' })
    } finally {
      setBusy(false)
    }
  }

  function addAnnotation(kind: AnnotationKind): void {
    if (busy) return
    if (!source) {
      setNotice({ kind: 'info', message: 'Choose an image before placing labels.' })
      return
    }
    if (annotations.length >= MAX_ANNOTATIONS) {
      setNotice({ kind: 'error', message: `A project can contain up to ${MAX_ANNOTATIONS} labels.` })
      return
    }
    setPanel('labels')
    setPlacementMode(kind)
    setNotice({ kind: 'info', message: `Click the image to place a ${kind === 'lane' ? 'lane label' : 'band label'}, or press Enter or Space when the canvas is focused.` })
  }

  function createAnnotation(kind: AnnotationKind, x: number, y: number): void {
    if (busy || !source) return
    if (annotations.length >= MAX_ANNOTATIONS) {
      setNotice({ kind: 'error', message: `A project can contain up to ${MAX_ANNOTATIONS} labels.` })
      setPlacementMode(null)
      return
    }
    const number = annotations.filter(annotation => annotation.kind === kind).length + 1
    const annotation: GelAnnotation = {
      id: makeId(),
      kind,
      x,
      y,
      label: kind === 'lane' ? `Lane ${number}` : `Band ${number}`,
      bandSize: '',
      note: '',
      color: kind === 'lane' ? 'yellow' : 'mint',
      ...(kind === 'band' ? { pointer: false, anchorX: x, anchorY: y } : {}),
    }
    pendingAnnotationFocusRef.current = annotation.id
    rememberLabels()
    setAnnotations(current => [...current, annotation])
    setSelectedId(annotation.id)
    setPlacementMode(null)
    updateDirty(true)
    if (practice && kind === 'lane') completePracticeMilestone(0)
    setNotice({ kind: 'info', message: `${annotation.label} placed. Use arrow keys to move it or edit its details.` })
  }

  function placeAnnotation(event: MouseEvent<HTMLDivElement>): void {
    if (busy || !placementMode || !source) return
    const bounds = event.currentTarget.getBoundingClientRect()
    const x = Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width))
    const y = Math.min(1, Math.max(0, (event.clientY - bounds.top) / bounds.height))
    createAnnotation(placementMode, x, y)
  }

  function placeAnnotationByKeyboard(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.target !== event.currentTarget || !placementMode || busy) return
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    createAnnotation(placementMode, 0.5, 0.5)
  }

  function updateAnnotation(id: string, changes: Partial<Omit<GelAnnotation, 'id'>>, dragging = false): void {
    if (busy) return
    if (!dragging || !dragRecorded.current) {
      const field = Object.keys(changes)[0]
      rememberLabels(!dragging && ['label', 'note', 'bandSize'].includes(field) ? id + ':' + field : '')
      dragRecorded.current = dragging
    }
    setAnnotations(current => current.map(annotation => annotation.id === id ? { ...annotation, ...changes } : annotation))
    updateDirty(true)
    const annotation = annotations.find(item => item.id === id)
    if (practice && annotation?.kind === 'band' && (changes.pointer ?? annotation.pointer)) {
      if ((changes.x !== undefined && changes.x !== annotation.x) || (changes.y !== undefined && changes.y !== annotation.y)) {
        practiceLabelMovedRef.current = true
      }
      if ((changes.anchorX !== undefined && changes.anchorX !== (annotation.anchorX ?? annotation.x)) || (changes.anchorY !== undefined && changes.anchorY !== (annotation.anchorY ?? annotation.y))) {
        practicePointerMovedRef.current = true
      }
      const nextX = changes.x ?? annotation.x
      const nextY = changes.y ?? annotation.y
      const anchorX = changes.anchorX ?? annotation.anchorX ?? annotation.x
      const anchorY = changes.anchorY ?? annotation.anchorY ?? annotation.y
      if (practiceLabelMovedRef.current && practicePointerMovedRef.current && Math.hypot(nextX - anchorX, nextY - anchorY) > 0.02) {
        completePracticeMilestone(2)
      }
    }
  }

  function nudgeAnnotation(id: string, horizontal: number, vertical: number): boolean {
    const annotation = annotations.find(item => item.id === id)
    if (!annotation) return false
    const x = Math.min(1, Math.max(0, annotation.x + horizontal))
    const y = annotation.kind === 'lane' ? annotation.y : Math.min(1, Math.max(0, annotation.y + vertical))
    if (x === annotation.x && y === annotation.y) return false
    updateAnnotation(id, {
      x,
      y,
    })
    return true
  }

  function removeAnnotation(id: string): void {
    if (busy) return
    rememberLabels()
    setAnnotations(current => current.filter(annotation => annotation.id !== id))
    setSelectedId(current => current === id ? null : current)
    updateDirty(true)
  }

  function moveWithPointer(event: PointerEvent<HTMLButtonElement>, id: string): void {
    if (busy || placementMode || !source || !event.currentTarget.hasPointerCapture(event.pointerId)) return
    event.preventDefault()
    const bounds = stageRef.current?.getBoundingClientRect()
    if (!bounds) return
    updateAnnotation(id, {
      x: Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width)),
      y: Math.min(1, Math.max(0, (event.clientY - bounds.top) / bounds.height)),
    }, true)
  }

  function moveLeaderWithPointer(event: PointerEvent<HTMLButtonElement>, id: string): void {
    if (busy || placementMode || !source || !event.currentTarget.hasPointerCapture(event.pointerId)) return
    event.preventDefault()
    const bounds = stageRef.current?.getBoundingClientRect()
    if (!bounds) return
    updateAnnotation(id, {
      anchorX: Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width)),
      anchorY: Math.min(1, Math.max(0, (event.clientY - bounds.top) / bounds.height)),
    }, true)
  }

  function nudgeLeader(id: string, horizontal: number, vertical: number): void {
    const annotation = annotations.find(item => item.id === id)
    if (!annotation?.pointer) return
    const anchorX = Math.min(1, Math.max(0, (annotation.anchorX ?? annotation.x) + horizontal))
    const anchorY = Math.min(1, Math.max(0, (annotation.anchorY ?? annotation.y) + vertical))
    if (anchorX === (annotation.anchorX ?? annotation.x) && anchorY === (annotation.anchorY ?? annotation.y)) return
    updateAnnotation(id, { anchorX, anchorY })
  }

  function handleAnnotationKeyDown(event: KeyboardEvent<HTMLButtonElement>, annotation: GelAnnotation): void {
    const step = event.shiftKey ? 0.05 : 0.01
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }
    const movement = annotation.kind === 'lane'
      ? ({ ArrowLeft: [-step, 0], ArrowRight: [step, 0] } as Record<string, [number, number]>)[event.key]
      : moves[event.key]
    if (movement) {
      event.preventDefault()
      nudgeAnnotation(annotation.id, movement[0], movement[1])
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      removeAnnotation(annotation.id)
    }
  }

  function handleLeaderKeyDown(event: KeyboardEvent<HTMLButtonElement>, annotation: GelAnnotation): void {
    const step = event.shiftKey ? 0.05 : 0.01
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step],
    }
    const movement = moves[event.key]
    if (!movement) return
    event.preventDefault()
    nudgeLeader(annotation.id, movement[0], movement[1])
  }

  function changeBandUnit(annotation: GelAnnotation, unit: BandSizeUnit): void {
    const current = readBandMeasurement(annotation)
    const value = unit === 'custom'
      ? current.value
      : /^\d+(?:[.,]\d+)?$/.test(current.value) ? current.value : ''
    updateAnnotation(annotation.id, {
      bandSizeUnit: unit,
      bandSizeValue: value,
      bandSize: value ? (unit === 'custom' ? value : `${value} ${unit}`) : '',
    })
    if (practice && unit === 'bp' && value.trim()) completePracticeMilestone(1)
  }

  function changeBandValue(annotation: GelAnnotation, value: string, unit: BandSizeUnit): void {
    const limitedValue = value.slice(0, unit === 'custom' ? MAX_BAND_SIZE_LENGTH : MAX_BAND_SIZE_LENGTH - 5)
    updateAnnotation(annotation.id, {
      bandSizeUnit: unit,
      bandSizeValue: limitedValue,
      bandSize: limitedValue ? (unit === 'custom' ? limitedValue : `${limitedValue} ${unit}`) : '',
    })
    if (practice && unit === 'bp' && limitedValue.trim()) completePracticeMilestone(1)
  }

  const laneAnnotations = annotations.filter(annotation => annotation.kind === 'lane')
  const exportGeometry = source ? getGelExportGeometry(source, annotations, exportMarginEnabled ? exportMargin : 0) : null
  const draftStatusText: Record<DraftSaveState, string> = {
    checking: 'Checking local draft…',
    idle: draftInfo ? 'Draft ready to resume' : 'Drafts stay on this device',
    saving: 'Saving local draft…',
    saved: 'Local draft saved',
    error: 'Local draft unavailable',
  }
  const getWorkspaceArt = (name: string) => `${WORKSPACE_ART}/${name}.svg`

  function requestLaneFromHome(): void {
    if (!source) {
      setNotice({ kind: 'info', message: 'Choose an image first, then place lane headers above the lanes.' })
      return
    }
    setViewMode('work')
    addAnnotation('lane')
  }

  function requestPointerFromHome(): void {
    if (!source) {
      setNotice({ kind: 'info', message: 'Choose an image first, then add a band label and point it to its source band.' })
      return
    }
    setViewMode('work')
    if (bandCount) toggleSelectedPointer()
    else addAnnotation('band')
  }

  const homeTasks = [
    { art: 'imager', title: 'Choose image', detail: 'Import a local gel or blot', glyph: '◉', open: () => imageInputRef.current?.click(), disabled: busy || draftSaveState === 'checking' },
    { art: 'lane-ruler', title: 'Lane headers', detail: source ? 'Place a lane label' : 'Choose an image first', glyph: '↕', open: requestLaneFromHome, disabled: busy },
    { art: 'pointer', title: 'Band pointers', detail: source ? 'Add or move a band pointer' : 'Choose an image first', glyph: '↗', open: requestPointerFromHome, disabled: busy },
    { art: 'folder', title: 'Open project', detail: 'Continue an editable copy', glyph: '▱', open: () => projectInputRef.current?.click(), disabled: busy || draftSaveState === 'checking' },
  ]
  const visibleTasks = homeTasks.filter(task => (task.title + ' ' + task.detail).toLocaleLowerCase().includes(taskSearch.trim().toLocaleLowerCase()))

  return (
    <main className={practice ? 'gel-labeler gel-labeler-practice' : 'gel-labeler'} aria-busy={busy}>
      <header className="gel-header">
        <button className="gel-suite-brand" type="button" onClick={() => void handleBack()} disabled={busy} aria-label="Back to tools" title="Back to tools">
          <img src={easyLabMark} alt="" width="32" height="32" /><strong>EasyLab</strong>
        </button>
        <h1>Gel Labeler</h1>
        {dirty && <span className="gel-unsaved">Not exported</span>}
        {!practice && <span className={`gel-draft-status gel-draft-${draftSaveState}`} role="status">{draftStatusText[draftSaveState]}</span>}
        {source && viewMode === 'work' && <div className="gel-toolbar-group gel-toolbar-save" data-practice-anchor={practice ? 'gel-output-actions' : undefined}>
          <button className="gel-button gel-button-secondary" type="button" aria-label="Save editable project" data-practice-anchor={practice ? 'gel-save-project' : undefined} onClick={() => void handleSaveProject()} disabled={busy}>
            <svg className="gel-button-icon" aria-hidden="true" viewBox="0 0 16 16" focusable="false"><path d="M2 2.5h9l3 3v8H2v-11Z"/><path d="M5 2.5v4h6v-4M5 13v-4h6v4"/></svg> Save project
          </button>
          {practice && <button className="gel-button gel-button-secondary" type="button" data-practice-anchor="gel-open-project" onClick={() => projectInputRef.current?.click()} disabled={busy}>Reopen saved practice project</button>}
          <button className="gel-button gel-button-dark" type="button" aria-label="Export labeled PNG" data-practice-anchor={practice ? 'gel-export-png' : undefined} onClick={requestPngExport} disabled={busy}>
            <svg className="gel-button-icon" aria-hidden="true" viewBox="0 0 16 16" focusable="false"><path d="M8 2v8m-3-3 3 3 3-3M3 12.5h10"/></svg> Export PNG
          </button>
        </div>}
      </header>
      {!practice && <input
        ref={imageInputRef}
        className="gel-file-input"
        type="file"
        accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
        aria-label="Choose gel or blot image"
        onChange={event => {
          const file = event.currentTarget.files?.[0]
          if (file) void handleImageFile(file)
          event.currentTarget.value = ''
        }}
      />}
      <input
        ref={projectInputRef}
        className="gel-file-input"
        type="file"
        accept="application/json,.json"
        aria-label={practice ? 'Open saved Gel Labeler practice project' : 'Open Gel Labeler project'}
        onChange={event => {
          const file = event.currentTarget.files?.[0]
          if (file) void handleProjectFile(file)
          event.currentTarget.value = ''
        }}
      />

      {practice && <div className="gel-practice-banner" role="status"><strong>Practice mode</strong><span>This public training photo stays in this practice window. Your lab images remain private.</span><span className="gel-practice-credit">Image: <a href={SGROEY_CREDIT.sourceUrl} target="_blank" rel="noreferrer">{SGROEY_CREDIT.author} · Wikimedia Commons</a> · {SGROEY_CREDIT.license} (<a href={SGROEY_CREDIT.licenseUrl} target="_blank" rel="noreferrer">licence</a>)</span></div>}
      {notice && <div className={`gel-notice gel-notice-${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}>{notice.message}</div>}

      {!source || viewMode === 'home' ? (
        <section className="gel-home" aria-labelledby="gel-empty-title">
          <div className="gel-home-intro">
            <div className="gel-home-copy">
              <p className="gel-eyebrow">GEL WORKSPACE</p>
              <h2 id="gel-empty-title">Start labeling</h2>
              <p>Bring a gel or blot image into the workbench, then add clear, editable labels.</p>
              {source && <article className="gel-resume-card" aria-label="Current Gel Labeler work">
                <span className="gel-resume-icon" aria-hidden="true">↻</span>
                <div className="gel-resume-copy"><strong>Continue current work</strong><span>{source.fileName} · {source.width.toLocaleString()} × {source.height.toLocaleString()} px · {annotations.length} {annotations.length === 1 ? 'label' : 'labels'}</span></div>
                <button className="gel-button gel-button-secondary" type="button" onClick={() => setViewMode('work')} disabled={busy}>Resume work</button>
              </article>}
              {!source && draftInfo && <article className="gel-resume-card" aria-label="Saved local draft">
                <span className="gel-resume-icon" aria-hidden="true">↻</span>
                <div className="gel-resume-copy"><strong>Pick up where you left off</strong><span>{draftInfo.fileName} · {draftInfo.labelCount} {draftInfo.labelCount === 1 ? 'label' : 'labels'} · saved {new Date(draftInfo.savedAt).toLocaleString()}</span></div>
                <button className="gel-button gel-button-secondary" type="button" onClick={() => void resumeLocalDraft()} disabled={busy}>Resume draft</button>
                <button className="gel-forget-draft" type="button" onClick={() => void forgetLocalDraft()} disabled={busy}>Remove saved draft</button>
              </article>}
              {!draftInfo && draftSaveState === 'checking' && <p className="gel-resume-loading" role="status">Checking this device for a saved draft…</p>}
              <p className="gel-limit-note">Up to 20 MB · 24 megapixels · PNG, JPEG, WebP</p>
            </div>
            <div className="gel-home-visual">
              <figure className="gel-practice-preview">
                <img src={sgroeyPracticePhoto} alt="Public DNA gel photograph used in guided practice" />
                <figcaption>Practice photograph · {SGROEY_CREDIT.author} · {SGROEY_CREDIT.license}</figcaption>
              </figure>
              {onStartPractice && <button className="gel-button gel-button-secondary" type="button" data-practice-anchor="gel-start-practice" onClick={onStartPractice}>Try practice lesson</button>}
            </div>
          </div>
          <section className="gel-home-shelf" aria-label="Choose a Gel Labeler task">
            <div className="gel-home-shelf-heading">
              <div><p className="gel-eyebrow">QUICK START</p><h3>Choose a task</h3></div>
              <label className="gel-task-search">Find a task<input type="search" placeholder="Search Gel Labeler" value={taskSearch} onChange={event => setTaskSearch(event.currentTarget.value)} /></label>
            </div>
            <div className="gel-home-objects" aria-label="Gel Labeler tools">
              {visibleTasks.map(task => <button key={task.art} className={task.art === 'imager' ? 'gel-home-object gel-home-object-primary' : 'gel-home-object'} type="button" onClick={task.open} disabled={task.disabled}>
                <span className="gel-home-object-art" aria-hidden="true">{illustrationAvailable ? <img src={getWorkspaceArt(task.art)} alt="" onError={() => setIllustrationAvailable(false)} /> : task.glyph}</span>
                <strong>{task.title}</strong><small>{task.detail}</small>
              </button>)}
            </div>
            {!visibleTasks.length && <p role="status">No matching tasks. Try another word.</p>}
          </section>
        </section>
      ) : (
        <div className="gel-workspace">
          <nav className="gel-quick-tools" aria-label="Gel shortcuts">
            <button type="button" aria-pressed={!placementMode} onClick={() => { setPlacementMode(null); setPanel('labels'); setNotice(null) }} disabled={busy}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 2 21 15l-7 .5 3.5 6-3 1-3.5-6L6 21Z" /></svg>Select
            </button>
            {(['lane', 'band'] as const).map(kind => <button key={kind} type="button" aria-label={`Place ${kind} label`} data-testid={`gel-${kind}-shortcut`}
              data-practice-anchor={practice ? `gel-place-${kind}` : undefined} aria-pressed={placementMode === kind}
              onClick={() => { if (placementMode === kind) { setPlacementMode(null); setNotice(null) } else addAnnotation(kind) }} disabled={busy}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d={kind === 'lane' ? 'M5 3v18M12 3v18M19 3v18' : 'M4 7V4h16v3M12 4v16m-4 0h8'} /></svg>
              {kind === 'lane' ? 'Lane' : 'Label'}
            </button>)}
            <button type="button" data-testid="gel-pointer-shortcut" onClick={toggleSelectedPointer} disabled={busy || !bandCount} aria-pressed={Boolean(selectedAnnotation?.kind === 'band' && selectedAnnotation.pointer)}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="16" cy="8" r="6" /><path d="m3 21 9-9" /></svg>Pointer
            </button>
            <button type="button" onClick={undoLabel} disabled={busy || !history.length} aria-label="Undo label change">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 3-5 5 5 5M3 8h11a6 6 0 0 1 0 12h-2" /></svg>Undo
            </button>
            <button type="button" data-testid="gel-home-shortcut" aria-label="Tool home" onClick={() => { setTaskSearch(''); setViewMode('home'); setPlacementMode(null); setNotice(null) }} disabled={busy}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h7l2 3h9v11H3zM3 11h18" /></svg>Files
            </button>
          </nav>
          <section className="gel-canvas-panel" aria-label={`Image canvas for ${source.fileName}`} data-practice-anchor={practice ? 'gel-sample' : undefined}>
            <div ref={frameRef} className={`gel-stage-frame ${placementMode ? 'gel-stage-frame-placement' : ''}`}>
              <div className="gel-image-board" style={{ width: fitWidth > 0 ? fitWidth * zoom : '100%' }}>
                {laneAnnotations.length > 0 && <div className="gel-lane-headers" role="group" aria-label="Lane headers aligned to the image">
                  {laneAnnotations.map(annotation => {
                    const horizontalTransform = annotation.x < 0.12 ? '0%' : annotation.x > 0.88 ? '-100%' : '-50%'
                    return <button
                      key={annotation.id}
                      className={`gel-lane-header ${selectedId === annotation.id ? 'gel-lane-header-selected' : ''}`}
                      data-testid="gel-lane-header"
                      data-annotation-id={annotation.id}
                      data-practice-anchor={practice ? 'gel-lane-header' : undefined}
                      type="button"
                      disabled={busy}
                      aria-pressed={selectedId === annotation.id}
                      aria-label={`Lane header ${annotation.label}. Use left and right arrow keys to align it with a lane.`}
                      style={{ left: `${annotation.x * 100}%`, transform: `translate(${horizontalTransform}, -50%)`, backgroundColor: ANNOTATION_COLORS[annotation.color].background, borderColor: ANNOTATION_COLORS[annotation.color].border }}
                      onClick={() => { setSelectedId(annotation.id); setPanel('labels') }}
                      onKeyDown={event => handleAnnotationKeyDown(event, annotation)}
                    >{annotation.label}</button>
                  })}
                </div>}
              <div
                ref={stageRef}
                className={`gel-stage ${placementMode ? 'gel-stage-placement' : ''}`}
                data-testid="gel-stage"
                role="group"
                tabIndex={placementMode ? 0 : -1}
                aria-label={placementMode ? `Image canvas. Click to place ${placementMode === 'lane' ? 'a lane label' : 'a band label'}, or press Enter or Space to place at the center.` : `Original image canvas. ${source.width} by ${source.height} pixels.`}
                onClick={placeAnnotation}
                onKeyDown={placeAnnotationByKeyboard}
              >
                <img className="gel-source-image" src={source.url} alt={`Original gel or blot image: ${source.fileName}`} draggable="false" />
                <svg className="gel-leader-lines" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
                  {annotations.filter(annotation => annotation.kind === 'band' && annotation.pointer).map(annotation => (
                    <line
                      key={annotation.id}
                      x1={(annotation.anchorX ?? annotation.x) * 1000}
                      y1={(annotation.anchorY ?? annotation.y) * 1000}
                      x2={annotation.x * 1000}
                      y2={annotation.y * 1000}
                      stroke={ANNOTATION_COLORS[annotation.color].border}
                      strokeWidth="3"
                      vectorEffect="non-scaling-stroke"
                      strokeLinecap="round"
                    />
                  ))}
                </svg>
                {annotations.filter(annotation => annotation.kind === 'band' && annotation.pointer).map(annotation => (
                  <button
                    key={`${annotation.id}-pointer`}
                    type="button"
                    className="gel-pointer-anchor"
                    data-testid={selectedId === annotation.id ? 'gel-pointer-anchor' : undefined}
                    data-practice-anchor={practice && selectedId === annotation.id ? 'gel-pointer-anchor' : undefined}
                    disabled={busy}
                    aria-label={`Pointer source for ${annotation.label}. Drag or use arrow keys to move this source point independently from its label.`}
                    style={{ left: `${(annotation.anchorX ?? annotation.x) * 100}%`, top: `${(annotation.anchorY ?? annotation.y) * 100}%`, borderColor: ANNOTATION_COLORS[annotation.color].border }}
                    onPointerDown={event => {
                      event.stopPropagation()
                      if (busy || placementMode) return
                      setSelectedId(annotation.id)
                      dragRecorded.current = false
                      event.currentTarget.setPointerCapture(event.pointerId)
                    }}
                    onPointerMove={event => moveLeaderWithPointer(event, annotation.id)}
                    onClick={event => { event.stopPropagation(); setSelectedId(annotation.id); setPanel('labels') }}
                    onKeyDown={event => handleLeaderKeyDown(event, annotation)}
                  ><span aria-hidden="true" /></button>
                ))}
                {annotations.filter(annotation => annotation.kind === 'band').map(annotation => {
                  const color = ANNOTATION_COLORS[annotation.color]
                  const horizontalTransform = annotation.x < 0.12 ? '0%' : annotation.x > 0.88 ? '-100%' : '-50%'
                  const verticalTransform = annotation.y < 0.12 ? '0%' : annotation.y > 0.88 ? '-100%' : '-50%'
                  const fontSize = Math.max(10, Math.min(48, source.height * 0.032 * displayScale))
                  return (
                    <button
                      key={annotation.id}
                      className={`gel-annotation ${selectedId === annotation.id ? 'gel-annotation-selected' : ''}`}
                      data-testid={selectedId === annotation.id ? 'gel-annotation' : undefined}
                      data-annotation-id={annotation.id}
                      data-practice-anchor={practice && selectedId === annotation.id ? 'gel-selected-label' : undefined}
                      type="button"
                      disabled={busy}
                      aria-pressed={selectedId === annotation.id}
                      aria-label={`Band label ${annotation.label}. Use arrow keys to move, Shift plus arrow keys for a larger move, or Delete to remove.`}
                      style={{
                        left: `${annotation.x * 100}%`,
                        top: `${annotation.y * 100}%`,
                        transform: `translate(${horizontalTransform}, ${verticalTransform})`,
                        fontSize: `${fontSize}px`,
                        backgroundColor: color.background,
                        borderColor: color.border,
                      }}
                      onPointerDown={event => {
                        event.stopPropagation()
                        if (busy || placementMode) return
                        setSelectedId(annotation.id)
                        dragRecorded.current = false
                        event.currentTarget.setPointerCapture(event.pointerId)
                      }}
                      onPointerMove={event => moveWithPointer(event, annotation.id)}
                      onClick={event => { event.stopPropagation(); setSelectedId(annotation.id); setPanel('labels') }}
                      onKeyDown={event => handleAnnotationKeyDown(event, annotation)}
                    >
                      <span className="gel-annotation-name">{annotation.label}</span>
                      {annotation.bandSize && <span className="gel-annotation-detail">{annotation.bandSize}</span>}
                      {annotation.note && <span className="gel-annotation-note">{annotation.note}</span>}
                    </button>
                  )
                })}

              </div>
              </div>
            </div>
            <div className="gel-canvas-footer">
              <div className="gel-zoom" role="group" aria-label="Image zoom">
                <button type="button" onClick={() => setZoom(1)}>Fit</button>
                <button type="button" aria-label="Zoom out" disabled={zoom <= .5} onClick={() => setZoom(z => Math.max(.5, z - .25))}>−</button>
                <span aria-live="polite">{Math.round(zoom * 100)}%</span>
                <button type="button" aria-label="Zoom in" disabled={zoom >= 4} onClick={() => setZoom(z => Math.min(4, z + .25))}>+</button>
              </div>
              <span className="gel-file-name" title={source.fileName}>{source.fileName}</span>
              <span><strong>{annotations.length}</strong> {annotations.length === 1 ? 'label' : 'labels'} · {laneCount} {laneCount === 1 ? 'lane' : 'lanes'} · {bandCount} {bandCount === 1 ? 'band' : 'bands'}</span>
            </div>
            {source.credit && <p className="gel-source-attribution">Image: {source.credit.work} · {source.credit.author} · <a href={source.credit.sourceUrl} target="_blank" rel="noreferrer">Wikimedia Commons</a> · {source.credit.license} (<a href={source.credit.licenseUrl} target="_blank" rel="noreferrer">licence</a>)</p>}
          </section>

          <aside className="gel-inspector" aria-label="Label controls">
            <div className="gel-tabs" role="group" aria-label="Inspector">
              <button type="button" aria-pressed={panel === 'labels'} onClick={() => setPanel('labels')}>Labels ({annotations.length})</button>
              <button type="button" aria-pressed={panel === 'image'} onClick={() => setPanel('image')}>Image</button>
            </div>
            {panel === 'image' ? <section className="gel-image-info">
              <div className="gel-panel-heading">
                <h2 id="gel-image-title">{source.fileName}</h2>
                <span className="gel-image-dimensions">{source.width.toLocaleString()} × {source.height.toLocaleString()} px</span>
              </div>
              {!practice && <div className="gel-toolbar-group">
                <button className="gel-button gel-button-primary" type="button" onClick={() => imageInputRef.current?.click()} disabled={busy || draftSaveState === 'checking'}>
                  <svg className="gel-button-icon" aria-hidden="true" viewBox="0 0 16 16" focusable="false"><path d="M2.5 4.5h2l1-1.5h5l1 1.5h2a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1Z"/><circle cx="8" cy="8.5" r="2.5"/></svg> {source ? 'Choose another image' : 'Choose image'}
                </button>
                <button className="gel-button gel-button-secondary" type="button" onClick={() => projectInputRef.current?.click()} disabled={busy || draftSaveState === 'checking'}>
                  <svg className="gel-button-icon" aria-hidden="true" viewBox="0 0 16 16" focusable="false"><path d="M1.5 4.5h5l1.5 1.7h6.5v6.3h-13V4.5Z"/><path d="M1.5 6.2h13"/></svg> Open project
                </button>
              </div>}
              <p>Zoom changes the view only. Your original image and export size stay unchanged.</p>
              {onStartPractice && <button className="gel-button gel-button-secondary" type="button" onClick={onStartPractice} disabled={busy}>Try practice lesson</button>}
            </section> : <>
            <section className="gel-label-list-section">
              {annotations.length ? (
                <ul ref={labelListRef} className="gel-label-list" aria-label="Placed labels">
                  {annotations.map((annotation, index) => (
                    <li key={annotation.id}>
                      <button className={`gel-label-row ${selectedId === annotation.id ? 'gel-label-row-active' : ''}`} type="button" disabled={busy} aria-pressed={selectedId === annotation.id} onClick={() => { setSelectedId(annotation.id); setPanel('labels') }}>
                        <span className={`gel-label-swatch gel-swatch-${annotation.color}`} aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                        <span className="gel-label-row-copy"><strong>{annotation.label}</strong><small>{annotation.kind === 'lane' ? 'Lane' : annotation.bandSize || 'Band'}</small></span>
                        <span className="gel-label-row-chevron" aria-hidden="true">›</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="gel-list-empty">Choose Lane or Label, then click the image to place it.</p>
              )}
            </section>

            {selectedAnnotation && (
              <section className="gel-editor-section" aria-labelledby="gel-editor-heading">
                <div className="gel-section-heading gel-section-heading-editor">
                  <div><h2 id="gel-editor-heading">Edit label</h2><p>{selectedAnnotation.kind === 'lane' ? 'Lane annotation' : 'Band annotation'}</p></div>
                </div>
                <label className="gel-field">
                  <span>Label name</span>
                  <input aria-label="Label name" type="text" maxLength={MAX_LABEL_LENGTH} value={selectedAnnotation.label} disabled={busy} onChange={event => updateAnnotation(selectedAnnotation.id, { label: event.currentTarget.value })} />
                </label>
                <fieldset className="gel-color-field">
                  <legend>Label color</legend>
                  <div className="gel-color-options" role="radiogroup" aria-label="Label color">
                    {(Object.keys(ANNOTATION_COLORS) as AnnotationColor[]).map(color => (
                      <button
                        key={color}
                        className={`gel-color-choice gel-color-${color}`}
                        type="button"
                        role="radio"
                        aria-checked={selectedAnnotation.color === color}
                        aria-label={`${ANNOTATION_COLORS[color].name} label`}
                        disabled={busy}
                        onClick={() => updateAnnotation(selectedAnnotation.id, { color })}
                        onKeyDown={event => {
                          if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return
                          const choices = Array.from(event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]') ?? [])
                          const currentIndex = choices.indexOf(event.currentTarget)
                          const step = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1
                          const next = choices[(currentIndex + step + choices.length) % choices.length]
                          if (next) {
                            event.preventDefault()
                            next.focus()
                            next.click()
                          }
                        }}
                      />
                    ))}
                  </div>
                </fieldset>
                {selectedAnnotation.kind === 'band' && (
                  <label className="gel-field">
                    <span>Band measurement <small>optional</small></span>
                    <div className="gel-band-measurement">
                      <select
                        aria-label="Band size unit"
                        data-testid="gel-band-size-unit"
                        value={readBandMeasurement(selectedAnnotation).unit}
                        disabled={busy}
                        onChange={event => changeBandUnit(selectedAnnotation, event.currentTarget.value as BandSizeUnit)}
                      >
                        <option value="bp">DNA size (bp)</option>
                        <option value="kDa">Protein mass (kDa)</option>
                        <option value="custom">Free text</option>
                      </select>
                      <input
                        aria-label="Band size"
                        data-testid="gel-band-size-value"
                        type="text"
                        inputMode="decimal"
                        maxLength={readBandMeasurement(selectedAnnotation).unit === 'custom' ? MAX_BAND_SIZE_LENGTH : MAX_BAND_SIZE_LENGTH - 5}
                        value={readBandMeasurement(selectedAnnotation).value}
                        placeholder={readBandMeasurement(selectedAnnotation).unit === 'bp' ? 'e.g. 500' : readBandMeasurement(selectedAnnotation).unit === 'kDa' ? 'e.g. 42' : 'e.g. 42 kDa'}
                        disabled={busy}
                        onChange={event => changeBandValue(selectedAnnotation, event.currentTarget.value, readBandMeasurement(selectedAnnotation).unit)}
                      />
                    </div>
                    <small className="gel-field-help">The unit appears on the label and in the exported image.</small>
                  </label>
                )}
                {selectedAnnotation.kind === 'band' && <div className="gel-pointer-control">
                  <label className="gel-pointer-toggle" data-practice-anchor={practice ? 'gel-enable-pointer' : undefined}>
                    <input
                      type="checkbox"
                      data-testid="gel-pointer-enabled"
                      checked={Boolean(selectedAnnotation.pointer)}
                      disabled={busy}
                      onChange={event => updateAnnotation(selectedAnnotation.id, {
                        pointer: event.currentTarget.checked,
                        ...(event.currentTarget.checked ? { anchorX: selectedAnnotation.anchorX ?? selectedAnnotation.x, anchorY: selectedAnnotation.anchorY ?? selectedAnnotation.y } : {}),
                      })}
                    />
                    <span><strong>Show pointer to source band</strong><small>Move the dot separately from the label.</small></span>
                  </label>
                  {selectedAnnotation.pointer && <div className="gel-move-row gel-move-anchor">
                    <span>Move source point</span>
                    <div className="gel-nudge-buttons" role="group" aria-label="Move pointer source point">
                      <button type="button" data-testid="gel-move-anchor-up" aria-label="Move pointer up" disabled={busy} onClick={() => nudgeLeader(selectedAnnotation.id, 0, -0.01)}>↑</button>
                      <button type="button" data-testid="gel-move-anchor-left" aria-label="Move pointer left" disabled={busy} onClick={() => nudgeLeader(selectedAnnotation.id, -0.01, 0)}>←</button>
                      <button type="button" data-testid="gel-move-anchor-down" aria-label="Move pointer down" disabled={busy} onClick={() => nudgeLeader(selectedAnnotation.id, 0, 0.01)}>↓</button>
                      <button type="button" data-testid="gel-move-anchor-right" aria-label="Move pointer right" disabled={busy} onClick={() => nudgeLeader(selectedAnnotation.id, 0.01, 0)}>→</button>
                    </div>
                  </div>}
                </div>}
                <label className="gel-field">
                  <span>Notes <small>optional</small></span>
                  <textarea aria-label="Notes" rows={3} maxLength={MAX_NOTE_LENGTH} value={selectedAnnotation.note} placeholder="Add a short descriptive note" disabled={busy} onChange={event => updateAnnotation(selectedAnnotation.id, { note: event.currentTarget.value })} />
                  <small className="gel-char-count">{selectedAnnotation.note.length}/{MAX_NOTE_LENGTH}</small>
                </label>
                <div className="gel-move-row">
                  <span>{selectedAnnotation.kind === 'lane' ? 'Move lane header' : 'Move label'}</span>
                  <div className="gel-nudge-buttons" role="group" aria-label={selectedAnnotation.kind === 'lane' ? 'Move lane header' : 'Move selected label'}>
                    {selectedAnnotation.kind === 'band' && <button type="button" aria-label="Move label up" disabled={busy} onClick={() => nudgeAnnotation(selectedAnnotation.id, 0, -0.01)}>↑</button>}
                    <button type="button" aria-label={selectedAnnotation.kind === 'lane' ? 'Move lane header left' : 'Move label left'} disabled={busy} onClick={() => nudgeAnnotation(selectedAnnotation.id, -0.01, 0)}>←</button>
                    {selectedAnnotation.kind === 'band' && <button type="button" aria-label="Move label down" disabled={busy} onClick={() => nudgeAnnotation(selectedAnnotation.id, 0, 0.01)}>↓</button>}
                    <button type="button" aria-label={selectedAnnotation.kind === 'lane' ? 'Move lane header right' : 'Move label right'} disabled={busy} onClick={() => nudgeAnnotation(selectedAnnotation.id, 0.01, 0)}>→</button>
                  </div>
                </div>
                <p className="gel-keyboard-hint">Tip: select a label on the image and use arrow keys to move it. Hold Shift for a larger step. The pointer dot moves independently.</p>
                <button className="gel-remove-label" type="button" disabled={busy} onClick={() => removeAnnotation(selectedAnnotation.id)}>Remove label</button>
              </section>
            )}

            </>}
            <div className="gel-local-note"><span aria-hidden="true">◉</span><p>Images and auto-saved drafts stay on this device. Download an editable project when you want a file to share or archive.</p></div>
          </aside>
        </div>
      )}
      {exportDialogOpen && source && exportGeometry && <div className="gel-export-overlay">
        <section
          className="gel-export-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gel-export-title"
          data-testid="gel-export-dialog"
          onKeyDown={event => { if (event.key === 'Escape' && !busy) setExportDialogOpen(false) }}
        >
          <div className="gel-export-dialog-top">
                <div><p className="gel-eyebrow">PNG EXPORT</p><h2 id="gel-export-title">Review image size</h2></div>
            <button type="button" className="gel-export-close" aria-label="Close export preview" onClick={() => setExportDialogOpen(false)} disabled={busy}>×</button>
          </div>
          <p className="gel-export-explainer">With no extra margin, the PNG stays at the original image dimensions. Lane headers and photo credit are printed inside the image bounds; add margin to move them into white space.</p>
          <label className="gel-export-margin-toggle">
            <input
              type="checkbox"
              checked={exportMarginEnabled}
              disabled={busy}
              onChange={event => {
                const enabled = event.currentTarget.checked
                setExportMarginEnabled(enabled)
                if (enabled && exportMargin === 0) setExportMargin(64)
              }}
            />
            <span>Add optional white margin around the image</span>
          </label>
          <label className="gel-field gel-export-margin-field">
            <span>Additional margin on each side <small>pixels</small></span>
            <input
              aria-label="Additional export margin per side in pixels"
              data-testid="gel-export-margin"
              type="number"
              min={0}
              max={MAX_EXPORT_MARGIN_PX}
              step={8}
              value={exportMargin}
              disabled={busy || !exportMarginEnabled}
              onChange={event => {
                const next = Math.max(0, Math.min(MAX_EXPORT_MARGIN_PX, Number(event.currentTarget.value) || 0))
                setExportMargin(Math.round(next))
              }}
            />
          </label>
          <div className="gel-export-dimensions" data-testid="gel-export-preview" aria-live="polite">
            <span>PNG dimensions</span>
            <strong>{exportGeometry.width.toLocaleString()} × {exportGeometry.height.toLocaleString()} px</strong>
            <small>{exportGeometry.headerHeight ? 'Lane-header overlay · ' : ''}{exportGeometry.footerHeight ? 'Photo-credit overlay · ' : ''}{exportGeometry.marginPx}px added per side</small>
          </div>
          {exportMarginEnabled && exportMargin < Math.max(exportGeometry.headerHeight, exportGeometry.footerHeight) && <p className="gel-export-credit">Use at least {Math.max(exportGeometry.headerHeight, exportGeometry.footerHeight)} px per side to keep both the lane header and photo credit in the white margin.</p>}
          {source.credit && <p className="gel-export-credit">The public image credit and CC BY-SA 4.0 note will appear on the exported PNG.</p>}
          <div className="gel-export-actions">
            <button type="button" className="gel-button gel-button-secondary" onClick={() => setExportDialogOpen(false)} disabled={busy}>Cancel</button>
            <button type="button" className="gel-button gel-button-dark" data-testid="gel-export-confirm" data-practice-anchor={practice ? 'gel-export-confirm' : undefined} onClick={() => void handleExportPng()} disabled={busy}>
              {busy ? 'Exporting…' : `Export ${exportGeometry.width.toLocaleString()} × ${exportGeometry.height.toLocaleString()} PNG`}
            </button>
          </div>
        </section>
      </div>}
    </main>
  )
}
