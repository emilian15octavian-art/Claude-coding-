# Saves two notes, finds the right one by meaning-free stand-in vectors, reads it back. No key, no model.
import os, tempfile, hashlib
d = tempfile.mkdtemp(); os.environ.update(MEM0_TELEMETRY='False', MEM0_DIR=d, OPENAI_API_KEY='placeholder')
from mem0 import Memory
m = Memory.from_config({'vector_store': {'provider': 'qdrant', 'config': {'path': d + '/q', 'embedding_model_dims': 64}}, 'history_db_path': d + '/h.db'})
class E:
    config = m.embedding_model.config
    def embed(self, t, *a, **k):
        v = [0.01] * 64
        for w in t.lower().split(): v[int(hashlib.md5(w.encode()).hexdigest(), 16) % 64] += 1
        return v
    def embed_batch(self, ts, *a, **k): return [self.embed(t) for t in ts]
m.embedding_model = E()
for t in ('Vera is blonde with red streaks', 'The reel goes out at 16:30'): m.add(t, user_id='dip', infer=False)
r = m.search('blonde vera', filters={'user_id': 'dip'}, top_k=1)['results']
assert 'red streaks' in r[0]['memory'], r; assert len(m.get_all(filters={'user_id': 'dip'})['results']) == 2; print('ok')
