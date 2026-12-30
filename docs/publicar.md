# Publicar en YouTube y Facebook

`npm run publicar` sube los MP4 de `salida/<canal>/` a las redes que indica su sufijo (`_yt…_fb`), con los textos de `salida/<canal>/<id>_<idioma>_publicacion.md` (cada reel de un lote, con los suyos: `<prefijo>_01_<idioma>_publicacion.md`). Las credenciales se configuran una sola vez en `.env`, siguiendo los pasos de abajo.

```bash
npm run publicar -- ../guiones/<guion>.json              # vista previa: qué se subiría y con qué texto
npm run publicar -- ../guiones/<guion>.json --confirmar  # publica
npm run publicar -- ../guiones/<guion>.json --confirmar --programar=2026-12-17T09:00 --orientacion=vertical
                                                         # YouTube lo publica a esa hora local; solo el vertical; Facebook se omite
npm run publicar -- ../guiones/<reels>.json --reel=2     # solo el segundo reel del lote (p. ej. para programar cada uno en su día)
npm run publicar -- --autorizar-youtube                  # una vez: permiso del canal de YouTube (subir y leer)
npm run publicar -- --autorizar-youtube --canal=lumi     # lo mismo para otro canal (estilo.canales); se guarda en su variable
npm run estadisticas                                     # vistas, me gusta y comentarios de cada video del canal
npm run estadisticas -- --canal=lumi                     # las del canal infantil
```

- **YouTube:** el vertical sale como Short y el horizontal como video normal (sin `#Shorts` en el título). Se marca como contenido sintético, porque las imágenes y la voz están generadas.
- **Facebook:** un vertical de 3 a 90 s sale como Reel, y cualquier otro como video de la página. Se marca como creado con IA.
- **Registro:** cada publicación se anota en `salida/<canal>/<base>_publicado.json` y no se repite. Para volver a subir un video, borra la entrada de esa red en ese archivo.
- **Sin credenciales:** si faltan las de una red, esa red se omite y la otra se publica igual.

## YouTube (una vez, unos 15 minutos)

1. Entra en [Google Cloud Console](https://console.cloud.google.com/) con la cuenta del canal y crea un proyecto, por ejemplo «Entre Líneas».
2. En **APIs y servicios → Biblioteca**, busca **YouTube Data API v3** y pulsa **Habilitar**.
3. En **Google Auth Platform** (pantalla de consentimiento de OAuth):
   - tipo **Externo**;
   - nombre de la app y tu correo;
   - en **Público**, pulsa **Publicar app** para que quede **En producción**. En modo «Prueba», el permiso caduca cada 7 días.
4. En **Clientes → Crear cliente**, elige el tipo **App de escritorio**. Copia el ID y el secreto en `.env`, en `YOUTUBE_CLIENT_ID` y `YOUTUBE_CLIENT_SECRET`.
5. Desde `video/`, ejecuta `npm run publicar -- --autorizar-youtube` y abre el enlace que aparece:
   - elige la cuenta, y el canal si tienes varios;
   - Google avisará de que «no ha verificado esta app»: pulsa **Configuración avanzada → Ir a … (no seguro)**. Es normal, porque la app es tuya;
   - acepta. El permiso se guarda solo en `.env`, en `YOUTUBE_REFRESH_TOKEN`.
   - el permiso incluye subir videos y leer el canal (`npm run estadisticas`). Si lo autorizaste antes de que existiera ese comando, solo tiene permiso de subida: repite este paso.
6. **Otro canal** (p. ej. el infantil, Cuentos de Lumi): `npm run publicar -- --autorizar-youtube --canal=lumi` y, en el consentimiento, elige ese canal. Lumi tiene su propio proyecto de Google Cloud (pasos 1–4 en la cuenta de Lumi): su ID y su secreto van en `YOUTUBE_CLIENT_ID_LUMI` y `YOUTUBE_CLIENT_SECRET_LUMI`, y el permiso se guarda en `YOUTUBE_REFRESH_TOKEN_LUMI` (`estilo.canales.lumi.youtube`). Cada guion se publica en la cuenta de su `"canal"`; los de `lumi` se suben como **hechos para niños** (sin comentarios ni anuncios personalizados). La cuota diaria de la API (~6 subidas) es de cada proyecto de Google, así que cada canal tiene la suya. En Facebook, cada canal publica en su propia página: `FACEBOOK_PAGE_ID_LUMI` y `FACEBOOK_PAGE_TOKEN_LUMI` (`estilo.canales.lumi.facebook`), que se consiguen igual que las de Entre Líneas.

**Videos privados:** mientras el proyecto no pase la auditoría de YouTube, todo lo que suba la API queda **privado**. Hay dos salidas:
- cambiar cada video a público en YouTube Studio, que es un clic por video;
- pedir la auditoría en el formulario «YouTube API Services – Audit and Quota Extension», que tarda semanas.

La cuota gratis alcanza para unos 6 videos al día.

## Facebook (una vez, unos 15 minutos)

Hace falta una **página** de Facebook, no un perfil personal. Para comprobarlo, abre Facebook y cambia al perfil «Entre Lineas»: si en el menú de la izquierda aparece «Panel profesional» o «Configuración de la página», es una página.

1. En [Meta for Developers](https://developers.facebook.com/apps/), ve a **Crear app** y elige el caso de uso **Administrar todo en tu página**. Si te pide un portfolio comercial, puedes dejarlo sin conectar.
2. Abre **Herramientas → Explorador de la API Graph**:
   - elige tu app;
   - en **Permisos**, añade `pages_show_list`, `pages_read_engagement` y `pages_manage_posts`;
   - pulsa **Generate Access Token** y acepta con tu página marcada.
3. Copia ese token y ábrelo en **Herramientas → Depurador de tokens de acceso**. Pulsa **Ampliar token de acceso** y copia el token largo que aparece, que dura 60 días.
4. Vuelve al Explorador, pega el token largo y consulta `me/accounts`. En la fila de tu página:
   - `id` va en `.env` como `FACEBOOK_PAGE_ID`;
   - `access_token` va en `.env` como `FACEBOOK_PAGE_TOKEN`.
5. Comprueba ese token de página en el depurador: debe decir **Caduca: nunca**.

La app puede quedarse en modo desarrollo porque eres su administrador. **En la primera publicación**, comprueba desde otra cuenta, o sin iniciar sesión, que el Reel se ve en público. Si no se ve, cambia la app a modo **Activo**.

La API de Reels admite hasta 30 publicaciones al día por página.

## Si algo falla

- **YouTube «el permiso caducó o se revocó»:** repite el paso 5. Revisa también que la app siga **En producción**.
- **Facebook con error 190:** el token no es válido. Repite los pasos 2 a 4 de Facebook.
- **Facebook con un error de versión:** sube `estilo.publicacion.facebook.versionGraph` en `video/src/estilo.ts`.
- **Cualquier otro error:** el mensaje incluye la respuesta de la API. El video no queda anotado en el registro, así que puedes repetir sin riesgo de que se publique dos veces.
