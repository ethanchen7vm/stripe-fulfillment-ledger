import { copyFile, mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
// Publish only the documented screenshots. Local databases and service files stay off Pages.
const output = 'dist/media'
const { captures } = JSON.parse(await readFile('evidence/checks.json', 'utf8'))
await mkdir(output, { recursive: true })
for (const frame of captures) {
  if (!/^[a-z0-9-]+$/.test(frame)) throw Error('Unexpected frame')
  await copyFile('evidence/' + frame + '.png', join(output, frame + '.png'))
}
