<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/a4de333f-206e-41b8-9f59-88fcd3a3dda4

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## Offline lesson evaluation

Compare cost, acceptance and latency on a matched workload using the
[lesson evaluation guide](eval/README.md). Run `npm run test:lessons` with
Node 20+ and no API key or dependencies. The tests use synthetic counters.
No model comparison or research results are included.
