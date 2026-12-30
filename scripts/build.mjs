// Memeriksa semua model, lalu menyusun situs statis ke dist/.
// Pakai --check untuk memeriksa saja.
import { cp, mkdir, readdir, readFile, rm, writeFile, lstat } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MB = 1024 * 1024;
const MAX_MODEL = 20 * MB;
const MAX_PREVIEW = 0.5 * MB;
const ALLOWED = new Set(['model.glb', 'model.json', 'preview.png', 'preview.webp']);
// Ekstensi yang butuh decoder tambahan dan belum didukung penampil.
const UNSUPPORTED = ['KHR_draco_mesh_compression', 'EXT_meshopt_compression', 'KHR_texture_basisu'];

const isText = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const isNumber = v => typeof v === 'number' && Number.isFinite(v);

function readGlb(buf) {
  if (buf.length < 20 || buf.toString('latin1', 0, 4) !== 'glTF') throw new Error('bukan file GLB');
  if (buf.readUInt32LE(4) !== 2) throw new Error('harus glTF versi 2.0');
  if (buf.readUInt32LE(8) !== buf.length) throw new Error('ukuran file tidak cocok, kemungkinan rusak');
  const size = buf.readUInt32LE(12);
  if (buf.toString('latin1', 16, 20) !== 'JSON' || 20 + size > buf.length) throw new Error('bagian JSON rusak');
  return JSON.parse(buf.toString('utf8', 20, 20 + size));
}

function countTriangles(gltf) {
  let total = 0;
  for (const mesh of gltf.meshes ?? []) {
    for (const p of mesh.primitives ?? []) {
      const n = gltf.accessors?.[p.indices ?? p.attributes?.POSITION]?.count ?? 0;
      const mode = p.mode ?? 4;
      if (mode === 4) total += Math.floor(n / 3);
      else if (mode === 5 || mode === 6) total += Math.max(0, n - 2);
    }
  }
  return total;
}

