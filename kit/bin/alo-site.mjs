#!/usr/bin/env node
// alo-site: the Ālo Labs site kit command.
//   create | build | preview | og | doctor | upgrade
// build, preview and og live here; create, upgrade and doctor are in engine/scaffold.mjs and
// engine/doctor.mjs, which export create/upgrade/doctor({ args, cwd }) -> exit code.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const engine = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'engine');

const USAGE = `Usage: alo-site <command> [options]

Commands:
  create <dir>      Start a new site in <dir>
  build             Build the site into dist
  preview           Build the site, then serve it at the path of its url
  og                Draw og.png, the social preview, from the site
  doctor            Check the site for drift from the kit
  upgrade <ver>     Move the site to another kit version

Options (build, preview, og):
  --site <dir>          The site folder, with site.config.yaml (default: the working directory)
  --out <dir>           Where to build (default: <site>/dist)
  --url <https url>     The address the site is built for (default: $SITE_URL, then the url in site.config.yaml)
  --content <dir>       Read the Markdown from another folder (build, preview)
  --external-root <dir> The repository root that external doc sources are read from (build, preview)
  --port <number>       Port for preview (default: $PORT, then 4173)
  --help                Show this text

The chromium that og draws with is found by Playwright; set ALO_SITE_CHROMIUM to use another one.
`;

const usageError = (message) => {
  console.error(`${message ? `${message}\n\n` : ''}${USAGE}`);
  return 2;
};

async function delegate(file, name, args) {
  const module = path.join(engine, file);
  if (!existsSync(module)) { console.error(`alo-site ${name} is not available in this version of the kit`); return 1; }
  const fn = (await import(pathToFileURL(module).href))[name];
  if (typeof fn !== 'function') { console.error(`alo-site ${name} is not available in this version of the kit`); return 1; }
  return (await fn({ args, cwd: process.cwd() })) ?? 0;
}

async function main(argv) {
  const [command, ...rest] = argv;
  if (command === '--help' || command === '-h') { console.log(USAGE); return 0; }
  if (!command) return usageError('');
  if (['create', 'upgrade'].includes(command)) return delegate('scaffold.mjs', command, rest);
  if (command === 'doctor') return delegate('doctor.mjs', command, rest);
  if (!['build', 'preview', 'og'].includes(command)) return usageError(`alo-site: unknown command "${command}"`);

  let values;
  try {
    ({ values } = parseArgs({
      args: rest, strict: true, allowPositionals: false,
      options: { site: { type: 'string' }, out: { type: 'string' }, url: { type: 'string' }, content: { type: 'string' }, 'external-root': { type: 'string' }, port: { type: 'string' }, help: { type: 'boolean' } },
    }));
  } catch (error) { return usageError(`alo-site ${command}: ${error.message}`); }
  if (values.help) { console.log(USAGE); return 0; }
  const abs = (value) => (value === undefined ? undefined : path.resolve(value));
  const siteDir = abs(values.site) ?? process.cwd();

  try {
    if (command === 'og') {
      const { generateOg } = await import('../engine/og.mjs');
      const file = await generateOg({ siteDir });
      console.log(`Wrote ${path.relative(process.cwd(), file) || file}`);
      return 0;
    }
    const { build } = await import('../engine/build.mjs');
    const outDir = abs(values.out) ?? path.join(siteDir, 'dist');
    const result = await build({ siteDir, siteUrl: values.url ?? process.env.SITE_URL, outDir, contentDir: abs(values.content), externalRoot: abs(values['external-root']) });
    if (command === 'build') {
      console.log(`Built ${result.config.name} ${result.version} site for ${result.root} in ${path.relative(process.cwd(), result.outDir) || '.'} (${result.pages} Docs and Help pages)`);
      return 0;
    }
    const { serve } = await import('../engine/serve.mjs');
    const server = await serve(result.outDir, result.base, Number(values.port ?? process.env.PORT ?? 4173));
    console.log(`Serving ${result.config.name} at ${server.url} (Ctrl+C to stop)`);
    return await new Promise(() => {}); // until the process is stopped
  } catch (error) {
    console.error(command === 'og' ? `og failed: ${error.message}` : `Build failed: ${error.message}`);
    return 1;
  }
}

process.exitCode = await main(process.argv.slice(2));
