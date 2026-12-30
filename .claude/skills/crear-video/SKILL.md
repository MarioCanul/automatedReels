---
name: crear-video
description: Crea reels de frase, historias narradas o resúmenes de libros en MisReels con el estilo único del proyecto. Úsala cuando el usuario pida un video, video animado, reel, short, historia, cuento, resumen de un libro, o imágenes de escena para un video, en español o inglés.
---

# Crear un video en MisReels

Todo video se describe con **un guion JSON en `guiones/<canal>/`** y se renderiza con `npm run render`. Nunca se escribe JSX ni CSS por video.

**Cada canal va en sus carpetas**: guiones en `guiones/entrelineas/` o `guiones/lumi/`, y todo lo producido (MP4, textos, `revision/`, `borrador/`, imágenes del canal) en `salida/<canal>/`, que el render elige según el `canal` del guion. En esta guía, `salida/` quiere decir `salida/<canal>/`.

## Reglas que no se rompen

- **No editar** `video/src/estilo.ts` ni los componentes para un video concreto. Si el usuario quiere cambiar el estilo, es un cambio global y debe pedirlo explícitamente. Excepción: dibujar en `video/src/animada/` un personaje, lugar o gesto nuevo que el usuario haya elegido añadir.
- **Los prompts de imagen describen solo el contenido** (quién, qué hace, dónde, momento del día, encuadre). El estilo artístico lo añade el código (`estilo.imagenes.prefijo/sufijo`). No escribas "cartoon", "comic", "realistic", "anime", "oil painting", nombres de artistas, de estudios ni de obras: romperían la uniformidad.
- Prompts **en inglés** (los modelos FLUX los siguen mejor), aunque la narración sea en español.
- Nada de texto dentro de las imágenes: no pidas carteles, letreros ni títulos.
- Sin personas reales identificables ni personajes con derechos de autor: crea personajes originales.

## Flujo

0. **Pregunta primero para qué canal es**, antes de cualquier otra cosa (tema, formato, guion o gasto): con la herramienta de preguntas (AskUserQuestion), una pregunta «¿Para qué canal es el video?» con una opción por canal de `estilo.canales`: **Entre Líneas** (filosofía práctica para adultos) y **Cuentos de Lumi** (cuentos infantiles, hecho para niños). No la saltes por el tema: un cuento puede ir en cualquiera de los dos. Solo omítela si el usuario ya nombró el canal en su mensaje («un cuento para Lumi», «para Entre Líneas»). El canal decide la guía, el estilo, las carpetas (`guiones/<canal>/`, `salida/<canal>/`) y la cuenta donde se publica.
   **Lee la guía del canal** antes de proponer tema, gancho o cierre, y otra vez al escribir los textos de publicación: [references/canal.md](references/canal.md) para Entre Líneas (por defecto) o [references/canal-lumi.md](references/canal-lumi.md) para el canal infantil Cuentos de Lumi. Un video de Lumi lleva `"canal": "lumi"` en el guion: así toma su logo, voz, estilo de imagen y cuenta de YouTube (`estilo.canales`); sin ese campo, es de Entre Líneas.
1. **Aclara** lo mínimo: formato (`reel`, `historia`, `resumen`), tema o libro, idiomas (`es`, `en` o ambos), **duración** (historias y resúmenes), **tono** (para elegir la música), y las orientaciones (`vertical`, `horizontal`). La **animación** no se pregunta: todo sale animado, salvo que el usuario pida imágenes (ver «Animación»). Si el usuario no da duración, propón una (1 min para historias cortas, 3–5 min para resúmenes).
   **Pregunta siempre cómo cierra el video**, también en los reels:
   - **Reflexión**: una pregunta o idea dirigida al espectador («¿estás viviendo tu vida, o la que otros esperan de ti?»).
   - **Enseñanza**: lo que el libro o la historia quiere enseñar, dicho con claridad.
   - **Sin cierre**: termina con el final de la historia.

   En un reel (1–3 frases, ~10 s) el cierre ocupa casi todo el texto: tiene que entenderse sin conocer la historia. Nombra el libro o el personaje solo si la frase se sostiene sola; si lo que el usuario quiere es contar la historia, propón una historia corta en lugar del reel. En historias y resúmenes, el cierre es la última escena (o el último capítulo) y cuenta en la duración.
2. **Prepara lo visual** antes de escribir el guion:
   - **Animada** (por defecto en los tres formatos): lee [references/animada.md](references/animada.md) y comprueba que sus personajes, lugares y gestos ya están dibujados; si falta alguno, deja elegir al usuario entre adaptar el video, dibujarlo o hacerlo en parallax.
   - **Parallax** (imágenes, si el usuario lo pide): ficha visual y storyboard de [references/prompts.md](references/prompts.md) antes de escribir un solo prompt: personajes, lugares y, en cada escena, sus momentos visuales (planos), con su tipo de plano y la luz de su emoción.
