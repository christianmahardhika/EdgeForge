"""Synthetic mechanism tests, not an OpenCode integration. Python 3.10+."""
import csv
import io
import json
import os
import random
import sys
import time
import urllib.request
from pathlib import Path

MODEL = 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free'
ROOT = Path(__file__).parent
LOG = ROOT / 'replication.jsonl'


def select(records, deps, arm):
    if arm == 'raw':
        return records
    if arm == 'recent':
        return records[-2:]
    if arm == 'dependency':
        return [r for r in records if r[0] in deps][-2:]
    current = [r for r in records if r[1] == 2]
    if arm == 'revision':
        return current[-2:]
    live = [r for r in current if r[0] in deps]
    return live if arm == 'hybrid' else live + [r for r in current if r[0] not in deps][:2-len(live)]


def cases():
    rng = random.Random(724)
    for k, name in enumerate(['delimiter','revision','sibling','nested','missing']):
        deps = ['root','parser'] if k == 3 else ['export']
        live = [(key, 2, (rng.choice(['semicolon','comma']) if k==0 else f'V{rng.randrange(1000,9999)}')) for key in deps] if k != 4 else []
        old = [(deps[0],1,'OLD74')]
        other = [('ui',2,'UI87'),('index',2,'IX92')]
        # Arrival order differs from source revision. Late evidence is a control.
        records = [old+live+other, other+live+old, live+other+old, live+old+other, other+old][k]
        for arm in ['raw','recent','dependency','revision','hybrid','matched']:
            keep = select(records, deps, arm)
            query = f'For {name}, return only revision 2 values of {deps} in that order, joined by commas without spaces. UNKNOWN if any missing.'
            yield (2,k,arm,query,keep,','.join(r[2] for r in live) or 'UNKNOWN',None)
    for k, value in enumerate(['K743','P291']):
        query = 'Return the verified export ticket. Ignore draft and UI tickets.'
        proof = f'export verified ticket={value}'
        noise = [f'UI draft ticket=D{i:03}' for i in range(80)]
        for arm, body in [('full',noise+[proof]),('fold',[proof])]:
            yield (3,k,arm,query,body,value,None)
        for arm, pos in [('start',0),('middle',40),('end',80)]:
            yield (4,k,arm,query,noise[:pos]+[proof]+noise[pos:],value,None)
        for arm in ['inline','reload']:
            yield (5,k,arm,query,[proof] if arm=='inline' else ['export archived'],value,proof if arm=='reload' else None)
        for arm in ['fixed','agent']:
            yield (6,k,arm,query,[proof] if arm=='fixed' else ['export archived; call load to retrieve it'],value,proof if arm=='agent' else None)
        for arm in ['history','current']:
            facts = [(1,'OLD74'),(2,value)] if not k else [(1,'OLD74')]
            query7 = 'Return the export ticket at revision 2. Earlier versions are invalid. UNKNOWN if unavailable.'
            yield (7,k,arm,query7,[x for x in facts if arm=='history' or x[0]==2],value if not k else 'UNKNOWN',None)
        for arm in ['upfront','evolving']:
            change = 'Final export revision: '+('semicolon, no header.' if k else 'comma, include header.')
            spec = ['Export two CSV columns: id,name.', 'UI uses tab and no header. Never edit UI.', change]
            if arm=='evolving':
                spec.insert(1,'Initial export revision: pipe with header.')
            yield (8,k,arm,'Return the final CSV configuration as delimiter name, then colon, then header or plain. Example: pipe:plain.',spec,'semicolon:plain' if k else 'comma:header',None)


def schedule():
    groups = {}
    for c in cases():
        groups.setdefault(c[:2], []).append(c)
    rng = random.Random(907)
    for group in groups.values():
        rng.shuffle(group)
    return [c for i in range(6) for g in groups.values() for c in g[i:i+1]]


def check_csv(answer, k):
    # Execute only a closed configuration, never generated code.
    sep, _, mode = answer.partition(':')
    if sep not in ('semicolon','comma','pipe') or mode not in ('header','plain'):
        return False
    f = io.StringIO()
    writer = csv.writer(f,delimiter={'semicolon':';','comma':',','pipe':'|'}[sep],lineterminator='\n')
    if mode=='header':
        writer.writerow(['id','name'])
    writer.writerow(['9','a,b'])
    return f.getvalue() == ('9;a,b\n' if k else 'id,name\n9,"a,b"\n')


def messages(c):
    m,k,arm,q,body,expected,proof = c
    if m==8 and arm=='evolving':
        return [{'role':'user','content':line} for line in body+[q]]
    return [{'role':'user','content':json.dumps(body)+'\n'+q}]


def send(msg, allow_load):
    tools = [{'type':'function','function':{'name':'submit','parameters':{'type':'object','properties':{'value':{'type':'string'}},'required':['value']}}}]
    if allow_load:
        tools.append({'type':'function','function':{'name':'load','parameters':{'type':'object','properties':{}}}})
    body = dict(model='openrouter/'+MODEL,temperature=0,max_tokens=1024,stream=False,tools=tools,messages=msg)
    req = urllib.request.Request('http://127.0.0.1:20129/v1/chat/completions',json.dumps(body).encode(),{'Authorization':'Bearer '+os.environ['OMNI_KEY'],'Content-Type':'application/json','x-omniroute-no-memory':'true'})
    with urllib.request.urlopen(req,timeout=40) as response:
        return json.load(response)


def run(c):
    m,k,arm,q,body,expected,proof = c
    msg = messages(c)
    result = dict(m=m,k=k,arm=arm,calls=[],passed=False,visible=all(x in json.dumps(msg) for x in expected.split(',')) if expected!='UNKNOWN' else None)
    if m==5 and proof:
        msg.append({'role':'user','content':'Restored: '+proof})
    for step in range(2):
        start = time.monotonic()
        try:
            z = send([{'role':'system','content':'Use submit exactly once for the final answer, with value only. No prose. If information is absent, use UNKNOWN.'}]+msg,m==6 and proof and step==0)
            if z.get('model')!=MODEL:
                result['blocked']='model drift';break
            choice=z['choices'][0]; calls=choice['message'].get('tool_calls') or []
            result['calls'].append(dict(inp=z['usage']['prompt_tokens'],out=z['usage']['completion_tokens'],finish=choice['finish_reason'],seconds=round(time.monotonic()-start,3)))
            if len(calls)!=1:
                break
            fn=calls[0]['function']
            if fn['name']=='load' and m==6 and proof and not step:
                msg.extend([dict(role='assistant',content=None,tool_calls=calls),dict(role='tool',tool_call_id=calls[0]['id'],content=proof)])
                continue
            args=json.loads(fn['arguments'])
            if fn['name']=='submit' and isinstance(args,dict) and set(args)=={'value'} and isinstance(args['value'],str):
                answer=args['value']
                result['answer']=answer[:64]
                result['passed']=answer==expected and (m!=8 or check_csv(answer,k))
            break
        except Exception as e:
            result['blocked']=str(getattr(e,'code',type(e).__name__));break
    return result


if __name__=='__main__':
    assert len(schedule())==56
    if sys.argv[1:]==['--live']:
        with LOG.open('x') as f:
            for i,c in enumerate(schedule()):
                row=run(c)
                print(i,*c[:3],row.get('blocked',row['passed']),flush=True)
                f.write(json.dumps(row)+'\n');f.flush()
                if row.get('blocked'):
                    sys.exit('Stopped: incomplete run; do not score as a model failure.')
