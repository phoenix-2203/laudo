"""End-to-end: a passkey wallet votes and settles a Laudo case on Stellar testnet.

Usage: python3 scripts/passkey-e2e.py [APP_URL]   (default http://localhost:4173)
Needs: pip install playwright && playwright install chromium; the stellar CLI and
jq on PATH; the identities from scripts/testnet-e2e.sh.

Chrome's virtual WebAuthn authenticator stands in for a fingerprint reader.
Phase 1 creates the passkey wallet in the app; demo-case.sh then puts that wallet
on a panel; phase 2 signs in with the passkey, votes 70/30 and settles.
"""
import os, pathlib, re, subprocess, sys
from playwright.sync_api import sync_playwright

APP = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:4173"
LAUDO = os.environ.get("LAUDO_ID", "CDGWGJGBXSMWKO3KBWKAAFDYZNKV2B7YNR3BISIKHNMEH6R5YWXCKWR3")
ROOT = pathlib.Path(__file__).resolve().parent.parent
CHROME = os.environ.get("CHROME")
SHOTS = os.environ.get("SHOTS", "/tmp/laudo-passkey")
os.makedirs(SHOTS, exist_ok=True)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"]) if CHROME else p.chromium.launch()
    ctx = b.new_context(viewport={"width": 1280, "height": 1000})
    page = ctx.new_page()
    logs = []
    page.on("console", lambda m: logs.append(f"{m.type}: {m.text}"))
    cdp = ctx.new_cdp_session(page)
    cdp.send("WebAuthn.enable")
    cdp.send("WebAuthn.addVirtualAuthenticator", {"options": {
        "protocol": "ctap2", "transport": "internal", "hasResidentKey": True,
        "hasUserVerification": True, "isUserVerified": True, "automaticPresenceSimulation": True}})

    # Phase 1: create a passkey wallet from the header
    page.goto(f"{APP}/#/")
    page.get_by_role("button", name="Sign in").click()
    page.get_by_role("button", name="Create a passkey").click()
    page.get_by_label("Your name, as it appears in your passkey list").fill("Test arbitrator")
    page.get_by_role("button", name="Create passkey").click()
    try:
        page.wait_for_function("() => /^C[A-Z0-9]{3}…/.test(document.querySelector('header .btn, .shell .btn')?.textContent ?? '') || !!document.querySelector('[title^=\"Passkey wallet: C\"]')", timeout=120000)
    except Exception:
        page.screenshot(path=f"{SHOTS}/1-fail.png")
        print("\n".join(logs[-30:]))
        raise
    title = page.locator('[title^="Passkey wallet: C"]').get_attribute("title")
    wallet = re.search(r"C[A-Z0-9]{55}", title).group(0)
    print("WALLET", wallet, flush=True)
    page.screenshot(path=f"{SHOTS}/1-created.png")

    # Put the wallet on a panel (one other member has voted 70/30)
    env = dict(os.environ, MEMBER=wallet, LAUDO_ID=LAUDO, VOTE_SECS="1800",
               )
    out = subprocess.run(["bash", "scripts/demo-case.sh"], cwd=ROOT,
                         env=env, capture_output=True, text=True, timeout=400)
    esc = [l for l in out.stdout.strip().splitlines() if re.fullmatch(r"C[A-Z0-9]{55}", l)]
    if out.returncode != 0 or not esc:
        print(out.stderr[-3000:]); sys.exit("demo-case failed")
    esc = esc[-1]
    print("ESCROW", esc, flush=True)

    # Phase 2: still signed in; vote with the passkey and settle
    page.goto(f"{APP}/#/case/{esc}")
    page.get_by_role("heading", name="Vote on the split").wait_for(timeout=60000)
    page.screenshot(path=f"{SHOTS}/2-case.png", full_page=True)
    page.get_by_label("Share for Provider").fill("70")
    page.get_by_role("button", name="Cast vote").click()
    try:
        page.get_by_text("Vote recorded: done.").wait_for(timeout=120000)
    except Exception:
        page.screenshot(path=f"{SHOTS}/3-fail.png", full_page=True)
        print("\n".join(logs[-30:]))
        raise
    print("VOTED", flush=True)
    page.get_by_role("button", name="Settle the case").click()
    page.get_by_text("Case settled: done.").wait_for(timeout=120000)
    print("SETTLED", flush=True)
    page.screenshot(path=f"{SHOTS}/4-settled.png", full_page=True)

    # A fresh page load: sign back in with the existing passkey
    page.goto(f"{APP}/#/")
    page.reload()
    page.get_by_role("button", name="Sign in").click()
    page.get_by_role("button", name="Sign in with a passkey").click()
    page.locator('[title^="Passkey wallet: C"]').wait_for(timeout=60000)
    again = re.search(r"C[A-Z0-9]{55}", page.locator('[title^="Passkey wallet: C"]').get_attribute("title")).group(0)
    print("RESIGNIN", again == wallet, flush=True)
    b.close()
