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

1. **Aclara** lo mínimo: formato (`reel`, `historia`, `resumen`), tema o libro, idiomas (`es`, `en` o ambos), **duración** (historias y resúmenes), **tono** (para elegir música y fondo) y, en los resúmenes, las orientaciones (`vertical`, `horizontal`). Si el usuario no da duración, propón una (1 min para historias cortas, 3–5 min para resúmenes).
2. **Prepara la ficha visual** (ver abajo) antes de escribir un solo prompt.
3. **Escribe el guion** en `guiones/<id>.json` (y `guiones/<id>-en.json` con el **mismo `id`** si va en inglés: así se reutilizan las imágenes ya generadas). Enséñaselo al usuario y espera su aprobación antes de renderizar, porque las imágenes cuestan dinero.
4. **Renderiza** desde `video/`: `npm run render -- ../guiones/<id>.json`. Lo primero que imprime es la **duración estimada**: si sale un ⚠ (más de un 15 % fuera del objetivo), corta el render, ajusta el texto y vuelve a lanzarlo, antes de que se paguen imágenes. Las imágenes generadas se guardan en caché (no se pagan dos veces) y la voz se genera sola.
5. **Revisa** antes de entregar: extrae fotogramas con `ffmpeg -ss <s> -i salida/<archivo>.mp4 -frames:v 1 <png>` (uno por escena), júntalos en una tira (`ffmpeg -i a.jpg -i b.jpg ... -filter_complex hstack=N`) y compara **los personajes entre escenas** (cara, pelo, ropa), el estilo, que los subtítulos no tapen nada importante y que no haya texto raro en las imágenes. Si una imagen falla, cambia solo su `prompt` y vuelve a renderizar.
6. **Entrega** las rutas de `salida/` y lo que revisaste.

## Formatos

### Reel de frase (`formato: "reel"`)
```json
{"formato": "reel", "idioma": "es", "prefijo": "estoicismo", "fondo": "fondos/naturaleza", "musica": "musica/calma",
 "items": [{"texto": "..."}, {"texto": "...", "fondo": "fondos/cielo/nubes.mp4"}]}
```
Un MP4 por item: `salida/<prefijo>_NN.mp4`. Textos de 1 a 3 frases. Con una carpeta, cada item toma el siguiente archivo, así el lote no repite fondo; un item puede fijar el suyo.

### Historia (`formato: "historia"`)
```json
{
  "formato": "historia", "idioma": "es", "id": "el-ultimo-soldado",
  "duracionObjetivo": 60, "musica": "musica/epica",
  "ambientacion": "overgrown post-apocalyptic jungle, ruins of a modern city, humid air, late 21st century",
  "personajes": {"Marco": "a rugged man in his fifties, short grey hair, grey stubble beard, scar over left eyebrow, olive green headband, sleeveless black tactical vest, bandaged forearms"},
  "escenas": [
    {"texto": "Marco llevaba tres días sin dormir.", "prompt": "{Marco} sitting exhausted against a giant tree root in a dark jungle at night, lantern beside him, medium shot"}
  ]
}
```
Salida: `salida/<id>_<idioma>.mp4`. El número de escenas sale de la duración (ver «Duración»); de 1 a 3 frases de narración por escena.

### Resumen de libro (`formato: "resumen"`)
```json
{
  "formato": "resumen", "idioma": "es", "id": "habitos-atomicos",
  "orientaciones": ["vertical", "horizontal"],
  "duracionObjetivo": 240, "musica": "musica/inspiradora",
  "ambientacion": "...",
  "libro": {"titulo": "...", "autor": "...", "portada": "escenas/habitos-atomicos/portada.jpg", "intro": "..."},
  "capitulos": [{"titulo": "...", "escenas": [{"texto": "...", "prompt": "..."}]}]
}
```
Antes de cada capítulo se añade sola una tarjeta ("Capítulo N" + título) que la voz lee. `portada` es opcional: es una imagen que aporta el usuario, colocada en `video/public/`. Salida: `salida/<id>_<idioma>_<orientacion>.mp4`. De 3 a 7 capítulos, de 2 a 5 escenas por capítulo (ajústalo a la duración). Resume las ideas con tus palabras: no copies párrafos del libro.

Una escena puede llevar `imagen` (ruta en `video/public/`) en lugar de `prompt`.

## Duración

