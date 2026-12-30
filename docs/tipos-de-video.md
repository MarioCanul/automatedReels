# Tipos de video y configuración

MisReels hace tres tipos de video. Cada uno se describe con un **guion JSON** en `guiones/` y se renderiza con `npm run render -- ../guiones/<archivo>.json` desde `video/` (con `--estimar` al final solo valida e imprime duración, imágenes por generar y coste, sin gastar nada; con `--solo-imagenes` genera las imágenes y un mosaico de revisión en `salida/revision/`, sin voz ni render; con `--limpiar` borra de la caché las imágenes que ya no usa ningún guion con ese `id`; con `--revisar` vuelve a revisar los MP4 ya hechos sin renderizar; con `--borrador` renderiza rápido a media resolución en `salida/borrador/`, sin revisión, para ver ritmo, subtítulos y mezcla). Antes de gastar nada, el render valida el guion (esquema, archivos, prompts, `{Nombre}` sin definir, palabras por escena y por plano, duración) y se detiene si hay errores. El aspecto (fuente, colores, subtítulos, logo, voces, estilo de las imágenes) es el mismo en todos y vive en `video/src/estilo.ts`; el guion solo aporta el contenido.

Con Claude Code no hace falta escribir el JSON: basta con pedirlo ("haz un resumen de 4 minutos de *El arte de la guerra*, vertical y horizontal, tono épico") y la skill `crear-video` escribe el guion, te lo enseña y lo renderiza.

## Resumen

| | Reel de frase | Historia narrada | Resumen de libro |
|---|---|---|---|
| `formato` | `reel` | `historia` | `resumen` |
| Para qué | Frases, citas, ideas sueltas | Cuentos, fábulas, relatos | Ideas principales de un libro |
| Formato de imagen | 9:16 | 9:16 y/o 16:9 | 9:16 y/o 16:9 |
| Imagen | Animada (por defecto): 1 a 4 tomas 3D por frase, con cortes secos. O 1 a 4 imágenes IA con parallax 2.5D | Animada (por defecto): personajes y escenario 3D, sin imágenes. O imagen por escena (IA o propia), con planos opcionales y parallax 2.5D | Igual que historia + portada y tarjetas de capítulo |
| Voz | No | Sí (edge-tts) | Sí |
| Subtítulos | No: la frase está en pantalla | Palabra por palabra, la actual en amarillo | Igual que historia |
| Música | Una pista por reel | Varias pistas encadenadas, baja bajo la voz | Igual que historia |
| Duración | `duracion` (10 s por defecto) | La del texto narrado (~130 palabras/min) | Igual que historia |
| Salida | `salida/<prefijo>_NN_<plataformas>.mp4`, uno por frase | `salida/<id>_<idioma>_<plataformas>.mp4` (vertical) y `salida/<id>_<idioma>_horizontal_<plataformas>.mp4` | `salida/<id>_<idioma>_<orientacion>_<plataformas>.mp4` |
| Coste | Animada: 0 USD en fal. Parallax: 0.004 USD por imagen (0.003 + 0.001 del mapa de profundidad) | Animada: 0 USD en fal. Parallax: 0.004 USD por imagen con `prompt` (escena o plano) y orientación | Igual que historia |

Todos llevan el logo arriba a la derecha y salen con el volumen normalizado a −14 LUFS (el de YouTube, TikTok e Instagram). Idiomas: `es` y `en`.

## Reel de frase

Por defecto es **animado**: cada frase lleva `tomas` (ejemplo: `guiones/ejemplo-reels-animados.json`). Con `"animacion": "parallax"` usa imágenes, como aquí:

```json
{
  "formato": "reel",
  "idioma": "es",
  "prefijo": "estoicismo",
  "musica": "musica/calma",
  "duracion": 10,
  "animacion": "parallax",
  "ambientacion": "a quiet coastal town today, soft natural light",
  "personajes": {"Elena": "a woman in her thirties, long dark curly hair, olive green raincoat"},
  "items": [
    {"texto": "No es lo que te pasa, sino cómo reaccionas.",
     "prompts": ["wide shot of {Elena} small in the lower third, walking calmly along a stormy shore, wide empty grey sky above",
                 "detail shot of a calm tide pool on the left edge of the frame, open sea filling the upper half, soft light after the storm"]},
    {"texto": "La felicidad depende de la calidad de tus pensamientos.",
     "prompts": ["...", "..."], "musica": "musica/inspiradora/pista.mp3"}
  ]
}
```

