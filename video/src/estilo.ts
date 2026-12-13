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
  logo: {
    activado: true,
    archivo: 'assets/logo.png',
    posicion: 'bottom-right' as 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right',
    escala: 0.15, // fracción del ancho del video
    opacidad: 0.8,
    margen: 40,
  },
  voz: {
    es: 'es-MX-JorgeNeural', // voces de edge-tts; listar con: edge-tts --list-voices
    en: 'en-US-ChristopherNeural',
    velocidad: '+0%',
  },
  subtitulos: {
    tamano: 72,
    color: 'white',
    colorActivo: '#FFD400', // palabra que se está diciendo
    anchoCaja: 950,
    margenInferior: 380, // px desde abajo (deja sitio a la interfaz de TikTok/Reels)
    agruparMs: 1200, // palabras dentro de esta ventana se muestran juntas
  },
  historia: {
    musica: 'musica/musica.mp3',
    volumenMusica: 0.12, // la música queda por debajo de la voz
    zoom: 0.12, // Ken Burns: acercamiento total durante cada escena
    fundidoFrames: 12, // entrada de cada escena desde negro
    pausaMs: 400, // silencio tras la voz de cada escena
  },
  reel: {
    fondo: 'fondos/fondo.mp4',
    musica: 'musica/musica.mp3',
    duracionMax: 10, // segundos; se recorta a la duración del fondo si es menor
  },
} as const;
