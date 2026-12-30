# 3D Model Gallery

Library model 3D gratis yang bisa dilihat langsung di browser, termasuk dari HP. Semua modelnya CC0: pakai untuk game, video, cetak 3D, atau jualan, tanpa izin dan tanpa kredit.

*A free, open library of CC0 3D models you can view in the browser.*

**Galeri:** https://muhfauziazhar.github.io/3d-model-gallery/

## Pakai modelnya

Buka model di galeri, lalu tap **Unduh GLB**. File GLB bisa dibuka di Blender, Godot, Unity (lewat plugin glTF), Three.js, dan 3D Builder.

## Kirim modelmu

Baca [CONTRIBUTING.md](CONTRIBUTING.md). Singkatnya: buat satu folder di `models/`, isi tiga file, lalu buka pull request.

## Jalankan di komputer sendiri

Butuh Node.js 20 atau lebih baru. Tidak ada paket yang perlu diinstal.

```sh
npm run check   # periksa semua model
npm run dev     # susun galeri, lalu buka http://localhost:4173
```

| Folder | Isi |
| --- | --- |
| `models/` | Satu folder per model |
| `site/` | Halaman galeri dan penampil 3D |
| `scripts/` | Pemeriksa model dan penyusun situs |

## Lisensi

- Model dan gambar preview di `models/`: [CC0 1.0](models/LICENSE)
- Kode dan dokumentasi: [MIT](LICENSE)

Menemukan model yang menjiplak karya orang? [Laporkan di sini](https://github.com/muhfauziazhar/3d-model-gallery/issues/new?template=laporkan-model.yml).
