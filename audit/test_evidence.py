"""Small public regression checks over the frozen reports. No private login or kit."""
from pathlib import Path
import json,csv,unittest,statistics
P=Path(__file__).parent/'evidence'
def read(key):return json.loads((P/(key+'.json')).read_bytes())
class TestBaseline(unittest.TestCase):
 def test_ownership(self):
  with (P/'grid-32634.csv').open() as f:rows=list(csv.DictReader(f))
  self.assertEqual(len(rows),407)
  self.assertEqual(len({(r['west'],r['south']) for r in rows}),407)
  for r in rows:
   x,y=map(float,(r['west'],r['south']))
   self.assertEqual((x%250,y%250),(0,0))
   self.assertEqual((float(r['east'])-x,float(r['north'])-y),(250,250))
   self.assertGreaterEqual(int(r['references']),int(r['owners']))
  self.assertEqual(sum(int(r['owners']) for r in rows),27440)
  self.assertEqual(sum(int(r['references']) for r in rows),31562)
 def test_coverage(self):
  a=read('audit')['grid']
  self.assertEqual((a['uncovered_m2'],a['grid_overlap_m2'],a['holes']),(0,0,16))
  self.assertAlmostEqual(sum(a['square_pieces_m2'].values()),a['square_m2'],places=3)
  self.assertLess(a['max_area_error_m2'],1e-5)
 def test_caveats(self):
  a=read('audit')['corridor']
  self.assertEqual((a['valid_hashes'],len(a['invalid']),a['pass4_pairs']),(9,6,69))
  self.assertFalse(a['aristotelous_in_square_layer'])
  self.assertEqual(sum(a['heights'].values()),a['counts']['building'])
  self.assertEqual(a['statue']['model_grass_index'],11)
  self.assertTrue(a['statue']['osm_on_pavement'])
 def test_cameras(self):
  a=read('cameras')
  self.assertEqual([x['id'] for x in a['poses']],['seafront','P065','olympion','electra'])
  self.assertTrue(all(not v['texture'] for v in a['poses']))
  self.assertEqual([(v['width'],v['height']) for v in a['poses']],[(2048,1536),(1400,898),(1000,670),(960,644)])
 def test_motion(self):
  a=read('perf')
  for key,summary in a['summary'].items():
   rows=[r for r in a['trials'] if r['profile']==key]
   self.assertEqual(len(rows),3)
   for r in rows:
    self.assertFalse(r['errors'] or r['external'] or r['gl_error'])
    self.assertEqual(r['start'],read('cameras')['motion']['start'])
    self.assertEqual(len(r['times_ms']),30)
    self.assertAlmostEqual(r['end']-r['start']['heading'],36)
    self.assertEqual(sum(r['modes'].values()),30)
   for k,v in summary.items():self.assertEqual(statistics.median(r[k] for r in rows),v)
 def test_globe(self):
  self.assertEqual({row['width'] for row in read('globe')},{1440,390})
  for row in read('globe'):
   self.assertTrue(row['returned'] and not row['errors'])
   self.assertEqual(set(row['sites']),{'tower','square','rotunda'})
   self.assertGreater(row['lighting']['day']['mean']-row['lighting']['night']['mean'],12)
   for mode in row['lighting'].values():self.assertLess(mode['black'],.2)
 def test_preview(self):
  self.assertEqual({r['width'] for r in read('preview-qa')},{360,390,1400})
  for r in read('preview-qa'):
   self.assertFalse(r['errors'] or r['network'])
   self.assertEqual((r['views'],r['cells']),(5,407))
if __name__=='__main__':unittest.main()
