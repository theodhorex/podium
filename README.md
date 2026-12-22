# Podium

Copilot wawancara desktop yang privat: mendengarkan audio wawancara secara langsung, menyarankan jawaban dan poin kilasan secara real-time, menyelesaikan tugas koding dari tangkapan layar, serta menyimpan profil karier dan riwayat sesi di komputer Anda sendiri.

Seluruh antarmuka menggunakan **Bahasa Indonesia**, tetapi Podium menerima pertanyaan dalam **bahasa apa pun** — baik lewat ketikan maupun transkripsi suara. Dengan pengaturan bahasa jawaban **Otomatis**, bahasa jawaban mengikuti bahasa pertanyaan pewawancara. Anda juga bisa memaksa jawaban ke Bahasa Indonesia atau Inggris di Pengaturan.

## Fitur

- **Copilot langsung** — transkripsi langsung audio pewawancara (dan mikrofon Anda), deteksi pertanyaan, jawaban streaming, dan poin kilasan.
- **Overlay mengambang** — jendela selalu-di-atas yang bisa disembunyikan dari berbagi layar di platform yang mendukung, dengan mode **Lengkap** dan **Kilasan**.
- **Koding & tangkapan layar** — ambil tangkapan layar lalu minta solusi koding beserta penjelasan pendekatan dan kompleksitas.
- **Profil karier** — impor resume (PDF, DOCX, TXT, MD) atau isi manual; kontak, tautan, keahlian, pengalaman, proyek, pendidikan, kepemimpinan, penghargaan, dan cerita STAR dipakai untuk mempersonalisasi jawaban. Profil bawaan sudah berisi data pemilik laptop ini dan dapat diedit penuh.
- **Tiga penyedia AI** — OpenCode (model gratis, tanpa kunci), Google Gemini, dan GPT / OpenAI. Gemini dan GPT dapat memakai langganan yang sudah login di laptop lewat CLI, atau kunci API bila diisi.
- **Riwayat** — transkrip dan tanya-jawab sesi tersimpan secara lokal dan dapat dicari, disalin, atau dihapus.
- **Pintasan global** — tampilkan overlay, jawab sekarang, dan tangkap layar dari aplikasi mana pun.
- **Mode demo** — semua fitur bisa dicoba tanpa akun, kunci API, login CLI, atau panggilan jaringan.

## Menjalankan

Prasyarat: Node.js 20+ dan npm.

```bash
npm install
npm run dev       # jalankan dalam mode pengembangan (Electron + Vite)
npm run build     # typecheck lalu build ke folder out/
npm run start     # jalankan hasil build (electron-vite preview)
npm run package   # build lalu kemas aplikasi tanpa installer
npm run dist      # build lalu buat installer (electron-builder)
```

Aplikasi dapat dijalankan langsung tanpa kunci API. Saat pertama dibuka, **Mode demo** aktif dan memutar skrip pertanyaan contoh berbahasa Indonesia dengan jawaban simulasi yang tetap memakai profil karier Anda.

## Mode demo vs mode langsung

| | Mode demo | Mode langsung |
| --- | --- | --- |
| Penyedia AI | Tidak perlu | OpenCode (gratis), Gemini, atau GPT — lewat CLI laptop atau kunci API |
| Jawaban | Template simulasi (bilingual ID/EN mengikuti bahasa pertanyaan) | Dihasilkan AI dari profil dan pertanyaan |
| Audio | Tidak dipakai | Transkripsi langsung Deepgram (perlu kunci API Deepgram) |
| Tangkapan layar | Solusi simulasi | Dikirim ke model visi penyedia AI atau CLI laptop |

Untuk beralih ke mode langsung:

1. Buka **Pengaturan → Penyedia AI**, pilih penyedia, lalu pilih model. Status kesiapan dan tombol **Uji koneksi** langsung memberi tahu apakah penyedia siap.
2. Untuk audio wawancara nyata, buka **Pengaturan → Speech-to-text** dan tempel kunci API Deepgram. Tanpa Deepgram Anda tetap bisa mengetik pertanyaan di mode langsung. Bahasa wawancara bawaan adalah **Multi** agar pertanyaan dalam berbagai bahasa tetap dikenali.
3. Matikan **Mode demo** di bagian atas **Pengaturan**.

