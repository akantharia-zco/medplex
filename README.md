# MedPlex Physician Network

Static site (`index.html`) plus one Vercel serverless function (`api/lead.js`) for the contact form.

## Contact form setup (Vercel)
Project -> Settings -> Environment Variables (Production), then redeploy:

| Name | Required | Value |
|---|---|---|
| `RESEND_API_KEY` | yes | API key from resend.com |
| `LEADS_TO` | yes | Address that receives leads (comma-separate for several) |
| `LEADS_FROM` | no | e.g. `MedPlex Leads <leads@yourdomain.com>` once the domain is verified in Resend. Defaults to `onboarding@resend.dev`, which can only email the Resend account owner. |
