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
2. **Prepara la ficha visual** ([references/prompts.md](references/prompts.md)) antes de escribir un solo prompt.
3. **Escribe el guion** en `guiones/<id>.json` (y `guiones/<id>-en.json` con el **mismo `id`** si va en inglés: así se reutilizan las imágenes ya generadas). Enséñaselo al usuario y espera su aprobación antes de renderizar, porque las imágenes cuestan dinero.
4. **Estima y renderiza** desde `video/`:
   - Primero `npm run render -- ../guiones/<id>.json --estimar`: valida el guion e imprime la duración estimada y las imágenes por generar con su coste, sin gastar nada. Si sale un ⚠ (más de un 15 % fuera del objetivo), ajusta el texto y repite.
   - Luego, el mismo comando sin `--estimar`. Las imágenes generadas se guardan en caché (no se pagan dos veces) y la voz se genera sola.
5. **Revisa** antes de entregar con una hoja de contactos (un fotograma representativo cada ~8 s, 12 por hoja; un video largo saca varias):
   `ffmpeg -v error -y -i ../salida/<archivo>.mp4 -vf "thumbnail=240,scale=270:-1,tile=6x2" -fps_mode vfr <scratchpad>/hoja_%02d.jpg`
   Abre las hojas y compara **los personajes entre escenas** (cara, pelo, ropa), el estilo, que los subtítulos no tapen nada importante y que no haya texto raro en las imágenes. Si una imagen falla, cambia solo su `prompt` y vuelve a renderizar.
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
- **Efectos de transición** (historias y resúmenes): suenan solos al empezar cada escena desde `sfx/escena/` y cada tarjeta de capítulo desde `sfx/capitulo/` (`estilo.narrado.sfx`). No van en el guion. Si la carpeta no existe, el video sale sin efectos. Si el usuario los necesita: efectos cortos (0,3–1 s, un whoosh suave) sin derechos.

## Imágenes de escena

Para historias y resúmenes, **lee [references/prompts.md](references/prompts.md)** antes de escribir la ficha visual y los prompts: ficha visual, cómo escribir prompts, ejemplos y proveedores de imágenes.
