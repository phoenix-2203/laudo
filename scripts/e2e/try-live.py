"""Run a real Laudo case on Stellar testnet through the website, signed with a passkey.

Usage:
  python3 scripts/e2e/try-live.py [--ending panel|settle|silence|walk-away] [--app URL] [--shots DIR]

Default app: the live site, https://phoenix-2203.github.io/laudo/
Needs: pip install playwright && playwright install chromium

Chrome's virtual WebAuthn authenticator stands in for a fingerprint reader, so the
passkey, the smart wallet (Passkey Kit) and every signature are real. The script
creates the passkey wallet, sets up a Trustless Work escrow with Laudo as its only
resolver, plays the ending you choose and checks the outcome. It writes a run record,
docs/runs/try-live-<ending>-<date>.json, with every transaction hash.
"""
import argparse, datetime, json, os, pathlib, sys, time
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument("--ending", choices=["panel", "settle", "silence", "walk-away"], default="panel")
ap.add_argument("--app", default="https://phoenix-2203.github.io/laudo/")
ap.add_argument("--shots", default="")
args = ap.parse_args()
APP = args.app.rstrip("/") + "/"
ROOT = pathlib.Path(__file__).resolve().parents[2]
EXPECT = {"panel": "The panel decided", "settle": "Settled between you", "silence": "The default split was paid"}


def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={"width": 1440, "height": 900})
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        cdp = ctx.new_cdp_session(page)
        cdp.send("WebAuthn.enable")
        cdp.send("WebAuthn.addVirtualAuthenticator", {"options": {
            "protocol": "ctap2", "transport": "internal", "hasResidentKey": True,
            "hasUserVerification": True, "isUserVerified": True, "automaticPresenceSimulation": True}})

        def shot(name):
            if args.shots:
                os.makedirs(args.shots, exist_ok=True)
                page.screenshot(path=f"{args.shots}/{name}.png")

        t0 = time.time()
        page.goto(APP + "#/try")
        panel = page.locator("section.panel")
        panel.get_by_role("button", name="Create a passkey wallet").click()
        panel.get_by_label("Your name, as it will appear in your passkey list").fill("Test freelancer")
        panel.get_by_role("button", name="Create passkey").click()
        page.get_by_role("button", name="Set up the escrow").wait_for(timeout=180_000)
        print(f"passkey wallet ready ({time.time() - t0:.0f} s)", flush=True)
        shot("1-ready")

        page.get_by_role("button", name="Set up the escrow").click()
        try:
            page.get_by_text("How should this end?").wait_for(timeout=300_000)
        except Exception:
            done_steps = page.locator(".timeline li.done").count()
            print(f"setup stopped after {done_steps} of 7 steps; the page says:", panel.inner_text()[:600], errors[-3:], sep="\n")
            raise
        print(f"escrow set up ({time.time() - t0:.0f} s)", flush=True)
        shot("2-choose")

        if args.ending == "walk-away":
            # Leave the case open and close the tab: the keeper (scripts/testnet/keeper.mjs)
            # should close it once the voting window has passed.
            run = json.loads(panel.get_attribute("data-run"))
            out = ROOT / "docs" / "runs" / f"try-live-walk-away-{datetime.date.today().isoformat()}.json"
            out.write_text(json.dumps({
                "network": "testnet", "app": APP, "ending": "walk-away", "outcome": "left open for the keeper",
                "at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
                "escrow": run["escrow"], "passkeyWallet": run["judge"], "txs": run["txs"], "pageErrors": errors,
            }, indent=2) + "\n")
            print("left the case open; run record:", out.relative_to(ROOT))
            b.close()
            sys.exit(0 if not errors else 1)
        if args.ending == "settle":
            panel.get_by_role("button", name="Make a sealed offer").click()
            page.locator("#ask").fill("3000")  # below every client limit, so the offers overlap
            panel.get_by_role("button", name="Seal and reveal my offer").click()
        elif args.ending == "panel":
            panel.get_by_role("button", name="Make a sealed offer").click()
            page.locator("#ask").fill("9000")  # above every client limit: no deal
            panel.get_by_role("button", name="Seal and reveal my offer").click()
            page.get_by_text("No deal").first.wait_for(timeout=180_000)
            panel.get_by_role("button", name="Let the panel decide").click()
            panel.get_by_label("Link to your evidence").fill("https://example.com/homepage/pull/12")
            panel.get_by_role("button", name="File evidence").click()
            page.get_by_text("Evidence filed.").wait_for(timeout=180_000)
            panel.get_by_role("button", name="Panel members vote").click()
        else:
            panel.get_by_role("button", name="Do nothing").click()

        page.get_by_role("link", name="Read the award").wait_for(timeout=420_000)
        heading = panel.locator("h3").first.inner_text()
        shot("3-done")
        run = json.loads(panel.get_attribute("data-run"))
        ok = heading == EXPECT[args.ending] and not errors
        print(f"{heading} ({time.time() - t0:.0f} s)")
        record = {
            "network": "testnet", "app": APP, "ending": args.ending, "outcome": heading,
            "at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
            "escrow": run["escrow"], "passkeyWallet": run["judge"], "txs": run["txs"],
            "pageErrors": errors,
        }
        out = ROOT / "docs" / "runs" / f"try-live-{args.ending}-{datetime.date.today().isoformat()}.json"
        out.write_text(json.dumps(record, indent=2) + "\n")
        print("run record:", out.relative_to(ROOT))
        b.close()
        sys.exit(0 if ok else 1)


main()
