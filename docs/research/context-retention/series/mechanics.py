"""Offline mechanism checks. No model responses, external dependencies or network."""
import itertools
import json
import subprocess
import sys
import tempfile
from pathlib import Path
from pilot import schedule, select, check_csv, messages


def size(x):
    return len(json.dumps(x, separators=(',', ':')).encode())


def retention():
    # Exhaust all arrival orders. Never use a value to decide which record to keep.
    tests = []
    for keys in (['export'], ['parent', 'leaf']):
        live = [(key, 2, f'v{i}') for i, key in enumerate(keys)]
        rest = [(keys[0], 1, 'revoked'), ('ui', 2, 'other'), ('temp', 2, 'noise')]
        for order in itertools.permutations(live + rest):
            tests.append((keys, live, list(order)))
    for arm in ['raw','recent','dependency','revision','hybrid','matched']:
        kept = [select(rows, keys, arm) for keys, _, rows in tests]
        hits = sum(set(live).issubset(rows) for (_, live, _), rows in zip(tests, kept))
        stale = sum(any(rev == 1 for _,rev,_ in rows) for rows in kept)
        if arm != 'raw':
            assert max(map(len,kept)) <= 2
        if arm in ['hybrid','matched']:
            assert hits == len(tests) and not stale
        print('M02', arm, 'retained', hits, '/', len(tests), 'stale-visible', stale,
              'mean-records', round(sum(map(len, kept))/len(tests), 2))
    # Above the limit, demonstrate why the candidate is not a safe default.
    keys = ['parent','leaf','shared']
    over = select([(key,2,'required') for key in keys], keys, 'hybrid')
    assert len(over) == 3
    print('M02 over-budget stress: 3 required > 2 slots; block adoption')


def restore():
    # A different process reopens the snapshot; no inherited in-memory state.
    with tempfile.TemporaryDirectory() as directory:
        path = Path(directory)/'snapshot.json'
        path.write_text(json.dumps({'revision':2,'ticket':'K743'}))
        reader = ('import json,sys; from pathlib import Path; '
                  's=json.loads(Path(sys.argv[1]).read_text()); '
                  'print(s["ticket"] if s["revision"]==int(sys.argv[2]) else "STALE")')
        for rev, expected in [(2,'K743'),(3,'STALE')]:
            actual = subprocess.check_output([sys.executable,'-c',reader,str(path),str(rev)],text=True)
            assert actual.strip() == expected
    print('M05 fresh process: restored 1 current, rejected 1 stale')


def policy():
    # Exact enumeration, not a trained policy. Incoming events set a single cache slot.
    for name in ('always','on-miss','never'):
        loads = misses = 0
        for trace in itertools.product(('current','stale','absent'),repeat=4):
            for event in trace:
                reload = name=='always' or (name=='on-miss' and event!='current')
                loads += reload
                misses += not reload and event!='current'
        print('M06', name, 'reads', loads, 'unresolved', misses, 'of 324 lookups')


def temporal():
    cases = 0
    for records, want in [([(2,'B'),(1,'A')],'B'), ([(1,'A')],'UNKNOWN'),
                          ([(2,'B'),(2,'C')],'UNKNOWN'), ([(2,'B'),(2,None)],'UNKNOWN')]:
        for ordered in itertools.permutations(records):
            values = {v for rev,v in ordered if rev == 2}
            assert (next(iter(values)) if len(values)==1 and None not in values else 'UNKNOWN') == want
            cases += 1
    print('M07 revision/conflict/tombstone checks', cases)


if __name__ == '__main__':
    if not __debug__:
        raise RuntimeError('Assertions required')
    rows = schedule()
    assert len(rows)==len({c[:3] for c in rows})==56
    retention()
    for k in range(2):
        group = [c for c in rows if c[1]==k]
        full, fold = [next(c for c in group if c[0]==3 and c[2]==a) for a in ('full','fold')]
        assert [x for x in full[4] if x.startswith('export verified ticket=')] == fold[4]
        print('M03 case', k, 'message bytes full/fold', size(messages(full)), size(messages(fold)))
        positions = [c for c in group if c[0]==4]
        assert len({size(messages(c)) for c in positions}) == 1
        assert all(sorted(c[4])==sorted(full[4]) for c in positions)
        assert {c[4].index(fold[4][0]) for c in positions} == {0,40,80}
        print('M04 case', k, 'equal bytes at 0/40/80:', size(messages(positions[0])))
    restore()
    policy()
    temporal()
    for k in range(2):
        choices = [a+':'+b for a in ('comma','semicolon','pipe') for b in ('plain','header')]
        accepted = [x for x in choices if check_csv(x,k)]
        assert accepted == [next(c[5] for c in rows if c[:2]==(8,k))]
    print('M08 CSV: 2 gold configs accepted, 10 alternatives rejected')
