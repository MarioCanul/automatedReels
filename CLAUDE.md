# CLAUDE.md

Guía para Claude Code (claude.ai/code) al trabajar en este repositorio.

## Qué es

Fábrica de videos para redes sociales hecha con **Remotion 4.0.549** (React/TypeScript) en `video/`. A partir de un **guion JSON** en `guiones/` genera tres formatos con un **estilo único**:

- **Reel de frase** (`formato: "reel"`): 2–3 imágenes IA que transmiten la sensación de la frase, con cortes secos (zoom o parallax) + música + frase con contorno y sombra + logo. Sin voz. Un MP4 por frase.
- **Historia narrada** (`formato: "historia"`): escenas con imagen (efecto Ken Burns o parallax 2.5D), voz, subtítulos palabra por palabra y música baja, en 9:16 y/o 16:9.
- **Resumen de libro** (`formato: "resumen"`): igual que la historia, más portada y tarjetas de capítulo, en 9:16 y/o 16:9.

Español e inglés: un guion por idioma con el mismo `id`.

**Para pedir un video, usar siempre la skill `.claude/skills/crear-video`** (formatos de guion, prompts y revisión). Lo primero es preguntar con AskUserQuestion para qué canal es (Entre Líneas o Cuentos de Lumi), salvo que el usuario ya lo haya dicho. La skill `.claude/skills/remotion-best-practices` (de terceros, fijada a la versión 4.0.549; no editarla) es solo para cambiar composiciones o componentes de `video/src/`: ignorar sus pasos de "crear video" y "render".

## Comandos

Desde `video/`:

```bash
npm install
npm run render -- ../guiones/ejemplo-reels.json   # reels: un MP4 por item en salida/
npm run render -- ../guiones/prueba-historia.json # historia: genera voz y renderiza
npm run render -- ../guiones/prueba-resumen.json  # resumen en vertical y horizontal
npm run render -- ../guiones/<guion>.json --estimar # solo duración, imágenes por generar y coste: no gasta nada
npm run render -- ../guiones/<guion>.json --solo-imagenes # genera las imágenes y un mosaico en salida/revision/, sin voz ni render
npm run render -- ../guiones/<guion>.json --limpiar # borra de la caché las imágenes que ya no usa ningún guion con ese id
npm run render -- ../guiones/<guion>.json --revisar # revisa los MP4 ya existentes sin volver a renderizar
npm run render -- ../guiones/<guion>.json --borrador # rápido a media resolución en salida/borrador/, sin revisión (estilo.borrador)
npm run render -- ../guiones/prueba-estres.json --borrador # prueba de estrés de 15 s: tras cambiar estilo.ts o componentes
npm run publicar -- ../guiones/<guion>.json [--confirmar] [--programar=AAAA-MM-DDTHH:MM] [--orientacion=vertical] # sube a YouTube y Facebook (sin --confirmar, solo vista previa; --programar: YouTube a esa hora local, sin Facebook); configuración en docs/publicar.md
npm run estadisticas [-- --canal=lumi]            # vistas, likes y comentarios de cada video del canal de YouTube (permiso de --autorizar-youtube [--canal=lumi])
npm run studio                                    # previsualizar
npm run typecheck
npm test                                          # proveedores, recursos, validación, planos, redes y revisión (sin red; la de imágenes usa ffmpeg)
npx remotion still Reel salida.png --frame=60     # fotograma para revisión
```

Requisitos: Node 22.18+ (ejecuta `.ts` directamente), ffmpeg en el PATH (normalización de audio) y el `venv/` de Python con edge-tts (`python -m venv venv` y `./venv/Scripts/python.exe -m pip install -r requirements.txt`).

## Arquitectura

