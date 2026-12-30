# Imágenes de escena: ficha visual, prompts y proveedores

Para historias y resúmenes. Las reglas generales (prompts en inglés, solo contenido, sin texto) están en `SKILL.md`.

## Ficha visual (homogeneidad)

Antes de escribir los prompts, decide y escribe en el guion:

1. **`ambientacion`** (en inglés): **el mundo**, no un sitio concreto: época, región o cultura, arquitectura, clima y vegetación. Se añade sola a **todos** los prompts del video, así que si nombras un lugar («a carpentry workshop») aparecerá en todas las imágenes, también en las que pasan en otro sitio. Ejemplo: `"present-day Latin American town, warm everyday life, colorful houses, green hills around"`. El guion `-en` lleva **exactamente la misma** (si no, las imágenes no se comparten).
2. **`personajes`**: edad, cara, pelo, complexión y **ropa explícita con colores**. Si el personaje cambia a lo largo del video, crea **una variante por fase** con la misma cara y solo la ropa distinta: `CaballeroArmadura` / `CaballeroLibre`.
3. **`lugares`**: cada sitio que se repite, con su aspecto fijo (materiales, colores, objetos que lo identifican), y úsalo con `{Nombre}` igual que un personaje: `"Taller": "a small carpentry workshop with whitewashed brick walls, a long oak workbench and tools hanging on a pegboard"`.
4. Repasa la lista antes de pedir imágenes:
   - Cada personaje y cada lugar que aparece más de una vez usa `{Nombre}`.
   - Ningún prompt describe lo que **no** se ve (`almost no armor`, `without his helmet`): el modelo lo resuelve quitando ropa o cambiando la cara. Describe lo que sí lleva (`a plain brown linen tunic and one rusty shoulder plate`).
   - Las fuentes de luz concretas (faroles, hogueras, velas) aparecen solo donde la escena las pide: si las nombras en todas, salen en todas.
   - El mundo es coherente: nada de objetos de otra época salvo que el guion lo pida.

## Storyboard: una historia visual, no una imagen por frase

Antes de escribir prompts, lee el texto de cada escena y marca sus **momentos visuales**: una acción («abrió la puerta»), una emoción («sintió tristeza»), un cambio de lugar, un objeto clave o una idea que se pueda mostrar. Cada momento es un **plano**: una imagen que entra justo cuando la voz dice la palabra que la motiva, aunque caiga a mitad de frase.

- La escena lleva su primer plano en `prompt` y los demás en `planos`, cada uno con `desde`: **la palabra o frase exacta del texto** donde entra (no la primera palabra de la escena). El corte es seco y llega un instante antes de la palabra.
  ```json
  {"texto": "Diego abrió la puerta del taller y, al verlo vacío, sintió que nadie creía en él.",
   "prompt": "close-up of {Diego}'s hand pushing open the old wooden door of {Taller}, morning light, detail shot",
   "planos": [
     {"desde": "al verlo vacío", "prompt": "wide shot of the empty {Taller}, dust floating in a beam of pale light, cold blue tones"},
     {"desde": "sintió", "prompt": "close-up of {Diego} looking down, eyes wet, cold dim light, muted colors"}]}
  ```
- **Ritmo de reel:** un corte cada **1,5–3 s** (unas 6–12 palabras). En el **gancho** (primeros 3 s) más rápido; en los momentos emotivos o en la pregunta final, más pausado (un plano largo deja sentir). Nunca menos de 3 palabras por plano: se vería como un parpadeo (la validación lo avisa).
- La cantidad de imágenes la decide el contenido, no una regla fija: una frase con tres momentos lleva tres planos; una reflexión tranquila puede quedarse con uno. Como guía, un video de 45 s suele tener **15–20 planos** (antes eran 6). `--estimar` dice cuántas imágenes son y su coste.
- **Lenguaje de cine:** alterna los planos para contar, y escribe el tipo en cada prompt:
  - `wide shot` (plano general): ubicar el lugar, abrir una escena o un cambio de sitio.
  - `medium shot` (plano medio): la acción, lo que hace el personaje.
  - `close-up` (primer plano): la emoción en la cara.
  - `detail shot` / `extreme close-up` (detalle): manos, objetos clave (una llave, una carta, una silla terminada).
  - Evita dos planos seguidos con el mismo encuadre y el mismo personaje: parece un salto.
- **Emoción visible:** cada plano emotivo describe la **expresión y la postura** («eyes wet, shoulders slumped», «a small proud smile») y termina con **la luz y el color** del momento. El estilo ya no fija la luz: la pone el prompt.

