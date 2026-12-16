import { FORMATOS, FUENTE, quitarEmojis, urlMiniatura } from './miniaturas.js'

const $ = selector => document.querySelector(selector)
const formulario = $('form')
const entradaFoto = $('input[type=file]')
const vistaFoto = $('.foto img')
const zonaFoto = $('.foto')
const estado = $('.estado')
const pliego = $('.pliego')
const botonTodas = $('.todas')
const boton = $('.mesa button')
const eleccion = $('fieldset')
const avance = $('.avance')
const barra = $('.avance progress')

let archivo = null
let subida = null // la foto y su recorte ya en Cloudinary, para no repetirlos si solo cambia el título
let ocupado = false

// --- Piezas ---

const piezas = FORMATOS.map(formato => {
  const figura = document.createElement('figure')
  figura.className = 'pieza'
  figura.style.gridArea = formato.id
  // Open Graph mide algo menos que YouTube: conserva la escala dentro de la misma columna.
  if (formato.id === 'og') figura.style.width = `${1200 / 1280 * 100}%`
  figura.innerHTML = `
    <div class="lienzo" style="aspect-ratio: ${formato.ancho} / ${formato.alto}"></div>
    <figcaption><span><strong>${formato.nombre}</strong> ${formato.ancho} × ${formato.alto}</span></figcaption>`
  pliego.append(figura)
  return { formato, figura, casilla: $(`[name=formato][value=${formato.id}]`), url: null, origen: null }
})

function actualizarEleccion () {
  for (const { figura, casilla } of piezas) figura.classList.toggle('apagada', !casilla.checked)
  botonTodas.hidden = !piezas.some(({ casilla, url }) => casilla.checked && url)
}
eleccion.addEventListener('change', actualizarEleccion)
actualizarEleccion()

function ocupar (valor) {
  ocupado = valor
  boton.disabled = valor
  eleccion.disabled = valor
}

function mostrarPieza (pieza, blob, titulo) {
  if (pieza.url) URL.revokeObjectURL(pieza.url)
  pieza.url = URL.createObjectURL(blob)

  const imagen = new Image(pieza.formato.ancho, pieza.formato.alto)
  imagen.src = pieza.url
  imagen.alt = `Miniatura para ${pieza.formato.nombre}: ${titulo}`
  pieza.figura.querySelector('.lienzo').replaceChildren(imagen)

  pieza.figura.querySelector('a')?.remove()
  const enlace = document.createElement('a')
  enlace.href = pieza.url
  enlace.download = `${nombreArchivo(titulo)}-${pieza.formato.id}.jpg`
  enlace.textContent = 'Descargar'
  enlace.setAttribute('aria-label', `Descargar ${pieza.formato.nombre}`)
  pieza.figura.querySelector('figcaption').append(enlace)
}

const nombreArchivo = titulo =>
  titulo.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'miniatura'

// --- Progreso ---

let pasos = new Map()

function iniciarProgreso (nombres, total) {
  pasos = new Map(Object.entries(nombres).map(([id, nombre]) => {
    const fila = document.createElement('li')
    const detalle = document.createElement('span')
    fila.append(nombre, ' ', detalle)
    return [id, { fila, detalle }]
  }))
  $('.avance ol').replaceChildren(...[...pasos.values()].map(({ fila }) => fila))
  barra.max = total
  barra.value = 0
  avance.hidden = false
}

// Marca el paso mientras dura la tarea y cuenta los segundos.
async function seguir (id, tarea) {
  const { fila, detalle } = pasos.get(id)
  const inicio = performance.now()
  const contar = () => { detalle.textContent = `${Math.round((performance.now() - inicio) / 1000)} s` }
  const reloj = setInterval(contar, 1000)
  contar()
  fila.className = 'curso'
  try {
    const resultado = await tarea()
    fila.className = 'hecho'
    barra.value += 1
    return resultado
  } catch (error) {
    fila.className = 'fallo'
    throw error
  } finally {
    clearInterval(reloj)
  }
}

// --- Cloudinary ---