3. **Escribe el guion** en `guiones/<canal>/<id>.json` (y `guiones/<canal>/<id>-en.json` con el **mismo `id`** si va en inglés: así se reutilizan las imágenes ya generadas). Enséñaselo al usuario y espera su aprobación antes de renderizar: en parallax las imágenes cuestan dinero y en la animada cada cambio obliga a repetir el borrador.
4. **Estima y renderiza** desde `video/`:
   - Primero `npm run render -- ../guiones/<canal>/<id>.json --estimar`: valida el guion (✗ error bloquea, ⚠ aviso, ℹ info, cada uno con su campo y una sugerencia: corrige los ✗ y los ⚠ de prompts antes de seguir) e imprime la duración estimada y las imágenes por generar con su coste, sin gastar nada. Si sale un ⚠ (más de un 15 % fuera del objetivo), ajusta el texto y repite.
   - En parallax, luego `--solo-imagenes`: genera las imágenes que falten y deja un mosaico por orientación en `salida/revision/<id>_<orientacion>.jpg` (el orden de escenas sale en la consola). Ábrelo y revisa personajes, estilo y texto raro **antes** de gastar en voz y render; si una imagen falla, cambia solo su `prompt` y repite.
   - `--borrador` (siempre en la animada; en parallax, si el usuario quiere ver el ritmo antes del render final): video a media resolución en `salida/borrador/<base>.mp4` en segundos, con voz y música mezcladas, sin sufijo ni revisión. Tras generar la voz, el render avisa (⚠) de los planos que se ven menos de 1 s con los tiempos reales: aleja su `desde` o alarga ese tramo del texto.
   - Por último, el mismo comando sin opciones. Las imágenes ya están en caché (no se pagan dos veces) y la voz solo se regenera en las escenas cuyo texto cambió. `--estimar` y el render dicen en qué plataformas cabe cada orientación, y el MP4 sale con ese sufijo (ver «Nombres de salida»).
   - Tras cambiar prompts varias veces, `--limpiar` borra de la caché las imágenes que ya no usa ningún guion con ese `id`.
5. **Revisa** antes de entregar. El render ya revisa cada video y lo resume en la consola: imágenes negras, vacías o repetidas (antes de la voz), subtítulos demasiado largos, formato, duración, volumen, tramos negros, imagen congelada, silencios y, con credenciales de Claude, una revisión visual de las hojas de contactos. Lee `salida/revision/<base>.json` y abre sus hojas (`<base>_hoja_NN.jpg`, un fotograma cada ~8 s): comprueba que los subtítulos no tapen nada importante, los cortes entre escenas y las tarjetas. Si una imagen falla, cambia solo su `prompt` y vuelve a renderizar; para revisar MP4 ya hechos sin renderizar, `--revisar`. El ritmo, la pronunciación y la mezcla solo se juzgan **en movimiento y con sonido**: pide al usuario que vea el video en el teléfono (subtítulos tapados por la app, nombres mal pronunciados, música que satura en altavoces pequeños).
   - **Tras cambiar `estilo.ts` o un componente de `video/src/`**, antes de cualquier video nuevo: `npm run render -- ../guiones/prueba-estres.json --borrador`. Es un clip de 15 s con los casos incómodos (nombres náhuatl, corte de plano a mitad de frase, palabras largas en subtítulos, parallax); sus imágenes ya están en caché, así que no cuesta nada.
6. **Textos para publicar**: escribe `salida/<id>_<idioma>_publicacion.md` (uno por idioma, que sirve para todas las orientaciones; en los reels, uno por reel: `<prefijo>_01_<idioma>_publicacion.md`) en el idioma del video, con una sección **solo para cada plataforma del sufijo** de sus MP4, en el mismo orden:
   - **YouTube** (`yt`): título de hasta 70 caracteres (gancho primero, sin clickbait falso), descripción de 2–4 frases y 3–5 hashtags; en el vertical, añade `#Shorts`.
   - **TikTok** (`tt`) e **Instagram** (`ig`): un pie de 1–3 frases que abra con el gancho, una pregunta para comentarios y 5–8 hashtags (mezcla amplios y de nicho).
   - **Facebook** (`fb`): un pie de 2–3 frases más conversacional, una pregunta para comentarios y 2–4 hashtags.
   - En los resúmenes, menciona libro y autor, y aclara que es un resumen con ideas propias, no el texto original.
   - Formato de títulos, hashtags y aviso de IA: sección «Textos de publicación» de [references/canal.md](references/canal.md).
   - `npm run publicar` lee este archivo: cada red va bajo `## YouTube`, `## TikTok`, `## Instagram` o `## Facebook`. En YouTube, una línea `**Título:** …` y, debajo de una línea `**Descripción:**`, la descripción completa (con el aviso de IA y los hashtags). En Facebook, la sección entera es el texto que se publica.
