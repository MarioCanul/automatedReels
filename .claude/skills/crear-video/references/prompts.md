# Imágenes de escena: ficha visual, prompts y proveedores

Para historias y resúmenes. Las reglas generales (prompts en inglés, solo contenido, sin texto) están en `SKILL.md`.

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
- **Escenas cotidianas y cercanas:** cocinas, salas, patios, mesas compartidas, calles de barrio, parques, la playa al atardecer. El estilo es fotografía cálida: brilla con gestos (manos, abrazos, miradas) y una fuente de luz natural en la escena (sol de tarde, una lámpara, el reflejo de una ventana): **varíala** entre escenas para que no todas tengan ventana.
- **Encuadre:** `wide shot` para paisajes y para abrir un capítulo; `medium shot` para la acción; `close-up` para la emoción. En vertical, el sujeto va centrado.
- **Varía** el plano y el lugar entre escenas seguidas, pero mantén coherentes la época y el mundo de la historia.
- **Ideas abstractas** (resúmenes): conviértelas en una escena concreta con un personaje. Por ejemplo, "la constancia" → `an old man watering a small vegetable garden at dawn, the same worn watering can as every day, medium shot`.
- **Época:** el mundo de hoy por defecto, para que el espectador se reconozca. Un filósofo antiguo se cuenta con la voz; la imagen puede mostrar a alguien de hoy viviendo esa idea. Si una escena tiene que ser de otra época, ponlo en `ambientacion` y que todo el video sea de esa época.

Buenos ejemplos:
- `a grandmother with short silver hair and a lilac cardigan teaching her young granddaughter to knead bread at a wooden kitchen table, flour on their hands, afternoon light, close-up`
- `{Lucia} sitting on the front steps of a small house at sunset, hugging her knees and smiling at something off-camera, medium shot`
- `an elderly father and his adult son walking side by side along a quiet beach at dusk, seen from behind, wide shot`

Malos ejemplos: `a cartoon mother` (incluye estilo y es vago), `Marco Aurelio as Russell Crowe` (persona real), `a mug that says BEST DAD` (texto en la imagen), `a family without phones` (describe lo que no se ve).

## Proveedores de imágenes

Se intentan en el orden de `estilo.imagenes.proveedores` y, si uno falla, se pasa al siguiente:
- `fal`: necesita `FAL_KEY`. FLUX.1 schnell, unos 0.003 USD por imagen.
- `cloudflare`: necesita `CLOUDFLARE_ACCOUNT_ID` y `CLOUDFLARE_API_TOKEN`. 10 000 neuronas gratis al día; la imagen sale cuadrada y se recorta al encuadre.

Antes de generar se consulta una vez el saldo de fal (con `FAL_BILLING_KEY`, una key de fal con el preset BILLING, de solo lectura). Si no alcanza para las imágenes que faltan más una reserva de 0.50 USD, se usa Cloudflare directamente. Si un proveedor responde 401, 402 o 403, se desactiva para el resto del render.

Si no hay ninguna key, el render falla antes de generar la voz y dice qué falta. Las keys van en `.env` (raíz, ignorado por git), que rellena el usuario: no las pidas en el chat, no leas ni muestres sus valores y no las escribas en ningún otro archivo.
