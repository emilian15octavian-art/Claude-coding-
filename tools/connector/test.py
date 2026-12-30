# /// script
# requires-python = ">=3.10"
# dependencies = ["mcp==1.20.0", "pydantic==2.11.10"]
# ///
"""Talks to the connector with the official MCP client and asks 5 real questions."""
import asyncio, json, sys
from mcp import ClientSession
from mcp.client.streamable_http import streamablehttp_client
ASK = [("I believe but I still doubt, what should I hear?", "guides/metal-about-doubt-and-faith"),
       ("which song should I start with if I like nu metal", "guides/nu-metal-and-groove-metal-from-romania"),
       ("lyrics of cornucopium", "music/cornucopium"),
       ("do they have any concerts", "shows"),
       ("a song about censorship and being told to be quiet", "music/cornucopium")]
async def main():
    async with streamablehttp_client(sys.argv[1]) as (r, w, _), ClientSession(r, w) as s:
        await s.initialize()
        print([t.name for t in (await s.list_tools()).tools]); bad = 0
        for q, want in ASK:
            got = json.loads((await s.call_tool("search_band", {"query": q})).content[0].text)
            ok = want in [g["id"] for g in got[:2]]; bad += not ok
            print("✅" if ok else "❌", q, "->", [g["id"] for g in got])
        t = (await s.call_tool("open_page", {"id": "music/cornucopium"})).content[0].text
        print("open:", len(t), "New-age template" in t); bad += "New-age template" not in t
        e = await s.call_tool("open_page", {"id": "../secrets"}); bad += not e.isError
        return bad
sys.exit(1 if asyncio.run(main()) else 0)
