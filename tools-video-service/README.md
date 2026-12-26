---
title: MO AI Video
emoji: 🎬
colorFrom: blue
colorTo: gray
sdk: docker
app_port: 7860
pinned: false
---

# MO. AI video helper

Resolves a video link with yt-dlp and serves the file for the MO. AI Telegram bot.
Every request needs the shared `x-api-key` header (or `?key=`), set as `VIDEO_API_KEY`.
