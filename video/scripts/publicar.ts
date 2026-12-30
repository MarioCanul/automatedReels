// Publica en YouTube y Facebook los MP4 ya renderizados de un guion, con los textos de salida/<canal>/<…>_publicacion.md.
// Uso: npm run publicar -- <guion.json>              muestra lo que subiría, sin publicar nada
//      npm run publicar -- <guion.json> --confirmar  publica
//      npm run publicar -- --autorizar-youtube       una vez: permiso del canal, se guarda en .env
//      npm run publicar -- --autorizar-youtube --canal=lumi   lo mismo para otro canal (estilo.canales)
//      --programar=2026-12-17T09:00 (hora local): YouTube lo publica a esa hora; Facebook se omite
//      --orientacion=vertical: solo esa versión del guion
//      --reel=2: solo ese reel del lote (cada reel tiene su archivo de textos)
// Cada red sale del sufijo del MP4 (_yt…_fb). Lo publicado se anota en salida/<canal>/<base>_publicado.json y no se repite.
import {createHash, randomBytes} from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import type {AddressInfo} from 'node:net';
import path from 'node:path';
import {estilo} from '../src/estilo.ts';
import {esquemaGuion, type Canal} from '../src/esquema.ts';
import {nombreBase, orientacionesDe, type Orientacion} from './plan.ts';
import {versionesDe} from './recursos.ts';
import {duracionDe} from './revision.ts';
import {conVariable, esReel, faltan, fechaProgramada, leerPublicacion, problemasYoutube, soloReel, subirFacebook, subirYoutube, tituloPara, type Publicado} from './redes.ts';

const raizSalida = path.resolve(import.meta.dirname, '..', '..', 'salida');
const rutaEnv = path.resolve(import.meta.dirname, '..', '..', '.env');
const opcion = (nombre: string) => process.argv.find((a) => a.startsWith(`--${nombre}=`))?.split('=')[1];

/** OAuth de escritorio con PKCE: abre el consentimiento de Google y guarda el refresh token en .env sin mostrarlo. */
const autorizarYoutube = async (canal: Canal) => {
  // cada canal tiene su proyecto de Google Cloud: su cliente y su secreto (estilo.canales.<canal>.youtube)
  const {cliente, secreto, token: variable} = estilo.canales[canal].youtube;
  const sinCliente = [cliente, secreto].filter((v) => !process.env[v]);
  if (sinCliente.length) throw new Error(`Faltan en .env: ${sinCliente.join(', ')} (ver docs/publicar.md)`);
  const verificador = randomBytes(32).toString('base64url');
  const estado = randomBytes(16).toString('hex');
  const servidor = http.createServer();
  await new Promise<void>((ok) => servidor.listen(0, '127.0.0.1', ok));
  const redirect = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
  const url = `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: process.env[cliente]!,
    redirect_uri: redirect,
    response_type: 'code',
    // subida + lectura del canal (npm run estadisticas); un permiso viejo solo de subida obliga a repetir esto
    scope: 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly',
    access_type: 'offline',
    prompt: 'consent',
    code_challenge: createHash('sha256').update(verificador).digest('base64url'),
    code_challenge_method: 'S256',
    state: estado,
  })}`;
  console.log(`Abre esta dirección, entra con la cuenta y elige el canal «${estilo.canales[canal].nombre}»:\n\n${url}\n\nEsperando la respuesta de Google…`);
  const codigo = await new Promise<string>((ok, mal) =>
    servidor.on('request', (req, res) => {
      const q = new URL(req.url ?? '/', redirect).searchParams;
      if (q.get('state') !== estado) return res.writeHead(400).end();
      res.writeHead(200, {'Content-Type': 'text/plain; charset=utf-8'}).end(q.get('code') ? 'Listo: ya puedes cerrar esta pestaña.' : `Error: ${q.get('error')}`);
      const c = q.get('code');
      if (c) ok(c);
      else mal(new Error(`Google respondió: ${q.get('error')}`));
    }),
  ).finally(() => servidor.close());
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      code: codigo,
      client_id: process.env[cliente]!,
      client_secret: process.env[secreto]!,
      redirect_uri: redirect,
      grant_type: 'authorization_code',
      code_verifier: verificador,
    }),
  });
  const j = (await r.json()) as {refresh_token?: string; error?: string};
  if (!r.ok || !j.refresh_token) throw new Error(`No llegó el permiso (${j.error ?? `HTTP ${r.status}`})`);
  fs.writeFileSync(rutaEnv, conVariable(fs.existsSync(rutaEnv) ? fs.readFileSync(rutaEnv, 'utf8') : '', variable, j.refresh_token));
  console.log(`Permiso guardado en .env (${variable}). Ya puedes publicar y ver estadísticas.`);
};

