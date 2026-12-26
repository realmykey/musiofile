# Musiofile

Band pages, music CVs, a notice board and a private rehearsal calendar. A static site for GitHub Pages that uses Nostr relays as its database. There is no build step.

## Put it online

1. Create a public repository named `musiofile` and add these files to its root.
2. In Settings > Pages, choose "Deploy from a branch", then `main` and `/ (root)`.
3. The site opens at `https://realmykey.github.io/musiofile/`.

## Files

- `config.js`: relays, photo servers, report link, blocked accounts
- `db.js`: keys, signing, encryption, relays, cleaning of incoming data
- `app.js`: pages, forms, wall
- `calendar-feed/worker.js`: optional Cloudflare Worker for live calendar links. Its address goes in `FEED` in `config.js`.
- `sw.js`, `manifest.webmanifest`: offline use and installing on a phone
- `vendor/nostr-tools.js`: nostr-tools 2.27.0, bundled. Its licence is beside it.
- `fonts/`: open fonts from Fontsource (Google Fonts), served locally

## How data is stored

Everything is a signed Nostr event of kind 30078 whose `d` tag starts with `musiofile:`. Each player and each band has its own key. Band members share the band's key through the invite link. Plans are encrypted with NIP-44 to the band's own key. Everything else is public.

Removing a member from the line-up doesn't take the band's key away from them.
