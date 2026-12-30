# Forma

Single-owner freelance workspace. Run from the project directory in PowerShell.

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
.\.venv\Scripts\python -m uvicorn main:app --host 127.0.0.1 --port 8000
```

Open http://127.0.0.1:8000. Without MONGODB_URI the app uses sample records in demo.json. Keep this unauthenticated demo on localhost and use one worker. Stop with Ctrl+C.

## MongoDB Atlas

1. Create an Atlas database user with readWrite on the forma database. Allow the server's IP in Atlas network access.
2. Copy .env.example to .env and enter your Atlas mongodb+srv URI with URL-encoded database credentials. Set OWNER_PASSWORD to a separate strong ASCII password of 12 or more characters. Set BUSINESS_NAME and CURRENCY (e.g. INR or USD) before recording payments. Changing currency only changes formatting.
3. Restart the server. Log in with username owner and OWNER_PASSWORD. Check that the sidebar says MongoDB Atlas. Atlas starts empty. Local demo data stays separate.
4. Keep .env private. For remote access use HTTPS with access controls in front of the app. Authentication uses browser HTTP Basic.

## Workflow

Add a client and then a project. Create tasks and log hours against the project. Click any row to edit. Create an invoice for the client and enter the work description in Notes, which appears on the printed invoice. Save before printing. Select Print saved invoice and choose Save as PDF in the browser. Sending invoices and collecting payments are manual. Change status to Paid and enter the payment date to update revenue. Mark billed time separately. Record expenses independently.

The dashboard shows lifetime revenue and outstanding sent invoices. Search spans the workspace. CSV exports reflect the current status filter. The workspace uses a single versioned MongoDB document for atomic updates, intended for small portfolios within MongoDB's 16 MiB document limit. Back up the database regularly.

## Tests

```powershell
.\.venv\Scripts\python -m pip install mongomock httpx playwright
.\.venv\Scripts\python -m unittest
.\.venv\Scripts\python browser_check.py
```

The browser check uses installed Microsoft Edge and temporary demo data.