7. **Entrega** las rutas de `salida/` (videos y textos) y lo que revisaste.
8. **Publica** solo cuando el usuario lo pida («súbelo», «publícalo»): desde `video/`, `npm run publicar -- ../guiones/<canal>/<id>.json` (vista previa, sin publicar). Si no hay ✗, repite con `--confirmar` en el mismo turno, porque la orden del usuario ya es la confirmación, y entrega los enlaces. Si pide una hora («prográmalo para mañana a las 9»), añade `--programar=AAAA-MM-DDTHH:MM` (hora local del equipo; Facebook se omite) y, si quiere una sola versión, `--orientacion=vertical`; de un lote de reels, `--reel=N` elige uno, para programar cada uno en su día. Sube a YouTube y Facebook según el sufijo del MP4; TikTok e Instagram se suben a mano. Si una red sale «omitido, faltan…», remite a [docs/publicar.md](../../../docs/publicar.md). Recuerda que en YouTube el video queda privado hasta que el proyecto de Google pase la auditoría.

## Nombres de salida

Cada MP4 termina con las plataformas que admiten su orientación y su **duración real**, separadas por `_` en este orden: `yt` (YouTube), `tt` (TikTok), `ig` (Instagram), `fb` (Facebook). Los límites están en `estilo.plataformas`:

| | Vertical | Horizontal |
|---|---|---|
| `yt` | sin límite (hasta 3 min sale como Short) | sin límite |
| `tt` | hasta 5 min | — |
| `ig` | hasta 3 min | — |
| `fb` | hasta 3 min (Reel) | hasta 5 min |

Ejemplos: un reel → `estoicismo_01_yt_tt_ig_fb.mp4`; un resumen de 2:30 → `<id>_es_vertical_yt_tt_ig_fb.mp4` y `<id>_es_horizontal_yt_fb.mp4`; más de 5 min → solo `_yt`. Al volver a renderizar se sustituye la versión anterior aunque cambie el sufijo.

## Formatos

### Reel de frase (`formato: "reel"`)
**Animado** (por defecto): cada frase lleva `tomas`, sin `desde` (no hay voz: se reparten la duración a partes iguales).
```json
{"formato": "reel", "idioma": "es", "prefijo": "estoicismo", "musica": "musica/calma", "duracion": 10,
 "items": [
   {"texto": "No puedes controlar la tormenta, pero sí cómo navegas.",
    "tomas": [
      {"lugar": "tormenta", "plano": "general", "enfoca": "Barco", "acciones": [{"quien": "Barco", "hace": "flotar", "en": "altaMar"}]},
      {"lugar": "amanecer", "plano": "general", "enfoca": "Barca", "acciones": [{"quien": "Barca", "hace": "navegar", "en": "altaMar", "hasta": "haciaElSol"}, {"quien": "Zenon", "hace": "contemplar", "en": "altaMar"}]}]}
 ]}
```
**Con imágenes** (`"animacion": "parallax"`): cada frase lleva `prompts`.
```json
{"formato": "reel", "idioma": "es", "prefijo": "estoicismo", "musica": "musica/calma",
 "duracion": 10, "animacion": "parallax",
 "ambientacion": "a quiet coastal town today, soft natural light",
 "personajes": {"Elena": "a woman in her thirties, long dark curly hair, olive green raincoat"},
 "items": [
   {"texto": "...", "prompts": ["wide shot of {Elena} small in the lower third, walking along a stormy shore, wide empty grey sky above", "..."]},
   {"texto": "...", "prompts": ["...", "...", "..."], "musica": "musica/inspiradora/pista.mp3"}
 ]}
```
Un MP4 por item: `salida/<prefijo>_NN_<plataformas>.mp4`, de `duracion` segundos (por defecto `estilo.reel.duracion`, 10). Sin voz: la frase sobre **2 o 3 tomas o imágenes** (`tomas` o `prompts`, de 1 a 4) que se reparten el tiempo con cortes secos. Lo que se ve cuenta la **sensación** de la frase con una escena concreta (ver «Ideas abstractas» en [references/prompts.md](references/prompts.md)), no la ilustran palabra por palabra.

