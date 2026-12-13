import { useCallback, useEffect, useRef, useState } from 'react'
import type { ComponentType, CSSProperties } from 'react'
import { BUILTIN_LESSONS } from './tools/practice-builtins'
import toolAccents from '../../desktop/electron/tool-accents.json'
import gelIcon from './assets/module-icons/gel.svg'
import inventoryIcon from './assets/module-icons/inventory.svg'
import './PracticeExperience.css'

const practiceIcons = { 'gel-labeler': gelIcon, 'lab-inventory': inventoryIcon }

export type BuiltInPracticeId = 'gel-labeler' | 'lab-inventory'

type BuiltInToolProps = {
  onBack: () => void
  practice?: boolean
  onStartPractice?: () => void
}

type PracticeStep = { instruction: string; hint: string; selector: string }
type PracticeLesson = { title: string; steps: readonly PracticeStep[] }

type PracticeExperienceProps = {
  id: BuiltInPracticeId
  Tool: ComponentType<BuiltInToolProps>
  onExit: () => void
  onComplete: () => Promise<void>
  onStartPractice?: () => void
  onReplay: () => Promise<boolean>
}

type PracticeProgressDetail = { id: string; step: number }

function progressDetail(value: unknown): value is PracticeProgressDetail {
  if (!value || typeof value !== 'object') return false
  const detail = value as Partial<PracticeProgressDetail>
  return typeof detail.id === 'string' && Number.isInteger(detail.step) && Number(detail.step) >= 0
}

