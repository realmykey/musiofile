// Settings for this copy of Musiofile.
const CONFIG = {
  // Public Nostr relays that store the data. Everyone must share at least one.
  RELAYS: ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net', 'wss://relay.nostr.net'],
  // Blossom servers that store photos. New hosts must also be added to img-src in index.html.
  MEDIA: ['https://blossom.primal.net', 'https://blossom.band'],
  // Address of the calendar feed (see calendar-feed/worker.js), such as 'https://musiofile.name.workers.dev'.
  // Leave empty to hide the live calendar link.
  FEED: 'https://musiofile.miki8g.workers.dev',
  // Where people report abuse, for example the repository's issues page.
  REPORT: 'https://github.com/realmykey/musiofile/issues/new?title=',
  // Public keys (hex, shown in the address of a page) that nobody sees in this copy.
  BLOCKED: ['ea0ef210a712e4642abdc1c0912fcc440dde6c53e4f07cd8fa26a88496574413'] // test profile
};