Jika penyedia belum siap (misalnya CLI tidak ditemukan atau belum login), sesi otomatis tetap berjalan dalam Mode demo.

## Penyedia AI

### OpenCode (bawaan, gratis, tanpa kunci API)

Podium memakai CLI `opencode` yang terpasang di laptop. Pilih model di **Pengaturan → Penyedia AI**; bawaan adalah **DeepSeek V4.1 Flash**. Tersedia juga **Hy4 Flash** (cocok untuk tangkapan layar), Big Pickle, Flint v1.1, Iceman, MiMo v2.6 Flash, Muse Ember 1.1, dan Subq Savant 1.4. Jika satu model gratis sedang sibuk, pilih model lain. Model kustom juga bisa diketik lewat opsi **Kustom…**.

### Google Gemini

- **Tanpa kunci API (bawaan bila CLI tersedia):** Podium memakai CLI Antigravity (`agy`) dengan login Google yang sudah ada di laptop. Model yang tersedia mencakup Gemini 4 Hydrogen dan Gemini Helium pada tingkat effort Extra High, High, Medium, dan Low. Tangkapan layar ikut diproses lewat CLI ini.
- **Dengan kunci API:** Isi kolom **Kunci API Gemini** (opsional). Podium lalu memanggil API Gemini langsung; kolom model teks dan model visi API muncul dengan preset `gemini-flash-latest`, `gemini-2.5-flash`, dan `gemini-2.5-pro`, plus opsi kustom.

### GPT / OpenAI

- **Tanpa kunci API (bawaan bila CLI tersedia):** Podium memakai CLI Codex (`codex`) dengan login ChatGPT yang sudah ada di laptop. Model yang tersedia mencakup GPT-6.3 Astra (bawaan), GPT-6.2 Astra, GPT-6.2 Sol, GPT-6.1 Terra, GPT-6 Sol, GPT-6 Luna, GPT-5.6 Sol, dan GPT Reserve. Tangkapan layar ikut diproses lewat CLI ini.
- **Dengan kunci API:** Isi kolom **Kunci API GPT** (opsional) untuk memakai OpenAI atau endpoint kompatibel OpenAI (OpenRouter, Groq, Together, Ollama, dan lainnya). Saat kunci terisi, kolom **Base URL**, model teks, dan model visi API ditampilkan dengan preset `gpt-4o-mini`, `gpt-4o`, `gpt-4.1`, dan `gpt-4.1-mini`, plus opsi kustom.

Jika kunci API dikosongkan, Podium tidak memanggil API berbayar; ia memakai CLI laptop yang sudah login. Jika sesi login habis, jalankan `agy` atau `codex login` di terminal. Pemeriksaan kesiapan mencari executable di `PATH` serta folder umum seperti `~/.local/bin`, `~/.bun/bin`, `~/bin`, dan `/usr/local/bin`.

### Kunci API dan variabel lingkungan

Kunci dan pengaturan disimpan lokal di berkas JSON. Sebagai alternatif untuk pengembangan, Podium membaca variabel lingkungan berikut bila kunci di Pengaturan kosong:

- `GEMINI_API_KEY` — untuk penyedia Google Gemini (mode API)
- `OPENAI_API_KEY` — untuk penyedia GPT / OpenAI (mode API)
- `DEEPGRAM_API_KEY` — untuk transkripsi audio langsung

Model Deepgram bawaan adalah `nova-3`.

## Profil karier bawaan

Saat pertama dijalankan, Podium mengisi profil dengan data nyata Aurelio Theodhore Riyanto dari resume dan portofolio: kontak, tautan (GitHub, portofolio, LinkedIn, blog, X, Instagram), keahlian, pengalaman, proyek, pendidikan, kepemimpinan, penghargaan, cerita STAR, serta teks resume asli. Semua kolom bisa diubah, dihapus, atau ditambah langsung di halaman **Profil karier** dan tersimpan lokal. Tombol **Muat profil saya** mengembalikan data bawaan kapan pun diperlukan. Impersonalisasi ekstraksi resume dengan AI memakai penyedia yang sedang aktif beserta model yang dipilih.