export default function PracticeExperience({ id, Tool, onExit, onComplete, onStartPractice, onReplay }: PracticeExperienceProps) {
  const lesson: PracticeLesson = BUILTIN_LESSONS[id]
  const [stepIndex, setStepIndex] = useState(0)
  const [runKey, setRunKey] = useState(0)
  const [savingCompletion, setSavingCompletion] = useState(false)
  const [completionError, setCompletionError] = useState('')
  const [highlightMessage, setHighlightMessage] = useState('')
  const [completed, setCompleted] = useState(false)
  const stepIndexRef = useRef(0)
  const completionStartedRef = useRef(false)
  const toolRegionRef = useRef<HTMLDivElement>(null)
  const highlightedRef = useRef<{ element: HTMLElement; restoreTabIndex: boolean } | null>(null)
  const highlightTimerRef = useRef<number | null>(null)
  const currentStep = lesson.steps[Math.min(stepIndex, lesson.steps.length - 1)]
  const isLessonDone = stepIndex >= lesson.steps.length

  const clearSpotlight = useCallback(() => {
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current)
      highlightTimerRef.current = null
    }
    const highlighted = highlightedRef.current
    if (highlighted) {
      highlighted.element.classList.remove('practice-spotlight')
      if (highlighted.restoreTabIndex) highlighted.element.removeAttribute('tabindex')
      highlightedRef.current = null
    }
  }, [])

  const markLessonComplete = useCallback(async () => {
    if (completionStartedRef.current || completed) return
    completionStartedRef.current = true
    setSavingCompletion(true)
    setCompletionError('')
    try {
      await onComplete()
      setCompleted(true)
    } catch (error) {
      completionStartedRef.current = false
      setCompletionError(error instanceof Error ? error.message : 'The completed lesson could not be saved. Try again.')
    } finally {
      setSavingCompletion(false)
    }
  }, [completed, onComplete])

  useEffect(() => {
    const handleProgress = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail
      if (!progressDetail(detail) || detail.id !== id || detail.step !== stepIndexRef.current) return
      const next = detail.step + 1
      stepIndexRef.current = next
      setStepIndex(next)
      setHighlightMessage('Step complete. Continue with the next action in the tool.')
      if (next >= lesson.steps.length) void markLessonComplete()
    }
    window.addEventListener('easylab-practice-progress', handleProgress)
    return () => window.removeEventListener('easylab-practice-progress', handleProgress)
  }, [id, lesson.steps.length, markLessonComplete])

  useEffect(() => () => clearSpotlight(), [clearSpotlight])

  const showMe = useCallback(() => {
    if (!currentStep) return
    const target = toolRegionRef.current?.querySelector<HTMLElement>(currentStep.selector)
    if (!target) {
      setHighlightMessage('That control is not visible yet. Complete the previous step first.')
      return
    }
    clearSpotlight()
    target.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center', inline: 'nearest' })
    const restoreTabIndex = !target.hasAttribute('tabindex') && target.tabIndex < 0
    if (restoreTabIndex) target.setAttribute('tabindex', '-1')
    target.focus({ preventScroll: true })
    target.classList.add('practice-spotlight')
    highlightedRef.current = { element: target, restoreTabIndex }
    setHighlightMessage('Look for the highlighted control in the example tool.')
    highlightTimerRef.current = window.setTimeout(clearSpotlight, 1800)
  }, [clearSpotlight, currentStep])

  async function replay(): Promise<void> {
    try {
      if (await onReplay()) return
    } catch (error) {
      setCompletionError(error instanceof Error ? error.message : 'A fresh practice window could not be opened.')
      return
    }
    clearSpotlight()
    stepIndexRef.current = 0
    setStepIndex(0)
    setRunKey(value => value + 1)
    setCompletionError('')
    setHighlightMessage('Lesson restarted. Begin with step one.')
    setCompleted(false)
    completionStartedRef.current = false
  }

  return <main className={`practice-experience practice-experience-${id}`} data-testid="practice-experience" data-practice-id={id} style={{ '--tool-accent': toolAccents[id] } as CSSProperties}>
    <div className="practice-frame">
      <div className="practice-tool-region" ref={toolRegionRef}>
        <Tool key={`${id}-${runKey}`} onBack={onExit} onStartPractice={onStartPractice} practice />
      </div>
      <aside className="practice-guide" aria-labelledby="practice-guide-title">
        <div className="practice-guide-topline"><span className="practice-guide-identity"><img src={practiceIcons[id]} alt="" />Guided practice</span><span>{stepIndex < lesson.steps.length ? `${stepIndex + 1} / ${lesson.steps.length}` : 'Complete'}</span></div>
        <h1 id="practice-guide-title">{lesson.title}</h1>
        <progress className="practice-progress" aria-label="Completed steps" max={lesson.steps.length} value={stepIndex} />
        {completed ? <div className="practice-finished" role="status">
          <span className="practice-finished-check" aria-hidden="true">✓</span>
          <h2>Practice complete</h2>
          <p>This lesson is marked complete on this device. Your example work stayed separate from the normal workspace.</p>
        </div> : isLessonDone ? <div className="practice-finish-step" aria-live="polite">
          <p className="practice-step-count">Lesson finished</p>
          <h2>{savingCompletion ? 'Saving practice completion…' : 'All steps completed'}</h2>
          <p>Your completed lesson will be remembered on this device.</p>
          {completionError && <div className="practice-error" role="alert"><p>{completionError}</p><button type="button" className="practice-show-me" disabled={savingCompletion} onClick={() => void markLessonComplete()}>Try again</button></div>}
        </div> : <div key={stepIndex} className="practice-current-step" aria-live="polite" aria-atomic="true">
          <p className="practice-step-count">Step {stepIndex + 1} of {lesson.steps.length}</p>
          <h2>{currentStep?.instruction}</h2>
          <p className="practice-step-hint">{currentStep?.hint}</p>
          <button type="button" className="practice-show-me" onClick={showMe}>Show me</button>
          <p className="practice-waiting">Complete this action in the tool. The guide advances when it is done.</p>
          <p className="practice-live-note" role="status">{highlightMessage}</p>
        </div>}

        <div className="practice-guide-footer">
          <button type="button" className="practice-quiet-button" onClick={() => void replay()}>Replay lesson</button>
          <button type="button" className="practice-quiet-button" onClick={onExit}>Exit practice</button>
        </div>
      </aside>
    </div>
  </main>
}
