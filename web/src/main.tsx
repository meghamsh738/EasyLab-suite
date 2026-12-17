import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { connectFolder, failedToOpen } from '../../desktop/electron/workspace-state.mjs'

connectFolder().then(async () => {
  const { default: App } = await import('./App.tsx')
  createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
}).catch(failedToOpen)
