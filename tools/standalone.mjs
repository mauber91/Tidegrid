// Export an offline practice build, with no CDN dependencies.
import { readFile, writeFile } from 'node:fs/promises'
const read = (path) => readFile(new URL('../dist/' + path, import.meta.url), 'utf8')
let html = await read('index.html')
const js = html.match(/<script[^>]+src="\.\/([^"]+)"[^>]*><\/script>/)
const css = html.match(/<link[^>]+href="\.\/([^"]+\.css)"[^>]*>/)
if (!js || !css) throw Error('Unexpected Vite output')
const code = await read(js[1]),
  style = await read(css[1])
html = html
  .replace('<html ', '<html data-standalone ')
  .replace(js[0], '')
  .replace(css[0], () => '<style>' + style + '</style>')
  .replace(
    '</body>',
    () => '<script type="module">' + code.replace(/<\/script/gi, '<\\/script') + '</script></body>',
  )
const notices = await readFile(new URL('../THIRD_PARTY_NOTICES.txt', import.meta.url), 'utf8')
await writeFile(
  new URL('../dist/Tidegrid.html', import.meta.url),
  html + '\n<!--\n' + notices.replaceAll('-->', '-- >') + '\n-->',
)
