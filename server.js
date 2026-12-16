import { createHash, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'

try { process.loadEnvFile(new URL('.env', import.meta.url).pathname) } catch {}

if (!process.env.CLOUDINARY_URL) {
  console.error('Falta CLOUDINARY_URL en .env. Crea una cuenta con: npx @cloudinary/cloud')
  process.exit(1)
}

const { hostname: nube, username: clave, password: secreto } = new URL(process.env.CLOUDINARY_URL)
const caduca = new Date(process.env.CLOUDINARY_CLOUD_EXPIRES_AT ?? NaN)
const puerto = Number(process.env.PORT ?? 3000)

const ESTATICOS = {
  '/': ['index.html', 'text/html'],
  '/estilos.css': ['estilos.css', 'text/css'],
  '/app.js': ['app.js', 'text/javascript'],
  '/miniaturas.js': ['miniaturas.js', 'text/javascript']
}

// El navegador sube directo a Cloudinary; aquí solo se firma, con parámetros fijos.
const SUBIDAS = {
  foto: { folder: 'miniaturas', faces: 'true', eager: 'f_png' },
  recorte: { folder: 'miniaturas' }
}

function firmar (tipo) {
  const parametros = { ...SUBIDAS[tipo], timestamp: String(Math.floor(Date.now() / 1000)) }
  const cadena = Object.keys(parametros).sort().map(k => `${k}=${parametros[k]}`).join('&')
  const signature = createHash('sha1').update(cadena + secreto).digest('hex')
  return { nube, campos: { ...parametros, api_key: clave, signature } }
}

// Genera el fondo desde cero con Image Generation: una imagen cuadrada que luego se recorta para cada formato. Pasa por aquí porque la API exige el secreto.
async function generarFondo (prompt) {
  const respuesta = await fetch(`https://api.cloudinary.com/v2/generate/${nube}/text_to_image`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Basic ${Buffer.from(`${clave}:${secreto}`).toString('base64')}`
    },
    body: JSON.stringify({
      prompt: `Imagen de fondo para miniaturas de vídeo, a sangre y sin personas. Se recortará en horizontal y en vertical, así que el motivo debe llenar todo el encuadre. Debe mostrar: ${prompt}`,
      model: { mode: 'auto', preference: 'balanced_fast' },
      image_size: { aspect_ratio: '1:1', resolution: '2K' },
      target: { target_type: 'managed_asset', public_id: `miniaturas/fondo-${randomUUID()}` }
    })
  })
  const json = await respuesta.json().catch(() => null)
  const imagen = json?.data?.assets?.[0]
  if (!respuesta.ok || !imagen) throw new Error(json?.error?.message ?? json?.message ?? `error ${respuesta.status}`)

  const cuota = json.limits?.addons_quota?.[0]
  console.log(`Fondo generado con ${imagen.model?.id}: ${cuota?.used_by_request} créditos, quedan ${cuota?.remaining} de ${cuota?.limit}`)
  return { id: imagen.storage.public_id, version: imagen.storage.version }
}

function responder (res, estado, datos) {
  res.writeHead(estado, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(datos))
}

const servidor = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost')

  const tipo = pathname.match(/^\/api\/firma\/(\w+)$/)?.[1]
  if (req.method === 'POST' && Object.hasOwn(SUBIDAS, tipo ?? '')) {
    return responder(res, 200, firmar(tipo))
  }

  if (req.method === 'POST' && pathname === '/api/fondo') {
    // Exigir JSON impide que otra web abierta en el navegador gaste créditos con un formulario.
    if (req.headers['content-type'] !== 'application/json') return responder(res, 415, { error: 'se esperaba JSON' })
    try {
      let cuerpo = ''
      for await (const trozo of req.setEncoding('utf8')) {
        cuerpo += trozo
        if (cuerpo.length > 10_000) return responder(res, 413, { error: 'el texto es demasiado largo' })
      }
      const { prompt } = JSON.parse(cuerpo)
      if (typeof prompt !== 'string' || !prompt.trim()) return responder(res, 400, { error: 'falta el texto' })
      return responder(res, 200, await generarFondo(prompt))
    } catch (error) {
      console.error('Fondo:', error.message)
      return responder(res, 502, { error: error.message })
    }
  }

  if (req.method === 'GET' && Object.hasOwn(ESTATICOS, pathname)) {
    const [archivo, mime] = ESTATICOS[pathname]
    const cuerpo = await readFile(new URL(`public/${archivo}`, import.meta.url))
    res.writeHead(200, { 'Content-Type': `${mime}; charset=utf-8`, 'Cache-Control': 'no-cache' })
    return res.end(cuerpo)
  }

  res.writeHead(404).end()
})

// Solo en local: quien llegue a /api/firma puede subir imágenes a la cuenta.
servidor.listen(puerto, '127.0.0.1', () => {
  console.log(`Generador de miniaturas en http://localhost:${puerto}`)
  if (!Number.isNaN(caduca.getTime())) {
    console.log(`Si no la has reclamado, la cuenta de Cloudinary caduca el ${caduca.toLocaleString('es-ES')}`)
    console.log(`Para conservarla: ${process.env.CLOUDINARY_CLOUD_CLAIM_URL}`)
  }
})