- `video/src/estilo.ts` — **estilo único** de todos los videos: fuente, texto, subtítulos, tarjetas, logo, voces, estilo de imagen, volumen. Las composiciones solo leen valores de aquí; no cambiarlo sin pedido explícito.
- Canales (`estilo.canales`): el guion elige `"canal"` (`entrelineas` por defecto, o `lumi`, el infantil). Cada canal pone su nombre (subtítulos que no se parten), logo, voz, estilo de imagen (prefijo y sufijo de los prompts: la caché de imágenes no se mezcla) y cuenta de YouTube (permiso en `.env` según `youtube.token`, categoría y «hecho para niños»). La guía de cada canal está en la skill `crear-video` (`references/canal.md` y `references/canal-lumi.md`).
- `video/src/esquema.ts` — esquemas zod de los guiones y de las props. Un video se describe con JSON, nunca con JSX por video; si no valida, no se renderiza.
- `video/src/Root.tsx` — composiciones `Reel`, `Narrado` (9:16) y `NarradoHorizontal` (16:9). Su `calculateMetadata` calcula la duración: el reel dura `duracion` (`estilo.reel.duracion`) y reparte sus imágenes a partes iguales; las narradas miden cada MP3 de voz y cada pista de música, y cargan sus subtítulos.
- `video/scripts/recursos.ts` — `musica` acepta un archivo o una carpeta (`musica/<animo>/`): de una carpeta, los narrados encadenan sus pistas con fundido cruzado (rotadas según el `id`) y cada reel del lote toma la siguiente pista. También estima la duración con palabras, signos de puntuación y escenas (`estilo.voz.estimacion`, por idioma, calibrado con audios reales): el render avisa antes de generar imágenes si se aleja más de un 15 % de `duracionObjetivo`. `plataformasPara` da el sufijo de plataformas del nombre de cada MP4 (`_yt_tt_ig_fb`; límites por orientación y duración en `estilo.plataformas`). `ambientacion` (por guion) se añade a todos los prompts de ese video.
- Subtítulos: `Subtitulos.tsx` agrupa por frase y nunca parte entre dos páginas el nombre del canal (`estilo.canales.<canal>.nombre`), que `src/frases.ts` → `unirFrases` convierte en un solo token.
- `video/src/Reel.tsx` (cada imagen en su `Sequence`, con el `Imagen` de `Narrado.tsx`), `video/src/Narrado.tsx` y `video/src/componentes/` (`TextoFrase` con autoajuste, `Subtitulos`, `EscenaImagen`, `EscenaParallax`, `Tarjeta`, `Logo`).
- Parallax (`"animacion": "parallax"` en historias, resúmenes y reels; por defecto `estilo.narrado.animacion` y `estilo.reel.animacion`): `EscenaParallax` dibuja la imagen con WebGL2 en dos capas rígidas (primer plano y fondo, sin estirar caras ni manos): la máscara sale del mapa de profundidad cortando en el valle más profundo del histograma (`umbralValle`, primer plano entre el 15 % y el 85 %), dilatada y suavizada (`src/componentes/mascara.ts`): así el corte sigue siluetas y no parte una cara o un objeto que estén a dos profundidades, como pasaba con Otsu; el mapa lo da `imagenes.ts` → `generarProfundidad` (Depth Anything v2 en fal, caché `escenas/<id>/prof_<hash>.png` por contenido de la imagen). Sin `FAL_KEY` o si falla, la cámara se mueve sin capas. El render activa WebGL en Chrome (`estilo.narrado.parallax.gl`, `angle`; se fuerza con `REMOTION_GL`, p. ej. `swangle` sin GPU). Ajustes (desplazamiento, zoom, foco, máscara, movimientos de cámara) en `estilo.narrado.parallax`.
- Planos (`"planos": [{"desde": "...", "prompt": "..."}]` en una escena): imágenes extra dentro de la escena, cada una con corte seco cuando la voz dice su `desde` (`src/planos.ts` → `cortesDe`, con los tiempos por palabra de edge-tts y `estilo.narrado.planos.adelantoMs`). Imágenes `NN-P_<hash>.jpg`; en parallax, el movimiento de cámara avanza por plano en todo el video (`Narrado.tsx`), así que dos planos seguidos nunca se mueven igual; la revisión nombra cada plano como `3.2` (escena 3, plano 2). `validar.ts` comprueba que cada `desde` esté en el texto y deje tiempo al plano anterior; tras la voz, `render.ts` mide cada plano con los tiempos reales (`duracionesPlanos`, sin el fundido de entrada) y avisa si dura menos de `estilo.revision.planoMinSegundos`. `lugares` son fichas como `personajes` (`{Taller}` en un prompt).
- `video/scripts/validar.ts` — `validarGuion`: reglas previas al gasto (esquema, recursos, proveedores, prompts con estilo, texto o negaciones, `{Nombre}` sin definir, palabras por escena, duración frente a objetivo, guion hermano con otra ambientación). Cada problema lleva nivel (error/aviso/info) y la ruta del campo (`capitulos.1.escenas.0.prompt`). Umbrales en `estilo.revision`.
- `video/scripts/plan.ts` — escenas (`escenasReel` convierte cada item de un reel en una escena con sus `prompts` como planos, y `fuenteReel` usa el `prefijo` como `id` de la caché), orientaciones, nombres de salida y `planificar` (duración, imágenes nuevas y en caché, coste, plataformas, miniaturas) sin generar nada.
- `video/scripts/revision.ts` — revisión automática: imágenes (negras, vacías, casi idénticas por aHash), técnica del MP4 con ffmpeg (formato, duración, LUFS y pico, tramos negros, congelados y silencios, sin contar portada y tarjetas) y visual con Claude (`@anthropic-ai/sdk`, hojas de contactos; se omite sin `ANTHROPIC_API_KEY` ni `ant auth login`). Deja `salida/revision/<base>.json` y sus hojas.
- `video/scripts/estadisticas.ts` — lee el canal con el mismo OAuth (`youtube.readonly`, que pide `--autorizar-youtube` junto a la subida): lista de subidas y vistas, likes, comentarios, duración y privacidad de cada video, ordenados por vistas.
- `video/scripts/publicar.ts` y `redes.ts` — publicación con las API oficiales (solo `fetch`): YouTube (subida reanudable, OAuth de escritorio con refresh token en `.env`, que guarda `--autorizar-youtube`) y Facebook (Reel si es vertical de 3 a 90 s, si no video de la página, con token de página). Textos de `salida/<…>_publicacion.md` y redes según el sufijo del MP4; lo publicado se anota en `salida/<base>_publicado.json` para no repetir. Ajustes en `estilo.publicacion`.
- `video/scripts/render.ts` — orquestador: valida el guion, resuelve imágenes, genera voz, renderiza, normaliza el audio con `loudnorm` de ffmpeg (`estilo.audio`) y nombra cada MP4 con las plataformas que admiten su duración real (sustituye la versión anterior). Si un video del lote falla, sigue con los demás. Tras normalizar, revisa cada MP4 (`revision.ts`); los subtítulos de más de `estilo.revision.maxLineasSubtitulo` líneas llegan como `[aviso]` del navegador.
- `video/scripts/voz.py` — edge-tts. Los tiempos por palabra vienen del propio TTS, **sin Whisper**. Deja MP3 + JSON (`Caption[]`) en `video/public/generado/<id>_<idioma>/`, más un `.clave` (hash de texto, voz y velocidad) para no regenerar escenas sin cambios; reintenta 3 veces si edge-tts falla.
- `video/scripts/imagenes.ts` — escena con `prompt` → cadena de proveedores (`estilo.imagenes.proveedores`: fal → Cloudflare Workers AI). Credenciales (`FAL_KEY`, `FAL_BILLING_KEY` opcional, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`) en `.env` de la raíz (ignorado por git; plantilla en `.env.example`, lo carga `npm run render` con `--env-file-if-exists`) o en el entorno del sistema, que tiene prioridad. Nunca leer ni mostrar los valores de `.env`. Una vez por render, `prepararProveedores` consulta el saldo de fal (`GET https://api.fal.ai/v1/account/billing?expand=credits`, con `FAL_BILLING_KEY`, preset BILLING) y, si no cubre las imágenes que faltan más `estilo.imagenes.reservaFal`, salta fal. Un 401, 402 o 403 desactiva ese proveedor el resto del render. El primer proveedor que genera una imagen queda fijado para todo el render: si luego falla, el render para en vez de mezclar estilos. Las peticiones a fal tienen tiempo máximo y reintentan red, 429 y 5xx (`estilo.imagenes.reintentosFal`). El estilo artístico fijo (`estilo.imagenes`) se añade a todos los prompts; `{Nombre}` se sustituye por `personajes[Nombre]`. Caché en `video/public/escenas/<id>/NN_<hash>.jpg`: el hash cubre prompt, estilo y tamaño.

## Convenciones

- **Código, comentarios y mensajes en español.**
- Un ajuste nuevo va en `estilo.ts` (o en el esquema, si es por video), nunca como valor fijo en un componente.
- `video/public/` no se versiona: contiene junctions de Windows a `assets/`, `musica/` y `sfx/` (opcional), más lo generado (`generado/`, `escenas/`). En un clon nuevo, recrear las junctions con PowerShell desde `video/`:
  `foreach ($d in "musica","assets","sfx") { New-Item -ItemType Junction -Path "public\$d" -Target "..\$d" }`
- Si se borra una carpeta enlazada (p. ej. `sfx/`), borrar también su junction desde `video/` (`cmd /c rmdir public\sfx`): una junction rota hace fallar el bundle de Remotion.
- Medios (`musica/`, `sfx/`, `salida/`, `assets/` salvo `assets/fonts/`) fuera de git.
- **Todo va separado por canal**: guiones en `guiones/<canal>/` (los de prueba, en `guiones/`), lo producido en `salida/<canal>/` (MP4, `_publicacion.md`, `_publicado.json`, `revision/`, `borrador/` y `canal/` con logo y banner) y el logo del video en `assets/<canal>/logo.png`. La carpeta de salida la decide el `canal` del guion; en este documento, `salida/` quiere decir `salida/<canal>/`.
- Rutas de imagen y audio en guiones y props: relativas a `video/public/`.
