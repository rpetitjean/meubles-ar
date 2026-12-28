// tools/protect.mjs writes a 16-byte salt, 12-byte IV and authenticated ciphertext.
async function readAsset(file) {
  const response = await fetch(file)
  if (!response.ok) throw new Error('Model download failed')
  return new Uint8Array(await response.arrayBuffer())
}

async function decrypt(bytes, key, format, type) {
  const algorithm = {
    name: 'AES-GCM', iv: bytes.subarray(16, 28),
    additionalData: new TextEncoder().encode(format)
  }
  const data = await crypto.subtle.decrypt(algorithm, key, bytes.subarray(28))
  return URL.createObjectURL(new Blob([data], {type}))
}

export async function unlockModel(item, password) {
  const bytes = await readAsset(item.file)
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password),
    'PBKDF2', false, ['deriveKey'])
  const key = await crypto.subtle.deriveKey({
    name: 'PBKDF2', salt: bytes.subarray(0, 16), iterations: 600000, hash: 'SHA-256'
  }, material, {name: 'AES-GCM', length: 256}, false, ['decrypt'])
  const file = await decrypt(bytes, key, 'glb', 'model/gltf-binary')
  let appleURL
  return {
    ...item, file, quickLook: null,
    async prepareQuickLook() {
      if (!appleURL) {
        const archive = await readAsset(item.quickLook)
        appleURL = await decrypt(archive, key, 'usdz', 'model/vnd.usdz+zip')
      }
      return appleURL
    },
    release() {
      URL.revokeObjectURL(file)
      if (appleURL) URL.revokeObjectURL(appleURL)
    }
  }
}
