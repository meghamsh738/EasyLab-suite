const fs = require('node:fs')
const path = require('node:path')
const accents = require('./tool-accents.json')

// Module pages use independent local origins. Embed the bundled artwork in the
// injected shell so the renderer never has to read from the filesystem.
function toolIdentity(moduleId) {
  if (!Object.hasOwn(accents, moduleId)) throw new Error('Unknown tool: ' + moduleId)
  const png = fs.readFileSync(path.join(__dirname, 'icons', moduleId + '.png'))
  return { accent: accents[moduleId], icon: 'data:image/png;base64,' + png.toString('base64') }
}

module.exports = { toolIdentity }
