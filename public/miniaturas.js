// Construye las URLs de Cloudinary. Sin dependencias del navegador: se puede probar con node.

// `texto` es la caja donde cabe el título; `persona`, la caja donde cabe el recorte,
// siempre apoyada en el borde inferior del lienzo.
export const FORMATOS = [
  {
    id: 'youtube', nombre: 'YouTube', ancho: 1280, alto: 720,
    texto: { gravedad: 'west', x: 56, y: 0, ancho: 620, alto: 600 },
    persona: { gravedad: 'south_east', x: 10, ancho: 620, alto: 690 }
  },
  {
    // Arriba y abajo la app tapa la imagen con sus botones: el título queda entre medias.
    id: 'short', nombre: 'Short', ancho: 1080, alto: 1920,
    texto: { gravedad: 'north', x: 0, y: 200, ancho: 920, alto: 600 },
    persona: { gravedad: 'south', x: 0, ancho: 1060, alto: 1100 }
  },
  {
    id: 'og', nombre: 'Open Graph', ancho: 1200, alto: 630,
    texto: { gravedad: 'west', x: 64, y: 0, ancho: 560, alto: 500 },
    persona: { gravedad: 'south_east', x: 24, ancho: 560, alto: 590 }
  },
  {
    // La cuadrícula del perfil recorta los lados a 3:4: el título respeta ese margen.
    id: 'instagram', nombre: 'Instagram', ancho: 1080, alto: 1350,
    texto: { gravedad: 'north', x: 0, y: 64, ancho: 900, alto: 440 },
    persona: { gravedad: 'south', x: 0, ancho: 1060, alto: 830 }
  }
]

export const FUENTE = 'Anton'
const TAMANO = 200
const INTERLINEA = 1.15
const AZUL = '2346e0'

// Comas y barras separan parámetros en la URL, así que van con doble codificación.
export const codificar = texto =>
  encodeURIComponent(texto).replace(/%(25|2C|2F|24)/g, '%25$1')

// Reparte el título en las líneas que permiten la letra más grande dentro de la caja.
// `medir` devuelve el ancho de un texto con tamaño de letra 1.
export function partirEnLineas (titulo, { ancho, alto }, medir) {
  const palabras = titulo.trim().split(/\s+/).filter(Boolean)
  let mejor = { lineas: [palabras.join(' ')], tamano: 0 }

  for (let total = 1; total <= Math.min(palabras.length, 6); total++) {
    const lineas = repartir(palabras, total, medir)
    const masLarga = Math.max(...lineas.map(medir))
    const tamano = Math.min(ancho / masLarga, alto / (total * INTERLINEA))
    if (tamano > mejor.tamano) mejor = { lineas, tamano }
  }
  return mejor.lineas
}

// Divide las palabras en `total` líneas minimizando el ancho de la más larga.
function repartir (palabras, total, medir) {
  if (total === 1) return [palabras.join(' ')]
  let mejor = null
  for (let i = 1; i <= palabras.length - total + 1; i++) {
    const lineas = [palabras.slice(0, i).join(' '), ...repartir(palabras.slice(i), total - 1, medir)]
    const ancho = Math.max(...lineas.map(medir))
    if (!mejor || ancho < mejor.ancho) mejor = { lineas, ancho }
  }
  return mejor.lineas
}

// Recorta de la cabeza al pecho, para que en una foto de cuerpo entero la cara no quede diminuta.
function encuadre ({ ancho, alto, cara }) {
  if (!cara) return null
  const [, y, , altoCara] = cara
  const arriba = Math.max(0, Math.round(y - altoCara * 0.9))
  const abajo = Math.min(alto, Math.round(y + altoCara * 2.4))
  return `c_crop,g_north_west,x_0,y_${arriba},w_${ancho},h_${abajo - arriba}`
}

// La API rechaza los emojis de 4 bytes. Los símbolos sencillos, como ❤, sí se dibujan (en blanco).
export const quitarEmojis = texto =>
  texto.replace(/[\u{10000}-\u{10FFFF}\u200D\u20E3\uFE0F]|\p{Emoji_Presentation}/gu, '').replace(/\s+/g, ' ').trim()

// Sin `fondo`, usa la foto difuminada y teñida de azul.
export function urlMiniatura ({ nube, foto, recorte, fondo, titulo, formato, medir }) {
  const { ancho, alto, texto, persona } = formato
  const capa = recorte.id.replaceAll('/', ':')
  const limpio = quitarEmojis(titulo).toUpperCase()
  const alineado = texto.gravedad === 'west' ? 'left' : 'center'

  const base = fondo ?? foto
  const pasos = fondo
    ? [`c_fill,g_auto,w_${ancho},h_${alto}`]
    : [
        `c_fill,g_auto,w_${ancho},h_${alto}`,
        `b_rgb:${AZUL}`, // lo transparente de una foto ya recortada
        'e_grayscale',
        'e_brightness:-25',
        'e_blur:1500',
        `co_rgb:${AZUL},e_colorize:80`
      ]

  pasos.push(
    `l_${capa}`,
    encuadre(foto),
    'e_trim',
    `c_fit,w_${persona.ancho},h_${persona.alto}`,
    'co_white,e_outline:outer:8:0',
    // Baja 10 px para que el contorno blanco no se vea en el borde inferior.
    `fl_layer_apply,fl_no_overflow,g_${persona.gravedad},x_${persona.x},y_-10`
  )

  if (limpio) {
    const lineas = partirEnLineas(limpio, texto, medir)
    pasos.push(
      `co_white,l_text:${FUENTE}_${TAMANO}_${alineado}_line_spacing_-75:${codificar(lineas.join('\n'))}`,
      `c_fit,w_${texto.ancho},h_${texto.alto}`,
      'co_black,e_outline:outer:7:0',
      `fl_layer_apply,g_${texto.gravedad},x_${texto.x},y_${texto.y}`
    )
  }

  pasos.push('f_jpg,q_90')
  return `https://res.cloudinary.com/${nube}/image/upload/${pasos.filter(Boolean).join('/')}/v${base.version}/${base.id}.jpg`
}
