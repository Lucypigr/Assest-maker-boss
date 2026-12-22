"""Compare logical records across clean-context restore, allowing regenerated UUIDs."""
from collections import Counter
import json
from zipfile import ZipFile


def normalize(name):
    with ZipFile('.work/imports/' + name + '.zip') as archive:
        manifest = json.loads(archive.read('manifest.json'))
        projects = {p.pop('id'): p for p in manifest['projects']}
        records = {}
        for key in manifest['items']:
            asset = json.loads(archive.read(key + '/asset.json'))
            record = asset['library']
            assert record.pop('id') == key
            record['projects'] = [projects[k] for k in record['projects']]
            for field in ['params', 'seed', 'source', 'license', 'bytes']:
                record[field] = asset.get(field)
            records[key] = record
        for job in manifest['jobs']:
            del job['id'], job['owner']
            # Historical jobs may reference a removed project. Restore only live memberships.
            job['projects'] = [projects[k] for k in job['projects'] if k in projects]
            if 'result' in job:
                job['result'] = records[job['result']]
        return dict(projects=projects.values(), items=records.values(),
                    jobs=manifest['jobs'], prefs=manifest['prefs'])


def counts(rows):
    return Counter(json.dumps(row, sort_keys=True) for row in rows)


actual = normalize('roundtrip')
for table, rows in normalize('full').items():
    # The new context also has its independently generated default sample.
    missing = counts(rows) - counts(actual[table])
    assert not missing, (table, len(missing))
    print(table, len(rows), 'matched')
