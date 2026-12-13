# Gyana Education Service website: setup steps

This new version of the website adds:

- **Admin page** (`admin.html`): log in, upload PDFs and mock tests, set prices, arrange sections and order, hide or show items, post recruitment updates, see students and payments, and give access by hand.
- **Student login** (`login.html`): create an account with name, mobile, email and password; forgot-password by email.
- **Paid access**: students pay by UPI, card or net banking through Razorpay. The item unlocks by itself after payment, and also by the payment webhook if the student closes the page early.
- **My Library** (`my.html`): everything a student has unlocked, payment history, change password.
- **Recruitment updates** (`updates.html`): upcoming, ongoing, admit card, result and news posts.
- **Mock tests** (`mock.html`): the same CBT screen as today. The Login ID and password are shown to the student on the test page, and the password box is empty so they type it.

Until steps 1 to 10 are done, the site runs in **preview mode**: sample data, saved only in that browser. Preview admin login: `admin@demo.in` / `demo1234`.

The live site gyanaeducationservice.co.in is not changed by any of this until you switch it (step 11).

---

## What you do yourself

Opening the Supabase and Razorpay accounts, Razorpay KYC and accepting their terms are yours to do. The rest I can do with you once the accounts exist.

### 1. Create the Supabase project (free)
1. Go to supabase.com and sign up with your Gmail.
2. Press **New project**. Name: `ges`. Region: **Mumbai (ap-south-1)**. Set a strong database password and keep it safe.
3. Wait about 2 minutes until the project is ready.

### 2. Make the database
1. In the left menu open **SQL Editor** and press **New query**.
2. Open `supabase/schema.sql` from this branch, copy all of it, paste it and press **Run**. It should say "Success". Running it again later is safe.

### 3. Login settings
1. **Authentication → Sign In / Providers → Email**: keep Email on. Turn **Confirm email** off, so students can log in straight after signing up. (Supabase's free email service sends only a few emails an hour. If you want confirmation emails later, add your own SMTP under Authentication → Emails.)
2. **Authentication → URL Configuration**:
   - Site URL: `https://gyanaeducationservice.co.in`
   - Redirect URLs: add `https://gyanaeducationservice.co.in/login.html` and `https://gyanaranjanbiswal.github.io/gyanaeducationservice/login.html`

### 4. Make yourself the admin
1. After step 10, open the website's `login.html`, press **Create account** and sign up with your own email.
2. Back in **SQL Editor**, run this line with your email in it:
   ```sql
   insert into public.admins (user_id) select id from auth.users where email = 'YOUR-EMAIL@gmail.com' on conflict do nothing;
   ```
3. Open `admin.html`. You now see the admin dashboard.

### 5. Razorpay account and KYC
1. Sign up at razorpay.com with your mobile and email.
2. Complete KYC: PAN, bank account for payouts, business type (individual or proprietorship is fine), and the website address.
3. Until KYC is approved, use **Test mode** (the toggle at the top). Test payments move no money.
4. **Account & Settings → API Keys → Generate key**. Copy the **Key ID** and **Key Secret** (the secret is shown only once).

### 6. Put the payment code in Supabase
1. In Supabase open **Edge Functions → Deploy a new function → Via editor**.
2. Name it exactly `ges-payments`.
3. Paste all of `supabase/functions/ges-payments/index.ts` and press **Deploy**.
4. In the function's **Details / Settings**, turn **Verify JWT** OFF. (The code checks the student's login itself, and Razorpay's webhook has no login.)

### 7. Add the secrets
**Edge Functions → Secrets**, add:
- `RAZORPAY_KEY_ID` = your Key ID
- `RAZORPAY_KEY_SECRET` = your Key Secret
- `RAZORPAY_WEBHOOK_SECRET` = any long random text you make up (use the same text in step 8)

### 8. Razorpay webhook (makes sure every paid student gets access)
1. Razorpay → **Account & Settings → Webhooks → Add new webhook**.
2. URL: `https://YOUR-PROJECT-ID.supabase.co/functions/v1/ges-payments?action=webhook`
3. Secret: the same text as `RAZORPAY_WEBHOOK_SECRET`.
4. Events: tick **payment.captured** and **order.paid**. Save.
5. Do this in Test mode and again in Live mode.

### 9. Copy the two keys into the website
Supabase → **Project Settings → API**. Copy the **Project URL** and the **anon public** key into `config.js`:
```js
window.GES_CONFIG = {
  SUPABASE_URL: "https://YOUR-PROJECT-ID.supabase.co",
  SUPABASE_ANON_KEY: "eyJ..."
};
```
The anon key is safe to put on the website. Never put the Razorpay Key Secret or the Supabase service_role key in `config.js`.

### 10. Test before going live
1. Sign up as a student with a second email.
2. In the admin page add a paid item (₹1), buy it in Razorpay Test mode, and check it shows in My Library.
3. Check the admin page's **Students & payments** tab shows the payment.
4. Try a mock test: the password box must be empty and accept the shown password.

### 11. Switch the live site
When you are happy, tell me and I will move this branch onto `main`. GitHub Pages then serves the new site at gyanaeducationservice.co.in. Then switch Razorpay to Live mode, put the Live keys in the secrets (step 7) and add the Live webhook (step 8).

---

## Your old mock test files
- The 60 or so existing mock HTML files keep working at their current links after the switch, because they stay in the repository.
- To sell or list one in the new library, add an item of type **Mock test** and upload the old `.html` file (files with a `const DATA =` line import directly), or fill the CSV template from the admin page. Or add it as a **Link** item pointing to the old file.

## Everyday use
- **Add notes**: Admin → Items → Add item → type Notes/PYQ/Material, upload the PDF (up to 50 MB), set price (0 = free), choose section and exams, tick Shown.
- **Arrange**: use ↑ ↓ in the item list and in Sections. Featured items show first on the home page.
- **Student paid by UPI to your number**: Admin → Students & payments → Give access by hand, enter their login email and pick the item.
- **Recruitment post**: Admin → Updates → Add update. "Important" keeps it on top.

## Costs
- Supabase free plan: up to 1 GB of files, 500 MB database, 5 GB downloads a month. A free project pauses after a week with no visits; any visit wakes it but the first load is slow. When PDFs pass about 1 GB, or to stop pausing, upgrade to Pro at $25 a month.
- Razorpay: no setup or yearly fee. UPI is 2% plus 18% GST on the fee (₹23.60 on a ₹1,000 sale). Card and net banking rates are shown in your Razorpay dashboard after sign-up.
- GitHub Pages and the domain stay as they are.

## Student name on PDFs
When a logged-in student opens or downloads a PDF, their copy gets one small, light line at the bottom of every page: "Licensed to <name> · <email> · Gyana Education Service". Your own watermark and the content stay as they are. Names typed in Odia letters print without the Odia part, so the email always shows. A student who knows web tools could still fetch the plain file during its 10-minute link, so the name stamp discourages sharing but can't fully stop it.

## Not included yet
- Login by mobile OTP (needs a paid SMS service).
