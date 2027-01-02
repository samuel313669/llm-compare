from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge')
 p=b.new_page()
 p.on('pageerror',lambda e:print(e))
 p.add_init_script('window.setInterval=()=>0')
 p.goto(Path('index.html').resolve().as_uri())
 E=p.evaluate
 assert p.locator('#tower .row').count()==12 and p.locator('.calls button').count()==22 and p.locator('.car i').count()==6
 p.click('#b1_1')
 assert p.locator('.on').count()==p.locator('.people span').count()==1
 E("cars[0].state='DOOR_OPENING';drawCars()")
 assert p.locator('.open').count()==1
 print('phase 1 passed')
 p.reload()
 E("call(3,1,9);dispatch()")
 assert E("jobs(cars[0]).length===1&&cars.slice(1).every(c=>!jobs(c).length)")
 E("for(let i=0;i<500;i++)tick()")
 assert E("delivered===1&&distance===8&&cars.every(c=>c.state==='IDLE')")
 p.reload()
 E("for(let i=0;i<7;i++)call(1,1,12);for(let i=0;i<12;i++)tick();call(2,1,5);dispatch()")
 assert E("cars[0].riders.length===6&&waiting.every(x=>x.owner&&x.owner!==cars[0])")
 E("for(let i=0;i<1200;i++)tick()")
 assert E("delivered===8")
 p.reload()
 E("letTest=0;cars[0].inside.add(9);tick();call(4,-1,1);waiting[0].owner=cars[0];for(let i=0;i<60;i++)tick()")
 assert E("cars[0].state==='MOVING_UP'&&cars[0].p===4")
 E("for(let i=0;i<600;i++)tick()")
 assert E("delivered===1")
 print('phase 2 passed')

 p=b.new_page()
 errors=[]
 p.on('pageerror',lambda e:errors.append(e))
 p.goto(Path('index.html').resolve().as_uri())
 E=p.evaluate
 p.click('#A')
 p.get_by_text('4F',exact=True).last.click()
 assert E('cars[0].inside.has(4)')
 p.click('dialog .flex button')
 p.click('#speeds button:last-child')
 p.click('#pause')
 assert E('paused&&speed===5')
 for i in range(2,5):
  p.click('#modes button:nth-child('+str(i)+')')
  assert E('''()=>{let before=delivered+waiting.length+cars.reduce((s,c)=>s+c.riders.length,0)
  for(let i=0;i<1600;i++){traffic();tick();if(cars.some(c=>c.p<1||c.p>12||c.riders.length>6))throw Error("invalid")}
  let total=delivered+waiting.length+cars.reduce((s,c)=>s+c.riders.length,0)
  for(let i=0;i<8000;i++)tick()
  render();return total>before&&delivered===total&&cars.every(c=>c.state==="IDLE")&&+document.querySelector("#s0").textContent===delivered}''')
 p.click('#pause')
 p.wait_for_timeout(350)
 assert E('waiting.length+boarded>delivered') and not errors,errors
 print('phase 3 passed')