const main = async () => {
  if (process.argv.includes('--autorizar-youtube')) {
    const canal = opcion('canal') ?? 'entrelineas';
    if (!(canal in estilo.canales)) throw new Error(`--canal=${canal}: no existe; canales: ${Object.keys(estilo.canales).join(', ')}`);
    return autorizarYoutube(canal as Canal);
  }
  const arg = process.argv[2];
  if (!arg || arg.startsWith('--')) throw new Error('Uso: npm run publicar -- <guion.json> [--confirmar] [--programar=AAAA-MM-DDTHH:MM] [--orientacion=vertical|horizontal] [--reel=N] | --autorizar-youtube [--canal=<canal>]');
  const confirmar = process.argv.includes('--confirmar');
  const programar = opcion('programar');
  const publicarEn = programar ? fechaProgramada(programar) : undefined;
  const soloOrientacion = opcion('orientacion');
  if (soloOrientacion && soloOrientacion !== 'vertical' && soloOrientacion !== 'horizontal') throw new Error('--orientacion=vertical o --orientacion=horizontal');
  const guion = esquemaGuion.parse(JSON.parse(fs.readFileSync(path.resolve(process.env.INIT_CWD ?? process.cwd(), arg), 'utf8')));
  const salida = path.join(raizSalida, guion.canal); // cada canal en su carpeta, como el render

  const numeroReel = opcion('reel');
  if (numeroReel !== undefined && guion.formato !== 'reel') throw new Error('--reel solo vale para guiones de reels');

  const videos: {base: string; o: Orientacion}[] =
    guion.formato === 'reel' ? guion.items.map((_, i) => ({base: nombreBase(guion, 'vertical', i), o: 'vertical'})) : orientacionesDe(guion).map((o) => ({base: nombreBase(guion, o), o}));
  const elegidos = numeroReel !== undefined ? soloReel(videos, numeroReel) : soloOrientacion ? videos.filter((v) => v.o === soloOrientacion) : videos;
  const archivos = fs.existsSync(salida) ? fs.readdirSync(salida) : [];
  const perfil = estilo.canales[guion.canal];
  console.log(`Canal: ${perfil.nombre}${perfil.youtube.paraNinos ? ' (hecho para niños)' : ''}`);
  let errores = 0;

  for (const {base, o} of elegidos) {
    const archivo = versionesDe(archivos, base)[0];
    if (!archivo) {
      console.log(`✗ ${base}: no hay MP4 en salida/${guion.canal}/ (renderiza primero)`);
      errores++;
      continue;
    }
    // un reel es un video distinto de los demás del lote: cada uno lleva sus textos
    const rutaMd = path.join(salida, `${guion.formato === 'reel' ? base : guion.id}_${guion.idioma}_publicacion.md`);
    if (!fs.existsSync(rutaMd)) {
      console.log(`✗ ${base}: no existe ${path.basename(rutaMd)}; escribe antes los textos de publicación (paso 6 de la skill crear-video)`);
      errores++;
      continue;
    }
    const textos = leerPublicacion(fs.readFileSync(rutaMd, 'utf8'));
    const sufijo = archivo.slice(base.length + 1, -4).split('_');
    const reel = esReel(o, duracionDe(path.join(salida, archivo)));
    const rutaRegistro = path.join(salida, `${base}_publicado.json`);
    const registro: Record<string, Publicado> = fs.existsSync(rutaRegistro) ? JSON.parse(fs.readFileSync(rutaRegistro, 'utf8')) : {};
    console.log(`\n${archivo}`);

    const redes = [
      {red: 'youtube', codigo: 'yt', nombre: 'YouTube'},
      {red: 'facebook', codigo: 'fb', nombre: 'Facebook'},
    ] as const;
    for (const {red, codigo, nombre} of redes) {
      if (!sufijo.includes(codigo)) continue;
      if (registro[red]) {
        console.log(`  ${nombre}: ya publicado → ${registro[red].url}`);
        continue;
      }
      const problemas = red === 'youtube' ? problemasYoutube(textos.youtube) : textos.facebook ? [] : ['falta la sección «## Facebook»'];
      if (problemas.length) {
        console.log(`  ✗ ${nombre}: ${problemas.join('; ')} en ${path.basename(rutaMd)}`);
        errores++;
        continue;
      }
      if (publicarEn && red === 'facebook') {
        // shortcut: Facebook no se programa; publicarlo ahora rompería la hora elegida. Súbelo aparte si hace falta.
        console.log('  – Facebook: omitido, --programar solo programa YouTube');
        continue;
      }
      const sinCredenciales = red === 'youtube' ? faltan.youtube(guion.canal) : faltan.facebook(guion.canal);
      if (sinCredenciales.length) {
        console.log(`  – ${nombre}: omitido, faltan en .env ${sinCredenciales.join(', ')} (ver docs/publicar.md)`);
        continue;
      }
      const yt = textos.youtube!;
      const texto = red === 'youtube' ? {titulo: tituloPara(yt.titulo!, o), descripcion: yt.descripcion!} : textos.facebook!;
      if (!confirmar) {
        console.log(
          typeof texto === 'string'
            ? `  ${nombre} (${reel ? 'reel' : 'video'}):\n${texto.replace(/^/gm, '    ')}`
            : `  ${nombre}: «${texto.titulo}»${publicarEn ? ` (programado para ${new Date(publicarEn).toLocaleString('es-MX')})` : ''}\n${texto.descripcion.replace(/^/gm, '    ')}`,
        );
        continue;
      }
      try {
        process.stdout.write(`  ${nombre}: subiendo… `);
        const hecho = typeof texto === 'string' ? await subirFacebook(path.join(salida, archivo), texto, reel, guion.canal) : await subirYoutube(path.join(salida, archivo), texto, guion.idioma, o, publicarEn, guion.canal);
        registro[red] = hecho;
        fs.writeFileSync(rutaRegistro, JSON.stringify(registro, null, 2));
        console.log(`✓ ${hecho.url}${hecho.nota ? ` (${hecho.nota})` : ''}`);
      } catch (e) {
        console.log(`✗ ${e instanceof Error ? e.message : e}`);
        errores++;
      }
    }
  }
  if (!confirmar) console.log('\nVista previa: no se publicó nada. Para publicar, repite con --confirmar.');
  if (errores) process.exitCode = 1;
};

main().catch((e) => {
  console.error(`[error] ${e instanceof Error ? e.message : e}`);
  process.exit(1);
});
