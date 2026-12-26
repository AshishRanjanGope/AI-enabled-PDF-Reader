# SmartPDF on Render and Neon

Deploy the repository as **one Render project**. The Blueprint creates SmartPDF / Production / smartpdf-reader. A single Docker image serves the compiled React website and FastAPI under the same HTTPS hostname. No separate static site, CORS bridge, Neon Auth setup, Redis or pgvector extension is needed.

| Resource | What it stores |
| --- | --- |
| Neon PostgreSQL | Accounts, sessions, PDF metadata, extracted text, embeddings, annotations, bookmarks, summaries and chats |
| Render persistent disk | PDF files, preview images and crops under /data/storage |
| Render web service | Application code, frontend assets and three bundled sample PDFs |

**Cost decision.** The supplied Blueprint chooses a paid Starter service in Singapore with a 1 GB disk. Review the price in Render before confirming. A [persistent disk requires paid compute](https://render.com/docs/disks). Removing it makes uploaded PDFs vulnerable to loss on restart or redeploy even though Neon retains their records. For a free web service, implement durable external file storage first. Check memory usage with large uploads and OCR before relying on Starter.

## 1. Create the Neon project

1. In [Neon Console](https://console.neon.tech/), choose **New project**, name it **smartpdf**, and select AWS Singapore to match the Blueprint. If your audience is elsewhere, choose a nearby region and update the Render region in render.yaml before you push.
2. Open **Connect**. Select the project branch you intend to use, its database and a role allowed to create tables. Use a new empty database for the first deployment. Enable **Connection pooling** and copy the PostgreSQL URI. See [Neon connection pooling](https://neon.com/docs/connect/connection-pooling).
3. Keep the complete postgresql:// URI including its TLS and channel binding options. Copy only the URI, without a shell command or surrounding quotes. Put it in the Render secret prompt in step 3. Do not commit it or paste it into chat.

The backend creates missing tables at startup. Local SQLite accounts, chats and PDFs stay local. Existing data requires a separate, coordinated import of the database and files. Future schema changes need migrations.

## 2. Publish the project to GitHub

From the repository root, review the changed files. Include the untracked conversation hook and test with the related chat changes so the frontend builds. Keep credentials, local databases, user uploads and test output out of Git.

~~~powershell
git status --short
git add -- .dockerignore Dockerfile render.yaml DEPLOYMENT.md .github/workflows/ci.yml scripts/render_smoke.py backend/requirements.txt backend/app backend/tests/test_conversations.py frontend/src
git diff --cached --stat
git diff --cached --check
~~~

After reviewing the staged files, commit and push from main or merge through your normal pull request workflow.

~~~powershell
git commit -m "Prepare SmartPDF website for Render and Neon"
git push origin main
~~~

In GitHub Actions, check the backend tests, frontend build and **Render image and PostgreSQL** job. The latter uses a disposable PostgreSQL service and the root Dockerfile. No Neon passwords or provider keys are needed in CI.

## 3. Deploy the Blueprint

1. In the [Render dashboard](https://dashboard.render.com/), choose **New > Blueprint**, authorize access to the GitHub repository and select the main branch. Use the root render.yaml. See [Render Blueprint setup](https://render.com/docs/infrastructure-as-code).
2. Name the Blueprint **smartpdf**. Check that it proposes one Docker web service and one disk inside SmartPDF / Production. Use the repository root as build context. The separate backend/Dockerfile is API-only.
3. Paste the Neon URI as **DATABASE_URL**. The Blueprint sets production mode, disables debug, and points storage to /data/storage. Render supplies PORT and RENDER_EXTERNAL_URL. The app uses the Render URL as the allowed HTTPS origin. For a custom domain, add CORS_ORIGINS as a JSON array such as ["https://reader.example.com"].
4. Review charges, then choose **Deploy Blueprint**. Watch Events and Logs. The first deploy should create the tables automatically. Use the exact onrender.com URL Render displays. Automatic deploys wait for passing repository checks.
5. For live AI, configure **OPENAI_API_KEY** under the web service's **Environment** settings. If using another compatible provider, also copy the matching OPENAI_BASE_URL and model variables from your working setup. Set OCR_PROVIDER and provider credentials if needed. Never use frontend VITE_ keys for secrets. Save and redeploy. Without credentials, parts of the app use fallback responses. Run a real citation and summary test to confirm live AI.

**Public access warning.** Render web services have public URLs. Keep the pilot restricted at the edge or through an application access gate. Public registration and demo users can consume AI quota. Leave live keys unset until usage limits and access controls are in place. See steps 5–8 for the production checklist.

## 4. Verify the deployed website

- Open the site and /api/health. Check for a healthy response and production mode. The health route alone cannot prove database or disk persistence.
- Try the demo. Confirm the three samples open, then sign out. Register a normal account, upload a non-sensitive PDF, create a folder and save a note. Redeploy and confirm the same PDF still opens after signing back in.
- Check a second account cannot open the first account's file URL. Verify account and document rows in the Neon Tables view.
- If the home page shows API JSON, verify you used the root Dockerfile. For login errors check the HTTPS origin, secure cookie and actual Render URL. For missing files check the disk mount and LOCAL_STORAGE_DIR. For database failures verify the Neon branch, role, full URI and TLS settings without printing credentials.

## 5. Prepare for wider use

- [ ] Review and commit the intended changes, including the chat history hook, conversation tests and three sample PDFs. Verify a clean checkout can build without local files or developer credentials.
- [ ] Pin tested dependencies, scan the images, run containers as unprivileged users and verify that only required data directories are writable.
- [ ] Run backend tests from `backend/` with `python -m pytest -q`. Build the frontend from a clean install. Check the Render image and PostgreSQL job in GitHub Actions.
- [ ] Add versioned database migrations and rehearse them on a copy. Current startup uses `create_all`, which cannot upgrade existing columns. Start with a clean pilot database unless a data import is explicitly required. Keep legacy shared documents unassigned pending verified ownership.
- [ ] Add a private readiness check for database connectivity and writable storage. The current `/api/health` only reports service configuration. Test AI availability separately to avoid paid requests from health probes.

## 6. Protect the public endpoints

| Area | Required before public access |
| --- | --- |
| Accounts | Add email verification, account recovery, login throttling and registration limits. Verify session expiry, logout, origin checks and secure cookies over HTTPS. |
| Demo | Rate-limit demo creation before it creates accounts and PDF copies. Cap uploads, storage, OCR pages and AI usage per visitor and globally. Test immediate logout cleanup, one-hour expiry and recovery after downtime. |
| Files | Enforce request limits before multipart parsing. Align the application and proxy limits, allowing for multipart overhead. The current application cap is 100 MiB per file. Validate PDF contents and enforce page, processing time, memory and rendering limits. Isolate untrusted parsing and scan uploads. |
| AI | Remove raw provider errors and billing instructions from chat responses in `backend/app/rag/rag_engine.py`. Redact logs. Test provider failures and label fallback answers clearly. Document which excerpts or page images leave the server and obtain appropriate user consent. |
| Privacy | Define deletion and retention for PDFs, chats, previews, indexes and backups. Exclude temporary demo data from durable backups or explicitly account for backup retention in the demo notice. |

Use the OWASP [authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html) and [file upload](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html) checklists during review.

## 7. Stage and verify

Deploy the release candidate to a separate HTTPS hostname with its own volume, credentials and database. Keep existing production data out of staging.

1. Register two accounts. Verify anonymous requests return 401 and cross-account requests cannot read or modify PDFs, previews, notes, bookmarks, summaries or chats, even with known IDs.
2. Upload a digital and a scanned PDF. Test rendering, zoom, annotations, folder moves, sorting and download. Restart and replace the API container and confirm the files and metadata still match.
3. Ask a known question and verify the cited page. Check summary and explanation results. Start a new chat, reopen the previous one, clear it and verify the other survives a reload. Use a controlled live provider test because offline fallbacks can also return successful responses.
4. Open two independent demos. Upload in one, verify isolation, then test sign-out and expiry. Verify database rows, files and previews are removed. Ensure a regular account is unaffected.
5. Test rejected uploads and abusive request bursts. Run concurrent upload, OCR and chat workloads at the expected pilot peak. Record latency, errors, memory, database lock waits, disk growth and provider cost.
6. Restore a backup into a clean environment. Verify PDF access, conversation history and ownership. Record the measured recovery time.

## 8. Release and rollback

- Assign a release owner. Record the previous and candidate image tags, schema revisions, backup identifier and rollback contact. Keep staging and production secrets separate.
- Before migration, pause writes and coordinate a Neon restore point with a backup of the Render disk. Test restoring both pieces together. A database restore alone cannot recover PDFs.
- Use a proposed pilot target of at most 24 hours of data loss and a four-hour restore. Confirm those targets with the owner and test them. Back up daily and before each release.
- Deploy the exact tested images, run migrations once, verify readiness and repeat the critical account, upload and chat checks. Invite a small cohort first. Monitor HTTP errors, disk space, failed cleanup, provider errors and spend.
- Stop rollout immediately on any cross-account access, lost documents or failed authentication. Restrict traffic and preserve evidence. Roll back to the previous compatible Render release. For a first deployment, return to maintenance mode.
- If the schema is incompatible, pause writes and preserve the current state before using the tested migration rollback or restoring the matching database and file snapshot. Reconcile later writes, invalidate restored sessions and purge expired demos before reopening.
