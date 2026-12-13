"""Genera la voz (MP3) y los subtítulos por palabra (JSON) de cada escena con edge-tts.

Los tiempos de cada palabra vienen del propio TTS (WordBoundary), así que no
hace falta transcribir con Whisper: el texto es exacto.

Uso: python voz.py < tareas.json
  tareas.json = {"voz": "es-MX-JorgeNeural", "velocidad": "+0%",
                 "escenas": [{"texto": "...", "mp3": "ruta.mp3", "json": "ruta.json"}]}
El JSON de salida es una lista de Caption de @remotion/captions.
"""
import asyncio
import hashlib
import json
import os
import sys

import edge_tts

TICKS_POR_MS = 10_000  # edge-tts da offsets en unidades de 100 ns
SIGNOS_ANTES = "¿¡«“\"'("
SIGNOS_DESPUES = ".,;:!?…»”\"')"


def con_puntuacion(texto, palabras):
    """Pega a cada palabra del TTS (que llegan sin signos) la puntuación que tiene en el texto.

    >>> con_puntuacion("¿Hola, mundo? Sí.", ["Hola", "mundo", "Sí"])
    ['¿Hola,', 'mundo?', 'Sí.']
    >>> con_puntuacion("Tiene 3 hijos.", ["Tiene", "tres", "hijos"])
    ['Tiene', 'tres', 'hijos.']
    """
    salida, pos = [], 0
    for p in palabras:
        i = texto.find(p, pos)
        if i < 0:  # el TTS normalizó la palabra (números, abreviaturas): se deja tal cual
            salida.append(p)
            continue
        ini, fin = i, i + len(p)
        while ini > pos and texto[ini - 1] in SIGNOS_ANTES:
            ini -= 1
        while fin < len(texto) and texto[fin] in SIGNOS_DESPUES:
            fin += 1
        salida.append(texto[ini:fin])
        pos = fin
    return salida


async def generar(texto, voz, velocidad, ruta_mp3, ruta_json):
    comunicar = edge_tts.Communicate(texto, voz, rate=velocidad, boundary="WordBoundary")
    subtitulos = []
    os.makedirs(os.path.dirname(ruta_mp3) or ".", exist_ok=True)
    with open(ruta_mp3, "wb") as mp3:
        async for trozo in comunicar.stream():
            if trozo["type"] == "audio":
                mp3.write(trozo["data"])
            elif trozo["type"] == "WordBoundary":
                inicio = trozo["offset"] / TICKS_POR_MS
                fin = (trozo["offset"] + trozo["duration"]) / TICKS_POR_MS
                subtitulos.append({
                    # @remotion/captions es sensible a espacios: cada palabra salvo la primera lleva uno delante
                    "text": (" " if subtitulos else "") + trozo["text"],
                    "startMs": round(inicio),
                    "endMs": round(fin),
                    "timestampMs": round(inicio),
                    "confidence": None,
                })
    if not subtitulos:
        raise RuntimeError(f"edge-tts no devolvió tiempos por palabra para la voz {voz}")
    palabras = con_puntuacion(texto, [s["text"].lstrip() for s in subtitulos])
    for s, palabra in zip(subtitulos, palabras):
        s["text"] = (" " if s["text"].startswith(" ") else "") + palabra
    with open(ruta_json, "w", encoding="utf-8") as f:
        json.dump(subtitulos, f, ensure_ascii=False, indent=1)


def clave(texto, voz, velocidad):
    """Identifica un audio: si no cambian texto, voz ni velocidad, se reutiliza el ya generado."""
    return hashlib.sha1(f"{voz}|{velocidad}|{texto}".encode("utf-8")).hexdigest()


async def generar_con_reintentos(texto, voz, velocidad, ruta_mp3, ruta_json, intentos=3):
    # edge-tts es un servicio en red: un corte puntual no debe tumbar un render de 20 escenas.
    for intento in range(1, intentos + 1):
        try:
            return await generar(texto, voz, velocidad, ruta_mp3, ruta_json)
        except Exception as e:
            if intento == intentos:
                raise
            print(f"    [aviso] edge-tts falló ({e}); reintento {intento}/{intentos - 1}", flush=True)
            await asyncio.sleep(2 * intento)


async def main():
    # Leer bytes: en Windows sys.stdin decodifica como cp1252 y corrompe los acentos (vivía -> vivÃ­a).
    tareas = json.loads(sys.stdin.buffer.read().decode("utf-8"))
    voz, velocidad = tareas["voz"], tareas.get("velocidad", "+0%")
    for i, escena in enumerate(tareas["escenas"], 1):
        k = clave(escena["texto"], voz, velocidad)
        marca = escena["mp3"] + ".clave"
        if all(os.path.exists(p) for p in (escena["mp3"], escena["json"], marca)) and open(marca).read() == k:
            print(f"  voz {i}/{len(tareas['escenas'])}: reutilizada", flush=True)
            continue
        print(f"  voz {i}/{len(tareas['escenas'])}: {escena['mp3']}", flush=True)
        await generar_con_reintentos(escena["texto"], voz, velocidad, escena["mp3"], escena["json"])
        with open(marca, "w") as f:  # la clave se escribe al final: un audio a medias nunca se reutiliza
            f.write(k)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    asyncio.run(main())
