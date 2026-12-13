---
name: crear-video
description: Crea reels de frase, historias narradas o resúmenes de libros en MisReels con el estilo único del proyecto. Úsala cuando el usuario pida un video, reel, short, historia, cuento, resumen de un libro, o imágenes de escena para un video, en español o inglés.
---

# Crear un video en MisReels

Todo video se describe con **un guion JSON en `guiones/`** y se renderiza con `npm run render`. Nunca se escribe JSX ni CSS por video.

## Reglas que no se rompen

- **No editar** `video/src/estilo.ts` ni los componentes para un video concreto. Si el usuario quiere cambiar el estilo, es un cambio global y debe pedirlo explícitamente.
- **Los prompts de imagen describen solo el contenido** (quién, qué hace, dónde, momento del día, encuadre). El estilo artístico lo añade el código (`estilo.imagenes.prefijo/sufijo`). No escribas "cartoon", "comic", "realistic", "anime", "oil painting", nombres de artistas, de estudios ni de obras: romperían la uniformidad.
- Prompts **en inglés** (los modelos FLUX los siguen mejor), aunque la narración sea en español.
- Nada de texto dentro de las imágenes: no pidas carteles, letreros ni títulos.
- Sin personas reales identificables ni personajes con derechos de autor: crea personajes originales.

## Flujo

1. **Aclara** lo mínimo: formato (`reel`, `historia`, `resumen`), tema o libro, idiomas (`es`, `en` o ambos) y, en el caso de los resúmenes, las orientaciones (`vertical`, `horizontal`).
2. **Escribe el guion** en `guiones/<id>.json` (y `guiones/<id>-en.json` con el **mismo `id`** si va en inglés: así se reutilizan las imágenes ya generadas). Enséñaselo al usuario y espera su aprobación antes de renderizar, porque las imágenes cuestan dinero.
3. **Renderiza** desde `video/`: `npm run render -- ../guiones/<id>.json`. Las imágenes generadas se guardan en caché (no se pagan dos veces) y la voz se genera sola.
4. **Revisa** antes de entregar: extrae fotogramas con `ffmpeg -ss <s> -i salida/<archivo>.mp4 -frames:v 1 <png>` (uno por escena), míralos y comprueba que las imágenes tienen el mismo estilo, que los personajes son reconocibles, que los subtítulos no tapan nada importante y que no hay texto raro en las imágenes. Si una imagen falla, cambia solo su `prompt` y vuelve a renderizar.
5. **Entrega** las rutas de `salida/` y lo que revisaste.

## Formatos

### Reel de frase (`formato: "reel"`)
```json
{"formato": "reel", "idioma": "es", "prefijo": "estoicismo", "items": [{"texto": "..."}]}
```
Un MP4 por item: `salida/<prefijo>_NN.mp4`. Textos de 1 a 3 frases.

### Historia (`formato: "historia"`)
```json
{
  "formato": "historia", "idioma": "es", "id": "el-ultimo-soldado",
  "personajes": {"Marco": "a rugged man in his fifties, short grey hair, grey stubble beard, scar over left eyebrow, olive green headband, sleeveless black tactical vest, bandaged forearms"},
  "escenas": [
    {"texto": "Marco llevaba tres días sin dormir.", "prompt": "{Marco} sitting exhausted against a giant tree root in a dark jungle at night, lantern beside him, medium shot"}
  ]
}
```
Salida: `salida/<id>_<idioma>.mp4`. De 6 a 15 escenas; de 1 a 3 frases de narración por escena (unos 5–12 s).

### Resumen de libro (`formato: "resumen"`)
```json
{
  "formato": "resumen", "idioma": "es", "id": "habitos-atomicos",
  "orientaciones": ["vertical", "horizontal"],
  "libro": {"titulo": "...", "autor": "...", "portada": "escenas/habitos-atomicos/portada.jpg", "intro": "..."},
  "capitulos": [{"titulo": "...", "escenas": [{"texto": "...", "prompt": "..."}]}]
}
```
Antes de cada capítulo se añade sola una tarjeta ("Capítulo N" + título) que la voz lee. `portada` es opcional: es una imagen que aporta el usuario, colocada en `video/public/`. Salida: `salida/<id>_<idioma>_<orientacion>.mp4`. De 3 a 7 capítulos, de 2 a 5 escenas por capítulo. Resume las ideas con tus palabras: no copies párrafos del libro.

Una escena puede llevar `imagen` (ruta en `video/public/`) en lugar de `prompt`.

## Cómo escribir los prompts de escena

Estructura: **sujeto + acción + entorno + momento/luz + encuadre**, en una o dos frases concretas.

- **Personajes recurrentes:** defínelos una vez en `personajes`, con rasgos visuales fijos (edad, pelo, cara, ropa con colores, un accesorio distintivo), y úsalos con `{Nombre}`. Nunca los vuelvas a describir a mano en el prompt.
- **Entornos con atmósfera:** selva, campamentos, ruinas, cuevas, talleres, ciudades destruidas, interiores con faroles. El estilo brilla con fuentes de luz en la escena (faroles, fuego, brasas, luz del atardecer filtrándose, hongos luminosos).
- **Encuadre:** `wide shot` para paisajes y para abrir un capítulo; `medium shot` para la acción; `close-up` para la emoción. En vertical, el sujeto va centrado.
- **Varía** el plano y el lugar entre escenas seguidas, pero mantén coherentes la época y el mundo de la historia.
- **Ideas abstractas** (resúmenes): conviértelas en una escena concreta con un personaje. Por ejemplo, "la constancia" → `an old blacksmith hammering glowing metal in a dim forge at dawn, sparks flying, medium shot`.

Buenos ejemplos:
- `a woman in her forties with dark braided hair, green dress and leather apron, smiling warmly inside a rusty corrugated-metal hut with hanging dried herbs and lanterns, sunset light through a barred window, medium shot`
- `{Marco} running toward the viewer along a muddy path in an ancient jungle with twisted roots and carnivorous plants, sunset glow behind him, full body shot`
- `a crashed spaceship burning on a cracked stone platform at the edge of a jungle, ruined skyscrapers smoking in the distance, fighter jets in a stormy sky, wide shot`

Malos ejemplos: `a cartoon soldier` (incluye estilo y es vago), `Rambo in the jungle` (personaje con derechos), `a sign that says CHAPTER 1` (texto en la imagen).

## Proveedores de imágenes

Se intentan en el orden de `estilo.imagenes.proveedores` y, si uno falla, se pasa al siguiente:
- `fal`: necesita `FAL_KEY`. FLUX.1 schnell, unos 0.003 USD por imagen.
- `cloudflare`: necesita `CLOUDFLARE_ACCOUNT_ID` y `CLOUDFLARE_API_TOKEN`. 10 000 neuronas gratis al día; la imagen sale cuadrada y se recorta al encuadre.

Antes de generar se consulta una vez el saldo de fal (con `FAL_BILLING_KEY`, una key de fal con el preset BILLING, de solo lectura). Si no alcanza para las imágenes que faltan más una reserva de 0.50 USD, se usa Cloudflare directamente. Si un proveedor responde 401, 402 o 403, se desactiva para el resto del render.

Si no hay ninguna key, el render falla antes de generar la voz y dice qué falta. Las keys van en `.env` (raíz, ignorado por git), que rellena el usuario: no las pidas en el chat, no leas ni muestres sus valores y no las escribas en ningún otro archivo.