| Momento | Luz y color (al final del prompt) |
|---|---|
| Neutro, cotidiano (por defecto) | `warm golden afternoon light, soft amber tones` |
| Tristeza, soledad, pérdida | `cold dim bluish light, muted desaturated colors` |
| Nostalgia, recuerdo | `faded warm late-afternoon light, soft hazy glow` |
| Tensión, miedo, duda | `low-key light with deep shadows, cool tones` |
| Esperanza, superación, cierre | `soft warm sunrise light, golden glow, gentle lens flare` |
| Alegría, unión | `bright warm daylight, rich warm colors` |

- **Continuidad y personajes:** FLUX dibuja bien a **una** persona; con dos, a veces duplica a una o mezcla sus caras. Prefiere un personaje por plano (el otro puede ir de espaldas, desenfocado o solo con sus manos). Si van dos, que sean muy distintos (edad, pelo, colores de ropa) y di dónde está cada uno: `{Elena} on the left … {Diego} on the right`.
- **Parallax:** se ve mejor con un sujeto claro delante y un fondo a otra distancia (personaje en `medium shot`/`close-up` con el lugar detrás, o un `wide shot` con capas). Un plano de detalle sobre una superficie plana apenas tiene profundidad: ahí la cámara solo se desliza. El corte entre capas sigue la silueta del sujeto, pero se rasga si el prompt lo complica:
  - **Nada entre la cámara y el sujeto:** evita marcos de puerta, esquinas o paredes pegadas a la cámara delante del personaje (`peeking from a doorway`, `over-the-shoulder` con un hombro u objeto delante). Son una tercera profundidad y el corte puede pasar por la cara.
  - **Lo que sostiene, pegado al cuerpo:** `holding a flashlight at chest height`, no extendido hacia la cámara. Una luz intensa (linterna encendida, vela) apuntando a cámara en primer plano es donde más se nota un rasgado.
  - **Una sola profundidad para el sujeto:** de frente o de perfil, mejor que en 3/4 girando el cuerpo con la cabeza hacia atrás.
- **Modo video (`"animacion": "video"`):** otro ritmo. Cada plano es un clip de 5 o 10 s, así que se corta **cada 4–10 s** (unas 12–30 palabras), no cada 1,5–3 s: el movimiento del clip ya da el ritmo que antes daban los cortes. El gancho puede abrir con un plano corto de ~4 s. Cada plano lleva su `movimiento` (inglés): verbo de acción + qué hace la cámara, sin repetir lo que ya describe la imagen.
  ```json
  {"texto": "Diego abrió la puerta del taller y, al verlo vacío, sintió que nadie creía en él.",
   "prompt": "medium shot of {Diego} standing at the open wooden door of {Taller}, morning light",
   "movimiento": "he pushes the door fully open and steps inside, looking around slowly, gentle camera push-in",
   "planos": [
     {"desde": "sintió", "prompt": "close-up of {Diego} looking down, eyes wet, cold dim light",
      "movimiento": "he lowers his head and closes his eyes, a tear runs down his cheek, very slow push-in"}]}
  ```
  - La imagen tiene que **permitir** el movimiento: si el clip hace que alguien camine hacia la puerta, que la imagen lo muestre a unos pasos de ella, de cuerpo entero o en plano medio.
  - Movimientos que salen bien: girar la cabeza, sonreír, llorar, mirar algo, pelo o ropa con viento, caminar, sentarse, levantar una taza, luces que parpadean, hojas cayendo. Movimientos arriesgados: peleas, manos manipulando objetos pequeños, bailes, multitudes, texto o pantallas.

## Que el modelo dibuje lo que pide la escena

FLUX schnell cumple bien el sujeto y el lugar, pero **se salta las acciones y los detalles del final del prompt**. Lo aprendido con `guiones/prueba-terror-15s.json`:

- **La acción clave va justo después del tipo de plano y con verbos físicos:** qué mano, qué objeto y hacia dónde. `her brass flashlight raised above her head and pointed straight up at the ceiling`, no `shining her flashlight upward` al final de una frase larga (salió apuntando al frente).
- **Lo que debe verse, como sujeto, no como matiz:** `{Samael} standing in the far corner beside the door`, no `a faint shadow resembling {Samael}`. `faint`, `barely visible`, `resembling` o `hint of` hacen que el modelo lo omita.
- **Expresiones extremas, descritas con la cara:** `a wide forced grin showing teeth, eyes wide open and staring`, no `an eerie unnatural smile` (salió una sonrisa amable).
- **Ángulos de cámara explícitos:** `view looking straight up at the ceiling beams`, no solo `low-angle close-up of the ceiling` (salió el pasillo de frente).
- **Escenas de noche con una luz que ilumine al sujeto:** `lit by her flashlight`, `moonlight across the walls`. Sin ella la imagen sale casi negra y la revisión lo avisa (brillo medio < 18/255).
- **Varía el punto de vista en un mismo lugar:** si tres planos son «el pasillo con la puerta al fondo», la revisión los marca casi idénticos. Alterna de frente, de lado (`side view`), desde el fondo hacia la cámara o en picado.
- **Prompts de 20 a 35 palabras:** más largos, el modelo empieza a ignorar lo último.

