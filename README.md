# PrintDesk

PrintDesk has customer and shop-owner PWAs plus a Windows desktop companion. The owner dashboard separates the overview, order queue, customer links, printers, and shop settings into distinct pages. The order queue uses a WhatsApp-inspired conversation list and selected-order chat layout; each order keeps its private conversation, print details, and approval actions together. Owners receive a prominent in-app alert for new requests. The companion on the shop computer downloads each approved source file to `Downloads\PrintDesk\Orders` before sending it to the selected printer.

## Put it online
1. Supabase: create a project.
2. Authentication settings: enable anonymous sign-ins under Authentication > Sign In / Providers > Anonymous; customer ordering requires this secure guest session. To allow shop-owner accounts to sign in immediately, turn OFF email confirmations in Authentication > Providers > Email.
3. Put your project URL and anon/publishable key in config.js.
4. For a new project, run `schema.sql` in the SQL Editor. For an existing project, run `printer_setup.sql` to add printer support and `order_chat_setup.sql` to add separate customer conversations and saved print-error details. Run `username_auth.sql` once to enable username sign-in.
   For owner shop setup, also run `shop_onboarding_setup.sql` to add supported paper sizes, prices, logo storage, queue settings, and onboarding state.
   Run `customer_documents_setup.sql` once to add multiple-document print options and estimated totals to existing orders.
5. Deploy the Supabase Edge Function in supabase/functions/username-login. Install the Supabase CLI, run `supabase login`, link the project with `supabase link --project-ref YOUR_PROJECT_REF`, then run `supabase functions deploy username-login`. Supabase provides the function with its project URL and API keys.
6. Push this folder to a GitHub repo, import it in Vercel (framework: Other, no build command).
7. Open the site, create an account and shop. The dashboard displays separate customer and owner QR codes. Vercel serves HTTPS, which is required for service workers and PWA installation.

## Install the PWA on phones
PrintDesk includes a web app manifest, brand icons, and a service worker that caches the app shell and its CDN libraries for repeat visits. Customers open the customer QR link; owners open the owner QR link and sign in with their shop account. Either can use the browser's Install app / Add to Home Screen option after visiting the deployed HTTPS site. The app shell can reopen offline, but shop data, printer availability, file uploads, and order updates require an internet connection to reach Supabase.

Shop owners can sign up with an email, username, or both, plus a password; at least one identifier is required. They can sign in with whichever identifier they registered. Username sign-in requires the `username_auth.sql` database setup and the deployed `username-login` Edge Function. Email confirmation must be disabled for immediate sign-in and for username-only accounts. Accounts without a real email cannot use email-based password recovery; recovery must be handled manually.

## Windows shop computer and printers
1. Deploy the site and set `PUBLIC_APP_URL` in `config.js` to its HTTPS base URL (include the trailing slash for project subpaths such as GitHub Pages). If it is left empty, the desktop dashboard asks the owner for this URL once and saves it on that computer.
2. The Windows companion installer is downloadable from the signed-in shop dashboard. It is published as a GitHub Release asset. Alternatively, run `npm install`, then `npm run desktop:package` to build it locally into `dist`.
3. Install and open PrintDesk Companion on the shop computer, then log in as the shop owner. The desktop app starts with Windows and stays in the system tray when its window is closed.
4. Keep the computer powered on, signed in to Windows, and online. The desktop app reports printers that Windows considers ready. If the computer is off or the agent has not checked in recently, customers cannot submit orders.
5. The shop dashboard shows two QR codes: customers scan the customer code to submit files, and the owner scans the owner code to open the live order queue on their phone. The owner signs in with the shop account, selects a customer conversation, chooses a printer for each order, and approves it. Dashboard navigation keeps the queue, customer links, printers, and shop settings on separate pages. The Windows companion checks for approved jobs and sends supported PDF, JPG, and PNG files to the selected printer. The owner then marks the order ready for pickup.

Word files can still be uploaded, but direct printing is not supported for DOC/DOCX; the shop computer downloads them for manual printing from Word. The Windows companion embeds JPG and PNG uploads into a print-ready PDF before sending them to the selected printer. Printer status comes from Windows and may not reflect every device's physical condition. The shop computer must be on and logged in; PrintDesk does not wake a powered-off PC. The phone PWA cannot enumerate printers by itself; it uses the fresh printer list reported by the Windows companion. Windows notifications are automatic while the companion is running; owners using the phone inbox must enable browser alerts. The prominent in-app alert appears while the order inbox is open.

## Test before showing anyone
Scan the customer QR with one phone and submit a photo or PDF. Scan the owner QR with another phone, sign in, choose the printer, and approve the order. Verify that the shop computer prints it, mark it ready for pickup, and check the customer phone's status update.

## Limits
- Vercel's free plan is non-commercial: demos only. Move before taking money.
- Anyone with a shop link can send files. Review each one before approving it for printing.
- Delete unfinished orders' files from Supabase Storage now and then.
