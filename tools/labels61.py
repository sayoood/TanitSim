"""Convert a TaniWorld AV export to a nested Parquet table. Requires pyarrow."""
import argparse
import json
from pathlib import Path
import pyarrow as pa
import pyarrow.parquet as pq

def equivalent(actual, expected):
    # Arrow structs share one field set. A property absent from a JSON
    # row can only materialize as null, never as a value from another row.
    if isinstance(expected, dict):
        return (isinstance(actual, dict)
                and all(k in actual and equivalent(actual[k], v) for k,v in expected.items())
                and all(v is None or k in expected for k,v in actual.items()))
    if isinstance(expected, list):
        return (isinstance(actual, list) and len(actual) == len(expected)
                and all(equivalent(a, b) for a,b in zip(actual, expected)))
    return actual == expected

def convert(source, dest):
    if dest.exists():
        raise FileExistsError(dest)
    # Merge all available fields before writing. Optional diagnostics, event
    # unions and arbitrary camera names are retained as JSON strings.
    records = []
    masks = ('strategic', 'tactical', 'operational')
    with source.open(encoding='utf-8') as stream:
        for line in stream:
            row = json.loads(line)
            if row.get('schema') != 'taniworld.av/1' or any(key not in row for key in masks):
                raise ValueError('Unsupported schema')
            if records and (row['sid'] != records[0]['sid'] or row['tick'] <= records[-1]['tick']):
                raise ValueError('Use one session in increasing tick order')
            for obj, field in [(row,'paths'),(row,'planner'),(row['operational'],'impacts'),
                               (row['operational'],'event'),(row['tactical'],'guard_events')]:
                obj[field+'_json'] = json.dumps(obj.pop(field), separators=(',',':'), allow_nan=False)
            records.append(row)
    if not records:
        raise ValueError('Empty recording')
    table = pa.Table.from_pylist(records)
    table = table.replace_schema_metadata({b'schema': b'taniworld.av/1', b'use': b'offline_targets_only'})
    sink = pa.BufferOutputStream()
    pq.write_table(table, sink, compression='zstd', row_group_size=1024)
    payload = sink.getvalue()
    check = pq.read_table(pa.BufferReader(payload))
    if not equivalent(check.to_pylist(), records):
        raise ValueError('Parquet round-trip changed label data')
    with dest.open('xb') as f:
        f.write(payload)
    print(len(check), 'rows verified', dest.stat().st_size, 'bytes')

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('dest', type=Path)
    args = parser.parse_args()
    convert(args.source,args.dest)
