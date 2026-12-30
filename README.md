# MisReels

Fábrica de videos para redes sociales con un **estilo único**. Desde un guion JSON genera:

- **Reels de frase** (9:16): 2–3 tomas que transmiten la sensación de la frase, con cortes secos, música, frase con contorno y sombra, logo. Un MP4 por frase.
- **Historias narradas** (9:16 y/o 16:9): voz, subtítulos palabra por palabra y música de fondo.
- **Resúmenes de libros** (9:16 y/o 16:9): lo mismo que las historias, más portada y tarjetas de capítulo.

Los tres son **animados** por defecto (personajes y escenario 3D hechos en código, sin imágenes que pagar); con `"animacion": "parallax"` usan imágenes IA en 2.5D.

Campos de cada guion, duración, música y configuración global: [docs/tipos-de-video.md](docs/tipos-de-video.md).

En español e inglés (un guion por idioma con el mismo `id`). Construido con [Remotion](https://www.remotion.dev/) 4.0.549 (React/TypeScript), voz con [edge-tts](https://github.com/rany2/edge-tts), imágenes FLUX vía fal.ai o Cloudflare Workers AI y mapas de profundidad (parallax) con Depth Anything v2 en fal.

## Requisitos

- Node.js 22.18 o superior (ejecuta `.ts` directamente)
- ffmpeg en el PATH (normalización de audio y revisión)
- Python 3.13 (para la voz)

## Instalación

```bash
cd video && npm install && cd ..
python -m venv venv
./venv/Scripts/python.exe -m pip install -r requirements.txt
```

En Windows, enlaza las carpetas de medios dentro de `video/public/` (PowerShell, desde `video/`; `sfx` es opcional):

```powershell
foreach ($d in "musica","assets","sfx") { New-Item -ItemType Junction -Path "public\$d" -Target "..\$d" }
```

Si borras una carpeta enlazada, borra también su junction (`cmd /c rmdir public\sfx`): una junction rota hace fallar el render.

### Credenciales

Copia `.env.example` como `.env` (está en `.gitignore`; `npm run render` y `npm run publicar` lo cargan solos). Las variables del entorno del sistema tienen prioridad.

| Variable | Para qué |
|---|---|
| `FAL_KEY` | Imágenes y parallax con fal.ai (de pago, ~$0.003 por imagen) |
| `FAL_BILLING_KEY` | Opcional: consulta el saldo de fal antes de generar; si no alcanza, usa Cloudflare |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` | Imágenes con Cloudflare Workers AI (cuota gratis diaria) |
| `ANTHROPIC_API_KEY` | Opcional: revisión visual de cada video con Claude (o `ant auth login`) |
| `YOUTUBE_*`, `FACEBOOK_*` | Publicación: ver [docs/publicar.md](docs/publicar.md) |

Los videos animados no usan imágenes. Para los de parallax hace falta al menos un proveedor. Sin `FAL_KEY`, el parallax mueve la cámara sin separar capas.

## Uso

1. Pon tus medios: música por ánimo en `musica/<animo>/` (por ejemplo `musica/epica/`, `musica/calma/`; pistas de 2–4 min), efectos en `sfx/` y el logo de cada canal en `assets/<canal>/logo.png` (`estilo.canales`). En el guion, `musica` puede ser una carpeta: los narrados encadenan sus pistas con fundido y los reels alternan pistas.
2. Escribe un guion en `guiones/<canal>/` (`entrelineas` o `lumi`; los de prueba están en `guiones/`. Ejemplos: `ejemplo-reels.json`, `prueba-historia.json`, `prueba-resumen.json`).
3. Desde `video/`, estima, revisa las imágenes y renderiza:

```bash
npm run render -- ../guiones/<guion>.json --estimar        # duración, imágenes por generar y coste; no gasta nada
npm run render -- ../guiones/<guion>.json --solo-imagenes  # genera las imágenes y un mosaico en salida/revision/
npm run render -- ../guiones/<guion>.json                  # voz, render, audio a −14 LUFS y revisión
npm run render -- ../guiones/<guion>.json --borrador       # rápido a media resolución en salida/borrador/, para ver ritmo y mezcla
npm run render -- ../guiones/<guion>.json --revisar        # vuelve a revisar los MP4 ya hechos
npm run render -- ../guiones/<guion>.json --limpiar        # borra imágenes en caché que ya nadie usa
```

Antes de gastar, el render valida el guion (esquema, recursos, prompts, duración frente a `duracionObjetivo`) y se detiene si hay errores. Los videos quedan en `salida/<canal>/` con un sufijo de las plataformas que admiten su duración (`_yt_tt_ig_fb`); la revisión automática (imágenes negras o repetidas, formato, volumen, tramos negros, congelados o silenciosos y, con Claude, revisión visual) deja su informe en `salida/<canal>/revision/`.

### Escenas con varios planos

En historias y resúmenes, una escena puede cambiar de imagen cuando la voz dice una palabra:

```json
{"texto": "Abrió la caja. Dentro había una carta.", "prompt": "...", "planos": [{"desde": "Dentro", "prompt": "..."}]}
```

`personajes` y `lugares` son fichas reutilizables: `{Nombre}` en un prompt se sustituye por su descripción.

### Publicar

`npm run publicar -- ../guiones/<guion>.json` muestra una vista previa; con `--confirmar` sube a YouTube y Facebook (Reel si es vertical de 3 a 90 s). Lo publicado se anota para no repetirlo. Configuración única: [docs/publicar.md](docs/publicar.md).

### Con Claude Code

Basta con pedir el video ("haz un resumen de *Meditaciones* en vertical y horizontal"): la skill `crear-video` escribe el guion, te lo enseña, renderiza y revisa el resultado.

## Desarrollo

```bash
npm run studio      # previsualizar composiciones
npm run typecheck
npm test            # proveedores, recursos, validación, planos, redes y revisión (sin red)
npm run render -- ../guiones/prueba-estres.json --borrador  # 15 s con los casos incómodos, tras tocar estilo o componentes
```

Revisa los borradores en el teléfono y con sonido: el ritmo, la pronunciación y la mezcla no se ven en capturas.

## Estilo

Todo el aspecto (fuente, colores, subtítulos, tarjetas, logo, voces, estilo de las imágenes IA, parallax, volumen, umbrales de revisión) está en `video/src/estilo.ts`. Un cambio ahí afecta a todos los videos; los guiones solo aportan contenido.

## Estructura

```
MisReels/
├── guiones/            # un JSON por video o lote
├── video/              # proyecto Remotion
│   ├── src/            # estilo.ts, esquema.ts, Root.tsx, Reel, Narrado, planos y componentes
│   ├── scripts/        # render, validar, plan, imagenes, recursos, revision, publicar, redes y voz.py
│   └── public/         # enlaces a medios + voz e imágenes generadas (no versionado)
├── docs/               # tipos de video y publicación
├── assets/             # fuentes (versionadas) y logo
├── musica/  sfx/        # medios de entrada (no versionados)
└── salida/<canal>/     # videos, textos de publicación, revisiones e imágenes del canal (no versionado)
```
