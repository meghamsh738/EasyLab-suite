module.exports = {
  labnotebook: {
    title: 'Create and revisit a lab note',
    steps: [
      {
        instruction: 'Choose New entry in the notebook sidebar to start a practice note.',
        hint: 'Your starter note stays in the list. New entry opens a fresh page for writing.',
        target: () => document.querySelector('.entry-navigator .en-new') || document.querySelector('[data-testid="new-entry-action"]'),
        setup: function setupNotebookPractice() {
          const state = window.__labNotebookPractice || (window.__labNotebookPractice = {})
          if (state.baselineIds) return true
          const rows = [...document.querySelectorAll('[data-testid^="entry-list-item-"]')]
          if (!rows.length) return false
          const idOf = row => row.getAttribute('data-testid').slice('entry-list-item-'.length)
          state.baselineIds = rows.map(idOf)
          const active = rows.find(row => row.getAttribute('aria-current') === 'page' || row.classList.contains('active')) || rows[0]
          state.starterEntryId = idOf(active)
          const entriesKey = Object.keys(localStorage).find(key => key === 'labnote.entries' || key.endsWith('.labnote.entries'))
          if (entriesKey) {
            try {
              const entries = JSON.parse(localStorage.getItem(entriesKey) || '{}')
              state.baselineIds = [...new Set([...state.baselineIds, ...Object.keys(entries)])]
            } catch { /* Visible entries provide a baseline. */ }
          }
          state.noteText = 'Practice only: reviewed the synthetic checkerboard; no real sample was used.'
          state.imageFilename = 'practice-checkerboard.png'
          state.leftEntry = false
          return true
        },
        done: function notebookEntryCreated() {
          const state = window.__labNotebookPractice
          if (!state?.baselineIds?.length) return false
          const rows = [...document.querySelectorAll('[data-testid^="entry-list-item-"]')]
          const created = rows.find(row => !state.baselineIds.includes(row.getAttribute('data-testid').slice('entry-list-item-'.length)))
          if (!created) return false
          state.entryId = created.getAttribute('data-testid').slice('entry-list-item-'.length)
          return Boolean(document.querySelector('[data-testid="slate-editor"]') || document.querySelector('[data-testid="edit-note-btn"]'))
        },
      },
      {
        instruction: 'Write this fictional note in the open editor, then click Save: “Practice only: reviewed the synthetic checkerboard; no real sample was used.”',
        hint: 'The text is made up for training and stays in the isolated practice notebook.',
        target: () => document.querySelector('[data-testid="slate-editor"]') || document.querySelector('[data-testid="edit-note-btn"]'),
        done: function notebookNoteSaved() {
          const state = window.__labNotebookPractice
          if (!state?.entryId || document.querySelector('[data-testid="slate-editor"]')) return false
          return Boolean(document.querySelector('[data-testid="entry-view"]')?.innerText.includes(state.noteText))
        },
      },
      {
        instruction: 'Open Edit if needed, then use the checkerboard sample button in this guide. Click Save in the notebook.',
        hint: 'The sample is drawn for practice. The button sends it through the notebook’s normal image attachment control.',
        target: () => document.getElementById('easylab-practice-guide')?.shadowRoot?.querySelector('[data-testid="practice-notebook-sample"]') || document.querySelector('[data-testid="edit-note-btn"]'),
        setup: function addNotebookSampleButton() {
          const state = window.__labNotebookPractice
          const guide = document.getElementById('easylab-practice-guide')
          const shadow = guide?.shadowRoot
          const hint = shadow?.querySelector('.hint')
          const imageInput = document.querySelector('.editor-toolbar-dock input[type="file"][accept="image/*"]:not([capture])')
          if (!state?.entryId || !hint || !imageInput) return false
          if (shadow.querySelector('[data-testid="practice-notebook-sample"]')) return true

          const button = document.createElement('button')
          button.type = 'button'
          button.dataset.testid = 'practice-notebook-sample'
          button.textContent = 'Use sample checkerboard photo'
          button.style.cssText = 'display:block;width:100%;margin:12px 0;padding:10px 12px;border:1px solid #8bb8b7;border-radius:10px;background:#edf8f6;color:#123a3a;font:600 13px/1.3 system-ui,sans-serif;cursor:pointer;text-align:left'
          button.addEventListener('click', async () => {
            if (button.disabled) return
            button.disabled = true
            button.textContent = 'Adding the sample photo…'
            try {
              const canvas = document.createElement('canvas')
              canvas.width = 640
              canvas.height = 420
              const context = canvas.getContext('2d')
              if (!context) throw new Error('The sample picture could not be drawn.')

              context.fillStyle = '#dce7eb'
              context.fillRect(0, 0, canvas.width, canvas.height)
              context.fillStyle = '#ffffff'
              context.fillRect(24, 24, 592, 372)
              context.fillStyle = '#203f50'
              context.fillRect(42, 42, 556, 54)
              context.fillStyle = '#ffffff'
              context.font = '600 20px system-ui, sans-serif'
              context.fillText('FICTIONAL PRACTICE IMAGE', 60, 76)

              const left = 72
              const top = 126
              const square = 56
              for (let row = 0; row < 4; row++) {
                for (let column = 0; column < 8; column++) {
                  context.fillStyle = (row + column) % 2 === 0 ? '#f0cb72' : '#38758a'
                  context.fillRect(left + column * square, top + row * square, square - 2, square - 2)
                }
              }
              context.fillStyle = '#526976'
              context.font = '14px system-ui, sans-serif'
              context.fillText('Synthetic checkerboard — no lab data', 72, 374)

              const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
              if (!blob) throw new Error('The sample picture could not be prepared.')
              const file = new File([blob], state.imageFilename, { type: 'image/png', lastModified: Date.now() })
              const transfer = new DataTransfer()
              transfer.items.add(file)
              const input = document.querySelector('.editor-toolbar-dock input[type="file"][accept="image/*"]:not([capture])')
              if (!input) throw new Error('Open Edit before adding the sample picture.')
              input.files = transfer.files
              input.dispatchEvent(new Event('change', { bubbles: true }))
              state.sampleSent = true
              button.textContent = 'Sample added — click Save in the notebook'
            } catch (error) {
              button.disabled = false
              button.textContent = error instanceof Error ? error.message : 'Could not add the sample photo. Try again.'
            }
          })
          hint.insertAdjacentElement('afterend', button)
          return true
        },
        done: function notebookSampleSaved() {
          const state = window.__labNotebookPractice
          if (!state?.sampleSent || !state.entryId || document.querySelector('[data-testid="slate-editor"]')) return false
          const attachmentsKey = Object.keys(localStorage).find(key => key === 'labnote.attachments' || key.endsWith('.labnote.attachments'))
          if (!attachmentsKey) return false
          let attachments = []
          try { attachments = JSON.parse(localStorage.getItem(attachmentsKey) || '[]') } catch { return false }
          const attachment = attachments.find(item => item?.entryId === state.entryId && item.type === 'image' && item.filename === state.imageFilename)
          if (!attachment) return false
          state.attachmentId = attachment.id
          const image = [...document.querySelectorAll('[data-testid="image-block-card"] img')].find(item => item.alt === state.imageFilename)
          return Boolean(image && !document.querySelector('[data-testid="entry-save"]'))
        },
      },
      {
        instruction: 'Select the starter entry in the sidebar, then reopen your practice entry. Find the checkerboard image in the note.',
        hint: 'Use the dated entry rows in the sidebar. The image should still be attached after reopening.',
        target: () => {
          const state = window.__labNotebookPractice
          const id = state?.leftEntry ? state.entryId : state?.starterEntryId
          return (id && document.querySelector('[data-testid="entry-list-item-' + CSS.escape(id) + '"]'))
            || document.querySelector('[data-testid="mobile-open-sidebar"]')
        },
        setup: function prepareNotebookReopen() {
          const state = window.__labNotebookPractice
          if (!state?.entryId || !state.attachmentId || !state.starterEntryId) return false
          if (!state.watchEntries) {
            state.watchEntries = true
            document.addEventListener('click', event => {
              const row = event.target?.closest?.('[data-testid^="entry-list-item-"]')
              const id = row?.getAttribute('data-testid')?.slice('entry-list-item-'.length)
              if (id === state.starterEntryId) state.leftEntry = true
            }, true)
          }
          return true
        },
        done: function notebookImageFoundAgain() {
          const state = window.__labNotebookPractice
          if (!state?.entryId || !state.attachmentId) return false
          const active = document.querySelector('[data-testid^="entry-list-item-"][aria-current="page"], [data-testid^="entry-list-item-"].active')
          const activeId = active?.getAttribute('data-testid')?.slice('entry-list-item-'.length)
          if (activeId === state.starterEntryId) { state.leftEntry = true; return false }
          if (!state.leftEntry || activeId !== state.entryId) return false
          const view = document.querySelector('[data-testid="entry-view"]')
          const image = [...(view?.querySelectorAll('[data-testid="image-block-card"] img') || [])].find(item => item.alt === state.imageFilename)
          return Boolean(image && image.complete && image.naturalWidth > 0)
        },
      },
    ],
  },
}