// Reduce la foto antes de subirla: el plan gratuito admite 10 MB, y así tampoco viaja la ubicación del EXIF.
async function prepararFoto (original) {
  const mapa = await createImageBitmap(original)
  const escala = Math.min(1, 1800 / Math.max(mapa.width, mapa.height))
  const lienzo = document.createElement('canvas')
  lienzo.width = Math.round(mapa.width * escala)
  lienzo.height = Math.round(mapa.height * escala)
  const ctx = lienzo.getContext('2d')
  ctx.drawImage(mapa, 0, 0, lienzo.width, lienzo.height)
  // Una foto ya recortada sube en PNG para no perder la transparencia.
  const formato = tieneTransparencia(ctx) ? 'image/png' : 'image/jpeg'
  return new Promise(resolve => lienzo.toBlob(resolve, formato, 0.92))
}

function tieneTransparencia (ctx) {
  const { data } = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height)
  for (let i = 3; i < data.length; i += 4) if (data[i] < 250) return true
  return false
}

const pedir = (url, opciones) => fetch(url, opciones).catch(() => {
  throw new Error(`No hay conexión con ${url.startsWith('/') ? 'el servidor local' : 'Cloudinary'}. Vuelve a intentarlo.`)
})

async function subir (blob, tipo) {
  const firma = await pedir(`/api/firma/${tipo}`, { method: 'POST' })
  if (!firma.ok) throw new Error('El servidor local no ha firmado la subida. Comprueba que sigue en marcha.')
  const { nube, campos } = await firma.json()

  const datos = new FormData()
  for (const [campo, valor] of Object.entries(campos)) datos.set(campo, valor)
  datos.set('file', blob)

  const respuesta = await pedir(`https://api.cloudinary.com/v1_1/${nube}/image/upload`, { method: 'POST', body: datos })
  const json = await respuesta.json()
  if (!respuesta.ok) throw new Error(`Cloudinary ha rechazado la subida: ${json.error?.message ?? respuesta.status}`)
  return { nube, json }
}

// Cloudinary responde 423 mientras todavía está procesando la imagen.
async function descargar (url) {
  for (let intento = 0; intento < 40; intento++) {
    const respuesta = await pedir(url)
    if (respuesta.ok) return respuesta.blob()
    if (respuesta.status === 401) throw new Error('Cloudinary bloquea las imágenes para esta IP. Usa la misma red con la que creaste la cuenta o reclámala.')
    if (respuesta.status !== 423) throw new Error(`Cloudinary no ha podido componer la imagen (error ${respuesta.status}).`)
    await new Promise(resolve => setTimeout(resolve, 1500))
  }
  throw new Error('Cloudinary tarda demasiado en procesar la imagen. Vuelve a intentarlo.')
}

// El recorte se guarda como imagen propia: quitar el fondo gasta mucha cuota y así se paga una vez por foto.
async function subirFoto (original) {
  const { nube, json: foto } = await seguir('foto', async () =>
    subir(await prepararFoto(original), 'foto'))
  const { json: recorte } = await seguir('preparar', async () =>
    subir(await descargar(foto.eager[0].secure_url), 'recorte'))
  return {
    nube,
    foto: { id: foto.public_id, version: foto.version, ancho: foto.width, alto: foto.height, cara: caraPrincipal(foto.faces) },
    recorte: { id: recorte.public_id, version: recorte.version }
  }
}

async function obtenerFoto () {
  subida ??= await subirFoto(archivo)
  return subida
}

// Una sola imagen sirve para todos los formatos, y no se vuelve a pedir mientras no cambie el texto.
const fondos = new Map()

async function obtenerFondo (prompt) {
  if (!fondos.has(prompt)) fondos.set(prompt, await seguir('fondo', () => pedirFondo(prompt)))
  return fondos.get(prompt)
}

async function pedirFondo (prompt) {
  const respuesta = await pedir('/api/fondo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt })
  })
  const json = await respuesta.json()
  if (!respuesta.ok) throw new Error(`Cloudinary no ha generado el fondo: ${json.error}`)
  return json
}

async function componer (pieza, datos, fondo, titulo) {
  const url = urlMiniatura({ ...datos, fondo, titulo, formato: pieza.formato, medir })
  if (url !== pieza.origen) {
    mostrarPieza(pieza, await descargar(url), titulo)
    pieza.origen = url
  }
  pieza.figura.classList.remove('generando')
  barra.value += 1
}

const caraPrincipal = (caras = []) =>
  caras.toSorted((a, b) => b[2] * b[3] - a[2] * a[3])[0] ?? null

// --- Formulario ---

const avisar = texto => { estado.textContent = texto }

