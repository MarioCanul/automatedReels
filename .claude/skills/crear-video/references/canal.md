# Guía del canal: Entre Líneas

Léela antes de proponer tema, gancho y cierre, y al escribir los textos de publicación. Define **qué** se cuenta y **cómo suena**; el aspecto visual lo fija `estilo.ts` y los prompts, [prompts.md](prompts.md).

## Identidad

- **Nombre:** Entre Líneas, con tilde y en dos palabras, en todos los textos y en todas las redes. Hashtag de marca: `#EntreLíneas`.
- **Qué es:** **filosofía práctica a través de emociones cotidianas**. Cada video parte de algo que el espectador siente (extrañar a sus padres, perder el rumbo, el tiempo que pasa) y lo ilumina con la idea de un filósofo o un libro.
- **Promesa:** «La filosofía no tiene por qué ser complicada». Ideas que cambiaron el mundo, contadas para la vida real.
- **Lema:** Reflexiona. Cuestiona. Transforma.
- **Público:** adultos hispanohablantes de 25 a 55 años, con familia o en etapas de cambio, que buscan consuelo y sentido, no clases. No hace falta que sepan filosofía.

## Por qué este enfoque

Datos de YouTube (`npm run estadisticas`, 16/12/2026): 113 videos, 54 425 vistas, 174 suscriptores.

- **Lo que más se vio** (~1000–1600 vistas, casi todo del 22/8 al 13/9): historias de superación, amor propio y heridas («¿Alguna vez alguien rompió tu confianza?», «perdonar es volver a elegirnos»), estoicismo práctico dicho con emoción («No siempre podemos controlar lo que nos sucede, pero sí cómo respondemos», 1134), decisiones y errores que enseñan, y padres («Un día entenderás a tus padres…», 985).
- **Duración:** de 30 a 89 s rinde el doble (media ~610 vistas; 25 de los 65 pasan de 900). Menos de 30 s, 331 de media. **De 90 s en adelante, 183**: el largo de 3:25 de Marco Aurelio tuvo 11 vistas y el resumen de la *Apología*, 5. El canal es de Shorts: los videos largos no tienen público todavía.
- **Pregunta en el título:** apenas cambia las vistas (505 frente a 468 de media) y casi nadie comenta (0–3 por video). Sirve como cierre del video, pero pide algo fácil de contestar.
- **Constancia:** sin videos del 24/9 al 14/12. A la vuelta, «Hecho de ellos» hizo 361 vistas en 2 días y «Amigo de ti mismo», 290 en 1: por encima de la media de finales de septiembre.
- Lo filosófico sin emoción rinde poco (biografías y frases sueltas de autores, por debajo de 200). Por eso cada video une las dos cosas: **la emoción engancha y la filosofía da el valor**. Actualiza estos datos con `npm run estadisticas` (YouTube, desde `video/`) o cuando el usuario comparta métricas de TikTok y Facebook.

## Fórmula de cada video

1. **Gancho emocional** (primeros 3 s): una situación que el espectador reconoce, en segunda persona.
2. **La idea**: qué pensó un filósofo, o qué enseña un libro, sobre eso.
3. **Aplicación**: qué cambia hoy si lo piensas así.
4. **Cierre**: por defecto, **una pregunta al espectador** que invite a comentar. Si el usuario elige otro cierre, se respeta. En historias, el cierre estándar tiene tres partes (probado en `lo-que-depende-de-ti`):
   1. **Pregunta con dos opciones**, que se conteste con una palabra: «Si hoy te pasara lo mismo, ¿te lamentarías o empezarías otra vez?». Casi nadie comenta una pregunta abierta (0–3 comentarios por video).
   2. **«Respóndeme con una palabra.»**
   3. **«Y sígueme para más Entre Líneas.»** Solo en uno de cada dos o tres videos, para que no canse: el canal gana unos 3 suscriptores por cada 1000 vistas.

   Sin emojis en la narración (la voz no los lee): el 👇 va en los textos de publicación. Comprueba con `npm run estadisticas` si suben los comentarios y los suscriptores, y ajusta.

En un reel (1–3 frases) caben el gancho y la idea, o la idea y la pregunta. Nombra al filósofo solo si la frase se entiende sola.

