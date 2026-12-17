/// <reference types="vite/client" />

type FolderChoice = { directory: string; base: string; id: string | null }
type WorkspaceStatus = { folder: FolderChoice | null; remember: boolean; missing: string; previous: string }

interface Window {
  __easyLabCommitEdits?: () => Promise<void>
  __easyLabFlush?: (leaving?: boolean) => Promise<boolean>
  electronAPI?: {
    folder?: {
      status: () => Promise<WorkspaceStatus>
      choose: () => Promise<FolderChoice | null>
      use: (mode: 'selected' | 'retry' | 'default' | 'current', remember: boolean) => Promise<WorkspaceStatus>
    }
    launchModule: (
      moduleId:
        | 'labnotebook'
        | 'cdna'
        | 'qpcr-planner'
        | 'qpcr-analysis'
        | 'elisa-analysis'
        | 'animal-pairing'
        | 'breeding'
        | 'ymaze'
    ) => Promise<void>
    openModuleInSuite?: (
      moduleId:
        | 'labnotebook'
        | 'cdna'
        | 'qpcr-planner'
        | 'qpcr-analysis'
        | 'elisa-analysis'
        | 'animal-pairing'
        | 'breeding'
        | 'ymaze'
    ) => Promise<void>
    returnToSuite?: () => Promise<void>
    prewarmModule?: (
      moduleId:
        | 'labnotebook'
        | 'cdna'
        | 'qpcr-planner'
        | 'qpcr-analysis'
        | 'elisa-analysis'
        | 'animal-pairing'
        | 'breeding'
        | 'ymaze'
    ) => Promise<boolean>
    getSuiteInfo?: () => Promise<{ name: string; version: string; platform: string; isPackaged?: boolean }>
    setZoomFactor?: (value: number) => Promise<number>
    selectDirectory: (options?: { title?: string; defaultPath?: string }) => Promise<string | null>
    ensureDirectories: (paths: Record<string, string>) => Promise<{ ok: boolean; message?: string }>
    getAppInfo: () => Promise<{ name: string; version: string; platform: string }>
    getDefaultPaths: () => Promise<Record<string, string>>
  }
}

declare namespace React.JSX {
  interface IntrinsicElements {
    webview: React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
      src?: string
      preload?: string
      allowpopups?: string
    }
  }
}
