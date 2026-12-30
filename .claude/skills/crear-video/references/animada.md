# Videos animados: personajes 3D en lugar de imágenes

`"animacion": "animada"` es la opción por defecto de reels, historias y resúmenes (el campo se puede omitir). Personajes y escenario se dibujan en código (`video/src/animada/`): se mueven de verdad, no hay imágenes que pagar en fal y los sonidos (pasos, mar, fuego) salen solos de lo que pasa en pantalla.

## Qué se puede contar

El guion solo puede pedir lo que ya está dibujado. **Mira las listas en el código antes de proponer el video**, porque crecen con cada video:

- [guion.ts](../../../../video/src/animada/guion.ts): `reglas` (qué sabe hacer cada personaje y en qué decorados), `decorados` (cada `lugar` y su decorado) y `encuadres`.
- [mapa.ts](../../../../video/src/animada/mapa.ts): las marcas (sitios con nombre) de cada decorado.

A grandes rasgos: **Cuentos de Lumi** tiene a Zorrito, Lumi, la bufanda y la semilla en el bosque, de día o de noche. **Entre Líneas** tiene siluetas a contraluz y sin rostro (Zenón, Diógenes, Alejandro, el prisionero que se libera…) en el mar, el puerto, el camino, el pórtico, la librería, la caverna y la plaza.

Si el video pide un personaje, un sitio o un gesto que no existe, dilo antes de escribir el guion y deja elegir:

1. adaptar el video a lo que hay;
2. dibujar lo nuevo en `video/src/animada/` (es programar, no solo escribir el guion: más trabajo y más tokens);
3. hacerlo con `"animacion": "parallax"`.

## Tomas

Cada escena lleva `texto` y `tomas`; no lleva `imagen`, `prompt` ni `planos`. Tampoco hacen falta `ambientacion`, `personajes` ni `lugares`, que son para los prompts de imagen.

```json
{"formato": "historia", "idioma": "es", "canal": "lumi", "id": "lumi-ejemplo", "duracionObjetivo": 10, "musica": "musica/alegre",
 "escenas": [
   {"texto": "Zorrito plantó una semilla. La tapó con tierra, ¡pum, pum!, y se sentó a esperar.",
    "tomas": [
      {"plano": "general", "enfoca": ["Zorrito", "Semilla"],
       "acciones": [{"quien": "Zorrito", "hace": "plantar", "en": "juntoASemilla"},
                    {"quien": "Semilla", "hace": "quieto", "en": "semilla"}]},
      {"desde": "y se sentó", "plano": "medio", "enfoca": "Zorrito",
       "acciones": [{"quien": "Zorrito", "hace": "esperar", "en": "juntoASemilla", "mira": "Semilla"},
                    {"quien": "Semilla", "hace": "quieto", "en": "semilla"}]}]}
 ]}
```

| Campo | Qué es |
|---|---|
| `desde` | Palabra o frase literal del texto donde entra la toma. La primera no lo lleva; todas las demás sí |
| `lugar` | Decorado y luz. Sin él, el bosque de día |
| `plano` | `general`, `medio`, `primerPlano`, `detalle` o `aereo` |
| `enfoca` | A quién mira la cámara: un personaje de la toma. En el bosque, también una lista, `todos` o `arroyo` |
| `acciones` | Una por personaje. Quien no tiene acción no sale en la toma |
| `quien`, `hace`, `en` | Personaje, acción y marca donde empieza |
| `hasta` | Marca donde acaba; obligatoria con `caminar`, `volar`, `acompanar` y `navegar` |
| `mira` | Otro personaje de la toma. Con `acompanar`, el que camina |
| `sigue` | `true` si ya venía haciéndolo en la toma anterior: no repite el arranque |
| `aCompas` | Con `caminar`, un paso por palabra; con `plantar`, una palmada por palabra |

- **Ritmo:** una toma cada 2–4 s, con 3 palabras como mínimo. En 40–45 s caben de 11 a 14.
- **Cada toma muestra lo que dice la voz en ese momento.** Cambia de encuadre o de personaje entre una y la siguiente: dos iguales seguidas parecen un salto.
- **Continuidad:** quien acaba una toma en una marca empieza ahí la siguiente.
- **Reel:** cada frase lleva de 1 a 4 `tomas`, todas sin `desde`; se reparten la duración a partes iguales. La escena baja sola en el cuadro para dejar el centro a la frase (`estilo.reel.bajaEscena`): usa sobre todo `general`, porque en `medio` y `primerPlano` la frase cae sobre la cara. Sin voz, `hablar` no mueve la boca y `aCompas` no hace nada. Ejemplo: `guiones/ejemplo-reels-animados.json`.
- **Resumen:** las escenas de cada capítulo llevan `tomas` como en una historia; la portada y las tarjetas de capítulo no cambian. Un libro largo necesita más decorados de los que hay: repite lugar con otro encuadre u otra luz, o avisa antes de escribirlo. Ejemplo: `guiones/prueba-resumen-animada.json`.
- Historias completas: `guiones/lumi/lumi-bufanda.json`, `guiones/lumi/lumi-semilla.json`, `guiones/entrelineas/la-caverna.json` y `guiones/entrelineas/diogenes-y-alejandro.json`.

## Cómo se trabaja

1. Enseña el guion en una tabla (voz y qué se ve en cada toma) y espera el visto bueno.
2. `--estimar` valida las tomas: personaje fuera de su decorado, acción que no sabe hacer, `desde` que no está en el texto. Tiene que decir 0 imágenes.
3. `--borrador` y revísalo tú antes de enseñarlo: saca un fotograma de cada toma con ffmpeg y míralo (personajes tapados, cortados por el borde o de espaldas, subtítulos encima de la acción). Una combinación nueva de `lugar`, `plano` y personaje puede necesitar su ajuste en `camaras.ts` → `enLugar`.
4. **Una sola parada:** enseña el borrador con sonido junto al título y la descripción. El sonido lo juzga el usuario.
5. Con su visto bueno, render final y textos.

En horizontal encuadran bien todas las tomas de los videos hechos hasta ahora. En inglés no se ha hecho ninguno: cada `desde` tiene que ser del texto en inglés, y conviene revisar el borrador con más cuidado.
