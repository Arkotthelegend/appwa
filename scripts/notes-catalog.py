"""Expose the bundled free books to the API even in the backend-only Docker build."""
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
topics = []
for name in ('myanmar', 'subject'):
    source = root / f'android-app/app/src/main/assets/{name}_notes.json'
    topics.extend(json.loads(source.read_text(encoding='utf8'))['topics'])
assert len({t['id'] for t in topics}) == len(topics)
(root / 'backend/src/bundled-notes.json').write_text(
    json.dumps(topics, ensure_ascii=False, indent=2) + '\n', encoding='utf8', newline='\n')
