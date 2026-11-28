import { copyFile, mkdir } from 'node:fs/promises'
import { access } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const files = [
  'tinymce.min.js', 'license.md', 'notices.txt',
  'icons/default/icons.min.js', 'themes/silver/theme.min.js', 'models/dom/model.min.js',
  'skins/ui/oxide/skin.min.css', 'skins/ui/oxide/content.min.css', 'skins/content/default/content.min.css',
  ...['advlist', 'autolink', 'lists', 'link', 'image', 'code', 'preview', 'searchreplace', 'visualblocks',
    'fullscreen', 'table'].map(plugin => `plugins/${plugin}/plugin.min.js`),
]

for (const file of files) {
  const destination = join('public/editor/tinymce', file)
  await mkdir(dirname(destination), { recursive: true })
  await copyFile(join('node_modules/tinymce', file), destination)
}

const license = process.env.NEXT_PUBLIC_TINYMCE_LICENSE_KEY?.trim()
if (license && license.toLowerCase() !== 'gpl') {
  const addon = join('public/editor/tinymce/plugins/licensekeymanager/plugin.min.js')
  await access(addon).catch(() => {
    throw new Error('Install your TinyMCE commercial license key manager at ' + addon)
  })
}