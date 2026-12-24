import { mkdir, copyFile, readFile, writeFile } from 'node:fs/promises'

const preview = process.argv.includes('--preview')
const webfont = process.argv.includes('--webfont')
const out = webfont ? 'dist-web' : preview ? '.preview' : 'dist'
const font = webfont ? 'mcorev.woff2' : 'mcorev.ttf'
const format = font.endsWith('woff2') ? 'woff2' : 'truetype'
await mkdir(out, { recursive:true })
await copyFile(font, out + '/' + font)
await copyFile('main.js', out + '/main.js')
for (const file of ['index.html', 'style.css']) {
  const source = await readFile(file, 'utf8')
  await writeFile(out + '/' + file, source.replaceAll('mcorev.ttf', font).replace('format("truetype")', 'format("' + format + '")'))
}
await copyFile('NOTICE.txt', out + '/NOTICE.txt')
