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
  reel: {
    fondo: 'fondos/fondo.mp4',
    musica: 'musica/musica.mp3',
    duracionMax: 10, // segundos; se recorta a la duración del fondo si es menor
  },
} as const;
