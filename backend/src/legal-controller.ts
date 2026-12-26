import { Body, Controller, ForbiddenException, Get, Header, Inject, Post, Req, Res, UnauthorizedException } from '@nestjs/common';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { AccountDeletion } from './account-deletion';

const deleteFormSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(256),
  confirmText: z.string().trim(),
  confirmCheck: z.string().optional(),
});

const RATE_WINDOW_MS = 15 * 60_000;
const RATE_LIMIT_MAX = 5;
const MAX_TRACKED_IPS = 4096;

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function pageLayout(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)} — Reed</title>
  <style>
    :root {
      color-scheme: light dark;
      --bg: #f6f7f9;
      --card: #ffffff;
      --text: #151922;
      --muted: #526071;
      --border: #dde2ea;
      --accent: #0f4c81;
      --danger: #b42318;
      --danger-bg: #fef3f2;
      --ok: #067647;
      --ok-bg: #ecfdf3;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #10141c;
        --card: #181e29;
        --text: #f2f5f9;
        --muted: #a6b2c2;
        --border: #2c3545;
        --accent: #e5b84b;
        --danger: #f97066;
        --danger-bg: #3b1918;
        --ok: #47cd89;
        --ok-bg: #0f2f21;
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px 16px 48px;
      background: var(--bg);
      color: var(--text);
      font-family: system-ui, -apple-system, "Segoe UI", "Noto Sans Myanmar", Roboto, sans-serif;
      line-height: 1.65;
    }
    main {
      max-width: 760px;
      margin: 0 auto;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 28px 24px;
    }
    h1 { margin: 0 0 8px; font-size: 1.65rem; line-height: 1.3; }
    h2 { margin: 28px 0 8px; font-size: 1.15rem; }
    p, li { color: var(--text); }
    .muted { color: var(--muted); font-size: 0.92rem; }
    .mm { margin-top: 8px; padding-left: 12px; border-left: 3px solid var(--border); color: var(--muted); }
    a { color: var(--accent); }
    .notice { padding: 14px 16px; border-radius: 10px; margin: 16px 0; border: 1px solid var(--border); }
    .notice.error { background: var(--danger-bg); color: var(--danger); border-color: var(--danger); }
    .notice.ok { background: var(--ok-bg); color: var(--ok); border-color: var(--ok); }
    form { margin-top: 16px; display: grid; gap: 14px; }
    label { display: grid; gap: 6px; font-weight: 600; font-size: 0.95rem; }
    input[type="email"], input[type="password"], input[type="text"] {
      width: 100%;
      padding: 10px 12px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: transparent;
      color: var(--text);
      font-size: 1rem;
    }
    .check { display: flex; gap: 10px; align-items: flex-start; font-weight: 400; }
    button {
      justify-self: start;
      padding: 10px 18px;
      border: 0;
      border-radius: 8px;
      background: var(--danger);
      color: #ffffff;
      font-size: 0.98rem;
      font-weight: 600;
      cursor: pointer;
    }
    footer { margin-top: 32px; padding-top: 16px; border-top: 1px solid var(--border); font-size: 0.9rem; color: var(--muted); }
  </style>
</head>
<body>
  <main>
    ${body}
    <footer>
      <a href="/legal/privacy">Privacy Policy</a> · <a href="/legal/delete-account">Delete Account</a> · Reed
    </footer>
  </main>
