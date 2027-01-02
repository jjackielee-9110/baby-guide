"""실제 가족 기록 대신 쓰는 시험용 서버. supabase.sql의 함수 세 개만 흉내 낸다."""
import json, sys, datetime
from http.server import BaseHTTPRequestHandler, HTTPServer
rows = {}
now = lambda: datetime.datetime.now(datetime.timezone.utc).isoformat()
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        a = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        fn = self.path.rsplit('/', 1)[1]; out = None; status = 200
        if fn == 'get_family': out = {'baby_name': '시험', 'birth_date': None, 'due_date': '2030-01-01'} if a['p_code'] == 'TEST' else None
        elif a['p_code'] != 'TEST': status, out = 400, {'code': 'P0001', 'message': 'invalid family code', 'hint': None}
        elif fn == 'upsert_event':
            assert set(a) == {'p_code', 'p_id', 'p_type', 'p_data', 'p_t', 'p_t_end', 'p_by'}, a
            rows[a['p_id']] = {'id': a['p_id'], 'type': a['p_type'], 'data': a['p_data'], 't': a['p_t'].replace('Z', '+00:00'), 't_end': a['p_t_end'], 'by_name': a['p_by'], 'deleted': False, 'updated_at': now()}
        elif fn == 'delete_event': rows[a['p_id']].update(deleted=True, updated_at=now())
        elif fn == 'list_changes': out = [r for r in rows.values() if datetime.datetime.fromisoformat(r['updated_at']) > datetime.datetime.fromisoformat(a['p_since'].replace('Z', '+00:00'))]
        body = b'' if out is None and fn in ('upsert_event', 'delete_event') else json.dumps(out).encode()
        self.send_response(status); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)
HTTPServer(('127.0.0.1', int(sys.argv[1])), H).serve_forever()
