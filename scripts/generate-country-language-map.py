#!/usr/bin/env python3
"""Regenerate the checked-in Dr Bulja country language ranking from Babel/CLDR.

Optional maintenance dependency (not required by the Worker at runtime):
    python -m pip install 'Babel==2.18.0'
    python scripts/generate-country-language-map.py

CLDR territory_languages is a useful *population/official-status proxy*, not a
measurement of ability to read scientific articles or English proficiency.
For countries without an available supported language, the runtime uses en.
"""
import json
import re
from pathlib import Path

import babel
from babel.core import get_global

OUTPUT = Path(__file__).resolve().parents[1] / 'src/site/config/country-language-map.json'
SUPPORTED = ('en', 'fr', 'de', 'es', 'ja', 'ko', 'zh-CN')
OFFICIAL = {'official', 'de_facto_official'}


def normalized_supported_language(code, official):
    language = code.replace('-', '_')
    base = language.split('_', 1)[0]
    if base in SUPPORTED:
        return base
    # Simplified Chinese is the only Chinese website locale. For an official
    # Chinese variety, zh-CN is the closest *available* version, even though
    # Traditional and Simplified have different writing systems. Do not treat
    # tiny non-official diaspora populations as a dominant territory signal.
    if base == 'zh' and (language == 'zh' or official):
        return 'zh-CN'
    return None


territories = get_global('territory_languages')
output = {}
for country, languages in sorted(territories.items()):
    if not re.fullmatch(r'[A-Z]{2}', country) or country in {'ZZ', 'QO'}:
        continue
    candidates = {}
    for name, meta in languages.items():
        official = meta.get('official_status') in OFFICIAL
        language = normalized_supported_language(name, official)
        if language is None:
            continue
        percent = float(meta.get('population_percent') or 0)
        current = candidates.get(language)
        # Prefer the largest population estimate when Chinese script variants
        # represent overlapping speakers; never sum their percentages.
        if current is None or percent > current['percent']:
            candidates[language] = {'percent': percent, 'official': official}
        elif official:
            current['official'] = True
    ranked = sorted(candidates, key=lambda code: (-candidates[code]['percent'], SUPPORTED.index(code)))
    # Official candidates outrank foreign languages in default selection.
    primary = [code for code in ranked if candidates[code]['official']]
    output[country] = {'primary': primary, 'ranked': ranked}

content = {
    '_meta': {
        'source': 'Unicode CLDR territory language data bundled with Babel',
        'babelVersion': babel.__version__,
        'rule': 'Official languages first; for multilingual/unsupported territories consult browser preference then ranked available languages; en fallback.',
        'generatedBy': 'scripts/generate-country-language-map.py',
    },
    'countries': output,
}
OUTPUT.write_text(json.dumps(content, ensure_ascii=False, separators=(',', ':'), indent=2) + '\n', encoding='utf-8')
print('Generated', OUTPUT, 'with', len(output), 'territories')
