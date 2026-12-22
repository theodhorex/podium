import type { CareerProfile } from './types'

/** Profil bawaan Podium: data nyata pemilik laptop ini, sepenuhnya bisa diedit pengguna. */
export function buildDefaultProfile(): CareerProfile {
  return {
    name: 'Aurelio Theodhore Riyanto',
    headline: 'Full-Stack & Web3 Developer',
    summary:
      'Full-stack dan Web3 developer yang merancang antarmuka di Figma serta membangun sistem ERP internal, aplikasi multiplayer real-time, dan prototipe pembayaran agen AI. Terbiasa mengirim solusi dengan Next.js, Laravel, Rust, dan Solidity dengan aturan yang ditegakkan di server serta pengujian otomatis. Saat ini menempuh studi S1 Informatika di Universitas Kristen Duta Wacana, Yogyakarta.',
    location: 'Yogyakarta, Indonesia',
    email: 'theodhore.dev@gmail.com',
    phone: '+62 852-1744-1749',
    links: [
      { label: 'GitHub', url: 'https://github.com/theodhorex' },
      { label: 'Portofolio', url: 'https://theodhorex.vercel.app' },
      { label: 'LinkedIn', url: 'https://www.linkedin.com/in/theodhore-riyanto/' },
      { label: 'Blog', url: 'https://theodhorex.github.io' },
      { label: 'X', url: 'https://x.com/0xnoxxs' },
      { label: 'Instagram', url: 'https://www.instagram.com/theodhoreee' }
    ],
    skills: [
      'TypeScript',
      'JavaScript',
      'PHP',
      'Python',
      'SQL',
      'Rust',
      'Solidity',
      'React',
      'Next.js',
      'Laravel',
      'CodeIgniter',
      'Express.js',
      'Bun',
      'Tailwind CSS',
      'MySQL',
      'MariaDB',
      'PostgreSQL',
      'MongoDB',
      'SQLite',
      'Prisma',
      'Drizzle ORM',
      'Foundry',
      'viem',
      'wagmi',
      'Phaser 3',
      'Socket.IO',
      'LiveKit',
      'Vitest',
      'Playwright',
      'Docker',
      'Git',
      'Linux',
      'Figma',
      'UI/UX Design',
      'REST API'
    ],
    experiences: [
      {
        company: 'PT. Gagas Anagata Semesta (ICHIBOT)',
        role: 'Fullstack Web Developer Intern',
        period: 'Agu 2026 – Des 2026',
        highlights: [
          'Membangun SIGMA Finance (Next.js, React, Prisma, MariaDB) dengan jurnal double-entry yang seimbang (Debit = Kredit), impor batch CSV/XLSX atomik yang memblokir posting ganda, 48 aturan kategorisasi otomatis, ekspor PDF laba rugi dan neraca, serta 539 tes Vitest di CI.',
          'Membangun SIGMA Document Archive (Next.js, node:sqlite, disk blobs) yang menyatukan lampiran dari 6 tabel ERP, deduplikasi SHA-256, pencarian teks lengkap berbasis hasil OCR Tesseract dengan debounce 200 ms, ekspor PDF/DOCX, dan audit log append-only.',
          'Membangun Annual Agenda (perencana MySQL 365 hari) yang memangkas latensi ketikan dari ~75 ms menjadi 8–15 ms lewat grid windowing, serta SIGMA Virtual Office (Phaser 3, Socket.IO, LiveKit SFU, PostgreSQL) dengan privasi audio spasial dan 40 tes.'
        ]
      },
      {
        company: 'Berbasis proyek (bersamaan dengan studi & magang)',
        role: 'Freelance Web Developer & Web3 Builder',
        period: 'Jan 2022 – Sekarang',
        highlights: [
          'Membangun prototipe Web3 dan AI hackathon (testnet): ClearGate dengan vault EIP-712 dan penyelesaian x402 di X Layer (Foundry, viem; estimasi gas hemat 89,3% lewat batching, 2.100/2.100 vektor serangan simulasi terblokir), Metropolix dan Scrip di NEAR (kontrak Rust; 178 tes simulasi + 34 tes kontrak, 39/39 replay transaksi), serta Mondo di Monad (viem, wagmi).',
          'Mengirim perangkat lunak bisnis dan web: MDS (ledger penjualan, stok, kredit, dan operasional multi-cabang dengan Laravel), Event Ticketing (Next.js, Drizzle, MySQL row-level locking, hold 10 menit, check-in QR idempoten), dan Worker Dashboard (monitor AI worker dengan Bun).',
          'Membangun KasirIn, aplikasi kasir dan inventaris desktop berbasis VB.NET WinForms dan MySQL.'
        ]
      },
      {
        company: 'SMK Bagimu Negeriku Semarang',
        role: 'Business Unit / Fullstack Web Developer',
        period: 'Agu 2021 – Mar 2023',
        highlights: [
          'Memimpin desain UI/UX (Figma) dan pengembangan Laravel untuk unit bisnis sekolah: aplikasi stok dan kasir koperasi sekolah, jurnal_sekolah untuk jurnal guru, serta Omah Kunci POS ritel (Spatie RBAC, barcode, Pusher).',
          'Membangun Report-Unit-Bisnis untuk pelaporan unit bisnis sekolah.'
        ]
      },
      {
        company: 'Inixindo Bandung',
        role: 'Technical Support & Fullstack Web Developer Intern',
        period: 'Jun 2021 – Des 2021',
        highlights: [
          'Membangun aplikasi sertifikasi peserta pelatihan berbasis Laravel dan MySQL dengan AJAX CRUD dan sertifikat DomPDF, serta alat verifikasi berbatas izin.',
          'Menangani setup dan pemeliharaan sistem internal.'
        ]
      }
    ],
    projects: [
      {
        name: 'SIGMA Finance',
        description:
          'Platform ERP akuntansi dengan jurnal double-entry seimbang, impor batch CSV/XLSX, dan ekspor laporan keuangan PDF.',
        tech: ['Next.js', 'React', 'Prisma', 'MariaDB', 'Vitest'],
        highlights: [
          'Membangun jurnal double-entry yang menjaga Debit = Kredit dan impor batch CSV/XLSX atomik yang memblokir posting ganda.',
          'Menerapkan 48 aturan kategorisasi otomatis, ekspor PDF laba rugi dan neraca, serta 539 tes Vitest di CI.'
        ]
      },
      {
        name: 'ClearGate',
        description:
          'Prototipe vault EIP-712 dan penyelesaian pembayaran x402 untuk agen AI di X Layer (testnet).',
        tech: ['Solidity', 'Foundry', 'viem', 'X Layer'],
        highlights: [
          'Merancang vault EIP-712 dan alur penyelesaian x402 dengan estimasi penghematan gas 89,3% melalui batching.',
          'Memverifikasi keamanan lewat simulasi serangan: 2.100 dari 2.100 vektor serangan berhasil diblokir.'
        ]
      },
      {
        name: 'Metropolix',
        description:
          'Game city builder pixel-art di NEAR dengan kontrak Rust untuk ekonomi trade, raid, dan verifikasi.',
        tech: ['Rust', 'NEAR'],
        highlights: [
          'Membangun kontrak Rust untuk ekonomi trade, raid, dan verifikasi di NEAR.',
          'Menguji alur ekonomi lewat simulasi, tes kontrak, dan replay transaksi.'
        ]
      },
      {
        name: 'Scrip',
        description:
          'Prototipe agen AI di NEAR yang menegakkan mandat penerima, jumlah, dan frekuensi transaksi.',
        tech: ['Rust', 'NEAR'],
        highlights: [
          'Menerapkan pemeriksaan mandat penerima, jumlah, dan frekuensi pada kontrak Rust di NEAR.',
          'Menguji skenario transaksi lewat simulasi dan replay.'
        ]
      },
      {
        name: 'Mondo',
        description: 'Agregator yield di Monad untuk hackathon Monad; meraih Award Winner, Best Buddies.',
        tech: ['Monad', 'viem', 'wagmi', 'TypeScript'],
        highlights: [
          'Membangun agregator yield dengan viem dan wagmi di Monad.',
          'Meraih Award Winner, Best Buddies di Monad Hackathon 2026.'
        ]
      },
      {
        name: 'SIGMA Virtual Office',
        description:
          'Kantor virtual 2D dengan audio spasial dan denah pixel-art yang dapat disusun secara interaktif.',
        tech: ['Phaser 3', 'Socket.IO', 'LiveKit', 'PostgreSQL'],
        highlights: [
          'Menerapkan privasi audio spasial berbasis kedekatan peserta dengan LiveKit SFU.',
          'Membangun studio tata letak pixel-art dan cakupan 40 tes.'
        ]
      },
      {
        name: 'SIGMA Document Archive',
        description:
          'Arsip dokumen ERP terpadu dengan deduplikasi SHA-256, pencarian OCR, dan audit log append-only.',
        tech: ['Next.js', 'node:sqlite', 'Tesseract OCR'],
        highlights: [
          'Menyatukan lampiran dari 6 tabel ERP dengan deduplikasi SHA-256.',
          'Menerapkan pencarian teks lengkap ber-debounce 200 ms atas hasil OCR Tesseract serta ekspor PDF/DOCX.'
        ]
      },
      {
        name: 'Annual Agenda',
        description: 'Perencana agenda 365 hari berbasis MySQL dengan ekspor Excel dan PDF.',
        tech: ['Next.js', 'MySQL'],
        highlights: [
          'Memangkas latensi ketikan dari ~75 ms menjadi 8–15 ms melalui grid windowing.',
          'Mendukung ekspor Excel dan PDF.'
        ]
      },
      {
        name: 'Event Ticketing',
        description:
          'Platform tiket acara dengan penahanan kursi 10 menit dan check-in QR idempoten.',
        tech: ['Next.js', 'Drizzle ORM', 'MySQL'],
        highlights: [
          'Menerapkan MySQL row-level locking untuk mencegah tiket terjual ganda.',
          'Membangun check-in QR idempoten dengan hold 10 menit.'
        ]
      },
      {
        name: 'Worker Dashboard',
        description: 'Dasbor pemantau AI worker berbasis Bun.',
        tech: ['Bun', 'TypeScript'],
        highlights: ['Membangun antarmuka pemantauan worker AI dengan Bun.']
      },
      {
        name: "Dead Man's Switch",
        description:
          'Kontrak Move di testnet Sui yang merilis deposit atau pesan terakhir setelah interval check-in terlewat.',
        tech: ['Sui', 'Move'],
        highlights: [
          'Membangun mekanisme check-in serta pelepasan dana dan pesan terakhir setelah interval yang ditentukan.'
        ]
      },
      {
        name: 'Student Stress DSS',
        description:
          'Sistem pendukung keputusan berbasis Flask dan scikit-learn dengan pohon keputusan yang dapat dijelaskan.',
        tech: ['Python', 'Flask', 'scikit-learn'],
        highlights: [
          'Membangun jalur keputusan yang dapat dijelaskan untuk menilai tingkat stres mahasiswa.'
        ]
      },
      {
        name: 'KasirIn',
        description: 'Aplikasi kasir dan inventaris desktop berbasis VB.NET WinForms dan MySQL.',
        tech: ['VB.NET', 'WinForms', 'MySQL'],
        highlights: ['Membangun alur kasir dan inventaris desktop untuk usaha kecil.']
      },
      {
        name: 'MDS',
        description:
          'Sistem penjualan, stok, kredit, dan ledger operasional multi-cabang berbasis Laravel.',
        tech: ['Laravel', 'MySQL'],
        highlights: [
          'Mengirim ledger operasional multi-cabang dengan alur penjualan, stok, dan kredit.'
        ]
      }
    ],
    stories: [
      {
        title: 'Menjaga integritas pembukuan saat impor massal di SIGMA Finance',
        situation:
          'Saat magang di PT. Gagas Anagata Semesta (ICHIBOT), saya mengerjakan SIGMA Finance, ERP keuangan dengan jurnal double-entry, impor CSV/XLSX, dan 539 tes Vitest di CI.',
        task: 'Impor data keuangan harus cepat, tetapi tidak boleh menghasilkan posting ganda atau jurnal yang tidak seimbang.',
        action:
          'Saya membangun validasi atomik yang memblokir posting ganda dan menjaga Debit = Kredit, menambahkan 48 aturan kategorisasi otomatis, serta menutup alur dengan tes Vitest di CI.',
        result:
          'Fitur impor batch dan laporan PDF laba rugi/neraca teruji oleh 539 tes Vitest, sehingga perubahan pada logika akuntansi dapat diverifikasi otomatis.'
      },
      {
        title: 'Menguji keamanan dan efisiensi gas ClearGate',
        situation:
          'ClearGate adalah prototipe vault EIP-712 dan penyelesaian x402 untuk agen AI di X Layer (testnet) yang saya bangun dengan Foundry dan viem.',
        task: 'Alur pembayaran agen AI perlu tahan terhadap vektor serangan umum sekaligus efisien secara gas.',
        action:
          'Saya menerapkan batching transaksi dan menjalankan simulasi 2.100 vektor serangan terhadap kontrak.',
        result:
          'Batching diperkirakan menghemat 89,3% gas, dan 2.100 dari 2.100 vektor serangan simulasi berhasil diblokir.'
      },
      {
        title: 'Menegakkan aturan ekonomi dan mandat di kontrak NEAR',
        situation:
          'Saya mengembangkan Metropolix (city builder pixel-art) dan Scrip (agen AI) di NEAR dengan kontrak Rust.',
        task: 'Ekonomi game dan mandat transaksi agen AI harus berjalan sesuai aturan penerima, jumlah, dan frekuensi.',
        action:
          'Saya menulis kontrak Rust, menerapkan pemeriksaan mandat Scrip, serta menjalankan 178 tes simulasi, 34 tes kontrak, dan replay transaksi.',
        result:
          '39 dari 39 transaksi replay lolos pengujian dan aturan mandat dapat diverifikasi sebelum eksekusi.'
      },
      {
        title: 'Privasi audio spasial di SIGMA Virtual Office',
        situation:
          'SIGMA Virtual Office adalah kantor virtual 2D dengan Phaser 3, Socket.IO, LiveKit SFU, dan PostgreSQL.',
        task: 'Percakapan antar-avatar harus terdengar berdasarkan kedekatan posisi tanpa membocorkan audio ke semua peserta.',
        action:
          'Saya memanfaatkan LiveKit SFU untuk audio spasial dan membangun alur ruang beserta studio tata letak pixel-art.',
        result:
          'Fitur audio spasial tercakup dalam 40 tes dan denah kantor dapat disusun secara interaktif.'
      }
    ],
    education: [
      {
        institution: 'Universitas Kristen Duta Wacana',
        degree: 'S1 Informatika',
        period: 'Agu 2023 – Sep 2027 (perkiraan)',
        details: [
          'Menempuh S1 Informatika sambil aktif di BCC UKDW dan BEM UKDW.'
        ]
      },
      {
        institution: 'SMK Bagimu Negeriku Semarang',
        degree: 'Sekolah Menengah Kejuruan (SMK)',
        period: 'Jul 2020 – Mei 2023',
        details: ['Aktif di unit bisnis sekolah sebagai pengembang web dan desain UI/UX (2021–2023).']
      }
    ],
    leadership: [
      {
        company: 'BCC UKDW',
        role: 'Member',
        period: 'Sep 2025 – Sekarang',
        highlights: [
          'Terlibat dalam menjalankan acara komunitas dan workshop serta berkolaborasi dalam tim hackathon Web3 mahasiswa.'
        ]
      },
      {
        company: 'Badan Eksekutif Mahasiswa (BEM)',
        role: 'Minister of Student Activity Units (UKM)',
        period: 'Jan 2025 – Jan 2026',
        highlights: [
          'Mengawasi unit kegiatan mahasiswa (UKM) tingkat universitas, mengelola program kerja, dan menjadi penghubung ke BEMU.'
        ]
      }
    ],
    awards: [
      {
        title: 'Award Winner, Best Buddies (Mondo)',
        issuer: 'Monad Hackathon',
        year: '2026'
      },
      {
        title: 'OSC 2023 Scholarship Awardee',
        issuer: 'OSC 2023',
        year: '2023'
      },
      {
        title: 'Runner-up, UI/UX Competition',
        issuer: 'Dinas Kesehatan Kota Semarang',
        year: '2020'
      }
    ],
    resumeText: `                                Aurelio Theodhore Riyanto
                                              Full-Stack & Web3 Developer
                         Yogyakarta, Indonesia | theodhore.dev@gmail.com | +62 852-1744-1749
                    github.com/theodhorex | theodhorex.vercel.app | linkedin.com/in/theodhore-riyanto

PROFILE
Full-stack and Web3 engineer designing interfaces in Figma and building internal ERP systems, realtime multiplayer apps and
AI agent payment prototypes. Ships across Next.js, Laravel, Rust and Solidity with server-enforced rules and automated tests.
Informatics undergraduate at Universitas Kristen Duta Wacana.

EXPERIENCE
Fullstack Web Developer Intern, PT. Gagas Anagata Semesta (ICHIBOT)                                   Aug 2026 – Dec 2026
 • Built SIGMA Finance (Next.js, React, Prisma, MariaDB): balanced double-entry journals (Debit = Credit), atomic CSV/
   XLSX batch import that blocks duplicate postings, 48 auto-categorization rules, P&L and Balance Sheet PDF exports, and
   539 Vitest tests in CI.
 • Built SIGMA Document Archive (Next.js, node:sqlite, disk blobs): unified scattered attachments across 6 ERP tables,
   SHA-256 deduplication, 200 ms debounced full-text search over Tesseract OCR output, PDF/DOCX export and append-
   only audit logs.
 • Built Annual Agenda (365-day MySQL planner, keystroke latency cut from ~75 ms to 8–15 ms via grid windowing) and
   SIGMA Virtual Office (Phaser 3, Socket.IO, LiveKit SFU, PostgreSQL) with spatial audio privacy and 40 tests.
Freelance Web Developer & Web3 Builder, Project-Based (Concurrent with Studies & Internships) Jan 2022 – Present
 • Built Web3 and AI hackathon prototypes (Testnet): ClearGate EIP-712 vaults and x402 settlement on X Layer (Foundry,
   viem; 89.3% estimated gas saved in batching, 2,100/2,100 simulated attack vectors blocked), Metropolix and Scrip on
   NEAR (Rust contracts; 178 sim + 34 contract tests, 39/39 replay txs), and Mondo on Monad (viem, wagmi).
 • Delivered business and web software: MDS (Laravel multi-branch sales, stock, credit and operational ledger), Event
   Ticketing (Next.js, Drizzle, MySQL row-level locking, 10-min holds, idempotent QR check-in) and Worker Dashboard
   (Bun AI worker monitor).
Business Unit / Fullstack Web Developer, SMK Bagimu Negeriku Semarang                               Aug 2021 – Mar 2023
 • Led UI/UX design (Figma) and Laravel development for school business units: koperasi-sekolah stock and cashier app,
   jurnal_sekolah teacher journals, and Omah Kunci retail POS (Spatie RBAC, barcodes, Pusher).
Technical Support & Fullstack Web Developer Intern, Inixindo Bandung                               Jun 2021 – Dec 2021
 • Built a Laravel and MySQL trainee certification app with AJAX CRUD and DomPDF certificates, plus permission-gated
   verification tools, while handling internal system setup and maintenance.

LEADERSHIP & ORGANIZATIONS
Member, BCC UKDW                                                                                      Sep 2025 – Present
 • Participates in running community events and workshops while collaborating in student Web3 hackathon teams.
Minister of Student Activity Units (UKM), Badan Eksekutif Mahasiswa                                     Jan 2025 – Jan 2026
 • Supervised university-level student activity units, managed work programs and acted as liaison to BEMU.

AWARDS & COMPETITIONS
2026      Award Winner, Best Buddies, Monad Hackathon: Mondo (Monad yield aggregator)
2023      OSC 2023 Scholarship Awardee
2020      Runner-up, UI/UX Competition, Semarang City Health Department

EDUCATION
Bachelor of Informatics, Universitas Kristen Duta Wacana                                    Aug 2023 – Sep 2027 (Expected)

TECHNICAL SKILLS
Full-Stack Systems               Internal ERP and finance platforms, multi-DB schemas, atomic pipelines, REST APIs
Financial & Doc Ops              Double-entry bookkeeping, CSV/XLSX ingestion, OCR search, SHA-256 deduplication
UI/UX & Realtime Apps            Figma interface prototyping, responsive design, 2D virtual offices, LiveKit SFU
Web3 & Smart Contracts           EIP-712 vaults, x402 settlement, NEAR and EVM contracts, Solidity, Foundry, viem, wagmi
AI Tooling & QA                  MCP servers, agent spending guardrails, 500+ automated tests (Vitest), CI, Docker, Linux`,
    updatedAt: 0
  }
}
