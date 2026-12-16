// TIMBER TYCOON soundtrack: the right song is picked, the arrangement grows with the tier, night is calmer
// and the festival is festive; all songs are well formed for music.js.
const TM = require('../src/timber-music.js');
let fails = 0;
const check = (name, ok, info) => { if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : '')); };
const S = TM.songs;
check('every song is well formed', Object.keys(S).every(k => S[k].bpm > 50 && S[k].chords.length === 4 && S[k].lead.length === 64 && S[k].lead.every(n => n === -1 || (n >= 48 && n <= 96))));
check('chords are triads', Object.keys(S).every(k => S[k].chords.every(c => c.length === 3 && c[1] > c[0] && c[2] > c[1])));
check('pick: day songs follow the shop tier', [0, 1, 2, 3].every(t => TM.pick({ tier: t }) === 'tday' + t) && TM.pick({ tier: 9 }) === 'tday3' && TM.pick({}) === 'tday0');
check('the arrangement grows with the tier', TM.layers(S.tday0) < TM.layers(S.tday1) && TM.layers(S.tday1) < TM.layers(S.tday2) && TM.layers(S.tday2) < TM.layers(S.tday3));
check('the tempo never drops as the shop grows', S.tday0.bpm <= S.tday1.bpm && S.tday1.bpm <= S.tday2.bpm && S.tday2.bpm <= S.tday3.bpm);
check('night is calmer: slower, fewer layers, arpeggiated', TM.pick({ tier: 3, night: true }) === 'tnight' && S.tnight.bpm < S.tday0.bpm && TM.layers(S.tnight) < TM.layers(S.tday3) && S.tnight.arp === true);
check('festival has its own songs, day and night', TM.pick({ festival: true, tier: 1 }) === 'tfest' && TM.pick({ festival: true, night: true }) === 'tfestnight' && S.tfest.bells && S.tfestnight.bpm < S.tfest.bpm);
check('the festival tune is different from the day tune', JSON.stringify(S.tfest.lead) !== JSON.stringify(S.tday0.lead) && JSON.stringify(S.tfest.chords) !== JSON.stringify(S.tday0.chords));
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
