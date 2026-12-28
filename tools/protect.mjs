import { readFile, writeFile } from 'node:fs/promises'
import { randomBytes, pbkdf2Sync, createCipheriv } from 'node:crypto'
import { stdin } from 'node:process'

const [glb, usdz] = process.argv.slice(2)
if (!glb || !usdz) throw new Error('Provide the GLB and USDZ files.')
function readPassword() {
  if (!stdin.isTTY) throw new Error('Run in an interactive terminal.')
  console.log('Model password (hidden):')
  stdin.setRawMode(true)
  stdin.setEncoding('utf8')
  return new Promise(resolve => {
    let password = ''
    stdin.on('data', chunk => {
      for (const c of chunk) {
        if (c === '\x03') process.exit(1)
        if (c === '\r' || c === '\n') {
          stdin.setRawMode(false)
          stdin.pause()
          return resolve(password)
        }
        if (c === '\b' || c === '\x7f') password = password.slice(0, -1)
        else password += c
      }
    })
  })
}

const password = await readPassword()
if (!password) throw new Error('Password required.')
const salt = randomBytes(16)
const key = pbkdf2Sync(password, salt, 600000, 32, 'sha256')
for (const [file, format] of [[glb, 'glb'], [usdz, 'usdz']]) {
  const data = await readFile(file)
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(Buffer.from(format))
  const encrypted = Buffer.concat([salt, iv, cipher.update(data), cipher.final(), cipher.getAuthTag()])
  await writeFile('SolitaireExtension.' + format + '.enc', encrypted)
  console.log('Protected ' + format)
}