- **Textos cortos**: 1 a 3 frases breves (hasta ~25 palabras). Una frase larga tapa la imagen y no se alcanza a leer en 10 s.
- **El centro, libre para el texto**: la frase va centrada. En la animada la escena ya baja sola en el cuadro: usa `general`, porque en un plano más corto la frase cae sobre la cara. Con imágenes, el sujeto, en el tercio inferior o a un lado, con cielo, pared o espacio vacío arriba y al centro (ver «Reels» en [references/prompts.md](references/prompts.md)).
- Con una carpeta de música, cada item toma la siguiente pista, así el lote no repite; un item puede fijar la suya.

### Historia (`formato: "historia"`)
**Animada** (por defecto): cada escena lleva `texto` y `tomas`, sin imágenes. Ejemplo y campos en [references/animada.md](references/animada.md).

**Con imágenes** (`"animacion": "parallax"`):
```json
{
  "formato": "historia", "idioma": "es", "id": "el-ultimo-soldado",
  "duracionObjetivo": 60, "musica": "musica/epica",
  "animacion": "parallax",
  "ambientacion": "overgrown post-apocalyptic jungle, ruins of a modern city, humid air, late 21st century",
  "personajes": {"Marco": "a rugged man in his fifties, short grey hair, grey stubble beard, scar over left eyebrow, olive green headband, sleeveless black tactical vest, bandaged forearms"},
  "lugares": {"Refugio": "a collapsed concrete subway entrance covered in vines, a rusted metal gate"},
  "escenas": [
    {"texto": "Marco llevaba tres días sin dormir, hasta que oyó un ruido detrás del refugio.",
     "prompt": "medium shot of {Marco} sitting exhausted against a giant tree root at night, eyes half closed, low-key light with deep shadows, cool tones",
     "planos": [{"desde": "oyó un ruido", "prompt": "close-up of {Marco} turning his head sharply, eyes wide, low-key light with deep shadows"},
                {"desde": "detrás del refugio", "prompt": "wide shot of {Refugio} in the dark, leaves moving, cold dim bluish light"}]}
  ]
}
```
`planos` (opcional) añade imágenes dentro de la escena: cada una entra con un corte cuando la voz dice su `desde` (copiado literal del texto). Ver «Storyboard» en [references/prompts.md](references/prompts.md). `lugares` funciona como `personajes`.
`"ambiente": "luciernagas"` (opcional, por escena) pone luciérnagas que flotan y laten sobre todos sus planos, sin coste. Solo en escenas de noche o atardecer con fondo oscuro: sobre fondos claros casi no se ven. Encaja sobre todo en Cuentos de Lumi.
`orientaciones` es opcional (por defecto `["vertical"]`). Salida: `salida/<id>_<idioma>_<plataformas>.mp4` y, en horizontal, `salida/<id>_<idioma>_horizontal_<plataformas>.mp4`. El número de escenas sale de la duración (ver «Duración»); de 1 a 3 frases de narración por escena.

### Resumen de libro (`formato: "resumen"`)
Las escenas de cada capítulo son como las de la historia: con `tomas` (animado, por defecto) o, con `"animacion": "parallax"`, con `prompt`. La portada y las tarjetas son iguales en los dos.
```json
{
  "formato": "resumen", "idioma": "es", "id": "habitos-atomicos",
  "orientaciones": ["vertical", "horizontal"],
  "duracionObjetivo": 240, "musica": "musica/inspiradora",
  "libro": {"titulo": "...", "autor": "...", "portada": "escenas/habitos-atomicos/portada.jpg", "intro": "..."},
  "capitulos": [{"titulo": "...", "escenas": [{"texto": "...", "tomas": [{"lugar": "portico", "plano": "general", "enfoca": "Zenon", "acciones": [{"quien": "Zenon", "hace": "hablar", "en": "columnata"}]}]}]}]
}
```
Antes de cada capítulo se añade sola una tarjeta ("Capítulo N" + título) que la voz lee. `portada` es opcional: es una imagen que aporta el usuario, colocada en `video/public/`. Salida: `salida/<id>_<idioma>_<orientacion>_<plataformas>.mp4`. De 3 a 7 capítulos, de 2 a 5 escenas por capítulo (ajústalo a la duración). Resume las ideas con tus palabras: no copies párrafos del libro.

En parallax, una escena puede llevar `imagen` (ruta en `video/public/`) en lugar de `prompt`.

## Animación

Solo hay dos modos, y los dos valen para reels, historias y resúmenes:

