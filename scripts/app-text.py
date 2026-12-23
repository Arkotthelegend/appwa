"""Generate the admin catalogue from Android's paired plain string resources."""
import json
import re
from pathlib import Path
from xml.etree import ElementTree

root = Path(__file__).resolve().parents[1]
main = root / "android-app/app/src/main"
used = set()
for source in (main / "java").rglob("*.kt"):
    used.update(re.findall(r"R\.string\.(\w+)", source.read_text(encoding="utf8")))

def strings(folder):
    files = (main / "res" / folder).glob("*.xml")
    return {node.attrib["name"]: node.text.strip('"').replace(r"\n", "\n").replace(r"\'", "'")
            for file in files for node in ElementTree.parse(file).findall("string") if node.attrib["name"] in used}

en, my = strings("values-en"), strings("values")
assert en.keys() == my.keys()
catalog = {key: {"en": en[key], "my": my[key]} for key in sorted(en)}
(root / "backend/src/app-text.json").write_text(
    json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf8", newline="\n")
print(len(catalog), "paired strings")
