# Generador de miniaturas

Sube tu foto, escribe un título y consigue las miniaturas para **YouTube, Shorts, Open Graph e Instagram** a la vez.

[Cloudinary](https://cloudinary.com) quita el fondo de la foto, genera uno nuevo con IA si se lo pides y compone cada imagen. Sin dependencias: solo Node.js y JavaScript.

## Úsalo

Necesitas [Node.js 22](https://nodejs.org/es) o superior. No hace falta registrarse en Cloudinary.

```bash
git clone https://github.com/midudev/claimable-cloud.git
cd claimable-cloud
npx @cloudinary/cloud --goal "Generador de miniaturas"
npm run dev
```

Abre [localhost:3000](http://localhost:3000) y listo.

El comando `npx` crea una cuenta temporal de Cloudinary y guarda tus credenciales en `.env`. Ten en cuenta que:

- **Caduca, y las imágenes se borran con ella.** Para conservarla, abre la URL que aparece en la terminal al arrancar y verifica tu correo.
- **Hasta que la reclames, las imágenes solo se ven desde tu IP.** Si usas VPN, desactívala al crear la cuenta.
- **No subas ni compartas el `.env`.** Contiene tu clave secreta.

¿Ya tienes cuenta? Crea el `.env` a mano con tus [claves de API](https://console.cloudinary.com/app/settings/api-keys):

```bash
CLOUDINARY_URL=cloudinary://API_KEY:API_SECRET@CLOUD_NAME
```

## Prompts

### Para que lo instale tu agente

Pégalo en Claude Code, Codex, Cursor o el que uses:

```text
Clona https://github.com/midudev/claimable-cloud y ponlo en marcha.

1. En la raíz del proyecto, ejecuta: npx @cloudinary/cloud --goal "Generador de miniaturas"
   Crea una cuenta temporal de Cloudinary y guarda las credenciales en .env.
2. No muestres las credenciales ni subas el .env a ningún sitio.
3. Ejecuta npm run dev y comprueba que http://localhost:3000 responde.
4. Dame la URL para reclamar la cuenta y dime cuándo caduca.
```

### Para el fondo de la miniatura

Describe el lugar, la luz y los colores. No pidas personas ni texto: tu foto y el título se añaden después.

```text
Un estudio con luces de neón y estanterías
```

```text
Una sala de servidores oscura con luces azules y algo de niebla
```

```text
Un escritorio de madera con plantas y luz cálida de atardecer
```

Cada fondo nuevo gasta créditos de IA. Si dejas el campo vacío, se usa un fondo azul que no los gasta.

## Enlaces

- [@cloudinary/cloud](https://github.com/cloudinary/cloudinary-cloud): la cuenta temporal en un comando
- [Cloudinary para agentes](https://cloudinary.com/documentation/agents_start_here)
- [Generación de imágenes](https://cloudinary.com/documentation/image_generation_addon)
- [Eliminación de fondos](https://cloudinary.com/documentation/background_removal)
- [Capas de imagen y texto](https://cloudinary.com/documentation/layers)

Hecho por [midudev](https://midu.dev).
