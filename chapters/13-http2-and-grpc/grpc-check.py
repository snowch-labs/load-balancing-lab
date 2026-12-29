"""Tries what lesson 13.3 says about gRPC with real gRPC programs, because the guest has none. The results are in notes.md.

    pip install grpcio
    openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -subj /CN=localhost \\
      -addext subjectAltName=DNS:localhost -days 9 -keyout k -out c && cat c k > p.pem
    python3 grpc-check.py /usr/sbin/haproxy      # HAProxy 2.6, in the folder with c and p.pem (never commit them)
"""
import grpc, subprocess, sys, time
from concurrent import futures
from collections import Counter
HAP=sys.argv[1]
def srv(n):
    def who(req,ctx): return f'web{n}'.encode()
    def orders(req,ctx):
        last=0
        for i,t in enumerate([0,2,4,12]):
            time.sleep(t-last); last=t
            if not ctx.is_active(): return
            yield f'order {i+1}'.encode()
    s=grpc.server(futures.ThreadPoolExecutor(8))
    s.add_generic_rpc_handlers((grpc.method_handlers_generic_handler('shop.S',{'Who':grpc.unary_unary_rpc_method_handler(who),'Orders':grpc.unary_stream_rpc_method_handler(orders)}),))
    s.add_insecure_port(f'127.0.0.1:{5100+n}'); s.start(); return s
keep=[srv(n) for n in (1,2,3)]
def back(name,mode,end,to): return f'backend {name}\n mode {mode}\n balance roundrobin\n timeout server {to}\n'+''.join(f' server web{n} 127.0.0.1:{5100+n} {end}\n' for n in (1,2,3))
cases=[(6001,'tcp','','5s'),(6002,'http','proto h2','5s'),(6003,'http','','5s'),(6004,'http','proto h2','30s')]
cfg='defaults\n timeout connect 4s\n timeout client 30s\n timeout server 5s\n'
for p,m,e,to in cases: cfg+=f'frontend f{p}\n mode {m}\n bind 127.0.0.1:{p} ssl crt p.pem alpn h2,http/1.1\n default_backend b{p}\n'+back(f'b{p}',m,e,to)
open('h.cfg','w').write(cfg)
h=subprocess.Popen([HAP,'-db','-f','h.cfg']); time.sleep(1)
cred=grpc.ssl_channel_credentials(open('c','rb').read())
def run(p,m,e,to):
    out=[f'--- mode {m}, server "{e}", timeout server {to}']
    with grpc.secure_channel(f'localhost:{p}',cred) as ch:
        who=ch.unary_unary('/shop.S/Who'); 
        try: out.append('six calls, one channel: '+str(Counter(f.result().decode() for f in [who.future(b'',timeout=10) for _ in range(6)])))
        except grpc.RpcError as x: out.append(f'six calls: {x.code()} {x.details()[:120]}'); return out
        t=time.time(); got=[]
        try:
            for m_ in ch.unary_stream('/shop.S/Orders')(b''): got.append(m_.decode())
            out.append(f'long call: {got}, OK after {time.time()-t:.1f} s')
        except grpc.RpcError as x: out.append(f'long call: {got}, then {x.code()} "{x.details()[:120]}" after {time.time()-t:.1f} s')
    return out
with futures.ThreadPoolExecutor(4) as ex:
    for r in ex.map(lambda c:run(*c),cases): print('\n'.join(r))
h.terminate()
