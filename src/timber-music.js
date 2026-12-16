// TIMBER TYCOON soundtrack: cheerful folky songs for music.js. The arrangement grows with the shop tier
// (lead + bass, then a counter melody, then a kick drum, then bells and a faster tempo), turns calm and
// slow at night, and festive during the Winter Festival. Pure data, plus a function that picks the song.
'use strict';

(function (root) {
  const G = [55, 59, 62], C = [60, 64, 67], D = [62, 66, 69], Am = [57, 60, 64], F = [53, 57, 60], Gx = [55, 59, 62];
  // folk melody in G major, 4 bars of 16 sixteenths
  const dayLead = [
    74, -1, 71, -1, 67, -1, 71, -1, 74, -1, -1, 72, 71, -1, 69, -1,
    72, -1, 76, -1, 79, -1, 76, -1, 72, -1, -1, 71, 72, -1, -1, -1,
    74, -1, 71, -1, 67, -1, 71, -1, 74, -1, 76, 74, 71, -1, 67, -1,
    69, -1, 72, -1, 74, -1, 72, -1, 69, -1, 67, -1, 66, -1, 69, -1,
  ];
  const sus = (a, b) => [a, -1, -1, -1, -1, -1, -1, -1, b, -1, -1, -1, -1, -1, -1, -1];
  const dayCounter = [].concat(sus(71, 67), sus(72, 67), sus(71, 67), sus(69, 66));
  const base = { chords: [G, C, G, D], lead: dayLead, bassType: 'triangle', leadType: 'triangle', arp: false };
  const songs = {
    tday0: Object.assign({}, base, { bpm: 104 }),
    tday1: Object.assign({}, base, { bpm: 108, counter: dayCounter }),
    tday2: Object.assign({}, base, { bpm: 112, counter: dayCounter, drum: true }),
    tday3: Object.assign({}, base, { bpm: 118, counter: dayCounter, drum: true, bells: true, leadType: 'square' }),
    // night: a slow lullaby in A minor, arpeggiated, no hats
    tnight: {
      bpm: 72, chords: [Am, F, C, Gx], arp: true, bassType: 'sine', leadType: 'triangle',
      lead: [
        76, -1, -1, -1, -1, -1, 72, -1, -1, -1, -1, -1, 69, -1, -1, -1,
        72, -1, -1, -1, -1, -1, 69, -1, -1, -1, -1, -1, 65, -1, -1, -1,
        72, -1, -1, -1, 76, -1, -1, -1, 79, -1, -1, -1, 76, -1, -1, -1,
        74, -1, -1, -1, -1, -1, 71, -1, -1, -1, -1, -1, 67, -1, -1, -1,
      ],
    },
    // Winter Festival: a bouncy bell-like tune in C major
    tfest: {
      bpm: 116, chords: [C, F, C, Gx], arp: false, bassType: 'triangle', leadType: 'triangle', drum: true, bells: true,
      counter: [].concat(sus(76, 72), sus(77, 72), sus(76, 72), sus(74, 71)),
      lead: [
        79, -1, 76, -1, 72, -1, 76, -1, 79, -1, -1, 77, 76, -1, 74, -1,
        77, -1, 74, -1, 72, -1, 74, -1, 77, -1, -1, 79, 77, -1, 76, -1,
        79, -1, 76, -1, 72, -1, 76, -1, 79, -1, 81, 79, 76, -1, 72, -1,
        74, -1, 77, -1, 79, -1, 77, -1, 74, -1, 71, -1, 72, -1, -1, -1,
      ],
    },
    tfestnight: {
      bpm: 84, chords: [C, F, C, Gx], arp: true, bassType: 'sine', leadType: 'triangle', bells: true,
      lead: [
        79, -1, -1, -1, 76, -1, -1, -1, 72, -1, -1, -1, 76, -1, -1, -1,
        77, -1, -1, -1, 74, -1, -1, -1, 72, -1, -1, -1, 74, -1, -1, -1,
        79, -1, -1, -1, 76, -1, -1, -1, 72, -1, -1, -1, 76, -1, 79, -1,
        81, -1, -1, -1, 79, -1, -1, -1, 77, -1, -1, -1, 76, -1, -1, -1,
      ],
    },
  };
  // which song to play now
  function pick(o) {
    o = o || {};
    if (o.festival) return o.night ? 'tfestnight' : 'tfest';
    if (o.night) return 'tnight';
    return 'tday' + Math.max(0, Math.min(3, o.tier || 0));
  }
  // how many layers play at once (lead/bass/stabs = 3, then counter, drum, bells)
  function layers(song) { return 3 + (song.counter ? 1 : 0) + (song.drum ? 1 : 0) + (song.bells ? 1 : 0); }
  const api = { songs, pick, layers };
  if (typeof module !== 'undefined') module.exports = api; else root.TimberMusic = api;
  if (root.Music && root.Music.songs) Object.assign(root.Music.songs, songs);
})(typeof window !== 'undefined' ? window : globalThis);
