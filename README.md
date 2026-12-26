<div align="center">

<img src="docs/assets/isaxn-banner.png" alt="ISAXN/BAILYES — Developer Preview" width="100%">

# @isaxn/bailyes

**A practical WhatsApp library & developer toolkit for Node.js.**

[![Developer Preview](https://img.shields.io/badge/Isaxn-7.2.3%20Preview-14b8a6?style=flat-square)](https://github.com/isaxn/baileys/tree/dev)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A522.12-339933?style=flat-square)](https://nodejs.org/)
[![License](https://img.shields.io/badge/License-MIT-64748b?style=flat-square)](LICENSE)
[![npm](https://img.shields.io/npm/v/@isaxn/bailyes?style=flat-square&label=npm)](https://www.npmjs.com/package/@isaxn/bailyes)

[Repository](https://github.com/isaxn/baileys) · [Interactive Documentation](docs/index.html) · [Issues](https://github.com/isaxn/baileys/issues) · [WhatsApp Channel](https://whatsapp.com/channel/0029Vb8Fj4S1iUxiJPyKFh1U)

</div>

---

## Overview

**Isaxn/bailyes** adalah fork independen berbasis Baileys 7.2.2 yang dikembangkan untuk menyederhanakan pengembangan aplikasi dan bot WhatsApp di Node.js. Proyek ini mempertahankan pendekatan API Baileys sekaligus menyediakan antarmuka tambahan untuk pengelolaan cache, pesan interaktif, autentikasi, inspeksi protobuf, pemrosesan pesan, dan sistem plugin.

Fokus pengembangan adalah **kemudahan integrasi, konfigurasi yang fleksibel, serta transparansi bagi developer**. Pengguna dapat memilih menggunakan socket Baileys standar atau memakai helper yang disediakan oleh framework Isaxn.

> **Status:** versi Isaxn 7.2.3 merupakan developer preview pada branch `dev`, bukan rilis resmi upstream Baileys. Pengujian instalasi dan login pairing di Pterodactyl berhasil; dukungan setiap jenis pesan interaktif, QR, codec tambahan, dan kompatibilitas produksi masih perlu diverifikasi. Tag npm `latest` tidak berubah sampai maintainer memublikasikan dan mempromosikan versi baru.

## Navigasi

Dokumentasi HTML dapat dibuka secara lokal. Setelah GitHub Pages diaktifkan dari folder `docs/`, halaman publik tersedia di [isaxn.github.io/baileys](https://isaxn.github.io/baileys/).

- [Perubahan versi 7.2.3](#perubahan-versi-723)
- [Instalasi](#instalasi)
- [Quick start](#quick-start)
- [MemorySync](#memorysync)
- [Dual Proto & Proto Inspector](#dual-proto--proto-inspector)
- [Smart Message](#smart-message)
- [Serializer & antrean](#serializer--antrean)
- [Plugin Engine](#plugin-engine)
- [Diagnostik & pengujian](#diagnostik--pengujian)
- [Keamanan dan batasan](#keamanan-dan-batasan)
- [Kontak & kontribusi](#kontak--kontribusi)

## Perubahan versi 7.2.3

| Modul | Perubahan dan manfaat |
| :--- | :--- |
| **MemorySync** | Cache kontak, chat, grup, pesan, dan pemetaan LID/PN; batas jumlah pesan dan ukuran estimasi JSON, TTL, filter histori, snapshot JSON opsional, konfigurasi runtime. |
| **Proto Inspector** | Menelusuri, mencari, memeriksa, dan membandingkan tipe protobuf native dengan WAProto tambahan tanpa membuka file generated yang besar. |
| **Dual Proto** | Codec native tetap diprioritaskan; provider WAProto tambahan tersedia secara eksplisit melalui `getProto` dan `waProto`. |
| **Smart Message** | Shortcut button, list, carousel, AIRich, poll, live photo, live thumbnail; builder dan `bx` dari framework lama tetap tersedia. |
| **Built-in Serializer** | Context pesan yang memuat sender, isi pesan, mentions, quoted message, serta helper untuk membalas, bereaksi, dan mengunduh media dengan batas ukuran. |
| **Smart Queue** | FIFO per chat dan deduplikasi berbatas pada callback `onSerializedMessage`; batas antrean dapat ditentukan. |
| **Plugin Engine** | Loader plugin CommonJS lokal, prefix, pembatasan owner/grup/chat pribadi, hot reload opsional, serta deteksi command duplikat. |
| **Connection Manager** | Login pairing atau QR, penyimpanan kredensial dan reconnect dengan exponential backoff; tidak membutuhkan `qrcode-terminal`. |
| **Diagnostics** | Statistik penggunaan RAM proses, state cache, antrean, deduplikasi, serta percobaan reconnect. |
| **Developer tooling** | Base pengujian terpisah, smoke test, 9 unit test offline berbasis fixture/mock, dokumen API dan contoh konfigurasi. |

## Instalasi

### Persyaratan

- Node.js **22.12.0 atau lebih baru**.
- npm dan koneksi jaringan yang diizinkan ke GitHub serta registry npm.
- Nomor WhatsApp yang dimiliki atau diotorisasi pengguna untuk ditautkan; pilih pairing code atau QR.
- Beberapa operasi media memerlukan FFmpeg dan dependency opsional seperti `sharp`.

### Developer preview (GitHub)

```bash
npm install github:isaxn/baileys#dev
```

Jika npm menolak dependency Git dengan `EALLOWGIT`, dan konfigurasi hosting mengizinkannya, tambahkan file `.npmrc` di root aplikasi:

```ini
allow-git=root
```

### npm registry

```bash
npm install @isaxn/bailyes
```

> Perintah ini mengambil tag `latest` dari npm, yang mungkin masih menunjuk ke versi lama. Untuk menguji 7.2.3 sebelum dipublikasikan, gunakan branch GitHub `dev`. Setelah rilis, gunakan versi atau tag yang dipublikasikan maintainer.

### Instalasi lokal

```bash
npm install ./bailyes --install-links
```

Folder `bailyes` adalah root library yang memiliki `package.json` dengan nama `@isaxn/bailyes`.

## Quick start

### CommonJS — pairing code

```js
const { createClient } = require('@isaxn/bailyes')

async function main() {
    const client = await createClient({
        auth: './session',
        pairingCode: true,
        phoneNumber: process.env.WA_PHONE,
        onOpen: conn => console.log('WhatsApp connected', conn.user?.id),
        onClose: info => console.log('Disconnected', info.reason),
        onError: error => console.error(error.message),
        onSerializedMessage: async (m, conn) => {
            if (!m.fromMe && m.text === '.ping') {
                await m.reply('Pong!')
            }
        }
    })

    process.once('SIGINT', () => client.stop())
    process.once('SIGTERM', () => client.stop())
}

main().catch(console.error)
```

Isi `WA_PHONE` dengan nomor milikmu dalam format internasional (misalnya `628XXXXXXXXXX`). Jangan menyimpan nomor atau kredensial pribadi di repository publik. Pada Node.js, environment variable dapat disetel melalui panel hosting atau sistem operasi.

### QR code

Ubah opsi login menjadi:

```js
const { createClient } = require('@isaxn/bailyes')

createClient({
    auth: './session',
    pairingCode: false,
    onOpen: conn => console.log('Connected')
}).catch(console.error)
```

Untuk menerima data QR mentah, gunakan callback `onQR(qr)`. Jika tidak diberikan, QR ditampilkan melalui dependency internal `qrcode`.

### ESM

```js
import { createClient, proto, waProto, Proto } from '@isaxn/bailyes'

const client = await createClient({
    auth: './session',
    pairingCode: true,
    phoneNumber: process.env.WA_PHONE
})

console.log(Proto.search('Interactive', { limit: 10 }))
```

`createClient()` mengembalikan controller, bukan jaminan bahwa WhatsApp telah terhubung. Tunggu callback `onOpen` sebelum mengirim pesan. Jika memakai socket standar, default export `makeWASocket` tetap tersedia.

## MemorySync

MemorySync menyimpan data secara lokal dan mendengarkan event histori serta perubahan kontak, chat, grup, dan pesan. Fitur ini **bukan sinkronisasi cloud** dan tidak menggantikan penyimpanan session WhatsApp.

```js
const client = await createClient({
    auth: './session',
    pairingCode: true,
    phoneNumber: process.env.WA_PHONE,
    memory: {
        enabled: true,
        history: 'recent',
        contacts: true,
        chats: true,
        groups: true,
        messages: true,
        lidMappings: true,
        maxMessages: 1500,
        maxMessagesPerChat: 50,
        maxMessageBytes: 256 * 1024,
        maxBytes: 12 * 1024 * 1024,
        ttlMs: 30 * 60 * 1000,
        file: './data/memory.json',
        persistMessages: false,
        autosaveInterval: 30000
    },
    socketOptions: {
        syncFullHistory: false
    }
})
```

### Opsi konfigurasi

| Opsi | Fungsi |
| :--- | :--- |
| `memory: false` | Menonaktifkan store tambahan. |
| `history` | `off`, `metadata`, atau `recent`; mengatur ingestion event histori ke cache lokal, bukan meminta seluruh histori dari server. |
| `maxMessages`, `maxMessagesPerChat` | Batas pesan global dan per chat. |
| `maxMessageBytes`, `maxBytes` | Batas estimasi ukuran JSON satu pesan dan total pesan; bukan batas RAM proses yang mutlak. |
| `maxContacts`, `maxChats`, `maxGroups`, `maxLidMappings` | Batas jumlah metadata per kategori. |
| `ttlMs` | Masa retensi pesan dalam milidetik; 0 menonaktifkan expiry. |
| `cleanupInterval` | Interval pembersihan cache. |
| `file` | Lokasi snapshot JSON; `null` untuk cache RAM saja. |
| `persistMessages` | Jika `true`, ikut menyimpan isi pesan ke disk. Default `false`. |
| `autosaveInterval` | Interval penyimpanan snapshot. |

Konfigurasi dapat diperbarui selama proses berjalan:

```js
client.memory?.configure({
    maxMessages: 500,
    ttlMs: 10 * 60 * 1000
})

console.log(client.memory?.stats())
console.log(client.memory?.loadMessage(jid, messageId))
```

`configure()` tidak menulis perubahan ke file konfigurasi bot. Gunakan jalur snapshot terpisah untuk setiap akun/proses, dan jangan mengunggah snapshot ke GitHub. Snapshot bukan file terenkripsi; walau isi pesan tidak disimpan, metadata dapat berisi informasi pribadi.

## Dual Proto & Proto Inspector

```js
const {
    proto,
    nativeProto,
    waProto,
    getProto,
    Proto
} = require('@isaxn/bailyes')

console.log(Proto.search('Interactive', { limit: 25 }))
console.log(Proto.inspect('Message.InteractiveMessage'))
console.log(Proto.compare('Message'))
console.log(Proto.has('Message', 'native'))

const Message = getProto('Message', 'wa')
const encoded = Message.encode(
    Message.fromObject({ conversation: 'Hello Isaxn' })
).finish()

console.log(Message.decode(encoded).conversation)
```

| API | Peran |
| :--- | :--- |
| `nativeProto` | Provider native protococktail milik core. |
| `waProto` | Provider supplemental WAProto. |
| `proto` | Provider gabungan namespace dengan prioritas native untuk tipe top-level. |
| `getProto(path, source)` | Mendapatkan tipe berdasarkan jalur; source: `auto`, `native`, atau `wa`. |
| `Proto.search(query, options)` | Menelusuri tipe berdasarkan nama/jalur. |
| `Proto.inspect(path, source)` | Provider, field prototype, metode, dan nilai enum jika tersedia. |
| `Proto.compare(path)` | Membandingkan tipe/field antar-provider. |
| `Proto.list(options)` | Daftar tipe yang terindeks. |
| `Proto.has(path, source)` | Pemeriksaan keberadaan tipe. |

> Inspector membaca properti runtime yang tersedia, bukan seluruh schema protobuf. Field baru pada schema supplemental tidak otomatis disisipkan ke encoder native; dukungan tipe tidak berarti server WhatsApp pasti menerima pesan tersebut.

## Smart Message

Helper ini dipasang pada socket yang berasal dari `createClient()` atau `createBot()`. Untuk socket standar, gunakan `attachMessageHelpers(conn)`.

### Button

```js
await conn.sendButton(jid, {
    title: 'ISAXN',
    text: 'Silakan pilih menu.',
    footer: 'Developer Toolkit',
    buttons: [
        { text: 'Ping', id: '.ping' },
        { text: 'Menu', id: '.menu' }
    ]
})
```

### List

```js
await conn.sendList(jid, {
    title: 'Developer',
    body: 'Pilih fitur',
    sections: [{
        title: 'Tools',
        rows: [
            { title: 'Ping', id: '.ping' },
            { title: 'Memory', id: '.memory' }
        ]
    }]
})
```

### Carousel

```js
await conn.sendCarousel(jid, {
    body: 'Pilih kartu',
    cards: [
        { title: 'Dokumentasi', body: 'API Isaxn', buttons: [{ type: 'url', text: 'GitHub', value: 'https://github.com/isaxn/baileys' }] },
        { title: 'Status', body: 'Uji koneksi', buttons: [{ type: 'reply', text: 'Ping', id: '.ping' }] }
    ]
})
```

### AIRich

```js
await conn.sendAIRich(jid, {
    title: 'ISAXN Developer',
    text: 'Contoh rich response.',
    code: { language: 'javascript', content: 'console.log("Hello")' }
})
```

Untuk format teks biasa, gunakan `plain: true`.

### Poll

```js
await conn.sendPoll(jid, {
    name: 'Fitur berikutnya?',
    values: ['Media', 'Store', 'Plugin'],
    selectableCount: 1
})
```

Shortcut lain: `conn.bx`, `conn.sendLivePhoto()`, `conn.sendLiveThumbnail()`, `conn.sendLinkPreview()`. Builder `Button`, `ButtonV2`, `Carousel`, `AIRich`, dan `Toolkit` tetap dapat diimpor. Tampilan pesan interaktif bergantung pada dukungan server dan versi aplikasi WhatsApp penerima.

## Serializer & antrean

```js
const client = await createClient({
    auth: './session',
    pairingCode: true,
    phoneNumber: process.env.WA_PHONE,
    queue: {
        maxPending: 100,
        maxSeen: 5000,
        dedupeTtlMs: 5 * 60 * 1000
    },
    onSerializedMessage: async (m, conn) => {
        if (m.fromMe) return
        if (m.text === '.ping') await m.reply('Pong!')
        if (m.text === '.react') await m.react('✅')
    }
})
```

Properti utama: `m.chat`, `m.sender`, `m.senderPn`, `m.text`, `m.quoted`, `m.mentions`, `m.isGroup`, `m.fromMe`, `m.mtype`, `m.key`, dan `m.raw`.

Metode: `m.reply()`, `m.react()`, `m.download({ maxBytes })`, `m.getGroup()`, `m.getAdminInfo()`.

- Gunakan `onSerializedMessage` untuk antrean FIFO per chat dan deduplikasi berbatas.
- Callback `onMessage` tetap menerima event raw dan tidak melewati queue tersebut.
- Pada saat antrean penuh, event baru dapat dilewati. Ini bukan jaminan pengiriman atau pemrosesan tanpa kehilangan.
- `getAdminInfo()` mengambil metadata grup terbaru; tetap lakukan pemeriksaan otorisasi di tingkat aplikasi.

## Plugin Engine

```js
const { createBot } = require('@isaxn/bailyes')

const bot = createBot({
    auth: './session',
    pairingCode: true,
    phoneNumber: process.env.WA_PHONE,
    prefix: '.',
    plugins: './plugins',
    hotReload: true,
    owners: [process.env.WA_OWNER].filter(Boolean)
})

bot.on('open', () => console.log('Bot ready'))
bot.start().catch(console.error)
process.once('SIGINT', () => bot.stop())
```

Contoh `plugins/ping.js`:

```js
module.exports = {
    command: ['ping'],
    async handler(m, { conn, args, text, isOwner }) {
        await m.reply('Pong!')
    }
}
```

Opsional: `owner: true`, `group: true`, `private: true`. Hot reload default nonaktif; hanya muat kode lokal yang dipercaya. Plugin bekerja dengan hak akses proses Node.js. Jika reload gagal, tabel command sebelumnya tetap digunakan; efek samping kode plugin tidak dapat otomatis dibatalkan.

## Diagnostik & pengujian

```js
console.log(client.diagnostics())
```

Statistik mencakup status koneksi, upaya reconnect, RAM RSS/heap, cache MemorySync, serta queue. Pada root library:

```bash
npm run test:offline
npm install
npm test
```

Pada base uji coba terpisah, gunakan `npm test` untuk smoke test, lalu `npm start` dan jalankan command melalui self-chat.

| Command | Fungsi |
| :--- | :--- |
| `.ping`, `.test` | Tes respons dan export. |
| `.memory`, `.diag` | Cache dan diagnostik. |
| `.memlimit 500`, `.memclear` | Ubah batas cache runtime atau bersihkan cache. |
| `.proto`, `.search Interactive`, `.inspect Message.InteractiveMessage`, `.compare Message` | Pengujian proto. |
| `.button`, `.list`, `.poll`, `.rich` | Pengujian tampilan pesan. |
| `=>` dan `>` | Exec dan eval khusus base uji; default nonaktif, hanya self-chat. |

### Status validasi

| Pengujian | Status |
| :--- | :--- |
| 9 unit test offline menggunakan fixture/mock | Lulus |
| Sintaks JavaScript dan npm pack dry-run | Lulus |
| Instalasi dari GitHub di Pterodactyl | Berhasil pada pengujian maintainer |
| Pairing dan koneksi setelah reconnect | Berhasil pada pengujian maintainer |
| QR login, seluruh pesan interaktif, smoke test proto asli | Belum dikonfirmasi secara lengkap |
| Build ulang Rust/WASM dan typecheck penuh | Belum dilakukan |

## Keamanan dan batasan

- Gunakan hanya akun dan percakapan yang memang berhak kamu kelola. Hormati privasi pengguna serta ketentuan WhatsApp.
- Jangan mengunggah `session/`, `auth/`, `data/`, `.env`, token, kode pairing, atau konfigurasi berisi informasi pribadi.
- Exec/eval pada base uji menjalankan kode dengan izin penuh Node.js; jangan aktifkan di bot publik.
- Core native tidak diganti dengan schema supplemental secara otomatis. Kompatibilitas server dapat berubah.
- Paket ini bukan API resmi WhatsApp atau produk Meta. Tidak ada jaminan bahwa penggunaan library tidak menimbulkan pembatasan akun.
- Gunakan `dev` untuk pengujian. Publikasi tag npm `latest` sebaiknya dilakukan setelah pengujian yang relevan selesai.

## Kontak & kontribusi

| Kanal | Tautan |
| :--- | :--- |
| Pengembang / profil | [isaxn di GitHub](https://github.com/isaxn) |
| Repository | [isaxn/baileys](https://github.com/isaxn/baileys) |
| Laporan bug | [GitHub Issues](https://github.com/isaxn/baileys/issues) |
| Versi terpublikasi | [npm: @isaxn/bailyes](https://www.npmjs.com/package/@isaxn/bailyes) |
| Pembaruan dan pengumuman | [Saluran WhatsApp](https://whatsapp.com/channel/0029Vb8Fj4S1iUxiJPyKFh1U) |

Ikuti Saluran WhatsApp untuk memperoleh pengumuman rilis, catatan perubahan, dan informasi pengembangan. Untuk laporan bug, sertakan versi library, versi Node.js/npm, langkah reproduksi, serta log yang telah disamarkan. Jangan sertakan session, token, nomor pribadi, atau kode pairing.

Kontribusi dilakukan melalui pull request. Uji perubahan sebelum mengirimkannya dan pertahankan kompatibilitas API yang relevan.

## Credits & license

Isaxn/bailyes merupakan fork independen. Terima kasih kepada kontributor **[WhiskeySockets/Baileys](https://github.com/WhiskeySockets/Baileys)**, **[WPPConnect WAProto](https://github.com/wppconnect-team/wa-proto)**, protococktail, baileys-core, dan libsignal. Atribusi serta lisensi komponen pihak ketiga dipertahankan.

Kode utama mengikuti lisensi [MIT](LICENSE). Komponen WAProto yang disertakan memiliki lisensi Apache-2.0 ([WAProto vendor license](WAProto/vendor/LICENSE)); komponen upstream lain mengikuti lisensi masing-masing.

<div align="center">

**ISAXN — Built for developers who value a clearer workflow.**

</div>