const regla = document.createElement('canvas').getContext('2d')
async function prepararRegla () {
  await document.fonts.load(`100px ${FUENTE}`)
  regla.font = `100px ${FUENTE}`
}
const medir = texto => regla.measureText(texto).width / 100

formulario.addEventListener('submit', async evento => {
  evento.preventDefault()
  if (!archivo) {
    avisar('Falta tu foto.')
    return entradaFoto.focus()
  }

  const titulo = quitarEmojis(formulario.elements.titulo.value)
  if (!titulo) return avisar('El título necesita texto: los emojis no se pueden dibujar.')

  const elegidas = piezas.filter(({ casilla }) => casilla.checked)
  if (!elegidas.length) return avisar('Marca al menos una miniatura.')

  const prompt = formulario.elements.fondo.value.trim()
  const nombres = {
    ...(!subida && { foto: 'Subir la foto', preparar: 'Preparar la foto' }),
    ...(prompt && !fondos.has(prompt) && { fondo: 'Generar el fondo' }),
    componer: 'Componer las miniaturas'
  }

  ocupar(true)
  avisar('Generando…')
  iniciarProgreso(nombres, Object.keys(nombres).length + elegidas.length)
  for (const { figura } of elegidas) figura.classList.add('generando')
  try {
    // La foto y el fondo van a la vez. Si uno falla se espera al otro, para no perder un fondo ya pagado.
    const previos = await Promise.allSettled([obtenerFoto(), prompt ? obtenerFondo(prompt) : null, prepararRegla()])
    const fallo = previos.find(({ status }) => status === 'rejected')
    if (fallo) throw fallo.reason
    const [datos, fondo] = previos.map(({ value }) => value)

    const resultados = await seguir('componer', () =>
      Promise.allSettled(elegidas.map(pieza => componer(pieza, datos, fondo, titulo))))
    actualizarEleccion()

    const fallos = resultados.flatMap(({ reason }, i) => reason ? [{ nombre: elegidas[i].formato.nombre, reason }] : [])
    if (fallos.length) {
      pasos.get('componer').fila.className = 'fallo'
      return avisar(`No ha salido: ${fallos.map(({ nombre }) => nombre).join(', ')}. ${fallos[0].reason.message}`)
    }
    avance.hidden = true
    avisar([
      'Miniaturas listas.',
      titulo !== formulario.elements.titulo.value.replace(/\uFE0F/g, '').replace(/\s+/g, ' ').trim() && 'Faltan los emojis que Cloudinary no puede dibujar.',
      !datos.foto.cara && 'No he encontrado ninguna cara, así que sale la foto entera.'
    ].filter(Boolean).join(' '))
  } catch (error) {
    avisar(error.message)
  } finally {
    for (const { figura } of elegidas) figura.classList.remove('generando')
    ocupar(false)
  }
})

async function elegirFoto (nueva) {
  if (!nueva || ocupado) return
  const url = URL.createObjectURL(nueva)
  const prueba = new Image()
  prueba.src = url
  try {
    await prueba.decode()
  } catch {
    URL.revokeObjectURL(url)
    return avisar('El navegador no puede leer ese archivo. Prueba con un JPG o un PNG.')
  }
  if (vistaFoto.src) URL.revokeObjectURL(vistaFoto.src)
  archivo = nueva
  subida = null
  vistaFoto.src = url
  vistaFoto.hidden = false
  zonaFoto.querySelector('span').textContent = 'Cambiar la foto'
  avance.hidden = true
  avisar('')
}

entradaFoto.addEventListener('change', () => elegirFoto(entradaFoto.files[0]))
// Se puede soltar en cualquier punto de la página: fallar por poco no debe abrir la foto en la pestaña.
addEventListener('dragover', evento => { evento.preventDefault(); zonaFoto.classList.add('encima') })
addEventListener('dragleave', evento => { if (!evento.relatedTarget) zonaFoto.classList.remove('encima') })
addEventListener('drop', evento => {
  evento.preventDefault()
  zonaFoto.classList.remove('encima')
  elegirFoto(evento.dataTransfer.files[0])
})

botonTodas.addEventListener('click', async () => {
  for (const { figura, casilla, url } of piezas) {
    if (!casilla.checked || !url) continue
    figura.querySelector('a').click()
    await new Promise(resolve => setTimeout(resolve, 250)) // seguidas, el navegador descarta alguna
  }
})
