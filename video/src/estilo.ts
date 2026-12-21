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
  narrado: {
    // historias y resúmenes
    // archivo o carpeta (relativa a public/): de una carpeta se encadenan sus pistas, rotadas según el id
    musica: 'musica',
    volumenMusica: 0.12, // la música queda por debajo de la voz
    zoom: 0.12, // Ken Burns: acercamiento total durante cada escena
    // Cómo se mueve cada imagen: 'zoom' (Ken Burns) o 'parallax' (2.5D: la cámara se desplaza y el
    // primer plano se mueve más que el fondo, según un mapa de profundidad). El guion puede elegirlo.
    animacion: 'zoom' as 'zoom' | 'parallax',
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
    animacion: 'zoom' as 'zoom' | 'parallax', // movimiento de las imágenes; el guion puede elegir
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
