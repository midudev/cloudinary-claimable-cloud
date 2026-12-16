import assert from 'node:assert/strict'
import { test } from 'node:test'
import { codificar, FORMATOS, partirEnLineas, quitarEmojis, urlMiniatura } from './public/miniaturas.js'

const medir = texto => texto.length * 0.45
const base = {
  nube: 'demo',
  foto: { id: 'miniaturas/foto', version: 1, ancho: 1000, alto: 1000, cara: [400, 200, 100, 150] },
  recorte: { id: 'miniaturas/recorte', version: 2 },
  formato: FORMATOS[0],
  medir
}

test('codifica dos veces lo que Cloudinary usa como separador', () => {
  assert.equal(codificar('a, b/c 100% $(x)'), 'a%252C%20b%252Fc%20100%2525%20%2524(x)')
})

test('quita los emojis que la API rechaza y conserva el resto', () => {
  assert.equal(quitarEmojis('Creé 3️⃣ cosas 🚀👨‍💻 ❤️ ya'), 'Creé 3 cosas ❤ ya')
})

test('reparte el título sin perder ni reordenar palabras', () => {
  const titulo = 'Creé mi Cloudinary en 10 segundos, sin registro'
  for (const { texto } of FORMATOS) {
    const lineas = partirEnLineas(titulo, texto, medir)
    assert.ok(lineas.length > 1)
    assert.equal(lineas.join(' '), titulo)
  }
})

test('un título solo con emojis no genera capa de texto', () => {
  assert.ok(!urlMiniatura({ ...base, titulo: '🚀' }).includes('l_text'))
})

test('encuadra de la cabeza al pecho, y sin cara usa la foto entera', () => {
  assert.match(urlMiniatura({ ...base, titulo: 'Hola' }), /c_crop,g_north_west,x_0,y_65,w_1000,h_495/)
  assert.ok(!urlMiniatura({ ...base, titulo: 'Hola', foto: { ...base.foto, cara: null } }).includes('c_crop'))
})

test('con fondo generado parte de esa imagen y no la tiñe', () => {
  const url = urlMiniatura({ ...base, titulo: 'Hola', fondo: { id: 'miniaturas/fondo', version: 3 } })
  assert.ok(url.endsWith('/v3/miniaturas/fondo.jpg'))
  assert.ok(!url.includes('e_colorize'))
})
