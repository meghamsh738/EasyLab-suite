import { copyFileSync, mkdirSync, readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
const here=dirname(fileURLToPath(import.meta.url))
const source=resolve(here, '../shared/paste-grid')
const check=process.argv.includes('--check')
for (const tool of ['labnotebook','cdna','qpcr-planner','animal-pairing','ymaze','elisa-analysis','qpcr-analysis']) {
  const component=tool==='qpcr-analysis'
  const dir=resolve(here,'../../modules',tool,component?'paste_grid/frontend':tool==='labnotebook'?'web/src/paste-grid':tool==='elisa-analysis'?'src/paste-grid':'modern-app/src/paste-grid')
  if(!check)mkdirSync(dir,{recursive:true})
  const files=['paste-grid.js','paste-grid.css']
  if(!component)files.push('paste-grid.d.ts','PasteGrid.tsx')
  for(const name of files){
    const from=resolve(source,name), to=resolve(dir,name)
    if(!check)copyFileSync(from,to)
    if(!readFileSync(to).equals(readFileSync(from)))throw new Error('Different shared grid in '+tool+' '+name)
  }
  console.log('Verified',tool)
}
