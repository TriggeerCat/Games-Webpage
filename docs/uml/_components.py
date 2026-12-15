# UML Component Diagram з фіксованою компоновкою (neato -n2). Координати в дюймах.
import subprocess
D=72
def P(x,y): return f'"{x*D:.0f},{y*D:.0f}!"'
comps=[('spa','SPA\\n(React, Vite)',1.3,5.2),('nginx','Web Server\\n(nginx)',4.6,5.2),
       ('api','API & Realtime Server\\n(Express, Socket.IO)',8.6,5.2),('mongo','Database\\n(MongoDB)',12.6,5.2),
       ('prom','Prometheus\\n(+ exporters)',8.6,1.6),('graf','Grafana',4.6,1.6),('am','Alertmanager',12.6,1.6),
       ('loki','Loki + Alloy',1.3,1.6)]
ifaces=[('i_http','HTTP :80',3.0,5.2,'nginx','spa'),('i_rest','IRest /api',6.6,5.75,'api','nginx'),
        ('i_rt','IRealtime /socket.io',6.6,4.65,'api','nginx'),('i_mongo','IMongo :27017',10.6,5.2,'mongo','api'),
        ('i_met','IMetrics /metrics',8.6,3.4,'api','prom'),('i_promql','IPromQL',6.6,1.6,'prom','graf'),
        ('i_alert','IAlerts',10.6,1.6,'am','prom'),('i_logql','ILogQL',3.0,1.6,'loki','graf')]
L=['// UML Component Diagram — Games Webpage (згенеровано _components.py; рендер: neato -n2)',
   'digraph Components {','  graph [splines=line, pad=0.3, outputorder=edgesfirst];',
   '  node [fontname="DejaVu Sans", fontsize=11];','  edge [fontname="DejaVu Sans", fontsize=9, arrowhead=none];',
   f'  sys [shape=box, style=dashed, label="«system» Games Webpage — staging", labelloc=t, labeljust=l, width=14.2, height=6.4, fixedsize=true, pos={P(7.0,3.45)}];']
for n,l,x,y in comps:
    L.append(f'  {n} [shape=component, label="«component»\\n{l}", style=filled, fillcolor="#f5f5f5", pos={P(x,y)}];')
for n,l,x,y,prov,use in ifaces:
    L.append(f'  {n} [shape=circle, label="", xlabel="{l}", width=0.2, height=0.2, fixedsize=true, style=filled, fillcolor=white, pos={P(x,y)}];')
    L.append(f'  {prov} -> {n};')
    L.append(f'  {use} -> {n} [style=dashed, arrowhead=vee, label="«use»"];')
L.append('}')
open('components.dot','w').write('\n'.join(L)+'\n')
subprocess.run(['neato','-n2','-Tpng','-Gdpi=150','components.dot','-o','components.png'],check=True,stderr=subprocess.DEVNULL)
