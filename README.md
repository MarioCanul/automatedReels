# MisReels

Fábrica de videos para redes sociales con un **estilo único**. Desde un guion JSON genera:

- **Reels de frase** (9:16): fondo de video, música, frase con contorno y sombra, logo.
- **Historias narradas** (9:16): imágenes por escena, voz, subtítulos palabra por palabra, música de fondo.
- **Resúmenes de libros** (9:16 y/o 16:9): lo mismo que las historias, más portada y títulos de capítulo.

Campos de cada guion, duración, música, fondos y configuración global: [docs/tipos-de-video.md](docs/tipos-de-video.md).

En español e inglés. Construido con [Remotion](https://www.remotion.dev/) (React/TypeScript), voz con [edge-tts](https://github.com/rany2/edge-tts) e imágenes FLUX vía fal.ai o Cloudflare Workers AI.

## Requisitos

- Node.js 22.18 o superior
- ffmpeg en el PATH
- Python 3.13 (para la voz)

## Instalación

```bash
cd video && npm install && cd ..
python -m venv venv
./venv/Scripts/python.exe -m pip install -r requirements.txt
```

En Windows, enlaza las carpetas de medios dentro de `video/public/` (PowerShell, desde `video/`):

```powershell
foreach ($d in "fondos","musica","assets") { New-Item -ItemType Junction -Path "public\$d" -Target "..\$d" }
```

Para generar imágenes con IA, copia `.env.example` como `.env` y rellena al menos un proveedor: fal.ai (de pago, ~$0.003 por imagen) o Cloudflare Workers AI (cuota gratis diaria). Con `FAL_BILLING_KEY` (key de fal con preset BILLING) se consulta el saldo antes de generar y, si no alcanza, se usa Cloudflare. `.env` está en `.gitignore` y `npm run render` lo carga solo.

## Uso

1. Pon tus medios: música por ánimo en `musica/<animo>/` (por ejemplo `musica/epica/`, `musica/calma/`; pistas de 2–4 min), videos de fondo por tema en `fondos/<tema>/` y el logo en `assets/logo.png`. En el guion, `musica` y `fondo` pueden ser una carpeta: los narrados encadenan sus pistas con fundido y los reels alternan archivos.
2. Escribe un guion en `guiones/` (ver ejemplos: `ejemplo-reels.json`, `prueba-historia.json`, `prueba-resumen.json`).
3. Renderiza:

```bash
cd video
npm run render -- ../guiones/ejemplo-reels.json
```

Los videos quedan en `salida/`, con el volumen normalizado a −14 LUFS.

Para subirlos a YouTube y Facebook: `npm run publicar -- ../guiones/<guion>.json` (vista previa) y luego con `--confirmar`. Las credenciales se configuran una vez: [docs/publicar.md](docs/publicar.md).

Con Claude Code basta con pedir el video ("haz un resumen de *Meditaciones* en vertical y horizontal"): la skill `crear-video` escribe el guion, te lo enseña, renderiza y revisa el resultado.

## Estilo

Todo el aspecto (fuente, colores, subtítulos, logo, voces, estilo de las imágenes IA, volumen) está en `video/src/estilo.ts`. Un cambio ahí afecta a todos los videos; los guiones solo aportan contenido.

## Estructura

```
MisReels/
├── guiones/            # un JSON por video o lote
├── video/              # proyecto Remotion
│   ├── src/            # estilo.ts, esquema.ts, composiciones y componentes
│   ├── scripts/        # render.ts, voz.py, imagenes.ts
│   └── public/         # enlaces a medios + voz e imágenes generadas (no versionado)
├── assets/             # fuentes (versionadas) y logo
├── fondos/  musica/    # medios de entrada (no versionados)
└── salida/             # videos generados (no versionado)
```
