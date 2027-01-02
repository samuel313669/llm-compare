from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as pw:
 b=pw.chromium.launch()
 p=b.new_page(viewport=dict(width=1000,height=700))
 p.goto(Path('index.html').resolve().as_uri())
 assert p.locator('#bird path').count()>10 and p.locator('#wing').bounding_box()['width']>300
 print('bird ok')
 assert p.locator('#frontfoot,#backfoot,#near,#far').count()==4
 a,c=p.locator('.spin').all()
 assert a.bounding_box()['x']+a.bounding_box()['width']<c.bounding_box()['x']
 assert p.evaluate("document.querySelector('#frame').getTotalLength()>900 && document.querySelectorAll('#wheel g path').length===18")
 print('bike ok')
 assert p.evaluate("""()=>{for(let i=0;i<360;i++){
 ride(i*Math.PI/0.72)
 for(let [a,b,c] of [['frontfoot','pedalA','near'],['backfoot','rearPedal','far']]){
 if(el(a).getAttribute('transform')!==el(b).getAttribute('transform')||Math.abs(el(c).getTotalLength()-274)>.01)return false
 }}return true}""")
 print('motion ok')
 for w,h in [(390,844),(1440,900),(844,390)]:
  p.set_viewport_size(dict(width=w,height=h))
  r=p.locator('svg').bounding_box()
  assert abs(2*r['x']+r['width']-w)<1 and abs(2*r['y']+r['height']-h)<1
 p.set_viewport_size(dict(width=600,height=420))
 p.screenshot(path='preview.png')
 print('layout ok')
