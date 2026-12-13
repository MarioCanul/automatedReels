# Tipos de video y configuración

MisReels hace tres tipos de video. Cada uno se describe con un **guion JSON** en `guiones/` y se renderiza con `npm run render -- ../guiones/<archivo>.json` desde `video/` (con `--estimar` al final solo valida e imprime duración, imágenes por generar y coste, sin gastar nada). El aspecto (fuente, colores, subtítulos, logo, voces, estilo de las imágenes) es el mismo en todos y vive en `video/src/estilo.ts`; el guion solo aporta el contenido.

Con Claude Code no hace falta escribir el JSON: basta con pedirlo ("haz un resumen de 4 minutos de *El arte de la guerra*, vertical y horizontal, tono épico") y la skill `crear-video` escribe el guion, te lo enseña y lo renderiza.

## Resumen

| | Reel de frase | Historia narrada | Resumen de libro |
|---|---|---|---|
| `formato` | `reel` | `historia` | `resumen` |
| Para qué | Frases, citas, ideas sueltas | Cuentos, fábulas, relatos | Ideas principales de un libro |
| Formato de imagen | 9:16 | 9:16 | 9:16 y/o 16:9 |
| Fondo visual | Video de `fondos/` | Imagen por escena (IA o propia) con zoom lento | Igual que historia + portada y tarjetas de capítulo |
| Voz | No | Sí (edge-tts) | Sí |
| Subtítulos | No: la frase está en pantalla | Palabra por palabra, la actual en amarillo | Igual que historia |
| Música | Una pista por reel | Varias pistas encadenadas, baja bajo la voz | Igual que historia |
| Duración | Hasta `duracionMax` (10 s) o lo que dure el fondo | La del texto narrado (~150 palabras/min) | Igual que historia |
| Salida | `salida/<prefijo>_NN.mp4`, uno por frase | `salida/<id>_<idioma>.mp4` | `salida/<id>_<idioma>_<orientacion>.mp4` |
| Coste | 0 | 0.003 USD por escena con `prompt` (fal) | 0.003 USD por escena con `prompt` y orientación |

Todos llevan el logo arriba a la derecha y salen con el volumen normalizado a −14 LUFS (el de YouTube, TikTok e Instagram). Idiomas: `es` y `en`.

## Reel de frase

```json
{
  "formato": "reel",
  "idioma": "es",
  "prefijo": "estoicismo",
  "fondo": "fondos/naturaleza",
  "musica": "musica/calma",
  "items": [
    {"texto": "No es lo que te pasa, sino cómo reaccionas."},
    {"texto": "La felicidad depende de la calidad de tus pensamientos.", "fondo": "fondos/cielo/nubes.mp4"}
  ]
}
```

| Campo | Obligatorio | Por defecto | Qué hace |
|---|---|---|---|
| `formato` | sí | — | `"reel"` |
| `idioma` | sí | — | `"es"` o `"en"` |
| `prefijo` | sí | — | Nombre de los archivos de salida (letras, números, `_`, `-`) |
| `fondo` | no | `fondos` | Video o carpeta de videos. De una carpeta, cada reel del lote toma el siguiente |
| `musica` | no | `musica` | Pista o carpeta. Igual que `fondo` |
| `duracionMax` | no | `10` | Segundos; si el fondo es más corto, dura lo que el fondo |
| `items[].texto` | sí | — | La frase (1 a 3 frases cortas); el tamaño se ajusta solo |
| `items[].fondo`, `items[].musica` | no | los del guion | Fijan el fondo o la pista de ese reel |

## Historia narrada

```json
{
  "formato": "historia",
  "idioma": "es",
  "id": "el-ultimo-soldado",
  "duracionObjetivo": 60,
  "musica": "musica/epica",
  "ambientacion": "overgrown post-apocalyptic jungle, ruins of a modern city, late 21st century",
  "personajes": {
    "Marco": "a rugged man in his fifties, short grey hair, scar over left eyebrow, olive green headband, sleeveless black tactical vest"
  },
  "escenas": [
    {"texto": "Marco llevaba tres días sin dormir.", "prompt": "{Marco} sitting exhausted against a giant tree root at night, medium shot"},
    {"texto": "Entonces oyó un ruido.", "imagen": "escenas/mis-fotos/ruido.jpg"}
  ]
}
```