## Series (pilares)

Alterna entre ellas para variar. Cada una tiene filósofos que encajan de forma natural:

| Serie | Emoción | Filósofos y obras que encajan |
|---|---|---|
| Familia y vínculos | Padres, hijos, abuelos, gratitud por los tuyos | Séneca (cartas), Marco Aurelio (libro I de *Meditaciones*: lo que aprendió de cada uno), Confucio, Aristóteles (amistad) |
| El tiempo que se va | Nostalgia, infancia, «éramos felices y no lo sabíamos» | Séneca (*De la brevedad de la vida*), Epicuro, Heráclito, San Agustín |
| Cuando la vida no sale como esperabas | Frustración, perder el rumbo, empezar de nuevo | Epicteto (lo que depende de ti), Marco Aurelio, Viktor Frankl, Camus |
| Amor propio | Compararse, no sentirse suficiente, cansancio | Epicteto, Montaigne, Nietzsche (llega a ser quien eres), Sócrates (conócete) |
| Esperanza y sentido | Seguir adelante, «tu historia todavía se está escribiendo» | Frankl, Kierkegaard, Séneca, Boecio (*La consolación de la filosofía*) |
| Libros que cambian la vida | Resúmenes con una pregunta emocional como hilo | Clásicos y ensayo: *Apología de Sócrates*, *Meditaciones*, *La muerte de Iván Ilich*… |
| Vidas que enseñan | Biografías contadas desde un momento humano (un rechazo, una pérdida) y no como ficha | Sócrates, Diógenes, Séneca, Hipatia… |

Una biografía o un resumen **nunca abre con fechas**: abre con el momento emocional («Tenía setenta años y podía salvarse con una sola frase…»).

## Voz y tono

- Cercano, cálido y sereno: como alguien que acompaña, no que da lecciones. Tutea.
- Frases cortas, palabras de todos los días. Si aparece un término filosófico (estoicismo, *memento mori*), se explica en la misma frase.
- Emoción sin dramatismo barato: nada de «esto te hará llorar», ni de culpar al espectador.
- **Nunca inventes citas.** Cita solo frases reales y conocidas, con su autor. Si dudas, parafrasea: «Séneca escribió que…» o «para los estoicos…».
- Sin religión ni política como tema. La esperanza va por la vía filosófica (sentido, propósito) y no por la fe, salvo que el usuario lo pida.

## Ganchos que funcionan

- Situación en segunda persona: «Cuando sientes que perdiste el rumbo…».
- Frase que duele un poco: «Un día entenderás a tus padres…».
- Pregunta directa: «¿Qué momento de tu hijo quisieras detener para siempre?».
- Contraste: «Sócrates podía salvarse con una frase. No la dijo.».
- Varía el tipo de gancho entre videos seguidos.

## Textos de publicación

Complementan el paso 6 de la skill. Reglas para no repetir los fallos de los títulos anteriores:

- **Título limpio:** el título no lleva hashtags (en YouTube, como mucho `#Shorts` al final del título del vertical, separado por un espacio). Nunca la palabra «Hashtags:», nunca comillas sin cerrar y como mucho un emoji.
- **Hashtags siempre separados por espacios**, al final del texto, nunca pegados a una palabra (`pensar #Abundancia`, no `pensar#Abundancia`). Siempre `#EntreLíneas` y `#Filosofía`, más los del tema y la serie.
- **Aviso de IA** («Imágenes generadas con IA con fines ilustrativos») en la descripción, nunca en el título.
- La pregunta para comentarios es la misma idea que el cierre del video, dicha de otra forma. Si el video pide responder con una palabra, repítelo con 👇; si invita a seguir, añade «Sígueme para más Entre Líneas.» en la descripción de YouTube.
- Resúmenes: libro y autor en el título; «resumen con ideas propias» en la descripción.

## Pendiente de decidir con el usuario

- Frecuencia de publicación y mezcla de formatos (reels, historias y resúmenes por semana).
- Texto del logo: dice «Filosofía en 30 segundos», pero los resúmenes duran varios minutos.
- Nombre del canal en inglés, si se publica en ese idioma.