| Campo | Obligatorio | Por defecto | Qué hace |
|---|---|---|---|
| `formato` | sí | — | `"reel"` |
| `idioma` | sí | — | `"es"` o `"en"` |
| `prefijo` | sí | — | Nombre de los archivos de salida (letras, números, `_`, `-`) |
| `musica` | no | `musica` | Pista o carpeta. De una carpeta, cada reel del lote toma la siguiente pista |
| `duracion` | no | `10` | Segundos de cada reel |
| `animacion` | no | `animada` | `animada` (con `tomas`) o `parallax` (con `prompts`), para todo el lote. Ver [Animación](#animación-animada-o-parallax) |
| `ambientacion`, `personajes`, `lugares` | no | — | Como en las historias: se aplican a todos los prompts del lote |
| `items[].texto` | sí | — | La frase (1 a 3 frases cortas, hasta ~25 palabras); el tamaño se ajusta solo |
| `items[].tomas` | en la animada | — | De 1 a 4 tomas, sin `desde`: se reparten el tiempo a partes iguales. La escena baja en el cuadro para dejar el centro a la frase (`estilo.reel.bajaEscena`) |
| `items[].prompts` | en parallax | — | De 1 a 4 imágenes que transmiten la sensación de la frase; se reparten el tiempo con cortes secos. El texto va centrado: pon el sujeto en el tercio inferior o a un lado |
| `items[].musica` | no | la del guion | Fija la pista de ese reel |

Las imágenes se guardan en `video/public/escenas/<prefijo>/`; `--estimar` y `--solo-imagenes` funcionan igual que en las historias.

## Historia narrada

Por defecto es **animada**: cada escena lleva `texto` y `tomas` (ver [Animación](#animación-animada-o-parallax)). Con `"animacion": "parallax"` usa imágenes, como en este ejemplo:

```json
{
  "formato": "historia",
  "idioma": "es",
  "id": "el-ultimo-soldado",
  "orientaciones": ["vertical", "horizontal"],
  "animacion": "parallax",
  "duracionObjetivo": 60,
  "musica": "musica/epica",
  "ambientacion": "overgrown post-apocalyptic jungle, ruins of a modern city, late 21st century",
  "personajes": {
    "Marco": "a rugged man in his fifties, short grey hair, scar over left eyebrow, olive green headband, sleeveless black tactical vest"
  },
  "lugares": {
    "Bunker": "collapsed concrete bunker covered in vines, rusted steel door, shafts of light through cracks"
  },
  "escenas": [
    {
      "texto": "Marco llevaba tres días sin dormir. Dentro del búnker, solo el goteo del agua le hacía compañía.",
      "prompt": "{Marco} sitting exhausted against a giant tree root at night, medium shot",
      "planos": [{"desde": "Dentro del búnker", "prompt": "{Bunker}, water dripping from the ceiling, wide shot"}]
    },
    {"texto": "Entonces oyó un ruido.", "imagen": "escenas/mis-fotos/ruido.jpg"}
  ]
}
```

| Campo | Obligatorio | Por defecto | Qué hace |
|---|---|---|---|
| `formato` | sí | — | `"historia"` |
| `idioma` | sí | — | `"es"` o `"en"`; elige la voz |
| `id` | sí | — | Nombre de la salida y de la caché de imágenes (minúsculas, números, `-`). El guion en inglés usa el **mismo `id`** para reutilizar las imágenes |
| `orientaciones` | no | `["vertical"]` | `vertical` (Shorts, TikTok, Reels de Instagram y Facebook) y/o `horizontal` (YouTube y Facebook). Una salida por orientación, cada una con sus imágenes a su tamaño |
| `animacion` | no | `animada` | `animada` (personajes 3D, con `tomas`) o `parallax` (imágenes en 2.5D). Ver [Animación](#animación-animada-o-parallax) |
| `duracionObjetivo` | no | — | Segundos deseados. El render estima la duración antes de generar imágenes y avisa si se desvía más de un 15 % |
| `musica` | no | `musica` | Pista o carpeta; de una carpeta se encadenan las pistas con fundido |
| `ambientacion` | no | — | Época, lugar y clima del mundo, en inglés. Se añade a todos los prompts del video |
| `personajes` | no | `{}` | Descripción visual fija de cada personaje; se usa con `{Nombre}` en los prompts |
| `lugares` | no | `{}` | Igual que `personajes`, para escenarios que se repiten (`{Bunker}`) |
| `escenas[].texto` | sí | — | Lo que dice la voz (y los subtítulos); conviene de 12 a 30 palabras |
| `escenas[].tomas` | en la animada | — | Qué hacen los personajes en cada toma. Sustituye a `prompt`, `imagen` y `planos` |
| `escenas[].prompt` | uno de los dos, en parallax | — | Descripción de la imagen en inglés (solo contenido, sin estilo) |
| `escenas[].imagen` | uno de los dos, en parallax | — | Imagen propia, relativa a `video/public/` |
| `escenas[].planos` | no | — | Imágenes extra dentro de la escena. Ver [Planos](#planos-dentro-de-una-escena) |
| `escenas[].planos[].desde` | sí | — | Palabra o frase del `texto`: el plano empieza cuando la voz la dice |
| `escenas[].planos[].prompt` o `.imagen` | uno de los dos | — | Como en la escena |

### Planos dentro de una escena

La imagen de la escena es su primer plano; cada elemento de `planos` añade un corte seco cuando la voz dice su `desde` (unos 120 ms antes, para que se sienta a tiempo; `estilo.narrado.planos.adelantoMs`). Sirve para contar visualmente lo que dice el texto sin partir la escena en varias. El render comprueba que cada `desde` aparezca en el texto, en orden, y que cada plano dure al menos 3 palabras (un plano más corto se ve como un parpadeo). Como tres palabras cortas pueden durar menos de un segundo, tras generar la voz vuelve a medirlo con los tiempos reales y avisa si un plano se ve menos de 1 s (`estilo.revision.planoMinSegundos`; el primero, sin contar el fundido de entrada). Cada plano con `prompt` es una imagen más que pagar.

### Animación: animada o parallax

- **`animada`** (por defecto en los tres formatos): personajes y escenario 3D con aspecto de dibujo, hechos en código, con los sonidos de lo que pasa en pantalla. Sin imágenes ni coste en fal. Un guion solo puede usar los personajes, lugares y acciones que ya existen: están en `video/src/animada/guion.ts`, y cómo escribir las `tomas`, en [la guía de la skill](../.claude/skills/crear-video/references/animada.md).
- **`parallax`**: la cámara se desplaza y el primer plano (persona u objeto cercano) se mueve distinto que el fondo, cada uno de una pieza, sin estirar caras ni manos. Las capas salen de un mapa de profundidad (Depth Anything v2 en fal, 0.001 USD por imagen, en caché). Sin `FAL_KEY` o si falla, la cámara se mueve sin separar capas. Necesita WebGL: el render usa la GPU (`angle`); en una máquina sin GPU, `REMOTION_GL=swangle`. El movimiento de cámara cambia en cada plano siguiendo un ciclo (derecha, acercar, izquierda, subir), así que dos planos seguidos nunca se mueven igual.

## Resumen de libro

Como la historia (animado por defecto, con `tomas` en cada escena), con estos campos más. Este ejemplo usa imágenes; el animado es `guiones/prueba-resumen-animada.json`:

```json
{
  "formato": "resumen",
  "idioma": "es",
  "id": "habitos-atomicos",
  "animacion": "parallax",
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
| `libro.titulo`, `libro.autor` | sí | — | Se muestran en la tarjeta de portada |
| `libro.portada` | no | — | Imagen de la portada, relativa a `video/public/` |
| `libro.intro` | sí | — | Lo que dice la voz sobre la portada |
| `capitulos[].titulo` | sí | — | Antes de cada capítulo sale una tarjeta "Capítulo N" + título, leída por la voz |
| `capitulos[].escenas` | sí | — | Igual que en la historia |

## Duración

La duración de historias y resúmenes sale del texto: con escenas de ~20 palabras (~9 s) la voz narra unas **130 palabras por minuto** (en inglés, algo más rápido). Cada signo de puntuación suma ~0,5 s y cada escena ~2 s fijos (silencios y pausa), así que muchas escenas cortas alargan el video. El render estima la duración antes de generar imágenes (español: 0,24 s por palabra + 0,51 s por signo + 2,1 s por escena) avisa si se aleja más de un 15 % de `duracionObjetivo` y dice en qué plataformas cabría cada orientación.

| Duración | Palabras | Escenas |
|---|---|---|
| 30 s | ~65 | 3–4 |
| 1 min | ~130 | 7 |
| 2 min | ~265 | 13 |
| 3 min (máximo de Instagram y Facebook en vertical) | ~400 | 20 |
| 4 min | ~530 | 27 |
| 8 min | ~1070 | 53 |

En los resúmenes, la intro y las tarjetas de capítulo también se narran.

## Música

Organízala en carpetas por ánimo y elige la carpeta en el guion:

```
musica/epica/  musica/calma/  musica/inspiradora/  musica/misterio/  musica/melancolica/
```

- **Historias y resúmenes:** las pistas de la carpeta se encadenan con un fundido de 1,5 s. La primera depende del `id`, así que un video suena igual cada vez que se renderiza y videos distintos empiezan con pistas distintas. Con una sola pista, se repite con fundido. Conviene usar pistas de 2–4 min.
- **Reels:** cada reel del lote toma la siguiente pista de la carpeta, así que un lote alterna música.
- Sin `musica` en el guion se usa toda la biblioteca.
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
| `logo` | Marca de agua | `assets/<canal>/logo.png` (el del canal del guion), arriba a la derecha (en 9:16, a 200 px del borde para librar la interfaz de las apps), 15 % del lado corto, opacidad 0,8 |
| `voz` | Voces y ritmo | `es-MX-JorgeNeural`, `en-US-ChristopherNeural`; estimación por idioma con palabras, signos y escenas, calibrada con audios reales (error < 4 %) |
| `imagenes` | Estilo de las imágenes IA | Fotografía cinematográfica cálida y cotidiana (luz dorada, poca profundidad de campo, tonos ámbar); FLUX schnell, 8 pasos, fal → Cloudflare |
| `narrado` | Historias y resúmenes | Música al 12 %, animación `animada` por defecto o `parallax` (desplazamiento 3 %, acercamiento 8 %), corte de plano 120 ms antes de su palabra, fundidos de entrada y entre pistas; efectos de transición de `sfx/` al 35 % |
| `reel` | Reels | Música `musica`, 10 s, animación `animada`; en ella la escena baja un 25 % del alto para dejar el centro a la frase |
| `plataformas` | Sufijo del nombre de cada MP4 | `yt` sin límite; `tt` vertical hasta 5 min; `ig` vertical hasta 3 min; `fb` vertical hasta 3 min y horizontal hasta 5 min |
| `audio` | Volumen final | −14 LUFS, picos a −1,5 dB |
| `revision` | Validación y revisión automática | 12–30 palabras por escena, 3 por plano (y 1 s real tras la voz), ±15 % de duración, máximo 3 líneas de subtítulo; imágenes negras, vacías o repetidas; volumen ±1 LU, tramos negros (0,5 s), congelados (3 s) y silencios (2 s); revisión visual con Claude (`claude-opus-5-5`, ~0.02 USD por hoja de contactos) |
| `borrador` | `--borrador` | Escala 0,5 (540×960 en vertical) |
| `publicacion` | `npm run publicar` | YouTube público, categoría Educación; Graph API de Facebook `v27.0`. Ver [publicar.md](publicar.md) |

## Imágenes con IA

- Las escenas con `prompt` se generan con fal.ai (de pago, saldo consultado antes de cada render) o, si no hay saldo o falla, con Cloudflare Workers AI (cuota gratis diaria). Las keys van en `.env`.
- Se guardan en caché en `video/public/escenas/<id>/` (`NN_<hash>.jpg` por escena, `NN-P_<hash>.jpg` por plano, `prof_<hash>.png` por mapa de profundidad): re-renderizar no vuelve a pagar, salvo que cambie el prompt, el personaje, el lugar, la ambientación, el estilo o la orientación.
- El estilo artístico lo añade el código: los prompts solo describen el contenido, en inglés, sin palabras de estilo (`cartoon`, `realistic`…), sin texto dentro de la imagen y sin negaciones ("without X" suele dibujar X).
- Tras generarlas y antes de pagar voz y render, se revisan: si una sale casi negra, vacía o casi idéntica a otra, el aviso nombra la escena o el plano (`3.2` = escena 3, plano 2) para cambiar su prompt. Con `--solo-imagenes` se ven todas en un mosaico.

## Idiomas y publicación en plataformas

### Cómo se hace cada idioma

Cada idioma es **un video aparte**, con su propia voz y sus subtítulos grabados en la imagen:

- **Historias y resúmenes:** un guion por idioma con el **mismo `id`** (`habitos-atomicos.json` y `habitos-atomicos-en.json`). El segundo reutiliza las imágenes del primero sin pagarlas otra vez. Salen `<id>_es_<plataformas>.mp4` y `<id>_en_<plataformas>.mp4` (en horizontal, con `_horizontal` antes de las plataformas; los resúmenes llevan siempre `_vertical` o `_horizontal`).
- **Reels:** un guion por idioma con distinto `prefijo` (`estoicismo` y `estoicismo-en`).
- La versión en inglés no dura exactamente lo mismo que la española: cada voz tiene su ritmo.

Como los subtítulos están grabados en la imagen, **no sirven** las funciones de las plataformas que añaden otra pista de audio al mismo video (las pistas de audio multilingües de YouTube, la traducción con IA de Meta): el audio cambiaría de idioma pero los subtítulos seguirían en el original y la duración no cuadraría. Sube cada idioma como un video independiente.

### Qué subir a cada plataforma

El nombre de cada MP4 ya lo dice: termina con las plataformas que admiten su orientación y su duración real, en este orden: `yt` (YouTube), `tt` (TikTok), `ig` (Instagram), `fb` (Facebook). Por ejemplo, `habitos-atomicos_es_vertical_yt_tt_ig_fb.mp4` o `habitos-atomicos_es_horizontal_yt_fb.mp4`. Los límites se ajustan en `estilo.plataformas`:

| Código | Plataforma | Vertical | Horizontal | Notas |
|---|---|---|---|---|
| `yt` | YouTube | sin límite | sin límite | Un vertical de hasta 3 min sale como Short. Studio permite traducir título y descripción |
| `tt` | TikTok | hasta 5 min | — | Admite más subiendo el archivo, pero los videos largos van solo a YouTube |
| `ig` | Instagram Reels | hasta 3 min | — | Los de más de 3 min no se recomiendan a quien no te sigue |
| `fb` | Facebook | hasta 3 min (Reel) | hasta 5 min | |

Los límites cambian a menudo: confírmalos en cada plataforma antes de planificar una serie. Todos los videos salen a −14 LUFS, el volumen que usan estas plataformas, así que no los bajan ni los suben.

### Estrategia por idioma

- **Una cuenta o canal por idioma** (recomendado). El algoritmo recibe una señal clara de idioma y cada audiencia ve solo lo suyo. Publica la misma pieza en los dos canales, cada una con su título, descripción y hashtags en su idioma.
- **Una sola cuenta con los dos idiomas:** más sencillo de gestionar, pero mezcla audiencias y suele rendir peor. Si lo haces, indica el idioma al principio del título.
- Escribe título, descripción y hashtags en el idioma del video. En YouTube puedes además añadir traducciones del título y la descripción.

### Zonas seguras en vertical

En TikTok, Reels y Shorts la interfaz tapa la parte de abajo (descripción), la columna derecha (botones) y una franja arriba (pestañas, lupa, cámara). Los subtítulos están a 380 px del borde inferior y el logo arriba a la derecha, a 200 px del borde superior, para librarlas. Se ajustan con `subtitulos.margenInferior`, `logo.posicion` y `logo.zonaSeguraVertical` en `estilo.ts` (afecta a todos los videos).
