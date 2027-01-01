import test from 'node:test';
import assert from 'node:assert/strict';
import {searchPlaces, isValidCoordinates} from '../data.js';

const towns = [
  ['athens', 'Αθήνα', 'Athens', ['ΑΘΗΝΑ', 'αθη', 'Athina', 'Athens, Greece']],
  ['piraeus', 'Πειραιάς', 'Piraeus', ['ΠΕΙΡΑΙΑΣ', 'Πειραιάσ', 'Peiraias', 'Pireas']],
  ['thessaloniki', 'Θεσσαλονίκη', 'Thessaloniki', ['θεσσαλονικη', 'ΘΕΣΣ', 'Saloniki']],
  ['chania', 'Χανιά', 'Chania', ['ΧΑΝΙΑ ΚΡΗΤΗΣ', 'Hania', 'Xania']],
  ['heraklion', 'Ηράκλειο', 'Heraklion', ['ηρακλειο', 'Iraklio', 'Heraklion, Crete, Greece']],
  ['rethymno', 'Ρέθυμνο', 'Rethymno', ['ΡΕΘΥΜΝΟ', 'Rethimno', 'Rethymnon']],
  ['agios-nikolaos', 'Άγιος Νικόλαος', 'Agios Nikolaos', ['ΑΓΙΟΣ  ΝΙΚΟΛΑΟΣ', 'Αγ. Νικόλαος', 'agios-nikolaos', 'Aghios Nikolaos']],
  ['crete', 'Κρήτη', 'Crete', ['ΚΡΗΤΗ', 'Kriti', 'Crete, Greece']],
  ['greece', 'Ελλάδα', 'Greece', ['ΕΛΛΑΔΑ', 'Ελλάς', 'Hellas', 'Ellada']],
];
for (const [id, greek, english, aliases] of towns) {
  test(id + ' resolves locally in both languages', async () => {
    let calls = 0;
    for (const [lang,expected] of [['el', greek], ['en',english]]) {
      for (const query of [greek, english, greek.normalize('NFD'), ...aliases]) {
        const response = await searchPlaces(query, lang, {fetchImpl:async()=>{calls++;throw Error('offline')}});
        const place = response.results[0];
        assert.equal(place.id, id, query);
        assert.equal(place.name, expected);
        assert.equal(place.country, lang === 'el' ? 'Ελλάδα' : 'Greece');
        assert.equal(place.countryCode, 'GR');
        assert.equal(place.destination, ['crete','greece'].includes(id) ? id : undefined);
        assert(isValidCoordinates(place.longitude, place.latitude));
        assert.equal(response.fallback, true);
        assert.equal(response.sourceUrl, '');
        assert.equal(response.source, place.source);
        assert.equal(new Set(response.results.map(p=>p.id)).size, response.results.length);
      }
    }
    assert.equal(calls,0);
  });
}
test('short queries make no request and other places still use geocoding', async()=>{
  let calls = 0;
  const fetchImpl = async url=>{
    calls++;
    assert.equal(new URL(url).searchParams.get('name'), 'Toronto');
    return {ok:true,json:async()=>({results:[{name:'Toronto',id:6167865,country:'Canada',country_code:'CA',latitude:43.65,longitude:-79.38}]})};
  };
  assert.deepEqual((await searchPlaces('Θ','el',{fetchImpl})).results,[]);
  const result = await searchPlaces('Toronto','en',{fetchImpl});
  assert.equal(result.fallback,false);
  assert.equal(result.results[0].name,'Toronto');
  assert.equal(calls,1);
});