- **`"animada"`** (por defecto): personajes y escenario 3D dibujados en código que se mueven de verdad, con sus propios sonidos y sin coste en fal. Cada escena (o frase de un reel) necesita `tomas`: [references/animada.md](references/animada.md).
- **`"parallax"`** (si el usuario pide imágenes o la animada no puede contarlo): imágenes generadas con efecto 2.5D por capas. La cámara se desplaza y el primer plano (la persona) se mueve contra el fondo, cada uno de una pieza, sin deformar caras ni manos. Usa un mapa de profundidad de cada imagen (Depth Anything en fal, ~0.001 USD por imagen, en caché); sin `FAL_KEY` la cámara se mueve sin capas. La trayectoria cambia en cada plano (derecha, acercar, izquierda, subir). Funciona mejor con prompts que separan primer plano y fondo (`medium shot` con el personaje delante y el lugar detrás, o `wide shot` con capas de paisaje). El corte entre capas sigue la silueta; para que no se rasguen caras ni objetos, sigue las reglas de parallax de [references/prompts.md](references/prompts.md) (nada entre la cámara y el sujeto, lo que sostiene pegado al cuerpo). Al revisar un video con parallax, mira los fotogramas de los planos con caras y luces cerca del borde del sujeto.

## Duración

La duración sale de lo largo que sea el texto narrado. Calcúlala al escribir y ponla en `duracionObjetivo` (segundos): el render la comprueba antes de generar imágenes.

- Ritmo real: **~130 palabras/min** con escenas de ~20 palabras (en inglés, algo más rápido). Cada signo de puntuación suma ~0,5 s de pausa y cada escena ~2 s fijos (silencios y pausa): muchas escenas cortas o frases muy cortadas alargan el video más de lo que dicen sus palabras. `--estimar` hace la cuenta exacta (`estilo.voz.estimacion`, error real por debajo del 4 %).
- Escenas de **unos 9 s ≈ 20 palabras** (entre 12 y 30): es lo que dura cada audio de voz. Dentro de cada escena, los **planos** cambian la imagen cada 1,5–3 s (ver «Storyboard»).
- En los resúmenes, la intro y cada tarjeta de capítulo también se narran: cuéntalas.

| Duración | Palabras (es) | Escenas de ~9 s |
|---|---|---|
| 30 s | ~65 | 3–4 |
| 1 min | ~130 | 7 |
| 2 min | ~265 | 13 |
| 3 min (máximo de Instagram y Facebook en vertical) | ~400 | 20 |
| 4 min | ~530 | 27 |
| 8 min | ~1070 | 53 |

Coste orientativo: un video animado no gasta en fal. En parallax, cada `prompt` (de escena o de plano) es una imagen por orientación (0.003 USD en fal, +0.001 del mapa de profundidad). Una historia de 45 s con 18 planos en las dos orientaciones son 36 imágenes, unos 0.15 USD. Un resumen de 4 min en las dos orientaciones con planos cada ~2,5 s ronda las 190 imágenes, unos 0.75 USD.

## Música

Se elige por **carpeta de ánimo**, no por archivo: `musica/<animo>/` (fuera de git; la rellena el usuario).

- Antes de elegir, mira qué hay: `ls ../musica` desde `video/`. Usa solo carpetas que existan.
- Elige el ánimo según el tono del guion: `epica` (aventura, batallas), `calma` (reflexión, estoicismo), `inspiradora` (superación, finales), `misterio` (suspense), `melancolica` (pérdida, nostalgia)… Los nombres son los que tenga el usuario.
- Historias y resúmenes: de la carpeta se **encadenan varias pistas** con fundido cruzado, empezando por una que depende del `id` (el mismo video suena igual al re-renderizarlo; videos distintos empiezan con pistas distintas). Si solo hay una, se repite con fundido.
- En una serie de videos seguidos, alterna carpetas cuando el tono lo permita.
- Sin `musica` en el guion se usa toda la biblioteca (`musica/`).
- Si el usuario necesita música: pistas sin derechos de 2–4 min (Pixabay Music, YouTube Audio Library); la licencia la revisa él.
- **Efectos de transición** (historias y resúmenes): suenan solos al empezar cada escena con imágenes desde `sfx/escena/` y cada tarjeta de capítulo desde `sfx/capitulo/` (`estilo.narrado.sfx`). No van en el guion. Si la carpeta no existe, el video sale sin efectos. Si el usuario los necesita: efectos cortos (0,3–1 s, un whoosh suave) sin derechos.

## Imágenes de escena

Para todo lo que va en parallax, **lee [references/prompts.md](references/prompts.md)** antes de escribir la ficha visual y los prompts: ficha visual, cómo escribir prompts, ejemplos y proveedores de imágenes.
