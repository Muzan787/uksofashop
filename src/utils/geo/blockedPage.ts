// src/utils/geo/blockedPage.ts
//
// What somebody outside the UK and Ireland sees instead of the shop.
//
// A complete page in one string, sent straight from src/proxy.ts: no header,
// menu, cookie banner, pixel or script, because all of those belong to a shop
// this visitor cannot open. That is also why its colours come from
// PALETTE rather than the stylesheet.

import { PALETTE } from '@/constants/palette'
import { whatsAppHref } from '@/constants/contact'
import { showDeviceCode } from '@/utils/geo/siteAccess'

export const BLOCKED_WHATSAPP_MESSAGE = 'Hi! I am trying to access your website, can you help me?'

export function blockedPage(code: string): string {
  return `<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>UK Sofa Shop</title>
<link rel="icon" href="/favicon.ico">
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100vh;min-height:100svh;display:flex;align-items:center;justify-content:center;padding:24px;background:${PALETTE.calico50};color:${PALETTE.ink900};font:17px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{width:100%;max-width:420px;text-align:center}
img{display:block;margin:0 auto 28px}
h1{margin:0 0 12px;font:500 30px/1.2 Georgia,"Times New Roman",serif;text-wrap:balance}
p{margin:0;color:${PALETTE.ink700};text-wrap:pretty}
.wa{display:flex;align-items:center;justify-content:center;min-height:54px;margin:28px 0;padding:12px 20px;border-radius:6px;background:#0e7469;color:#fff;font-weight:700;text-decoration:none}
.wa:hover{background:#0b5f56}
.small{font-size:15px;color:${PALETTE.ink500}}
.small a{color:${PALETTE.ember700};font-weight:600}
.code{margin-top:36px;padding-top:20px;border-top:1px solid ${PALETTE.calico300};font-size:14px;color:${PALETTE.ink500}}
.code b{color:${PALETTE.ink900};font-family:ui-monospace,Menlo,Consolas,monospace;letter-spacing:.06em;white-space:nowrap}
a:focus-visible{outline:3px solid ${PALETTE.ember500};outline-offset:3px}
</style>
</head>
<body>
<main>
<img src="/icon.svg" width="64" height="64" alt="UK Sofa Shop">
<h1>Our website is only open in the UK and Ireland</h1>
<p>You seem to be somewhere else right now. If you need a hand, send us a message.</p>
<a class="wa" href="${whatsAppHref(BLOCKED_WHATSAPP_MESSAGE)}">Message us on WhatsApp</a>
<p class="small">Already in the UK or Ireland? Turn off your VPN if you use one, then <a href="">try again</a>.</p>
<p class="code">Device code: <b>${showDeviceCode(code)}</b></p>
</main>
</body>
</html>`
}