## Cómo escribir cada prompt

Estructura: **tipo de plano + sujeto con su expresión + acción + entorno (`{Lugar}`) + luz y color del momento**, en una o dos frases concretas.

- **Personajes recurrentes:** defínelos una vez en `personajes`, con rasgos visuales fijos (edad, pelo, cara, ropa con colores, un accesorio distintivo), y úsalos con `{Nombre}`. Nunca los vuelvas a describir a mano en el prompt.
- **Escenas cotidianas y cercanas:** cocinas, salas, patios, mesas compartidas, calles de barrio, parques, la playa al atardecer. El estilo es fotografía: brilla con gestos (manos, abrazos, miradas).
- **En vertical**, el sujeto va centrado; en horizontal, a un tercio. En los reels, no (ver «Reels»).
- **Ideas abstractas** (resúmenes, citas de filósofos): conviértelas en una escena concreta con un personaje. Por ejemplo, "la constancia" → `medium shot of an old man watering a small vegetable garden at dawn, the same worn watering can as every day, soft warm sunrise light`.
- **Época:** el mundo de hoy por defecto, para que el espectador se reconozca. Un filósofo antiguo se cuenta con la voz; la imagen puede mostrar a alguien de hoy viviendo esa idea. Si una escena tiene que ser de otra época, ponlo en `ambientacion` y que todo el video sea de esa época.

Buenos ejemplos:
- `close-up of a grandmother with short silver hair and a lilac cardigan smiling at her granddaughter's flour-covered hands, warm golden afternoon light`
- `wide shot of {Lucia} sitting alone on the front steps of {Casa} at dusk, hugging her knees, cold dim bluish light, muted colors`
- `detail shot of an old wooden key on a kitchen table in {Casa}, faded warm late-afternoon light`

Malos ejemplos: `a cartoon mother` (incluye estilo y es vago), `Marco Aurelio as Russell Crowe` (persona real), `a mug that says BEST DAD` (texto en la imagen), `a family without phones` (describe lo que no se ve), `{Ana} and {Lucia} hugging` con dos mujeres de descripción parecida (saldrán iguales).

## Reels

En un reel la frase va centrada encima de la imagen, así que el centro tiene que quedar libre:

- **Sujeto en el tercio inferior o a un lado**, pequeño en el encuadre. FLUX ignora `small`: empieza por el lugar y deja al personaje como figura diminuta, `extreme wide shot of a long white garden wall with a tall wooden door at the bottom, {Tomas} as a tiny figure pushing it open`. Aun así, con un personaje de ficha el modelo tiende a acercarlo: si sale grande, que sea de espaldas o con la cara por encima o por debajo del centro. Evita `close-up` de caras: el texto las tapa.
- **Espacio vacío donde irá el texto**: `wide empty sky above`, `a plain wall behind`, `open sea filling the upper half`.
- **La sensación de la frase, no la frase**: «empieza aunque tengas miedo» → alguien abriendo una puerta hacia la luz, no la palabra «miedo». Una escena concreta por imagen y un punto de vista distinto en cada una (si no, la revisión las marca casi idénticas).
- **Un detalle como respiro**: una de las 2–3 imágenes puede ser un objeto (`detail shot of a rusty open padlock on a wooden table`), también lejos del centro.

## Proveedores de imágenes

Se intentan en el orden de `estilo.imagenes.proveedores` y, si uno falla, se pasa al siguiente:
- `fal`: necesita `FAL_KEY`. FLUX.1 schnell, unos 0.003 USD por imagen.
- `cloudflare`: necesita `CLOUDFLARE_ACCOUNT_ID` y `CLOUDFLARE_API_TOKEN`. 10 000 neuronas gratis al día; la imagen sale cuadrada y se recorta al encuadre.

Antes de generar se consulta una vez el saldo de fal (con `FAL_BILLING_KEY`, una key de fal con el preset BILLING, de solo lectura). Si no alcanza para las imágenes que faltan más una reserva de 0.50 USD, se usa Cloudflare directamente. Si un proveedor responde 401, 402 o 403, se desactiva para el resto del render.

Si no hay ninguna key, el render falla antes de generar la voz y dice qué falta. Las keys van en `.env` (raíz, ignorado por git), que rellena el usuario: no las pidas en el chat, no leas ni muestres sus valores y no las escribas en ningún otro archivo.
