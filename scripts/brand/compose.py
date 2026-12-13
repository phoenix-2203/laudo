import asyncio, base64
from playwright.async_api import async_playwright
F='apps/web/node_modules'
def b64(p): return base64.b64encode(open(p,'rb').read()).decode()
wm=open('docs/brand/wordmark-on-dark.svg').read()
mark=open('docs/brand/mark.svg').read()
css=f'''@font-face{{font-family:IS;src:url(data:font/woff;base64,{b64(F+"/@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff")})}}
@font-face{{font-family:IS;font-style:italic;src:url(data:font/woff;base64,{b64(F+"/@fontsource/instrument-serif/files/instrument-serif-latin-400-italic.woff")})}}
@font-face{{font-family:IT;src:url(data:font/woff;base64,{b64(F+"/@fontsource/inter-tight/files/inter-tight-latin-400-normal.woff")})}}
*{{margin:0;box-sizing:border-box}} body{{background:#18121F;color:#F3EEF8;font-family:IT}}
.h{{font-family:IS;line-height:1.02;letter-spacing:-0.01em}} .h em{{color:#B9A6F2}}
.wm svg{{height:100%;width:auto}} img{{display:block}}'''
card=b64('shot-card.png'); player=b64('shot-player.png')
pages={
 'og-1200x630.png':(1200,630,f'''<div style="display:grid;grid-template-columns:1.05fr 1fr;gap:48px;align-items:center;height:630px;padding:0 64px">
  <div><div class="wm" style="height:54px;margin-left:-8px">{wm}</div>
  <div class="h" style="font-size:68px;margin-top:36px">Settle it between you.<br><em>Or let a panel decide.</em></div>
  <div style="font-size:24px;color:#A99FB5;margin-top:26px">A dispute layer for any Trustless Work escrow on Stellar.</div></div>
  <img src="data:image/png;base64,{card}" style="width:100%;border-radius:18px"></div>'''),
 'cover-1920x1080.png':(1920,1080,f'''<div style="display:grid;grid-template-columns:1fr 1fr;gap:80px;align-items:center;height:1080px;padding:0 120px">
  <div><div class="wm" style="height:84px;margin-left:-12px">{wm}</div>
  <div class="h" style="font-size:108px;margin-top:60px">Settle it between you.<br><em>Or let a panel decide.</em></div>
  <div style="font-size:36px;color:#A99FB5;margin-top:40px">No single key can move the money in your escrow.</div></div>
  <img src="data:image/png;base64,{player}" style="width:100%;border-radius:28px"></div>'''),
 'youtube-thumbnail-1280x720.jpg':(1280,720,f'''<div style="height:720px;padding:56px 64px;display:grid;grid-template-rows:auto 1fr;gap:28px">
  <div style="display:flex;justify-content:space-between;align-items:center"><div class="wm" style="height:60px;margin-left:-8px">{wm}</div>
  <div style="font-size:26px;color:#8FD1AE;border:2px solid #8FD1AE80;border-radius:99px;padding:6px 20px">Live on Stellar testnet</div></div>
  <div style="display:grid;grid-template-columns:1fr 1.05fr;gap:40px;align-items:center">
  <div class="h" style="font-size:100px">One key<br>decides your<br><em>escrow dispute.</em><br>Not anymore.</div>
  <img src="data:image/png;base64,{card}" style="width:100%;border-radius:20px"></div></div>'''),
}
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for name,(w,h,body) in pages.items():
            pg=await b.new_page(viewport={'width':w,'height':h})
            await pg.set_content(f'<style>{css}</style>{body}'); await pg.wait_for_timeout(600)
            out='docs/brand/'+name
            if name.endswith('.jpg'): await pg.screenshot(path=out, type='jpeg', quality=90)
            else: await pg.screenshot(path=out)
            await pg.close()
        await b.close()
asyncio.run(main())