</body>
</html>`;
}

function privacyHtml(): string {
  return pageLayout('Privacy Policy', `
    <h1>Reed Privacy Policy</h1>
    <p class="muted">Effective date: December 26, 2026 · လူမှုဆိုင်ရာ ကိုယ်ရေးလုံခြုံမှု မူဝါဒ</p>

    <h2>1. Information We Collect / စုဆောင်းသော အချက်အလက်များ</h2>
    <ul>
      <li><strong>Account information:</strong> Email address, Firebase user identifier, display name (if provided), and optional profile photo.</li>
      <li><strong>Learning profile &amp; progress:</strong> Selected grade (Grade 10–12), subject combination (Biology or Economics), practice sessions, timed exam answers, bookmarks, question reports, and ranked competition entries/scores.</li>
      <li><strong>Support messages:</strong> Tickets and support chat messages you choose to submit. Optional AI-assisted everyday chat runs only after explicit opt-in and filters out common sensitive patterns.</li>
      <li><strong>Optional diagnostics:</strong> Firebase Analytics and Crashlytics default <strong>off</strong> and are enabled only if you opt in inside Help. Advertising ID (<code>AD_ID</code>) is removed.</li>
    </ul>
    <p class="mm">အကောင့်အီးမေးလ်၊ အမည်၊ ရွေးချယ်တင်သော ကိုယ်ရေးပုံ၊ အတန်းနှင့် ဘာသာတွဲ၊ လေ့ကျင့်မှု/စာမေးပွဲ ရလဒ်များ၊ အကူအညီတောင်းဆိုချက်များကို သိမ်းဆည်းပါသည်။ Firebase Analytics နှင့် Crashlytics သည် မူလအားဖြင့် ပိတ်ထားပြီး သင်ခွင့်ပြုမှသာ လုပ်ဆောင်ပါသည်။ ကြော်ငြာ ID (<code>AD_ID</code>) ကို ဖယ်ရှားထားပါသည်။</p>

    <h2>2. How We Use Information / အသုံးပြုပုံ</h2>
    <p>We use this data solely to provide authentication, sync practice progress and offline question packs, run exams and leaderboards, deliver customer support, prevent abuse, and improve stability when diagnostics are opted in. We never sell personal information.</p>
    <p class="mm">အကောင့်ဝင်ရန်၊ လေ့ကျင့်မှုမှတ်တမ်းနှင့် အော့ဖ်လိုင်း မေးခွန်းအစုများ ချိန်ကိုက်ရန်၊ စာမေးပွဲနှင့် အဆင့်ဇယားများ ဆောင်ရွက်ရန်နှင့် အကူအညီပေးရန်အတွက်သာ အသုံးပြုပါသည်။ ကိုယ်ရေးအချက်အလက်များကို မည်သည့်အခါမျှ မရောင်းချပါ။</p>

    <h2>3. Service Providers / ဝန်ဆောင်မှုပေးသူများ</h2>
    <ul>
      <li><strong>Firebase (Google):</strong> Authentication and optional opt-in Analytics/Crashlytics.</li>
      <li><strong>Render &amp; PostgreSQL (Supabase):</strong> Hosting and encrypted database storage.</li>
      <li><strong>AI routing provider (optional):</strong> Used only when you explicitly enable Everyday AI in Support chat; sensitive details are filtered before transmission.</li>
    </ul>
    <p class="mm">အကောင့်ဝင်ရန် Firebase၊ အချက်အလက်သိမ်းဆည်းရန် Render နှင့် PostgreSQL (Supabase) တို့ကို အသုံးပြုပါသည်။</p>

    <h2>4. Students &amp; Minors / ကျောင်းသားများနှင့် လုံခြုံရေး</h2>
    <p>Reed is an educational app designed for Grade 10–12 learners. It contains no third-party advertising, no behavioral ad tracking, and no cross-app identifiers.</p>
    <p class="mm">Reed သည် Grade 10–12 ကျောင်းသားများအတွက် ပညာရေးအက်ပ်ဖြစ်ပြီး ပြင်ပကြော်ငြာများနှင့် ခြေရာခံစနစ်များ လုံးဝမပါဝင်ပါ။</p>

    <h2>5. Retention &amp; Account Deletion / သိမ်းဆည်းချိန်နှင့် အကောင့်ဖျက်ခြင်း</h2>
    <p>You can permanently delete your account at any time in the Reed app under <strong>Account → Settings → Delete account</strong>, or on the web at <a href="/legal/delete-account">/legal/delete-account</a>.</p>
    <p>When your account is deleted, we remove your Firebase sign-in account, email, display name, profile photo, bookmarks, support tickets, support chat messages, learning profile, and non-ranked practice history immediately. Anonymized records required for accounting, anti-fraud, or finalized ranked competition leaderboard integrity (with display name replaced by <em>Deleted learner</em> and identity unlinked) are retained.</p>
    <p class="mm">Reed အက်ပ်ရှိ <strong>အကောင့် → ဆက်တင်များ → အကောင့်ဖျက်ရန်</strong> မှဖြစ်စေ၊ <a href="/legal/delete-account">/legal/delete-account</a> ဝဘ်စာမျက်နှာမှဖြစ်စေ အကောင့်ကို အပြီးတိုင် ဖျက်နိုင်ပါသည်။ အကောင့်ဖျက်သည့်အခါ ကိုယ်ရေးအချက်အလက်များ၊ ပုံ၊ မှတ်သားချက်များ၊ အကူအညီမက်ဆေ့ချ်များနှင့် ပုံမှန်လေ့ကျင့်မှုမှတ်တမ်းများကို ချက်ချင်း ဖယ်ရှားပါသည်။ စာရင်းကိုင်နှင့် ပြိုင်ပွဲအဆင့်ဇယား တိကျမှုအတွက် လိုအပ်သော အမည်မဖော်သည့် မှတ်တမ်းများကိုသာ သိမ်းဆည်းထားပါမည်။</p>

    <h2>6. Contact / ဆက်သွယ်ရန်</h2>
    <p>If you have privacy questions or need help deleting a Google Sign-In account after uninstalling the app, use <strong>Help → New request</strong> inside Reed.</p>
    <p class="mm">ကိုယ်ရေးလုံခြုံမှုနှင့် ပတ်သက်၍ မေးမြန်းလိုပါက Reed အက်ပ်အတွင်းရှိ <strong>အကူအညီ → တောင်းဆိုမှုအသစ်</strong> မှ ဆက်သွယ်နိုင်ပါသည်။</p>
  `);
}

function deleteAccountHtml(notice?: { kind: 'error' | 'ok'; text: string; mm?: string }): string {
  const banner = notice
    ? `<div class="notice ${notice.kind}"><strong>${escapeHtml(notice.text)}</strong>${notice.mm ? `<div class="mm">${escapeHtml(notice.mm)}</div>` : ''}</div>`
    : '';
  return pageLayout('Delete Account', `
    <h1>Delete Your Reed Account</h1>
    <p class="muted">Reed အကောင့် အပြီးတိုင် ဖျက်သိမ်းခြင်း</p>
    ${banner}

    <h2>Option 1: Delete Inside the Reed App (Recommended)</h2>
    <p>Open <strong>Reed → Account → Settings → Delete account</strong>, confirm that you understand deletion is permanent, and tap <strong>Delete permanently</strong>. This works for both Email/Password and Google Sign-In accounts.</p>
    <p class="mm">Reed အက်ပ်ကို ဖွင့်ပြီး <strong>အကောင့် → ဆက်တင်များ → အကောင့်ဖျက်ရန်</strong> ကို နှိပ်ကာ အပြီးတိုင်ဖျက်သိမ်းနိုင်ပါသည်။ Google နှင့် Email အကောင့်နှစ်မျိုးလုံး အသုံးပြုနိုင်ပါသည်။</p>

    <h2>Option 2: Delete on the Web (Email/Password Accounts)</h2>
    <p>If you uninstalled Reed and signed up with email and password, confirm your credentials below to delete your account immediately.</p>
    <p class="mm">အက်ပ်ကို ဖျက်ပြီး Email/Password ဖြင့် ဖွင့်ထားသူများသည် အောက်ပါပုံစံဖြင့် အကောင့်ကို တိုက်ရိုက် ဖျက်သိမ်းနိုင်ပါသည်။</p>
    <form method="POST" action="/legal/delete-account" autocomplete="off">
      <label>
        Email address / အီးမေးလ်
        <input type="email" name="email" required maxlength="254" autocomplete="email" />
      </label>
      <label>
        Password / စကားဝှက်
        <input type="password" name="password" required maxlength="256" autocomplete="current-password" />
      </label>
      <label>
        Type <code>DELETE</code> to confirm / အတည်ပြုရန် <code>DELETE</code> ဟု ရိုက်ပါ
        <input type="text" name="confirmText" required maxlength="16" placeholder="DELETE" />
      </label>
      <label class="check">
        <input type="checkbox" name="confirmCheck" value="yes" required />
        <span>I understand this permanently deletes my Reed account and cannot be undone. / အကောင့်ဖျက်ခြင်းကို ပြန်လည်ပြင်ဆင်၍ မရကြောင်း နားလည်ပါသည်။</span>
      </label>
      <button type="submit">Delete my account permanently</button>
    </form>

    <h2>Google Sign-In Accounts</h2>
    <p>If you registered using <strong>Continue with Google</strong>, reinstall Reed and use <strong>Account → Settings → Delete account</strong> to verify your Google account and delete your data.</p>
    <p class="mm">Google ဖြင့် အကောင့်ဖွင့်ထားပါက Reed အက်ပ်မှတစ်ဆင့် <strong>အကောင့် → ဆက်တင်များ → အကောင့်ဖျက်ရန်</strong> ဖြင့် အတည်ပြု ဖျက်သိမ်းပါ။</p>

    <h2>What Is Deleted vs. Retained</h2>
    <ul>
      <li><strong>Deleted immediately:</strong> Firebase sign-in credentials, email address, display name, profile photo, learning profile, bookmarks, support tickets, support chat history, and non-ranked practice sessions.</li>
      <li><strong>Retained anonymously:</strong> Finalized ranked competition leaderboard records (name changed to <em>Deleted learner</em>) and payment verification audit ledgers required for accounting and anti-fraud.</li>
    </ul>
  `);
}

@Controller('legal')
export class LegalController {
  private readonly attempts = new Map<string, number[]>();

  constructor(@Inject(AccountDeletion) private readonly accountDeletion: AccountDeletion) {}

  @Get('privacy')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'public, max-age=300')
  privacy(@Res() response: Response) {
    response.status(200).send(privacyHtml());
  }

  @Get('delete-account')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  deleteAccountPage(@Res() response: Response) {
    response.status(200).send(deleteAccountHtml());
  }

  @Post('delete-account')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  async deleteAccountSubmit(@Req() request: Request, @Body() body: unknown, @Res() response: Response) {
    const ip = request.ip || request.socket.remoteAddress || 'unknown';
    if (!this.allowAttempt(ip)) {
      response.status(429).send(deleteAccountHtml({
        kind: 'error',
        text: 'Too many attempts. Please wait 15 minutes and try again.',
        mm: 'ကြိုးစားမှု အကြိမ်များနေပါသည်။ ၁၅ မိနစ်ခန့် စောင့်ပြီး ပြန်စမ်းပါ။',
      }));
      return;
    }

    const parsed = deleteFormSchema.safeParse(body);
    if (!parsed.success || parsed.data.confirmText.toUpperCase() !== 'DELETE' || parsed.data.confirmCheck !== 'yes') {
      response.status(400).send(deleteAccountHtml({
        kind: 'error',
        text: 'Please enter a valid email, password, type DELETE, and check the confirmation box.',
        mm: 'အီးမေးလ်၊ စကားဝှက် မှန်ကန်စွာဖြည့်ပြီး DELETE ဟု ရိုက်ကာ အတည်ပြုအမှန်ခြစ်ပေးပါ။',
      }));
      return;
    }

    try {
      await this.accountDeletion.deleteByCredentials(parsed.data.email, parsed.data.password);
      response.status(200).send(deleteAccountHtml({
        kind: 'ok',
        text: 'Your Reed account has been permanently deleted.',
        mm: 'သင့် Reed အကောင့်ကို အပြီးတိုင် ဖျက်သိမ်းပြီးပါပြီ။',
      }));
    } catch (error) {
      if (error instanceof ForbiddenException) {
        response.status(403).send(deleteAccountHtml({
          kind: 'error',
          text: 'Staff accounts cannot be deleted through this page. Contact an administrator.',
          mm: 'ဝန်ထမ်းအကောင့်များကို ဤစာမျက်နှာမှ ဖျက်သိမ်း၍ မရပါ။',
        }));
        return;
      }
      if (error instanceof UnauthorizedException) {
        response.status(401).send(deleteAccountHtml({
          kind: 'error',
          text: 'We could not verify those sign-in credentials. Check your email and password and try again.',
          mm: 'အီးမေးလ် သို့မဟုတ် စကားဝှက် မမှန်ကန်ပါ။ ပြန်စစ်ပြီး စမ်းကြည့်ပါ။',
        }));
        return;
      }
      response.status(503).send(deleteAccountHtml({
        kind: 'error',
        text: 'Account deletion is temporarily unavailable. Please try again shortly.',
        mm: 'လောလောဆယ် အကောင့်ဖျက်သိမ်း၍ မရသေးပါ။ ခေတ္တစောင့်ပြီး ပြန်စမ်းပါ။',
      }));
    }
  }

  private allowAttempt(ip: string): boolean {
    const now = Date.now();
    const recent = (this.attempts.get(ip) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
    if (recent.length >= RATE_LIMIT_MAX) {
      this.attempts.set(ip, recent);
      return false;
    }
    if (!this.attempts.has(ip) && this.attempts.size >= MAX_TRACKED_IPS) {
      const oldestKey = this.attempts.keys().next().value;
      if (oldestKey !== undefined) this.attempts.delete(oldestKey);
    }
    recent.push(now);
    this.attempts.set(ip, recent);
    return true;
  }
}
