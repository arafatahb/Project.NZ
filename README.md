PROJECT NZ — PART 2: AI BRAIN
Build: 0.2.0
Goal: connect the existing Part 1 PWA to Cloudflare Workers AI without exposing credentials in public frontend code.

FILES
- Existing Part 1 interface and PWA files are preserved.
- config.js: public AI endpoint setting. Paste only the Worker URL here.
- worker.js: backend gateway. This code runs on Cloudflare, not in GitHub Pages.

COST
This route is designed for free-tier use. Cloudflare's current documentation lists 10,000 Workers AI Neurons/day at no charge and 100,000 Workers Free requests/day. Limits, model access, and policies can change. This is not unlimited AI and availability is not guaranteed.
Docs:
https://developers.cloudflare.com/workers-ai/platform/pricing/
https://developers.cloudflare.com/workers/platform/limits/
https://developers.cloudflare.com/workers-ai/configuration/bindings/

SET UP THE AI GATEWAY (PHONE-FRIENDLY)
1. Sign in to https://dash.cloudflare.com/ and create a free account if needed.
2. Open Workers & Pages.
3. Choose Create application / Create Worker (wording may vary).
4. Give it a name such as nz-ai-gateway and deploy the starter Worker.
5. Open the Worker and choose Edit code.
6. Replace the starter code with the complete contents of worker.js from this project. Save and deploy.
7. Open the Worker Settings area and find Bindings.
8. Add a Workers AI binding. Set the variable name to exactly AI. Save and deploy again.
9. Add a plain-text environment variable named ALLOWED_ORIGIN. Its value must be your GitHub Pages origin only, for example https://YOUR-USERNAME.github.io . Do not include /project-nz/ or a trailing path. Save and deploy.
10. Copy the Worker HTTPS URL shown by Cloudflare.

CONNECT THE PWA
1. Open config.js in your project.
2. Replace the empty AI_ENDPOINT value with the Worker URL, for example:
   AI_ENDPOINT: "https://nz-ai-gateway.YOUR-SUBDOMAIN.workers.dev"
3. Save the file.
4. Upload the updated project files to the root of your existing GitHub repository, replacing the old files.
5. Wait for GitHub Pages to publish, then reload the PWA.

TEST
- Send: Explain photosynthesis in simple English.
- Send: বাংলায় পানি চক্র বুঝিয়ে বলো।
- Send: What did I just ask you?
- Send: system status
- Switch offline and try: date

IMPORTANT SECURITY
- Never paste Cloudflare API tokens, passwords, or secret keys into config.js, app.js, GitHub, or a screenshot.
- The Worker keeps the model binding on the server.
- ALLOWED_ORIGIN and the simple in-memory request throttle reduce casual misuse, but Origin checks are not authentication and the in-memory throttle is not a global rate limiter. A public endpoint can still be called outside a browser. Do not advertise the endpoint publicly. Before a wider public launch, add a stronger abuse-control layer such as verified challenge tokens and globally enforced rate limits.
- Avoid sending sensitive personal information to the AI service.
- Do not promise unlimited free usage. The AI free allocation can run out and reset daily.

TROUBLESHOOTING
- "origin not allowed": check ALLOWED_ORIGIN is exactly https://YOUR-USERNAME.github.io (no repository path).
- "Workers AI binding named AI is missing": add the Workers AI binding with variable name AI.
- 403: verify the Worker origin setting and that the app is served from the expected GitHub Pages hostname.
- 429: the temporary per-isolate throttle has been reached; wait and retry.
- 503: model capacity, binding, or free allocation may be unavailable; check Cloudflare dashboard and logs.
- AI not configured: confirm config.js is loaded before app.js and AI_ENDPOINT is the deployed Worker URL.
- 
