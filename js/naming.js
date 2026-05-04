// naming.js — auto-generate take names.
// Two modes:
//  - sensible: {instrument}-{bpm}bpm-{date}
//  - fun: {Adjective}-{Noun}-{bpm}bpm

const ADJECTIVES = [
  'Velvet', 'Spicy', 'Crooked', 'Sleepy', 'Brassy', 'Rusty', 'Mellow',
  'Drowsy', 'Glassy', 'Foggy', 'Wobbly', 'Crispy', 'Dusty', 'Hazy',
  'Stormy', 'Quiet', 'Loose', 'Greasy', 'Dapper', 'Rumbling', 'Smoky',
  'Tipsy', 'Stoic', 'Frantic', 'Patient', 'Sneaky', 'Bashful', 'Gallant',
  'Ragged', 'Polished', 'Rowdy', 'Tender', 'Wiry', 'Briny', 'Bitter',
  'Sunny', 'Stubborn', 'Tangled', 'Crumpled', 'Whispering', 'Shivering',
  'Lopsided', 'Earnest', 'Restless', 'Lazy', 'Snug', 'Plucky', 'Hasty',
];

const NOUNS = [
  'Otter', 'Telegram', 'Lantern', 'Wagon', 'Gravy', 'Dingo', 'Casserole',
  'Postcard', 'Marmot', 'Banjo', 'Compass', 'Walrus', 'Kettle', 'Hatchet',
  'Cardigan', 'Pelican', 'Dumpling', 'Sidewalk', 'Bicycle', 'Pickle',
  'Echo', 'Comet', 'Mailbox', 'Garlic', 'Possum', 'Lighthouse', 'Anvil',
  'Mongoose', 'Trolley', 'Bagpipe', 'Switchback', 'Gondola', 'Tortoise',
  'Goblet', 'Mitten', 'Sundial', 'Doorknob', 'Cargo', 'Pamphlet', 'Riverbed',
  'Toaster', 'Magpie', 'Crayon', 'Snowdrift', 'Lullaby', 'Wheelbarrow',
];

function pick(list) { return list[Math.floor(Math.random() * list.length)]; }

function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function sensibleName({ instrument, bpm }) {
  const ins = instrument && instrument !== 'instrument' ? instrument : 'sketch';
  return `${ins}-${bpm}bpm-${todayISO()}`;
}

export function funName({ bpm }) {
  return `${pick(ADJECTIVES)}-${pick(NOUNS)}-${bpm}bpm`;
}

export function autoName({ instrument, bpm, mode = 'sensible' }) {
  return mode === 'fun' ? funName({ bpm }) : sensibleName({ instrument, bpm });
}