| Campo | Obligatorio | Por defecto | Qué hace |
|---|---|---|---|
| `formato` | sí | — | `"historia"` |
| `idioma` | sí | — | `"es"` o `"en"`; elige la voz |
| `id` | sí | — | Nombre de la salida y de la caché de imágenes (minúsculas, números, `-`). El guion en inglés usa el **mismo `id`** para reutilizar las imágenes |
| `duracionObjetivo` | no | — | Segundos deseados. El render estima la duración antes de generar imágenes y avisa si se desvía más de un 15 % |
| `musica` | no | `musica` | Pista o carpeta; de una carpeta se encadenan las pistas con fundido |
| `ambientacion` | no | — | Época, lugar y clima del mundo, en inglés. Se añade a todos los prompts del video |
| `personajes` | no | `{}` | Descripción visual fija de cada personaje; se usa con `{Nombre}` en los prompts |
| `escenas[].texto` | sí | — | Lo que dice la voz (y los subtítulos) |
| `escenas[].prompt` | uno de los dos | — | Descripción de la imagen en inglés (solo contenido, sin estilo) |
| `escenas[].imagen` | uno de los dos | — | Imagen propia, relativa a `video/public/` |

## Resumen de libro

Como la historia, con estos campos más:

```json
{
  "formato": "resumen",
  "idioma": "es",
  "id": "habitos-atomicos",
  "orientaciones": ["vertical", "horizontal"],
  "duracionObjetivo": 240,
  "musica": "musica/inspiradora",
  "libro": {
    "titulo": "Hábitos atómicos",
    "autor": "James Clear",
    "portada": "escenas/habitos-atomicos/portada.jpg",
    "intro": "Hábitos atómicos, de James Clear: cómo pequeños cambios producen resultados enormes."
  },
  "capitulos": [
    {"titulo": "El poder de lo pequeño", "escenas": [{"texto": "...", "prompt": "..."}]}
  ]
}
```

| Campo | Obligatorio | Por defecto | Qué hace |
|---|---|---|---|
| `orientaciones` | no | `["vertical"]` | `vertical` (Shorts, Reels, TikTok) y/o `horizontal` (YouTube). Una salida por orientación |
| `libro.titulo`, `libro.autor` | sí | — | Se muestran en la tarjeta de portada |
| `libro.portada` | no | — | Imagen de la portada, relativa a `video/public/` |
| `libro.intro` | sí | — | Lo que dice la voz sobre la portada |
| `capitulos[].titulo` | sí | — | Antes de cada capítulo sale una tarjeta "Capítulo N" + título, leída por la voz |
| `capitulos[].escenas` | sí | — | Igual que en la historia |

## Duración

La duración de historias y resúmenes sale del texto: con escenas de ~20 palabras (~8 s) la voz narra unas **150 palabras por minuto** (español e inglés). Cada escena suma ~2 s fijos (silencios y pausa), así que muchas escenas cortas alargan el video. El render estima la duración antes de generar imágenes (≈ 0,3 s por palabra + 2,2 s por escena) y avisa si se aleja más de un 15 % de `duracionObjetivo`.

| Duración | Palabras | Escenas |
|---|---|---|
| 30 s | ~75 | 4 |
| 1 min | ~150 | 7–8 |
| 2 min | ~300 | 15 |
| 4 min | ~600 | 30 |
| 8 min | ~1200 | 60 |

En los resúmenes, la intro y las tarjetas de capítulo también se narran.

## Música y fondos

Organízalos en carpetas por ánimo o tema y elige la carpeta en el guion:

```
musica/epica/  musica/calma/  musica/inspiradora/  musica/misterio/  musica/melancolica/
fondos/naturaleza/  fondos/ciudad/  fondos/cielo/  fondos/abstracto/
```

- **Historias y resúmenes:** las pistas de la carpeta se encadenan con un fundido de 1,5 s. La primera depende del `id`, así que un video suena igual cada vez que se renderiza y videos distintos empiezan con pistas distintas. Con una sola pista, se repite con fundido. Conviene usar pistas de 2–4 min.
- **Reels:** cada reel del lote toma el siguiente archivo de la carpeta, así que un lote alterna fondos y música.
- Sin `musica` o `fondo` en el guion se usa toda la biblioteca.
- **Efectos de transición** (historias y resúmenes): si existen `sfx/escena/` y `sfx/capitulo/`, suena un efecto al empezar cada escena (salvo la primera) y cada tarjeta de capítulo; de una carpeta, cada transición toma el siguiente archivo. Sin la carpeta, no hay efectos. Conviene usar efectos cortos (0,3–1 s) sin derechos.
- Fuentes de música sin derechos: Pixabay Music, YouTube Audio Library (revisa la licencia de cada pista).

## Configuración global (`video/src/estilo.ts`)

Cambia todos los videos a la vez. Solo debe tocarse cuando se quiere un cambio de estilo general.

