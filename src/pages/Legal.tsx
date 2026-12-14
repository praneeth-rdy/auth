import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { HELP_EMAIL, DELETE_GRACE_DAYS } from '@/config'
import { Layout } from '@/ui/kit'

// Plain pages that state only what is true of this build. Reviewed by the
// owner; keep them in step with docs/DECISIONS.md when anything changes.
const UPDATED = '14 December 2026'

function Doc({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Layout align="start" band={false} back={{ to: '/', label: 'Back' }}>
      <article className="card anim-rise bg-white w-full text-body" style={{ maxWidth: 720, borderRadius: 14, boxShadow: '0 1px 2px rgba(19,19,19,.05),0 8px 28px rgba(19,19,19,.07)', padding: 32, fontSize: 15, lineHeight: 1.65 }}>
        <h1 className="m-0 font-extrabold text-ink" style={{ fontSize: 30, letterSpacing: '-.6px' }}>
          {title}
        </h1>
        <p className="mt-1 mb-6 text-quiet" style={{ fontSize: 13 }}>
          Last updated {UPDATED}
        </p>
        <div className="flex flex-col gap-4 [&_h2]:m-0 [&_h2]:mt-3 [&_h2]:text-ink [&_h2]:font-extrabold [&_h2]:text-[18px] [&_p]:m-0 [&_ul]:m-0 [&_ul]:pl-5 [&_ul]:list-disc [&_li]:mt-1">{children}</div>
      </article>
    </Layout>
  )
}

export function Privacy() {
  return (
    <Doc title="Privacy">
      <p>
        This sign-in is shared by vibeboard, nxt, remember and other apps by praneeth-rdy. Every app works without an account. You only need one if you want your data saved
        to an account and kept in sync across devices.
      </p>

      <h2>What's stored</h2>
      <ul>
        <li>Your email address and the name you give.</li>
        <li>Your password, if you set one. It's stored hashed by the sign-in service, never in plain text.</li>
        <li>If you continue with Google: your name, email address and profile picture from Google.</li>
        <li>The data of each app you turn sync on for, such as your boards, tasks or cards. Nothing is synced from an app until you turn sync on in it.</li>
        <li>Standard sign-in records the service keeps for security, such as when you signed in and from which IP address.</li>
      </ul>

      <h2>Where it's stored</h2>
      <p>
        Accounts and synced data are stored with Supabase, in its Tokyo region (ap-northeast-1). Sign-in and account emails, like your verification codes, are sent through
        Resend.
      </p>

      <h2>Cookies</h2>
      <p>
        One sign-in cookie on praneeth-rdy.com keeps you signed in across the apps. There are no advertising cookies, and this sign-in site doesn't use analytics.
      </p>
      <p>
        The sign-in and create-account pages load Google's sign-in button from Google, so Google may see your visit to those pages and use its own cookies, as described in
        Google's privacy policy. The apps themselves don't load it.
      </p>

      <h2>What it's used for</h2>
      <p>Only to sign you in and to sync your data between your devices. It isn't sold, shared for advertising, or used to profile you.</p>

      <h2>Download and delete</h2>
      <p>
        On your <Link to="/account">account page</Link> you can download what each app has synced, delete one app's synced data, or delete your account. Deletions can be
        undone for {DELETE_GRACE_DAYS} days, after which they're permanent. Data saved in an app on your own device stays there until you clear it in that app.
      </p>

      <h2>Questions</h2>
      <p>
        Email <a href={`mailto:${HELP_EMAIL}`}>{HELP_EMAIL}</a>.
      </p>
    </Doc>
  )
}

export function Terms() {
  return (
    <Doc title="Terms">
      <p>
        These terms cover the optional account at auth.praneeth-rdy.com, used by vibeboard, nxt, remember and other apps by praneeth-rdy. By creating an account you agree to
        them.
      </p>

      <h2>The service</h2>
      <p>Accounts and sync are free. They're provided as they are, without guarantees that they'll always be available or free of errors.</p>

      <h2>Your account</h2>
      <ul>
        <li>Keep your sign-in details to yourself. You're responsible for what happens under your account.</li>
        <li>Use a real email address you can receive codes at.</li>
        <li>Don't use the service to break the law, to harm others, or to overload or attack it. Accounts that do may be removed.</li>
      </ul>

      <h2>Your data</h2>
      <p>
        What you sync stays yours. Download a copy from your <Link to="/account">account page</Link> whenever you like, and keep your own backups of anything important. How
        your data is handled is described in the <Link to="/privacy">Privacy</Link> page.
      </p>

      <h2>Ending your account</h2>
      <p>You can delete your account at any time from your account page. It's permanently deleted {DELETE_GRACE_DAYS} days later unless you sign in and cancel.</p>

      <h2>Changes</h2>
      <p>These terms may change. The date at the top shows the latest version.</p>

      <h2>Contact</h2>
      <p>
        Email <a href={`mailto:${HELP_EMAIL}`}>{HELP_EMAIL}</a>.
      </p>
    </Doc>
  )
}
