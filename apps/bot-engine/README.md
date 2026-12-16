# BITRADE V2 Bot Engine

The source archive `bot-engine-source.zip` contains the adapted multi-market scanner, requirements, README, and Indonesian operating rules.

Markets: ETHUSDT, SOLUSDT, HYPEUSDT, BNBUSDT, and PAXGUSDT (website label XAU).

The service runs continuously on Railway, persists independent cooldown and OI state in BITRADE PostgreSQL, and POSTs confirmed signals only to the existing website notification API. No Telegram integration and no order execution are included.

Build context: repository root. Dockerfile: `apps/bot-engine/Dockerfile`. Health endpoint: `/health` on port 8080.
