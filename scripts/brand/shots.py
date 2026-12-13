import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await b.new_page(viewport={'width':1366,'height':900}, device_scale_factor=2)
        await pg.goto('http://localhost:4173/'); await pg.wait_for_timeout(3500)
        await pg.locator('.case-card').screenshot(path='shot-card.png')
        await pg.locator('.player').scroll_into_view_if_needed(); await pg.wait_for_timeout(16500)
        await pg.locator('.stage').screenshot(path='shot-player.png')
        await b.close()
asyncio.run(main())
