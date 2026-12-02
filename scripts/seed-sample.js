// Fills the app's saved data with a sample service (public-domain hymns and invented notices).
// Close X-Presenter first, then:  node scripts/seed-sample.js
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const file = path.join(process.env.APPDATA || '', 'x-presenter', 'library.json');
const data = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
if (!data) throw new Error(`No saved data at ${file}. Start the app once first.`);
fs.copyFileSync(file, `${file}.before-sample`);

const hymns = {
  'Be Thou My Vision': `{title: Be Thou My Vision}
{key: D}
Verse 1
Be Thou my Vision, O Lord of my heart;
Naught be all else to me, save that Thou art;
Thou my best Thought, by day or by night,
Waking or sleeping, Thy presence my light.

Verse 2
Be Thou my Wisdom, and Thou my true Word;
I ever with Thee and Thou with me, Lord;
Thou my great Father, I Thy true son;
Thou in me dwelling, and I with Thee one.

Verse 3
Riches I heed not, nor man's empty praise,
Thou mine Inheritance, now and always;
Thou and Thou only, first in my heart,
High King of Heaven, my Treasure Thou art.

Verse 4
High King of Heaven, my victory won,
May I reach Heaven's joys, O bright Heaven's Sun!
Heart of my own heart, whatever befall,
Still be my Vision, O Ruler of all.`,
  'Holy, Holy, Holy': `{title: Holy, Holy, Holy}
{key: D}
Verse 1
Holy, holy, holy! Lord God Almighty!
Early in the morning our song shall rise to Thee;
Holy, holy, holy! Merciful and mighty!
God in three Persons, blessed Trinity!

Verse 2
Holy, holy, holy! All the saints adore Thee,
Casting down their golden crowns around the glassy sea;
Cherubim and seraphim falling down before Thee,
Which wert, and art, and evermore shalt be.

Verse 3
Holy, holy, holy! Though the darkness hide Thee,
Though the eye of sinful man Thy glory may not see,
Only Thou art holy; there is none beside Thee,
Perfect in power, in love, and purity.

Verse 4
Holy, holy, holy! Lord God Almighty!
All Thy works shall praise Thy name, in earth and sky and sea;
Holy, holy, holy! Merciful and mighty!
God in three Persons, blessed Trinity!`,
  'It Is Well with My Soul': `{title: It Is Well with My Soul}
{key: D}
Verse 1
When peace, like a river, attendeth my way,
When sorrows like sea billows roll;
Whatever my lot, Thou hast taught me to say,
It is well, it is well with my soul.

Chorus
It is well (it is well),
With my soul (with my soul),
It is well, it is well with my soul.

Verse 2
Though Satan should buffet, though trials should come,
Let this blessed assurance control,
That Christ hath regarded my helpless estate,
And hath shed His own blood for my soul.

Verse 3
My sin, oh, the bliss of this glorious thought,
My sin, not in part but the whole,
Is nailed to the cross, and I bear it no more,
Praise the Lord, praise the Lord, O my soul!

Verse 4
And Lord, haste the day when my faith shall be sight,
The clouds be rolled back as a scroll;
The trump shall resound, and the Lord shall descend,
Even so, it is well with my soul.`
};

const ids = {};
for (const [title, source] of Object.entries(hymns)) {
  const existing = data.songs.find((s) => s.title === title);
  ids[title] = existing ? existing.id : randomUUID();
  if (!existing) data.songs.push({ id: ids[title], title, source });
}
const grace = data.songs.find((s) => s.title === 'Amazing Grace');
if (!grace) throw new Error('Amazing Grace is missing; start from a fresh install.');

const item = (rest) => ({ id: randomUUID(), ...rest });
const songItem = (id) => item({ kind: 'song', songId: id });
const service = {
  id: randomUUID(),
  title: 'Sunday Evening Service',
  date: new Date().toISOString().slice(0, 10),
  items: [
    item({ kind: 'countdown', title: 'Service begins shortly', minutes: 5 }),
    item({ kind: 'welcome' }),
    item({ kind: 'notice', title: 'Please silence your phone', body: '' }),
    item({
      kind: 'notice',
      title: 'Notices',
      body: 'Filming and photos may take place tonight.\n\nTea and coffee in the hall after the service.\n\nYouth night is on Friday at 7pm.'
    }),
    songItem(ids['Be Thou My Vision']),
    songItem(ids['Holy, Holy, Holy']),
    item({
      kind: 'reading',
      reference: 'Psalm 46:1-3, 10-11',
      text: 'God is our refuge and strength, a very present help in trouble. Therefore will not we fear, though the earth be removed, and though the mountains be carried into the midst of the sea; though the waters thereof roar and be troubled, though the mountains shake with the swelling thereof.\n\nBe still, and know that I am God: I will be exalted among the heathen, I will be exalted in the earth. The LORD of hosts is with us; the God of Jacob is our refuge.'
    }),
    { ...songItem(ids['It Is Well with My Soul']), cue: 'Hold on the chorus, then move to verse 4' },
    songItem(grace.id),
    item({ kind: 'closing', text: 'The Lord bless you and keep you.\n\nGo in peace.' })
  ],
  cursor: { itemIndex: 0, sectionIndex: 0, slideIndex: 0 },
  timers: { clock: { startedAt: null, elapsedMs: 0, plannedMin: 70 }, countdowns: {} }
};

data.services = [
  ...data.services.filter((s) => s.title !== service.title),
  service,
  {
    id: randomUUID(),
    title: 'Midweek Prayer',
    date: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
    items: [item({ kind: 'welcome' }), songItem(ids['Be Thou My Vision']), songItem(grace.id), item({ kind: 'closing', text: '' })],
    cursor: { itemIndex: 0, sectionIndex: 0, slideIndex: 0 },
    timers: { clock: { startedAt: null, elapsedMs: 0, plannedMin: 45 }, countdowns: {} }
  }
];
data.currentServiceId = service.id;
fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
console.log(`Sample service written to ${file} (backup: library.json.before-sample)`);