function checkMeta(m) {
  const e = [];
  if (!m || typeof m !== 'object' || Array.isArray(m)) return ['model.json harus berupa objek'];
  if (!isText(m.name, 60)) e.push('"name" wajib diisi, maksimal 60 karakter');
  if (!isText(m.desc, 160)) e.push('"desc" wajib diisi, maksimal 160 karakter');
  if (!isText(m.author?.name, 60)) e.push('"author.name" wajib diisi');
  if (m.author?.url !== undefined && !/^https:\/\/\S+$/.test(m.author.url)) e.push('"author.url" harus diawali https://');
  if (m.license !== 'CC0-1.0') e.push('"license" harus "CC0-1.0"');
  if (!isText(m.source, 200)) e.push('"source" wajib diisi: jelaskan asal modelnya');
  if (!Array.isArray(m.tags) || m.tags.length < 1 || m.tags.length > 5 || !m.tags.every(t => /^[a-z0-9]+( [a-z0-9]+)*$/.test(t)))
    e.push('"tags" harus berisi 1 sampai 5 kata, huruf kecil semua');
  if (m.stage !== undefined && !/^#[0-9a-f]{6}$/i.test(m.stage)) e.push('"stage" harus warna hex, contoh "#e3bf72"');
  if (m.view !== undefined && !(m.view && typeof m.view === 'object' && Object.entries(m.view).every(([k, v]) => ['yaw', 'pitch', 'tilt'].includes(k) && isNumber(v))))
    e.push('"view" hanya boleh berisi angka yaw, pitch, dan tilt');
  if (m.parts !== undefined && !(Array.isArray(m.parts) && m.parts.length <= 6 && m.parts.every(p =>
    isText(p?.name, 24) && isText(p.desc, 160) && Array.isArray(p.at) && p.at.length === 3 && p.at.every(isNumber) && isNumber(p.size) && p.size > 0)))
    e.push('"parts" maksimal 6, masing-masing butuh name, desc, at [x, y, z], dan size');
  return e;
}

async function checkModel(id) {
  const dir = join(ROOT, 'models', id);
  const errors = [];
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) errors.push('nama folder hanya boleh huruf kecil, angka, dan tanda hubung');
  const files = await readdir(dir);
  for (const f of files) {
    if (!ALLOWED.has(f)) errors.push(`file "${f}" tidak dikenal`);
    else if (!(await lstat(join(dir, f))).isFile()) errors.push(`"${f}" harus file biasa`);
  }
  if (errors.length) return { errors };

  let meta, gltf, bytes = 0;
  if (!files.includes('model.json')) errors.push('model.json belum ada');
  else {
    try { meta = JSON.parse(await readFile(join(dir, 'model.json'), 'utf8')); errors.push(...checkMeta(meta)); }
    catch (err) { errors.push(`model.json tidak bisa dibaca: ${err.message}`); }
  }

  if (!files.includes('model.glb')) errors.push('model.glb belum ada');
  else {
    const buf = await readFile(join(dir, 'model.glb'));
    bytes = buf.length;
    if (bytes > MAX_MODEL) errors.push(`model.glb ${(bytes / MB).toFixed(1)} MB, maksimal ${MAX_MODEL / MB} MB`);
    try {
      gltf = readGlb(buf);
      if ([...(gltf.buffers ?? []), ...(gltf.images ?? [])].some(x => x.uri && !x.uri.startsWith('data:')))
        errors.push('model.glb merujuk file luar, gabungkan semua tekstur ke dalam GLB');
      const bad = (gltf.extensionsRequired ?? []).filter(x => UNSUPPORTED.includes(x));
      if (bad.length) errors.push(`kompresi belum didukung: ${bad.join(', ')}`);
      if (!countTriangles(gltf)) errors.push('model.glb tidak punya permukaan');
    } catch (err) { errors.push(`model.glb: ${err.message}`); }
  }

  const previews = files.filter(f => f.startsWith('preview.'));
  if (previews.length !== 1) errors.push('harus ada tepat satu preview.png atau preview.webp');
  else {
    const buf = await readFile(join(dir, previews[0]));
    const ok = previews[0].endsWith('.png')
      ? buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      : buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP';
    if (!ok) errors.push(`${previews[0]} bukan gambar yang valid`);
    if (buf.length > MAX_PREVIEW) errors.push(`${previews[0]} lebih dari ${MAX_PREVIEW / 1024} KB`);
  }
  if (errors.length) return { errors };

  const { name, desc, author, license, source, tags, stage, view, parts } = meta;
  return { errors, entry: { id, name, desc, author, license, source, tags, stage, view, parts, preview: previews[0], bytes, triangles: countTriangles(gltf) } };
}

const dirs = (await readdir(join(ROOT, 'models'), { withFileTypes: true }))
  .filter(d => d.isDirectory() && !d.name.startsWith('_')).map(d => d.name).sort();

const catalog = [];
let failed = false;
for (const id of dirs) {
  const { errors, entry } = await checkModel(id);
  if (errors.length) {
    failed = true;
    console.error(`GAGAL  models/${id}`);
    for (const e of errors) console.error(`       - ${e}`);
  } else {
    catalog.push(entry);
    console.log(`OK     models/${id} (${entry.triangles} segitiga, ${(entry.bytes / 1024).toFixed(0)} KB)`);
  }
}
if (failed) process.exit(1);

if (!process.argv.includes('--check')) {
  const dist = join(ROOT, 'dist');
  await rm(dist, { recursive: true, force: true });
  await cp(join(ROOT, 'site'), dist, { recursive: true });
  for (const m of catalog) {
    await mkdir(join(dist, 'models', m.id), { recursive: true });
    for (const f of ['model.glb', m.preview]) await cp(join(ROOT, 'models', m.id, f), join(dist, 'models', m.id, f));
  }
  await cp(join(ROOT, 'models', 'LICENSE'), join(dist, 'models', 'LICENSE.txt'));
  await writeFile(join(dist, 'catalog.json'), JSON.stringify(catalog));
  console.log(`\n${catalog.length} model disusun ke dist/`);
}
