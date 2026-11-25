import { access, mkdir, readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

const cwd = path.resolve(process.cwd())
const suiteRoot = existsSync(path.join(cwd, 'desktop')) ? cwd : path.resolve(cwd, '..')
const webIconDir = path.join(suiteRoot, 'web', 'src', 'assets', 'module-icons')
const electronIconDir = path.join(suiteRoot, 'desktop', 'electron', 'icons')

const manifest = JSON.parse(await readFile(path.join(suiteRoot, 'config', 'suite-modules.json'), 'utf8'))

const ensureSuiteIcon = async () => {
  const suitePngPath = path.join(electronIconDir, 'suite.png')
  const buildPng = path.join(suiteRoot, 'desktop', 'build', 'icon.png')
  const buildSvg = path.join(suiteRoot, 'desktop', 'build', 'icon.svg')

  if (existsSync(buildPng)) {
    const pngBuffer = await readFile(buildPng)
    await writeFile(suitePngPath, pngBuffer)
    return suitePngPath
  }

  await access(buildSvg)
  const svgBuffer = await readFile(buildSvg)
  const pngBuffer = await sharp(svgBuffer).resize(256, 256).png().toBuffer()
  await writeFile(suitePngPath, pngBuffer)
  return suitePngPath
}

await mkdir(electronIconDir, { recursive: true })

for (const { id } of manifest.modules) {
  const source = path.join(webIconDir, id + '.svg')
  const target = path.join(electronIconDir, id + '.png')
  await sharp(source).resize(256, 256).png().toFile(target)
}

await ensureSuiteIcon()
console.log(`Generated desktop icons for ${manifest.modules.length} tools from the launcher artwork.`)
