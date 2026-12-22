const BREVO_EMAIL_API = 'https://api.brevo.com/v3/smtp/email';

async function sendViaBrevo({ to, subject, html }) {
  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.SMTP_FROM_EMAIL || 'neuravia.support@gmail.com';
  const senderName = process.env.SMTP_FROM_NAME || 'Neuravia Support';
  if (!apiKey || !to) {
    console.warn('[Email] BREVO_API_KEY or recipient missing; skipping email to', to);
    return;
  }

  const res = await fetch(BREVO_EMAIL_API, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'api-key': apiKey,
    },
    body: JSON.stringify({
      sender: { name: senderName, email: senderEmail },
      to: [{ email: to }],
      subject,
      htmlContent: html,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Brevo API ${res.status}: ${errText}`);
  }
}

const BRAND_FOOTER = `
  <div style="margin-top:28px;padding-top:18px;border-top:1px solid #e2e8f0;font-size:12px;color:#475569;text-align:center;">
    <p style="margin:0 0 8px;">
      <strong>Neuravia — Mental Health Organisation</strong><br/>
      <em>Where Minds Find Peace.</em>
    </p>
    <p style="margin:0 0 10px;">
      Website: <a href="https://www.theneuravia.com/" style="color:#008c91;text-decoration:none;">www.theneuravia.com</a> &nbsp;|&nbsp;
      Email: <a href="mailto:neuravia.support@gmail.com" style="color:#008c91;text-decoration:none;">neuravia.support@gmail.com</a> &nbsp;|&nbsp;
      Phone: +91 89573 82813
    </p>
    <p style="margin:0;">
      <a href="https://www.instagram.com/the__neuravia/" style="color:#006d77;text-decoration:none;margin:0 6px;">Instagram</a> ·
      <a href="https://www.facebook.com/profile.php?id=61597235523962" style="color:#006d77;text-decoration:none;margin:0 6px;">Facebook</a> ·
      <a href="https://www.threads.com/@the__neuravia" style="color:#006d77;text-decoration:none;margin:0 6px;">Threads</a> ·
      <a href="https://www.linkedin.com/company/145561623/" style="color:#006d77;text-decoration:none;margin:0 6px;">LinkedIn</a> ·
      <a href="https://x.com/Neuraviaorg" style="color:#006d77;text-decoration:none;margin:0 6px;">X</a>
    </p>
  </div>
`;

function wrapEmailLayout(title, bodyHtml) {
  return `
    <div style="font-family:Arial,sans-serif;background:#f8fafc;padding:24px;">
      <div style="max-width:600px;margin:auto;background:#ffffff;border-radius:14px;border:1px solid #e2e8f0;overflow:hidden;">
        <div style="background:#ffffff;padding:20px 24px;text-align:center;border-bottom:3px solid #008c91;">
          <img src="https://www.theneuravia.com/email-logo.jpg" alt="Neuravia Logo" style="max-width:260px;height:auto;display:block;margin:0 auto 10px;" />
          <p style="margin:0;font-size:13px;font-weight:bold;color:#083058;">${title}</p>
        </div>
        <div style="padding:24px;color:#0f172a;font-size:14px;line-height:1.6;">
          ${bodyHtml}
          ${BRAND_FOOTER}
        </div>
      </div>
    </div>
  `;
}

async function sendEnrollmentGreetingEmail({ to, clientName, planName, totalSessions }) {
  if (!to) return;

  const html = wrapEmailLayout(
    'Welcome to Neuravia — Enrollment Confirmed',
    `
      <p>Dear <strong>${clientName}</strong>,</p>
      <p>Thank you for choosing <strong>Neuravia</strong>. We are pleased to confirm that you have been successfully enrolled for <strong>${planName}</strong> (${totalSessions} Session${totalSessions > 1 ? 's' : ''}).</p>
      <p>Our team will review your details and share your <strong>session schedule (Date, Time &amp; Google Meet link)</strong> with you shortly via email.</p>
      <p style="margin-top:18px;">
        <a href="https://www.theneuravia.com/" style="display:inline-block;background:#008c91;color:#ffffff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold;">Visit Neuravia Website</a>
      </p>
    `
  );

  await sendViaBrevo({
    to,
    subject: `Welcome to Neuravia — Enrolled for ${planName}`,
    html,
  });
}

async function sendSessionScheduledEmail({ to, clientName, planName, session }) {
  if (!to) return;

  const meetBtn = session.meetLink
    ? `<p style="margin-top:18px;">
         <a href="${session.meetLink}" style="display:inline-block;background:#16a34a;color:#ffffff;padding:11px 20px;border-radius:8px;text-decoration:none;font-weight:bold;">Join Google Meet Session</a>
       </p>`
    : '';

  const html = wrapEmailLayout(
    `Session #${session.sessionNumber} — ${session.status || 'Scheduled'}`,
    `
      <p>Dear <strong>${clientName}</strong>,</p>
      <p>Your <strong>Session #${session.sessionNumber}</strong> under <strong>${planName}</strong> status is now <strong>${session.status || 'Scheduled'}</strong>. Here are your session details:</p>
      <div style="background:#f1f5f9;padding:14px 16px;border-radius:10px;margin:14px 0;font-size:13px;">
        <p style="margin:4px 0;"><strong>Date:</strong> ${session.date || 'TBD'}</p>
        <p style="margin:4px 0;"><strong>Time:</strong> ${session.time || 'TBD'}</p>
        <p style="margin:4px 0;"><strong>Therapist:</strong> ${session.therapistName || 'Assigned Specialist'}</p>
        ${session.meetLink ? `<p style="margin:4px 0;"><strong>Google Meet:</strong> <a href="${session.meetLink}" style="color:#008c91;">${session.meetLink}</a></p>` : ''}
      </div>
      ${meetBtn}
      <p style="font-size:12px;color:#64748b;">Please join 5 minutes before your scheduled time from a quiet, private space.</p>
    `
  );

  await sendViaBrevo({
    to,
    subject: `Session #${session.sessionNumber} ${session.status || 'Scheduled'} — Neuravia`,
    html,
  });
}

async function sendAdminOtpEmail({ to, otp }) {
  if (!to) return;
  const html = wrapEmailLayout(
    'Admin Panel Login OTP',
    `
      <p>Hello Admin,</p>
      <p>Someone is trying to sign in to the <strong>Neuravia Management Portal</strong>. Use the OTP below to complete login:</p>
      <div style="text-align:center;margin:22px 0;">
        <span style="display:inline-block;background:#f1f5f9;border:2px dashed #008c91;color:#083058;font-size:28px;font-weight:bold;letter-spacing:6px;padding:12px 24px;border-radius:10px;">${otp}</span>
      </div>
      <p style="font-size:12px;color:#64748b;">This OTP is valid for 10 minutes. Do not share it with anyone.</p>
    `
  );

  await sendViaBrevo({
    to,
    subject: `${otp} is your Neuravia Admin Login OTP`,
    html,
  });
}

async function sendTherapistSessionEmail({ to, therapistName, clientName, category, planName, session }) {
  if (!to) return;

  const meetBtn = session.meetLink
    ? `<p style="margin-top:18px;">
         <a href="${session.meetLink}" style="display:inline-block;background:#16a34a;color:#ffffff;padding:11px 20px;border-radius:8px;text-decoration:none;font-weight:bold;">Join Google Meet Session</a>
       </p>`
    : '';

  const html = wrapEmailLayout(
    `New Session Assignment — Session #${session.sessionNumber}`,
    `
      <p>Dear <strong>${therapistName}</strong>,</p>
      <p>A session has been <strong>${session.status || 'Scheduled'}</strong> with you. Here are the client and meeting details:</p>
      <div style="background:#f1f5f9;padding:14px 16px;border-radius:10px;margin:14px 0;font-size:13px;">
        <p style="margin:4px 0;"><strong>Client:</strong> ${clientName}</p>
        ${category ? `<p style="margin:4px 0;"><strong>Category:</strong> ${category}</p>` : ''}
        <p style="margin:4px 0;"><strong>Plan:</strong> ${planName} (Session #${session.sessionNumber})</p>
        <p style="margin:4px 0;"><strong>Date:</strong> ${session.date || 'TBD'}</p>
        <p style="margin:4px 0;"><strong>Time:</strong> ${session.time || 'TBD'}</p>
        ${session.meetLink ? `<p style="margin:4px 0;"><strong>Google Meet:</strong> <a href="${session.meetLink}" style="color:#008c91;">${session.meetLink}</a></p>` : ''}
      </div>
      ${meetBtn}
    `
  );

  await sendViaBrevo({
    to,
    subject: `Session #${session.sessionNumber} with ${clientName} (${session.status || 'Scheduled'}) — Neuravia`,
    html,
  });
}

module.exports = {
  sendEnrollmentGreetingEmail,
  sendSessionScheduledEmail,
  sendTherapistSessionEmail,
  sendAdminOtpEmail,
};
