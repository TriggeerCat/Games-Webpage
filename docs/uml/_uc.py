# Генератор UML Use Case діаграм з фіксованою компоновкою (Graphviz neato -n2).
# Координати — у дюймах; вихід: *.dot (вихідний код діаграми) і *.png.
import subprocess, sys
DPI=72
def P(x,y): return f'"{x*DPI:.0f},{y*DPI:.0f}!"'
def diagram(name,title,boundary,actors,systems,ucs,assoc,rels,gens,size):
    W,H=size
    L=[f'// UML Use Case Diagram: {title}', f'// Згенеровано _uc.py; рендер: neato -n2 -Tpng {name}.dot',
       f'digraph "{name}" {{',
       f'  graph [splines=line, outputorder=nodesfirst, pad=0.2, bb="0,0,{W*DPI},{H*DPI}"];',
       '  node [fontname="DejaVu Sans", fontsize=12];','  edge [fontname="DejaVu Sans", fontsize=10, arrowhead=none];']
    bx,by,bw,bh,bl=boundary
    L.append(f'  boundary [shape=box, label="{bl}", labelloc=t, labeljust=l, fontsize=13, penwidth=1.4, width={bw}, height={bh}, fixedsize=true, pos={P(bx,by)}];')
    for n,l,x,y in actors:
        L.append(f'  {n} [label="{l}", shape=none, image="actor.png", labelloc=b, imagepos=tc, width=1.3, height=1.45, fixedsize=true, pos={P(x,y)}];')
    for n,l,x,y in systems:
        L.append(f'  {n} [label="«system»\\n{l}", shape=box, style=rounded, pos={P(x,y)}];')
    for n,l,x,y,w in ucs:
        L.append(f'  {n} [label="{l}", shape=ellipse, width={w}, height=0.62, fixedsize=true, pos={P(x,y)}];')
    for a,b in assoc: L.append(f'  {a} -> {b};')
    for a,b in gens: L.append(f'  {a} -> {b} [arrowhead=onormal, arrowsize=1.3];')
    for a,b,kind,lab in rels:
        L.append(f'  {a} -> {b} [style=dashed, arrowhead=vee, label="{kind}{lab}"];')
    L.append('}')
    open(f'{name}.dot','w').write('\n'.join(L)+'\n')
    subprocess.run(['neato','-n2','-Tpng','-Gdpi=150',f'{name}.dot','-o',f'{name}.png'],check=True,stderr=subprocess.DEVNULL)

diagram('use-case-app','Games Webpage — функціональні прецеденти',
  (6.4,6.6,7.6,11.6,'Games Webpage'),
  [('guest','Гість',0.9,11.0),('player','Гравець',0.9,7.0),('host','Хост кімнати',0.9,2.6)],[],
  [('uc1','UC-01 Створити\\nпрофіль гравця',4.4,11.6,2.7),
   ('uc2','UC-02 Змінити нікнейм',4.4,10.5,2.7),
   ('uc3','UC-03 Створити кімнату',4.4,9.4,2.7),
   ('uc4','UC-04 Приєднатися\\nдо кімнати за кодом',4.4,8.3,2.7),
   ('uc5','UC-05 Покинути кімнату',4.4,7.2,2.7),
   ('uc6','UC-06 Грати в\\nхрестики-нулики',4.4,6.1,2.7),
   ('uc7','UC-07 Грати в «Ну дуже\\nгучні бібліотекарі»',4.4,5.0,2.7),
   ('uc8','UC-08 Обрати\\nі запустити гру',4.4,3.6,2.7),
   ('uc9','UC-09 Вигнати гравця',4.4,2.5,2.7),
   ('uc10','UC-10 Передати\\nправа хоста',4.4,1.4,2.7),
   ('gen','Згенерувати\\nкод кімнати',8.4,10.0,2.6),
   ('auth','Ідентифікувати\\nгравця (cookie)',8.4,8.5,2.6),
   ('auto','Автоматично передати\\nправа хоста',8.4,6.6,2.6),
   ('cnt','Перевірити кількість\\nгравців для гри',8.4,3.6,2.6)],
  [('guest','uc1')]+[('player',u) for u in ['uc2','uc3','uc4','uc5','uc6','uc7']]+[('host',u) for u in ['uc8','uc9','uc10']],
  [('uc3','gen','«include»',''),('uc3','auth','«include»',''),('uc4','auth','«include»',''),
   ('uc8','cnt','«include»',''),('auto','uc5','«extend»','\\n[виходить хост]')],
  [('player','guest'),('host','player')],(10.4,12.6))

diagram('use-case-ops','Доставка та експлуатація',
  (6.0,4.6,6.6,7.6,'Платформа доставки та спостережуваності'),
  [('dev','Розробник',0.9,6.8),('ops','Оператор\\n(DevOps)',0.9,2.6)],
  [('ci','GitHub Actions',11.4,7.4),('reg','GHCR',11.4,6.0),('tg','Telegram',11.4,1.6)],
  [('c1','UC-11 Перевірити зміну\\n(CI, Quality Gate)',4.2,7.6,2.8),
   ('d1','UC-12 Розгорнути\\nреліз на staging',4.2,6.0,2.8),
   ('d2','UC-13 Відкотити реліз',4.2,4.4,2.8),
   ('d3','UC-14 Переглянути\\nметрики та логи',4.2,2.9,2.8),
   ('d4','UC-15 Отримати\\nсповіщення про збій',4.2,1.5,2.8),
   ('smoke','Пост-деплойна\\nперевірка (HTTP 200)',7.8,4.8,2.6),
   ('rb','Автоматичний відкат\\nдо попередньої версії',8.6,3.2,2.6)],
  [('dev','c1'),('ops','d2'),('ops','d3'),('ops','d4'),('c1','ci'),('d1','ci'),('d1','reg'),('d4','tg')],
  [('d1','smoke','«include»',''),('rb','d1','«extend»','\\n[перевірка не пройшла]')],[],(12.4,8.6))
print('ok')
