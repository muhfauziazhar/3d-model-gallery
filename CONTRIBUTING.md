# Kirim modelmu

## Sebelum mengirim

Modelnya harus karyamu sendiri, atau memang sudah CC0 dari sumbernya. Yang tidak bisa diterima:

- karakter, senjata, kendaraan, atau logo dari game, film, anime, dan merek, termasuk yang dibuat ulang sendiri
- model hasil unduhan yang lisensinya bukan CC0, walaupun gratis
- model yang meniru foto atau desain produk orang lain

Dengan mengirim model, kamu melepasnya sebagai [CC0 1.0](models/LICENSE). Orang lain boleh memakainya untuk apa saja, dan izin itu tidak bisa ditarik lagi.

## Caranya

1. Fork repo ini.
2. Buat folder `models/nama-model/`. Pakai huruf kecil, angka, dan tanda hubung.
3. Isi dengan tiga file di bawah.
4. Buka pull request. Pemeriksa otomatis akan memberi tahu kalau ada yang kurang.

| File | Ketentuan |
| --- | --- |
| `model.glb` | glTF 2.0, maksimal 20 MB, tekstur sudah di dalam file, tanpa kompresi Draco, Meshopt, atau KTX2 |
| `preview.png` atau `preview.webp` | Latar transparan, maksimal 512 KB, sisi terpanjang sekitar 800 px |
| `model.json` | Salin dari [`models/_template/model.json`](models/_template/model.json) |

Di Blender: **File > Export > glTF 2.0**, pilih format **glTF Binary (.glb)**, dan biarkan **Compression** mati.

## Isi model.json

| Kolom | Wajib | Isi |
| --- | --- | --- |
| `name` | Ya | Nama model, maksimal 60 karakter |
| `desc` | Ya | Satu kalimat, maksimal 160 karakter |
| `author` | Ya | `name`, dan `url` kalau mau |
| `license` | Ya | Selalu `"CC0-1.0"` |
| `source` | Ya | Asal model: dibuat di mana, dan apakah memakai AI |
| `tags` | Ya | 1 sampai 5 kata, huruf kecil. Pakai tag yang sudah ada kalau cocok |
| `stage` | Tidak | Warna latar, contoh `"#e3bf72"`. Pilih yang cukup terang supaya teksnya terbaca |
| `view` | Tidak | Sudut awal dalam derajat: `yaw`, `pitch`, `tilt` |
| `parts` | Tidak | Sampai 6 label yang bisa ditap |

Contoh satu label. `at` adalah titik di model dan `size` adalah lebar area yang di-zoom, keduanya memakai satuan GLB dengan sumbu Y ke atas:

```json
{ "name": "Panci", "desc": "Panci kuah logam dengan tutup.", "at": [0.46, 1.2, 0], "size": 0.75 }
```

## Coba dulu di komputermu

```sh
npm run check
npm run dev
```

## Mengubah kode galeri

Pull request untuk `site/` dan `scripts/` juga diterima. Situsnya HTML, CSS, dan JavaScript biasa tanpa framework. Tolong uji di layar HP sebelum mengirim.
