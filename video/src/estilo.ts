// Estilo único de TODOS los videos. Las composiciones solo leen valores de aquí:
// no cambiar sin pedido explícito, para que ningún video "invente" un estilo.
// Rutas relativas a video/public/ (enlaces a assets/, fondos/ y musica/ de la raíz).

export const estilo = {
  video: {ancho: 1080, alto: 1920, fps: 30},
  fuente: {
    familia: 'Montserrat',
    archivo: 'assets/fonts/Montserrat-BoldItalic.ttf',
    peso: '700',
    estilo: 'italic',
  },
  texto: {
    color: 'white',
    tamano: 70, // tamaño máximo; punto de partida del autoajuste
    tamanoMin: 30, // el autoajuste no baja de aquí
    anchoCaja: 1000, // ancho máximo de la caja de texto (envuelve líneas)
    interlineado: 1.2,
    posicionVertical: 'center' as 'top' | 'center' | 'bottom',
    margen: 200, // margen vertical (top/bottom) y límite de alto para el autoajuste
    contorno: {color: 'black', grosor: 3},
    sombra: {activada: true, color: 'black', offset: [4, 4], opacidad: 0.6},
  },
  // Identidad de cada canal: el guion la elige con "canal" (por defecto entrelineas). Todo lo demás es común.
  canales: {
    entrelineas: {
      nombre: 'Entre Líneas', // los subtítulos nunca lo parten entre dos páginas
      logo: 'assets/entrelineas/logo.png',
      voz: {es: 'es-MX-JorgeNeural', en: 'en-US-ChristopherNeural', velocidad: '+0%'}, // voces de edge-tts; listar con: edge-tts --list-voices
      imagenes: {
        // Se añade a TODOS los prompts, en todos los proveedores, para que el estilo no varíe.
        // Fotografía cálida y cotidiana: el estilo de los videos más vistos del canal (familia, nostalgia, esperanza).
        // La luz y el color los pone cada prompt según la emoción del momento (ver la skill crear-video): el sufijo
        // solo fija la cámara y la textura, para que una escena triste pueda ser fría y una esperanzadora, cálida.
        prefijo: 'Cinematic photorealistic photograph, candid and natural, shot on a full-frame camera with a 35mm lens.',
        // Luz descrita de forma genérica: nombrar objetos (faroles, fuego, ventanas) hacía que aparecieran en todas las escenas.
        sufijo:
          'Natural cinematic light that matches the mood of the scene, soft glow, shallow depth of field with creamy bokeh, ' +
          'gentle muted shadows, subtle film grain, ' +
          'intimate emotional atmosphere, realistic skin texture, natural expressions, lived-in everyday details. ' +
          'No text, no letters, no watermark, no logo, no UI.',
      },
      // Parallax: px del disco de desenfoque del fondo en lo más lejano (sobre 1080 de lado corto; 0 = sin desenfoque)
      desenfoque: 10,
      // Clips de video ("animacion": "video"): se añade al prompt de cada clip, tras el movimiento del plano
      movimiento: 'Subtle natural realistic motion, lifelike expressions and gestures, slow gentle cinematic camera push-in.',
      // Variables de .env de ese canal: cliente y secreto de su proyecto de Google Cloud, y token, el permiso que
      // guarda npm run publicar -- --autorizar-youtube --canal=<canal>.
      youtube: {categoria: '27', paraNinos: false, cliente: 'YOUTUBE_CLIENT_ID', secreto: 'YOUTUBE_CLIENT_SECRET', token: 'YOUTUBE_REFRESH_TOKEN'}, // 27 = Educación
      facebook: {pagina: 'FACEBOOK_PAGE_ID', token: 'FACEBOOK_PAGE_TOKEN'}, // variables de .env de su página
    },
    // Canal infantil: cuentos con una lección y cuentos para dormir. «Hecho para niños» en YouTube: sin
    // comentarios ni campana, así que el cierre no pide respuestas (ver references/canal-lumi.md de la skill).
    lumi: {
      nombre: 'Cuentos de Lumi',
      logo: 'assets/lumi/logo.png',
      voz: {es: 'es-MX-DaliaNeural', en: 'en-US-AnaNeural', velocidad: '-5%'}, // cálida y un poco más lenta
      imagenes: {
        prefijo:
          "Soft watercolor children's picture-book illustration, gentle hand-painted textures, rounded friendly shapes, " +
          'pastel colors, clean soft outlines.',
        sufijo:
          'Warm cozy storybook light, cute expressive characters with big gentle eyes, simple uncluttered background with ' +
          'soft depth, calm and safe atmosphere for young children. No text, no letters, no watermark, no logo, no UI.',
      },
      // sin desenfoque: en una ilustración plana el mapa de profundidad falla y emborrona líneas que van delante
      desenfoque: 0,
      movimiento: 'Gentle storybook animation, soft slow friendly movements, calm mood, slow gentle camera push-in.',
      // su propio proyecto de Google Cloud (otra cuenta), así que su propio cliente; 1 = Cine y animación
      youtube: {categoria: '1', paraNinos: true, cliente: 'YOUTUBE_CLIENT_ID_LUMI', secreto: 'YOUTUBE_CLIENT_SECRET_LUMI', token: 'YOUTUBE_REFRESH_TOKEN_LUMI'},
      facebook: {pagina: 'FACEBOOK_PAGE_ID_LUMI', token: 'FACEBOOK_PAGE_TOKEN_LUMI'},
    },
  },
  logo: {
    activado: true,
    // el archivo lo pone el canal (canales.<canal>.logo)
    // arriba a la derecha: abajo lo tapaban la descripción y los botones de TikTok, Reels y Shorts
    posicion: 'top-right' as 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right',
    escala: 0.15, // fracción del lado corto del video
    opacidad: 0.8,
    margen: 40,
    zonaSeguraVertical: 160, // en 9:16, px extra respecto al borde superior/inferior (pestañas e iconos de las apps)
  },
  voz: {
    // La voz y su velocidad las pone el canal (canales.<canal>.voz).
    // Para estimar la duración antes de generar: segundos de cada audio de voz por palabra, por signo de
    // puntuación (la voz hace pausa en comas, puntos y preguntas) y fijos por escena (silencios del TTS).
    // Ajustado con 83 audios reales (13/12/2026): error ≤ 4 % en videos de 1 a 3 min.
    estimacion: {
      es: {porPalabra: 0.24, porSigno: 0.51, porEscena: 1.74},
      en: {porPalabra: 0.2, porSigno: 0.45, porEscena: 2.43},
    },
  },
  subtitulos: {
    tamano: 72,
    color: 'white',
    colorActivo: '#FFD400', // palabra que se está diciendo
    anchoCaja: 950,
    margenInferior: 380, // px desde abajo (deja sitio a la interfaz de TikTok/Reels)
    agruparMs: 1200, // palabras dentro de esta ventana se muestran juntas
    horizontal: {anchoCaja: 1500, margenInferior: 110}, // 16:9 (YouTube)
  },
  tarjetas: {
    // portada del libro y títulos de capítulo
    fondo: '#111111',
    colorAcento: '#FFD400',
    tamanoTitulo: 96,
    tamanoSubtitulo: 52,
    anchoPortada: 0.55, // fracción del lado corto del video
    etiquetaCapitulo: {es: 'Capítulo', en: 'Chapter'},
  },
  imagenes: {
    // El estilo artístico (prefijo y sufijo de cada prompt) lo pone el canal (canales.<canal>.imagenes).
    semilla: 4242, // misma semilla en todas las escenas = resultados más homogéneos
    pasos: 8, // pasos de inferencia de FLUX schnell: más pasos, más detalle (máximo 12 en fal y 8 en Cloudflare)
    // fal cobra por megapíxel redondeando hacia arriba: <= 1 000 000 px para pagar 1 MP (múltiplos de 16)
    vertical: {ancho: 752, alto: 1328},
    horizontal: {ancho: 1328, alto: 752},
    proveedores: ['fal', 'cloudflare'], // orden de intento; si uno falla (cuota, saldo, sin key) se usa el siguiente
    costoFalPorImagen: 0.003, // USD por imagen de 1 MP (FLUX.1 schnell)
    reservaFal: 0.5, // USD: no usar fal si tras el render quedaría menos saldo que esto
    // Errores pasajeros de fal (red, timeout, 429, 5xx): intentos en total, espera que se dobla en cada
    // reintento y tiempo máximo de cada petición. Los de cuenta (401, 402, 403) no se reintentan.
    reintentosFal: {intentos: 3, esperaMs: 2000, timeoutMs: 120_000},
  },
  // Clips de video IA ("animacion": "video"): cada imagen, ya generada, se anima en fal con la duración de su plano.
  clips: {
    modelo: 'fal-ai/kling-video/v2.6/pro/image-to-video', // Kling 2.6 Pro: sin semilla, sin audio, encuadre de la imagen
    duraciones: [5, 10] as const, // segundos que admite el modelo: se pide la menor que cubre el plano
    costoPorSegundo: 0.07, // USD sin audio
    negativo: 'blur, distortion, deformed hands, extra fingers, morphing faces, warping, flickering, low quality',
    concurrencia: 2, // clips generándose a la vez en la cola de fal
    sondeoMs: 5000, // cada cuánto se pregunta a la cola si el clip está listo
    esperaMaxMin: 15, // minutos máximos de un clip en la cola
    maxUsd: 3, // si los clips nuevos de un render cuestan más, hay que relanzarlo con --aceptar-coste
    minPlanoSegundos: 3.5, // un plano más corto paga igual un clip de 5 s: aviso
    ralentiMin: 0.8, // un plano de más de 10 s ralentiza su clip; por debajo de esta velocidad, aviso
  },
  narrado: {
    // historias y resúmenes
    // archivo o carpeta (relativa a public/): de una carpeta se encadenan sus pistas, rotadas según el id
    musica: 'musica',
    volumenMusica: 0.12, // la música queda por debajo de la voz
    zoom: 0.12, // Ken Burns: acercamiento total durante cada escena
    // Cómo se mueve cada imagen: 'zoom' (Ken Burns) o 'parallax' (2.5D: la cámara se desplaza y el
    // primer plano se mueve más que el fondo, según un mapa de profundidad) o 'video' (cada imagen se anima
    // con IA: ver clips; cuesta mucho más). El guion puede elegirlo.
    animacion: 'zoom' as 'zoom' | 'parallax' | 'video',
    parallax: {
      // Por capas: la persona u objeto cercano y el fondo se mueven cada uno de una pieza (sin estirar caras
      // ni manos); solo la franja del fondo que rodea al primer plano se estira un poco.
      desplazamiento: 0.03, // fracción del encuadre que recorre la cámara durante la escena
      zoom: 0.08, // acercamiento total; el primer plano se acerca algo más que el fondo
      foco: 0.35, // reparto del movimiento: el fondo se mueve foco y el primer plano 1 − foco, en sentidos opuestos
      // Máscara de primer plano sacada del mapa de profundidad: ancho de trabajo (px) y, en px de ese ancho,
      // cuánto se ensancha (para que manos y pelo vayan con la persona) y cuánto se suaviza el borde.
      // El corte entre capas va en el valle del histograma de profundidad (±radio niveles), con el primer
      // plano entre el 15 % y el 85 % de la imagen: así sigue siluetas y no parte caras ni objetos.
      mascara: {ancho: 160, dilatar: 3, suavizar: 3, valle: {radio: 8, frente: [0.15, 0.85] as const}},
      // Trayectoria de cámara de cada escena, en ciclo (así escenas seguidas no se mueven igual).
      movimientos: ['derecha', 'acercar', 'izquierda', 'subir'] as const,
      // Mapa de profundidad por imagen (Depth Anything v2 en fal). Sin FAL_KEY o si falla, se usa una
      // cámara sin capas (desplazamiento y zoom de una pieza), sin coste.
      profundidad: {modelo: 'fal-ai/image-preprocessors/depth-anything/v2', costoPorMapa: 0.001},
      // Desenfoque de lente del fondo (solo con mapa): el primer plano queda nítido y el fondo se desenfoca más
      // cuanto más lejos está. El radio lo pone cada canal (canales.<canal>.desenfoque); muestras: puntos del
      // disco por píxel (más = más suave y más lento).
      desenfoque: {muestras: 32},
      // Renderizador WebGL de Chrome en el render: 'angle' usa la GPU (Windows). Se puede forzar con la
      // variable de entorno REMOTION_GL (p. ej. 'swangle' en una máquina sin GPU).
      gl: 'angle' as 'angle' | 'swangle' | 'egl' | 'swiftshader' | 'vulkan' | 'angle-egl',
    },
    // Planos dentro de una escena: corte seco un poco antes de la palabra que lo motiva (se siente a tiempo).
    planos: {adelantoMs: 120},
    fundidoFrames: 12, // entrada de cada escena desde negro
    pausaMs: 400, // silencio tras la voz de cada escena
    fundidoMusicaFrames: 45, // fundido cruzado entre pistas (y en cada vuelta del bucle)
    // Efectos al empezar cada escena (no la primera). Archivo o carpeta: de una carpeta, cada transición
    // toma el siguiente. Si no existe, no suena nada.
    sfx: {escena: 'sfx/escena', capitulo: 'sfx/capitulo', volumen: 0.35},
    // Capas de ambiente sobre la imagen ("ambiente" en una escena del guion). Tamaños en fracción del lado corto.
    ambiente: {
      // puntos de luz que flotan y laten despacio; cada escena tiene su propio enjambre
      luciernagas: {cantidad: 22, tamano: [0.014, 0.026] as const, halo: 4, color: '255, 226, 140', deriva: 0.05, periodoSegundos: [4, 9] as const, entradaFrames: 30},
    },
    // "animacion": "animada": personajes y escenario 3D con aspecto de dibujo, hechos en código (src/animada/).
    animada: {
      fotogramasPorDibujo: 2, // «en doses»: la pose cambia cada 2 fotogramas; la cámara, en todos
      // Sombreado de dibujo: brillo de la zona en sombra y dónde y con qué suavidad pasa a la luz (0 a 1).
      sombreado: {sombra: 0.42, corte: 0.5, suavidad: 0.09},
      contorno: {personajes: 0.0034, escenario: 0.0016, color: '#4a2c2a'}, // grosor en fracción del encuadre
      luz: {sol: '#fff1d6', intensidad: 2.55, direccion: [-2.6, 4.2, 3.4] as const, cielo: '#dfeaff', rebote: '#e6d9b8', relleno: 1.5, sombraProyectada: 0.5},
      cielo: {arriba: '#a9d8ee', abajo: '#fff3da'},
      niebla: {color: '#e6f0e6', cerca: 7, lejos: 24},
      // el mismo bosque de noche (lugar "bosqueNoche")
      noche: {
        luz: {sol: '#a9c4ff', intensidad: 1.25, cielo: '#5a6fb8', rebote: '#27325e', relleno: 1.15},
        cielo: {arriba: '#0c1436', abajo: '#3a4f8c'}, niebla: '#2a3868', espuma: '#8fb2dd',
      },
      // Encuadres: distancia al sujeto (m) y ángulo de la lente; `lado` y `alza`, desde dónde mira la cámara (el lado
      // se alterna en cada toma); `alto`, a qué altura del cuadro queda el sujeto (0 arriba, 1 abajo): por encima de
      // los subtítulos. `avance` es lo que se acerca en toda la toma: nunca está quieta.
      camaras: {
        general: {distancia: 5.6, fov: 34, lado: 0.3, alza: 0.2, alto: 0.46},
        medio: {distancia: 3.5, fov: 30, lado: 0.24, alza: 0.12, alto: 0.4},
        primerPlano: {distancia: 3.2, fov: 28, lado: 0.2, alza: 0.03, alto: 0.4},
        aereo: {distancia: 5.6, fov: 34, lado: 0.35, alza: 1.5, alto: 0.42},
        detalle: {distancia: 1.75, fov: 30, lado: 0.22, alza: 0.26, alto: 0.54},
        avance: 0.09,
      },
      // Lugares de Entre Líneas (src/animada/contraluz.ts): siluetas a contraluz, sin línea. `olas`: fuerza (1 = temporal); `sol`: hacia dónde está
      // la luz del fondo (con tamaño 0 no se ve el disco); `borde`: luz que recorta las figuras; `niebla`: metros en que
      // empieza y en que ya no se distingue nada.
      contraluz: {
        rasgos: false, // ojos y cejas de Zenón
        tormenta: {
          olas: 1, rizo: 0.5, sol: [-0.12, 0.2, -1], discoSol: 0, nubes: 0.9, lluvia: 0.42, niebla: [35, 210],
          color: {arriba: '#050b13', medio: '#0c1f2c', horizonte: '#3f6a78', sol: '#3a5f6b', agua: '#051019', aguaClara: '#1c5262', espuma: '#b4d3d6', ambiente: '#557280', borde: '#b4e4ea'},
        },
        gris: {
          olas: 0.09, rizo: 0.5, sol: [0.2, 0.5, -1], discoSol: 0, nubes: 0.5, lluvia: 0, niebla: [40, 260],
          color: {arriba: '#8d9ca3', medio: '#b3bfc2', horizonte: '#d5dad8', sol: '#e9e6dc', agua: '#33474f', aguaClara: '#6d858b', espuma: '#dfe6e4', ambiente: '#7f8d92', borde: '#dfe2dc'},
        },
        amanecer: {
          olas: 0.1, rizo: 0.42, sol: [-0.28, 0.08, -1], discoSol: 0.052, nubes: 0.55, lluvia: 0, niebla: [60, 420],
          color: {arriba: '#33456b', medio: '#d98a6a', horizonte: '#ffd08a', sol: '#ffe2a8', agua: '#1c2742', aguaClara: '#6a5a78', espuma: '#ffe9c9', ambiente: '#4a4560', borde: '#ffc27a'},
        },
        dia: {
          olas: 0.16, rizo: 0.5, sol: [0.5, 0.42, -1], discoSol: 0, nubes: 0.6, lluvia: 0, niebla: [80, 480],
          color: {arriba: '#3b7396', medio: '#86b3c4', horizonte: '#dfe9e0', sol: '#fff0cf', agua: '#0f3d54', aguaClara: '#33808f', espuma: '#eff5f0', ambiente: '#7d8d96', borde: '#4c4c44'},
        },
        puerto: {
          olas: 0.05, rizo: 0.4, sol: [-0.09, 0.078, -1], discoSol: 0.05, nubes: 0.5, lluvia: 0, niebla: [45, 330],
          color: {arriba: '#4a5578', medio: '#e09a72', horizonte: '#ffd89a', sol: '#ffe2a8', agua: '#22304c', aguaClara: '#7a6a80', espuma: '#ffe9c9', ambiente: '#544c62', borde: '#ffc684'},
        },
        // en tierra, `agua` es el color de las sombras del suelo
        camino: {
          olas: 0, rizo: 0, sol: [0.15, 0.45, -1], discoSol: 0, nubes: 0.85, lluvia: 0, niebla: [14, 300],
          color: {arriba: '#5f7079', medio: '#97a5aa', horizonte: '#cfd2cb', sol: '#c9c9bd', agua: '#2c3234', aguaClara: '#6d858b', espuma: '#dfe6e4', ambiente: '#66716f', borde: '#dde1da'},
        },
        caminoAlba: {
          olas: 0, rizo: 0, sol: [-0.05, 0.13, -1], discoSol: 0.06, nubes: 0.55, lluvia: 0, niebla: [20, 420],
          color: {arriba: '#3c4a72', medio: '#dc8f68', horizonte: '#ffd38c', sol: '#ffe0a4', agua: '#2a2238', aguaClara: '#6a5a78', espuma: '#ffe9c9', ambiente: '#4d4458', borde: '#ffc684'},
        },
        porticoFrio: {
          olas: 0, rizo: 0, sol: [0.25, 0.5, -1], discoSol: 0, nubes: 0.7, lluvia: 0, niebla: [12, 90],
          color: {arriba: '#3f5265', medio: '#7c909f', horizonte: '#bcc8cd', sol: '#9fb2be', agua: '#1d272f', aguaClara: '#6d858b', espuma: '#dfe6e4', ambiente: '#4a5a66', borde: '#c6d8e2'},
        },
        portico: {
          olas: 0, rizo: 0, sol: [0.2, 0.2, -1], discoSol: 0.055, nubes: 0.45, lluvia: 0, niebla: [14, 140],
          color: {arriba: '#5d5c7c', medio: '#e0a063', horizonte: '#ffdc9a', sol: '#ffd793', agua: '#33232a', aguaClara: '#6a5a78', espuma: '#ffe9c9', ambiente: '#5b4a50', borde: '#ffd08a'},
        },
        // la plaza de Diógenes, de mañana; `sube`: lo que se alza el sol por segundo
        plaza: {
          olas: 0, rizo: 0, sol: [-0.22, 0.15, -1], sube: 0.005, discoSol: 0.075, nubes: 0.45, lluvia: 0, niebla: [18, 190],
          color: {arriba: '#4f7391', medio: '#e9a56c', horizonte: '#ffdc98', sol: '#ffe6ae', agua: '#241c2b', aguaClara: '#6a5a78', espuma: '#ffe9c9', ambiente: '#453c4d', borde: '#ffcf8a'},
        },
        // la cueva: `sol` y `borde` son la luz que rebota en la pared y recorta a los presos; el cielo solo se ve por la boca
        caverna: {
          olas: 0, rizo: 0, sol: [0, 0.22, -1], discoSol: 0.03, nubes: 0.2, lluvia: 0, niebla: [30, 210],
          color: {arriba: '#86a6c4', medio: '#f3c998', horizonte: '#ffe9bd', sol: '#a8551f', agua: '#0b0708', aguaClara: '#6a5a78', espuma: '#ffe9c9', ambiente: '#1f1519', borde: '#ff9d4d'},
        },
        salida: {
          olas: 0, rizo: 0, sol: [-0.1, 0.2, -1], discoSol: 0.05, nubes: 0.4, lluvia: 0, niebla: [30, 210],
          color: {arriba: '#86a6c4', medio: '#f3c998', horizonte: '#ffe9bd', sol: '#ffedc4', agua: '#0b0a10', aguaClara: '#6a5a78', espuma: '#ffe9c9', ambiente: '#25202b', borde: '#fff0cf'},
        },
        libreria: {
          olas: 0, rizo: 0, sol: [0.12, 0.5, -1], discoSol: 0, nubes: 0.2, lluvia: 0, niebla: [60, 200],
          color: {arriba: '#d9a566', medio: '#ffe0a6', horizonte: '#fff3d2', sol: '#ffe3ab', agua: '#140d0c', aguaClara: '#6a5a78', espuma: '#ffe9c9', ambiente: '#33262a', borde: '#ffd08a'},
        },
      },
      // Sonidos del mundo (src/animada/sonidos.ts): una carpeta por sonido con uno o varios archivos nivelados a −20 LUFS,
      // más o menos como la voz. Sin su carpeta, ese sonido no suena.
      sonidos: {
        carpeta: 'sfx/animada',
        volumen: {arroyo: 0.3, pasoHierba: 0.4, pasoMadera: 0.5, aleteo: 0.35, viento: 0.6, destello: 0.45, salto: 0.3, respiracion: 0.5, temporal: 1, calma: 0.9, trueno: 1, pasoTierra: 0.6, papiro: 0.7, llama: 0.45, puerto: 0.8, brisa: 0.55, alba: 0.6, cueva: 0.42, cadena: 0.6, noche: 0.5, palmada: 0.6, brote: 0.6},
      },
    },
  },
  // Plataformas donde se publica cada video, en el orden del sufijo de su nombre (p. ej. _yt_tt_ig_fb):
  // duración máxima en segundos por orientación; sin esa orientación, la plataforma no recibe el video.
  plataformas: {
    yt: {vertical: Infinity, horizontal: Infinity}, // YouTube (un vertical de hasta 3 min sale como Short)
    tt: {vertical: 300}, // TikTok
    ig: {vertical: 180}, // Instagram Reels
    fb: {vertical: 180, horizontal: 300}, // Facebook (en vertical, como Reel)
  },
  // npm run publicar (scripts/publicar.ts). Un proyecto de Google sin auditar deja en privado lo que suba,
  // aunque aquí diga 'public': se cambia a mano en YouTube Studio o se pide la auditoría.
  publicacion: {
    youtube: {privacidad: 'public'}, // categoría, «hecho para niños» y permiso: canales.<canal>.youtube
    facebook: {versionGraph: 'v27.0'}, // versión de la Graph API de Meta (caduca a los ~2 años)
  },
  audio: {
    // Volumen final de todos los videos (loudnorm de ffmpeg tras el render).
    // -14 LUFS es la referencia de YouTube, TikTok e Instagram.
    lufs: -14,
    picoDb: -1.5, // techo de picos (true peak) para que no distorsione
  },
  // npm run render -- <guion> --borrador: escala del video (0.5 = 540×960) para revisar ritmo y mezcla rápido
  borrador: {escala: 0.5},
  reel: {
    // archivo o carpeta: de una carpeta, cada item del lote toma el siguiente archivo
    musica: 'musica',
    duracion: 10, // segundos de cada reel, repartidos a partes iguales entre sus imágenes (corte seco)
    animacion: 'zoom' as 'zoom' | 'parallax' | 'video', // movimiento de las imágenes; el guion puede elegir
  },
  // Validación del guion y revisión automática de cada video (no cambia cómo se ven: solo qué se avisa).
  revision: {
    toleranciaDuracion: 0.15, // fracción: aviso si la estimación (o la duración real) se aleja más del objetivo
    palabrasEscena: {min: 12, max: 30}, // una escena más corta encarece imágenes; más larga aburre con la misma imagen
    palabrasPlano: {min: 3}, // un plano de menos palabras dura menos de ~1 s: el corte se ve como un parpadeo
    planoMinSegundos: 1, // tras la voz, con tiempos reales: tres palabras cortas pueden no llegar (sin contar el fundido)
    frasesReel: 3, // máximo de frases en un reel
    maxLineasSubtitulo: 3, // una página de subtítulos con más líneas tapa la imagen
    // Palabras que no deben ir en un prompt: el estilo lo pone estilo.imagenes, y el texto sale mal dibujado.
    promptEstilo: ['cartoon', 'comic', 'anime', 'manga', 'realistic', 'photorealistic', 'oil painting', 'watercolor', 'pixar', 'disney', 'ghibli'],
    promptTexto: ['sign that says', 'text', 'letters', 'caption', 'title', 'words', 'logo'],
    promptNegacion: ['without', 'no', 'not', "n't"], // el modelo resuelve "sin X" quitando o cambiando cosas
    imagen: {
      oscura: 18, // brillo medio (0–255) por debajo del cual la imagen se considera casi negra
      plana: 40, // rango de brillo (máx − mín) por debajo del cual la imagen se considera vacía
      parecidas: 6, // distancia de Hamming de su huella de 64 bits: menos = casi idénticas
    },
    video: {
      lufs: 1, // ± LU respecto a estilo.audio.lufs
      negroSegundos: 0.5, // tramo negro (más largo que el fundido de entrada)
      congeladoSegundos: 3, // imagen sin movimiento (el zoom Ken Burns siempre mueve algo)
      silencioSegundos: 2, // silencio (la pausa entre escenas es de 0,4 s)
    },
    // Revisión visual con Claude de hojas de contactos (se omite sin ANTHROPIC_API_KEY ni `ant auth login`).
    visual: {
      activada: true,
      modelo: 'claude-opus-5-5',
      segundosPorFotograma: 8, // un fotograma representativo cada ~8 s, 12 por hoja (6×2)
      costoPorHoja: 0.02, // USD aproximados por hoja enviada (imagen + respuesta)
      precioMTok: {entrada: 4, salida: 20}, // USD por millón de tokens del modelo, para el coste real del informe
    },
  },
} as const;
