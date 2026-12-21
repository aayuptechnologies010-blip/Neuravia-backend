const nodemailer = require('nodemailer');

function getTransporter() {
  const host = process.env.SMTP_HOST || 'smtp-relay.brevo.com';
  const port = Number(process.env.SMTP_PORT) || 587;
  const user = process.env.SMTP_USER || process.env.EMAIL_USER;
  const pass = process.env.SMTP_PASS || process.env.EMAIL_PASS;
  if (!user || !pass) return null;

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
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
        <div style="background:linear-gradient(90deg,#005b83,#008c91,#54b900);padding:20px 24px;text-align:center;color:#ffffff;">
          <img src="https://www.theneuravia.com/neuravia-logo.png" alt="Neuravia Logo" style="width:64px;height:64px;object-fit:contain;background:#fff;border-radius:50%;padding:4px;margin-bottom:8px;" />
          <h1 style="margin:0;font-size:22px;letter-spacing:0.3px;">Neuravia</h1>
          <p style="margin:4px 0 0;font-size:12px;opacity:0.95;">${title}</p>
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
  const transporter = getTransporter();
  if (!transporter) {
    console.warn('[Email] EMAIL_PASS not configured; skipping greeting email to', to);
    return;
  }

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

  await transporter.sendMail({
    from: process.env.EMAIL_FROM || `"Neuravia Support" <${process.env.SMTP_USER || 'neuravia.support@gmail.com'}>`,
    to,
    subject: `Welcome to Neuravia — Enrolled for ${planName}`,
    html,
  });
}

async function sendSessionScheduledEmail({ to, clientName, planName, session }) {
  if (!to) return;
  const transporter = getTransporter();
  if (!transporter) {
    console.warn('[Email] EMAIL_PASS not configured; skipping session scheduled email to', to);
    return;
  }

  const meetBtn = session.meetLink
    ? `<p style="margin-top:18px;">
         <a href="${session.meetLink}" style="display:inline-block;background:#16a34a;color:#ffffff;padding:11px 20px;border-radius:8px;text-decoration:none;font-weight:bold;">Join Google Meet Session</a>
       </p>`
    : '';

  const html = wrapEmailLayout(
    `Session #${session.sessionNumber} Scheduled`,
    `
      <p>Dear <strong>${clientName}</strong>,</p>
      <p>Your <strong>Session #${session.sessionNumber}</strong> under <strong>${planName}</strong> has been scheduled. Here are your session details:</p>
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

  await transporter.sendMail({
    from: process.env.EMAIL_FROM || `"Neuravia Support" <${process.env.SMTP_USER || 'neuravia.support@gmail.com'}>`,
    to,
    subject: `Session #${session.sessionNumber} Scheduled — Neuravia`,
    html,
  });
}

module.exports = {
  sendEnrollmentGreetingEmail,
  sendSessionScheduledEmail,
};