| Grupo | Qué controla | Valor actual |
|---|---|---|
| `video` | Tamaño y fotogramas | 1080×1920, 30 fps (16:9 usa 1920×1080) |
| `fuente` | Tipo de letra | Montserrat Bold Italic |
| `texto` | Frase de los reels | Blanco, 70 px (baja hasta 30 si no cabe), contorno negro, sombra |
| `subtitulos` | Subtítulos de historias y resúmenes | 72 px, palabra actual en `#FFD400`, a 380 px del borde inferior |
| `tarjetas` | Portada y capítulos | Fondo `#111111`, acento `#FFD400` |
| `logo` | Marca de agua | `assets/logo.png`, arriba a la derecha (en 9:16, a 200 px del borde para librar la interfaz de las apps), 15 % del lado corto, opacidad 0,8 |
| `voz` | Voces y ritmo | `es-MX-JorgeNeural`, `en-US-ChristopherNeural`; estimación de 0,3 s por palabra + 1,8 s por escena |
| `imagenes` | Estilo de las imágenes IA | Ilustración tipo cómic y novela gráfica, luz cálida contra sombras frías; FLUX schnell, 8 pasos, fal → Cloudflare |
| `narrado` | Historias y resúmenes | Música al 12 %, zoom 12 %, fundidos de entrada y entre pistas; efectos de transición de `sfx/` al 35 % |
| `reel` | Reels | Fondo `fondos`, música `musica`, 10 s máximo |
| `audio` | Volumen final | −14 LUFS, picos a −1,5 dB |

## Imágenes con IA

- Las escenas con `prompt` se generan con fal.ai (de pago, saldo consultado antes de cada render) o, si no hay saldo o falla, con Cloudflare Workers AI (cuota gratis diaria). Las keys van en `.env`.
- Se guardan en caché en `video/public/escenas/<id>/`: re-renderizar no vuelve a pagar, salvo que cambie el prompt, el personaje, la ambientación o el estilo.
- El estilo artístico lo añade el código: los prompts solo describen el contenido, en inglés y sin texto dentro de la imagen.

## Idiomas y publicación en plataformas

### Cómo se hace cada idioma

Cada idioma es **un video aparte**, con su propia voz y sus subtítulos grabados en la imagen:

- **Historias y resúmenes:** un guion por idioma con el **mismo `id`** (`habitos-atomicos.json` y `habitos-atomicos-en.json`). El segundo reutiliza las imágenes del primero sin pagarlas otra vez. Salen `<id>_es.mp4` y `<id>_en.mp4` (o con `_vertical` / `_horizontal`).
- **Reels:** un guion por idioma con distinto `prefijo` (`estoicismo` y `estoicismo-en`).
- La versión en inglés no dura exactamente lo mismo que la española: cada voz tiene su ritmo.

Como los subtítulos están grabados en la imagen, **no sirven** las funciones de las plataformas que añaden otra pista de audio al mismo video (las pistas de audio multilingües de YouTube, la traducción con IA de Meta): el audio cambiaría de idioma pero los subtítulos seguirían en el original y la duración no cuadraría. Sube cada idioma como un video independiente.

### Qué subir a cada plataforma

| Plataforma | Archivo | Duración recomendada | Notas |
|---|---|---|---|
| YouTube Shorts | vertical | hasta 3 min (límite actual) | Para resúmenes cortos e historias |
| YouTube (video normal) | horizontal (resumen) | sin límite práctico | Para resúmenes largos. Studio permite traducir título y descripción |
| Instagram Reels | vertical | hasta 3 min | Admite más, pero los de más de 3 min no se recomiendan a quien no te sigue |
| Facebook Reels | vertical | hasta 90 s si se publica por API; desde la app, más | |
| TikTok | vertical | 1–3 min | Subiendo el archivo admite videos mucho más largos (según la cuenta) |

Los límites cambian a menudo: confírmalos en cada plataforma antes de planificar una serie. Todos los videos salen a −14 LUFS, el volumen que usan estas plataformas, así que no los bajan ni los suben.

### Estrategia por idioma

- **Una cuenta o canal por idioma** (recomendado). El algoritmo recibe una señal clara de idioma y cada audiencia ve solo lo suyo. Publica la misma pieza en los dos canales, cada una con su título, descripción y hashtags en su idioma.
- **Una sola cuenta con los dos idiomas:** más sencillo de gestionar, pero mezcla audiencias y suele rendir peor. Si lo haces, indica el idioma al principio del título.
- Escribe título, descripción y hashtags en el idioma del video. En YouTube puedes además añadir traducciones del título y la descripción.

### Zonas seguras en vertical

En TikTok, Reels y Shorts la interfaz tapa la parte de abajo (descripción), la columna derecha (botones) y una franja arriba (pestañas, lupa, cámara). Los subtítulos están a 380 px del borde inferior y el logo arriba a la derecha, a 200 px del borde superior, para librarlas. Se ajustan con `subtitulos.margenInferior`, `logo.posicion` y `logo.zonaSeguraVertical` en `estilo.ts` (afecta a todos los videos).