## Bahasa pertanyaan dan jawaban

- **Bahasa pertanyaan** tidak dibatasi. Podium mendeteksi pertanyaan berbahasa Indonesia, Inggris, dan banyak bahasa lain (Spanyol, Prancis, Jerman, Portugis, Italia, Belanda, Rusia, Arab, Hindi, Turki, Vietnam, Tagalog, Mandarin, Jepang, Korea, dan lainnya).
- **Bahasa jawaban** diatur di **Pengaturan → Mode & perilaku**:
  - **Otomatis** (bawaan) — jawaban mengikuti bahasa pertanyaan; bila tidak ada sinyal jelas, jawaban memakai Bahasa Indonesia.
  - **Inggris** / **Indonesia** — paksa bahasa jawaban.
- **Bahasa wawancara (STT)** diatur di **Pengaturan → Speech-to-text**: **Multi** (bawaan), **Indonesia**, atau **Inggris**. Pilihan ini berlaku untuk sesi berikutnya.

## Pintasan keyboard bawaan

| Aksi | Pintasan |
| --- | --- |
| Tampilkan / sembunyikan overlay | `Ctrl/Cmd + Shift + O` |
| Jawab sekarang | `Ctrl/Cmd + Shift + Enter` |
| Tangkap layar & selesaikan | `Ctrl/Cmd + Shift + S` |

Semua pintasan dapat diubah di **Pengaturan → Pintasan keyboard** memakai sintaks accelerator Electron.

## Privasi dan penyimpanan data

- Pengaturan, profil karier, teks resume, dan riwayat sesi disimpan sebagai berkas JSON lokal dengan izin khusus pemilik.
- Lokasi data bawaan adalah folder `data` di dalam direktori `userData` Electron. Untuk pengembangan/pengujian, atur lokasi lain lewat `PODIUM_DATA_DIR`.
- Audio hanya dialirkan ke Deepgram selama sesi langsung berjalan dan tidak direkam ke disk.
- Pertanyaan, konteks profil, dan tangkapan layar hanya dikirim ke penyedia AI atau CLI laptop yang Anda pilih. Tidak ada akun Podium, telemetri, atau sinkronisasi cloud.
- Mode CLI menjalankan `agy`, `codex`, atau `opencode` di folder sementara yang kosong dan membersihkannya setelah selesai. Tangkapan layar sementara ditulis ke folder tersebut lalu dihapus.
- Opsi **Sembunyikan Podium dari berbagi layar** meminta sistem operasi mengecualikan jendela dari tangkapan/berbagi layar. Fitur ini bekerja di platform yang didukung (Windows dan macOS); sebagian kompositor Linux mungkin mengabaikannya.

## Teknologi

- Electron 45 + electron-vite 6
- React 19 + TypeScript 5.9 + Vite 8
- CSS biasa (tanpa Tailwind), tanpa font atau CDN eksternal
- Streaming SSE langsung dari proses utama ke Gemini / endpoint kompatibel OpenAI, serta streaming JSON dari CLI `agy`, `codex`, dan `opencode`
- Transkripsi real-time Deepgram via WebSocket (`ws`)
- `pdf-parse` dan `mammoth` untuk impor resume

## Struktur proyek

```text
src/
  main/        proses utama Electron: jendela, overlay, IPC, LLM, STT, tangkapan layar, penyimpanan
  preload/     jembatan API aman ke renderer
  renderer/    antarmuka React (jendela utama + overlay)
  shared/      tipe, katalog model, profil bawaan, kanal IPC, dan prompt bersama
```

## Catatan penggunaan

Gunakan Podium secara jujur dan patuhi aturan wawancara, pemberi kerja, atau panggilan yang Anda ikuti. Podium adalah alat bantu latihan dan dukungan, bukan pengganti kemampuan Anda sendiri.