La duración sale de lo largo que sea el texto narrado. Calcúlala al escribir y ponla en `duracionObjetivo` (segundos): el render la comprueba antes de generar imágenes.

- Ritmo de la voz: **150 palabras/min** con escenas de ~20 palabras, en español y en inglés. Cada escena suma además ~2 s fijos (silencios y pausa): muchas escenas cortas alargan el video más de lo que dicen sus palabras. El render hace la cuenta exacta.
- Escenas de **unos 8 s ≈ 20 palabras** (entre 12 y 30). Más largas aburren con la misma imagen; más cortas encarecen las imágenes.
- En los resúmenes, la intro y cada tarjeta de capítulo también se narran: cuéntalas.

| Duración | Palabras (es) | Escenas de ~8 s |
|---|---|---|
| 30 s | ~75 | 4 |
| 1 min | ~150 | 7–8 |
| 2 min | ~300 | 15 |
| 4 min | ~600 | 30 |
| 8 min | ~1200 | 60 |

Coste orientativo: cada escena con `prompt` es una imagen por orientación (0.003 USD en fal). Un resumen de 4 min en las dos orientaciones son unas 60 imágenes, unos 0.18 USD.

## Música y fondos

Se eligen por **carpeta de ánimo**, no por archivo: `musica/<animo>/` y `fondos/<tema>/` (fuera de git; los rellena el usuario).

- Antes de elegir, mira qué hay: `ls ../musica ../fondos` desde `video/`. Usa solo carpetas que existan.
- Elige el ánimo según el tono del guion: `epica` (aventura, batallas), `calma` (reflexión, estoicismo), `inspiradora` (superación, finales), `misterio` (suspense), `melancolica` (pérdida, nostalgia)… Los nombres son los que tenga el usuario.
- Historias y resúmenes: de la carpeta se **encadenan varias pistas** con fundido cruzado, empezando por una que depende del `id` (el mismo video suena igual al re-renderizarlo; videos distintos empiezan con pistas distintas). Si solo hay una, se repite con fundido.
- En una serie de videos seguidos, alterna carpetas cuando el tono lo permita.
- Sin `musica`/`fondo` en el guion se usa toda la biblioteca (`musica/`, `fondos/`).
- Si el usuario necesita música: pistas sin derechos de 2–4 min (Pixabay Music, YouTube Audio Library); la licencia la revisa él.

## Ficha visual (homogeneidad)

Antes de escribir los prompts, decide y escribe en el guion:

1. **`ambientacion`** (en inglés): época, región o cultura, arquitectura, clima y vegetación del mundo. Se añade sola a **todos** los prompts del video. Ejemplo: `"medieval European kingdom in the 12th century, stone castles, misty pine forests, rugged mountains"`. El guion `-en` lleva **exactamente la misma** (si no, las imágenes no se comparten).
2. **`personajes`**: edad, cara, pelo, complexión y **ropa explícita con colores**. Si el personaje cambia a lo largo del video, crea **una variante por fase** con la misma cara y solo la ropa distinta: `CaballeroArmadura` / `CaballeroLibre`.
3. Repasa la lista antes de pedir imágenes:
   - Cada personaje que aparece más de una vez usa `{Nombre}`.
   - Ningún prompt describe lo que **no** se ve (`almost no armor`, `without his helmet`): el modelo lo resuelve quitando ropa o cambiando la cara. Describe lo que sí lleva (`a plain brown linen tunic and one rusty shoulder plate`).
   - Las fuentes de luz concretas (faroles, hogueras, velas) aparecen solo donde la escena las pide: si las nombras en todas, salen en todas.
   - El mundo es coherente: nada de objetos de otra época salvo que el guion lo pida.

## Cómo escribir los prompts de escena

Estructura: **sujeto + acción + entorno + momento/luz + encuadre**, en una o dos frases concretas.

- **Personajes recurrentes:** defínelos una vez en `personajes`, con rasgos visuales fijos (edad, pelo, cara, ropa con colores, un accesorio distintivo), y úsalos con `{Nombre}`. Nunca los vuelvas a describir a mano en el prompt.
- **Entornos con atmósfera:** selva, campamentos, ruinas, cuevas, talleres, ciudades destruidas. El estilo brilla con una fuente de luz en la escena (fuego, brasas, luz del atardecer filtrándose, hongos luminosos): **varíala** entre escenas.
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
