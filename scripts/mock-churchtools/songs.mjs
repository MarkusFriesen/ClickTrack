// The songs of the fake ChurchTools: arrangements with bpm/beat/links, and SongBeamer .sng files.
// Lyrics are placeholder text, not real song lyrics.
import { PUBLIC_URL } from './config.mjs';

const lorem = [
  'Lorem ipsum dolor sit amet',
  'consetetur sadipscing elitr',
  'sed diam nonumy eirmod tempor',
  'invidunt ut labore et dolore',
  'magna aliquyam erat sed diam',
  'voluptua at vero eos et accusam',
  'et justo duo dolores et ea rebum',
  'stet clita kasd gubergren',
];
const block = (label, n, seed) => [
  label,
  ...Array.from(
    { length: n },
    (_, i) => `${lorem[(seed + i) % lorem.length]} ${label.toLowerCase().replace(/\s/g, '')}`,
  ),
];
/** The same with a page break ("--") after every `per` lines. */
const paged = (label, n, seed, per) =>
  block(label, n, seed).flatMap((line, i) => (i > 1 && (i - 1) % per === 0 ? ['--', line] : [line]));
/** The same in two languages, line by line. */
const bilingual = (label, n, seed) => block(label, n, seed).flatMap((line, i) => (i ? [line, `(en) ${line}`] : [line]));

const SONGS = [
  {
    id: 101,
    name: 'Shepherd',
    bpm: '225',
    beat: '6/8',
    key: 'D',
    link: 'https://www.youtube.com/watch?v=example-shepherd',
    sng: {
      headers: ['#(c)=2020 Mock Music', '#CCLI=1234567'],
      order: 'Verse 1,Chorus,Verse 2,Chorus,Bridge,Chorus',
      blocks: [paged('Verse 1', 8, 0, 2), paged('Chorus', 8, 2, 4), block('Verse 2', 4, 4), block('Bridge', 4, 6)],
    },
  },
  {
    id: 102,
    name: 'Du hast mich erlöst',
    bpm: '190',
    beat: '6/8',
    key: 'G',
    sng: {
      languages: 2,
      order: 'Strophe 1,Refrain 1,Strophe 2,Refrain 2,Refrain 2',
      blocks: [
        bilingual('Strophe 1', 4, 1),
        bilingual('Refrain 1', 4, 3),
        bilingual('Strophe 2', 4, 5),
        bilingual('Refrain 2', 4, 6),
      ],
    },
  },
  {
    id: 103,
    name: 'Mein Gott, ich brauch nur dich',
    bpm: '72',
    beat: '4/4',
    key: 'A',
    sng: {
      order: '',
      blocks: [
        block('Strophe 1', 4, 2),
        block('Pre-Chorus', 2, 4),
        block('Refrain', 4, 6),
        block('Strophe 2', 4, 0),
        block('Pre-Chorus', 2, 4),
        block('Refrain', 4, 6),
        block('Bridge', 4, 1),
      ],
    },
  },
  // the SongBeamer file sits on a second arrangement, not on the planned one
  {
    id: 104,
    name: 'Tag für Tag',
    bpm: '70',
    beat: '4/4',
    key: 'E',
    sngOnOther: true,
    sng: {
      order: 'Strophe 1,Refrain,Strophe 2,Refrain,Refrain',
      blocks: [block('Strophe 1', 4, 1), block('Refrain', 4, 2), block('Strophe 2', 4, 3)],
    },
  },
  {
    id: 105,
    name: 'Die Liebe des Retters',
    bpm: null,
    beat: null,
    key: 'C',
    sng: {
      order: 'Strophe 1,Refrain,Strophe 2,Refrain',
      blocks: [block('Strophe 1', 4, 3), block('Refrain', 4, 5), block('Strophe 2', 4, 7)],
    },
  },
];
export const SONG_BY_ID = new Map(SONGS.map((s) => [s.id, s]));
export const arrId = (s) => s.id * 10 + 1;

export function sngText(s) {
  const lines = [`#LangCount=${s.sng.languages ?? 1}`, `#Title=${s.name}`, '#Editor=Mock ChurchTools'];
  lines.push(...(s.sng.headers ?? []));
  if (s.sng.order) lines.push(`#VerseOrder=${s.sng.order}`);
  for (const b of s.sng.blocks) lines.push('---', ...b);
  return lines.join('\r\n') + '\r\n';
}

function arrangement(s) {
  const files =
    s.sng && !s.sngOnOther
      ? [
          {
            name: `${s.name}.sng`,
            filename: `h${s.id}`,
            fileUrl: `${PUBLIC_URL}/?q=public/filedownload&id=${s.id}&filename=h${s.id}`,
          },
        ]
      : [];
  files.push({
    name: `${s.name} Akkorde.pdf`,
    filename: `p${s.id}`,
    fileUrl: `${PUBLIC_URL}/?q=public/filedownload&id=${s.id}9&filename=p${s.id}`,
  });
  return {
    id: arrId(s),
    name: 'Standard',
    isDefault: true,
    keyOfArrangement: s.key,
    bpm: s.bpm,
    beat: s.beat,
    duration: null,
    // links have the shape real ChurchTools sends ("FileOrLink"): the address is in fileUrl, not url
    note: null,
    files,
    links: s.link
      ? [
          {
            domainType: 'song_arrangement',
            domainId: String(arrId(s)),
            name: 'Original (YouTube)',
            filename: s.link,
            fileUrl: s.link,
          },
        ]
      : [],
  };
}
const otherArrangement = (s) => ({
  id: s.id * 10 + 2,
  name: 'Akustik',
  isDefault: false,
  keyOfArrangement: s.key,
  bpm: s.bpm,
  beat: s.beat,
  duration: null,
  note: null,
  links: [],
  files: [
    {
      name: `${s.name}.sng`,
      filename: `h${s.id}`,
      fileUrl: `${PUBLIC_URL}/?q=public/filedownload&id=${s.id}&filename=h${s.id}`,
    },
  ],
});
export const songJson = (s) => ({
  id: s.id,
  name: s.name,
  author: 'Mock',
  category: { id: 1, name: 'Lobpreis' },
  arrangements: s.sngOnOther ? [arrangement(s), otherArrangement(s)] : [arrangement(s)],
});
