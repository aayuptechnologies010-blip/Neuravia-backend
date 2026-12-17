const BREVO_EMAIL_API = 'https://api.brevo.com/v3/smtp/email';
const REQUEST_TIMEOUT_MS = 8000;

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

function getWhatsAppNumber(phone = '') {
  let digits = String(phone).replace(/\D/g, '');
  if (digits.length === 10) digits = `91${digits}`;
  return digits.length >= 11 && digits.length <= 15 ? digits : '';
}

function buildContactActions(emailAddress, phoneNumber) {
  const encodedEmail = encodeURIComponent(emailAddress || '');
  const phoneDigits = String(phoneNumber || '').replace(/\D/g, '');
  const whatsappNumber = getWhatsAppNumber(phoneNumber);
  const actionButton = (href, icon, label, background) => `
    <td align="center" style="padding:5px">
      <a href="${href}" style="display:inline-block;min-width:135px;padding:12px 14px;border-radius:9px;background:${background};color:#ffffff;text-decoration:none;font-size:13px;font-weight:700">
        <span style="font-size:16px;vertical-align:-1px">${icon}</span>&nbsp; ${label}
      </a>
    </td>`;

  const actions = [
    phoneDigits ? actionButton(`tel:${phoneDigits}`, '&#9742;', 'Call customer', '#083058') : '',
    whatsappNumber ? actionButton(`https://wa.me/${whatsappNumber}`, '&#9679;', 'WhatsApp', '#168a62') : '',
    actionButton(`mailto:${encodedEmail}`, '&#9993;', 'Send email', '#087f8c')
  ].join('');

  return {
    actions,
    phoneDigits,
    whatsappNumber,
    emailLink: `mailto:${encodedEmail}`
  };
}

function buildDetailsTable(rows) {
  return rows.map(([label, rawValue], index) => {
    const value = label === 'Email address'
      ? `<a href="mailto:${encodeURIComponent(rawValue || '')}" style="color:#087f8c;text-decoration:none">${escapeHtml(rawValue || 'Not provided')}</a>`
      : escapeHtml(rawValue || 'Not provided');
    return `
      <tr>
        <td style="padding:13px 16px;border-bottom:1px solid #e8eef2;color:#64748b;font-size:13px;width:36%;${index % 2 ? 'background:#fbfdfe;' : ''}">${escapeHtml(label)}</td>
        <td style="padding:13px 16px;border-bottom:1px solid #e8eef2;color:#17324d;font-size:14px;font-weight:600;word-break:break-word;${index % 2 ? 'background:#fbfdfe;' : ''}">${value}</td>
      </tr>`;
  }).join('');
}

function buildEmailHtml(title, subtitle, rows, actions, footer) {
  return `<!doctype html>
<html><body style="margin:0;padding:24px 12px;background:#f2f6f8;font-family:Arial,Helvetica,sans-serif;color:#17324d">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e4ebef;border-radius:16px;overflow:hidden">
    <tr><td style="padding:25px 30px;background:#083058;color:#ffffff">
      <div style="font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:#a6e1e4;font-weight:700">NEURAVIA Â· WEBSITE</div>
      <h1 style="margin:10px 0 0;font-size:23px;line-height:1.3;color:#ffffff">${escapeHtml(title)}</h1>
    </td></tr>
    <tr><td style="padding:25px 30px 12px">
      <p style="margin:0 0 7px;font-size:16px;font-weight:700;color:#17324d">Customer details</p>
      <p style="margin:0 0 17px;font-size:13px;line-height:1.6;color:#64748b">${escapeHtml(subtitle)}</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e8eef2;border-radius:10px;overflow:hidden">${buildDetailsTable(rows)}</table>
    </td></tr>
    <tr><td style="padding:18px 25px 25px">
      <p style="margin:0 0 12px;text-align:center;font-size:13px;font-weight:700;color:#17324d">Contact the customer</p>
      <table role="presentation" align="center" cellspacing="0" cellpadding="0"><tr>${actions}</tr></table>
    </td></tr>
    <tr><td style="padding:15px 25px;background:#f7fafb;border-top:1px solid #e8eef2;text-align:center;font-size:11px;line-height:1.6;color:#718096">${footer}</td></tr>
  </table>
</body></html>`;
}

function buildEnquiryEmail(enquiry) {
  const contact = buildContactActions(enquiry.email, enquiry.phone);
  const rows = [
    ['Customer name', enquiry.name],
    ['Email address', enquiry.email],
    ['Phone number', enquiry.phone],
    ['Location', enquiry.location],
    ['Enquiry source', 'Neuravia website']
  ];

  const html = buildEmailHtml(
    'New customer enquiry',
    'A new request was submitted through the Neuravia website.',
    rows,
    contact.actions,
    'For privacy, the enquiry message is not included in this email. Sign in to the Neuravia admin panel to review it.<br>Neuravia Mental Health Â· Confidential customer communication'
  );

  const text = [
    'NEURAVIA — NEW WEBSITE ENQUIRY',
    '',
    `Customer name: ${enquiry.name || 'Not provided'}`,
    `Email address: ${enquiry.email || 'Not provided'}`,
    `Phone number: ${enquiry.phone || 'Not provided'}`,
    `Location: ${enquiry.location || 'Not provided'}`,
    '',
    `Call: ${contact.phoneDigits ? `tel:${contact.phoneDigits}` : 'Unavailable'}`,
    `WhatsApp: ${contact.whatsappNumber ? `https://wa.me/${contact.whatsappNumber}` : 'Unavailable'}`,
    `Email: ${contact.emailLink}`,
    '',
    'The enquiry message is kept out of this email for privacy. Please review it in the admin panel.'
  ].join('\n');

  return { html, text };
}

function buildBookingEmail(booking) {
  const client = booking.client || {};
  const contact = buildContactActions(client.email, client.phone);
  const rows = [
    ['Customer name', client.fullName],
    ['Email address', client.email],
    ['Phone number', client.phone],
    ['Location', client.city],
    ['Booking reference', booking.bookingId],
    ['Appointment date', booking.date],
    ['Appointment time', booking.time],
    ['Therapist', booking.therapistChoice],
    ['Booking status', booking.status]
  ];
  const html = buildEmailHtml(
    'New booking received',
    'A booking was created through Neuravia. Please review the schedule in the admin panel.',
    rows,
    contact.actions,
    'The customer’s health concern and session notes are not included in this email.<br>Neuravia Mental Health Â· Confidential customer communication'
  );
  const text = [
    'NEURAVIA — NEW BOOKING', '',
    `Customer name: ${client.fullName || 'Not provided'}`,
    `Email address: ${client.email || 'Not provided'}`,
    `Phone number: ${client.phone || 'Not provided'}`,
    `Location: ${client.city || 'Not provided'}`,
    `Booking reference: ${booking.bookingId || 'Not provided'}`,
    `Appointment date: ${booking.date || 'Not provided'}`,
    `Appointment time: ${booking.time || 'Not provided'}`,
    `Therapist: ${booking.therapistChoice || 'Not provided'}`,
    `Booking status: ${booking.status || 'Not provided'}`,
    '',
    `Call: ${contact.phoneDigits ? `tel:${contact.phoneDigits}` : 'Unavailable'}`,
    `WhatsApp: ${contact.whatsappNumber ? `https://wa.me/${contact.whatsappNumber}` : 'Unavailable'}`,
    `Email: ${contact.emailLink}`,
    '',
    'The customer’s health concern and session notes are not included in this email.'
  ].join('\n');
  return { html, text };
}

async function sendTransactionalEmail({ subject, content, tag }) {
  const required = ['BREVO_API_KEY', 'SMTP_FROM_NAME', 'SMTP_FROM_EMAIL', 'ENQUIRY_EMAIL'];
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length) {
    const error = new Error('Email notification is not configured.');
    error.code = 'EMAIL_NOT_CONFIGURED';
    throw error;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  timeout.unref?.();

  try {
    const response = await fetch(BREVO_EMAIL_API, {
      method: 'POST',
      headers: {
        'accept': 'application/json',
        'content-type': 'application/json',
        'api-key': process.env.BREVO_API_KEY
      },
      body: JSON.stringify({
        sender: {
          name: process.env.SMTP_FROM_NAME,
          email: process.env.SMTP_FROM_EMAIL
        },
        to: [{ email: process.env.ENQUIRY_EMAIL }],
        subject,
        htmlContent: content.html,
        textContent: content.text,
        tags: [tag]
      }),
      signal: controller.signal
    });

    if (!response.ok) {
      const error = new Error('Brevo rejected the email notification.');
      error.code = 'BREVO_API_ERROR';
      error.status = response.status;
      throw error;
    }
  } catch (error) {
    if (error.name === 'AbortError') {
      const timeoutError = new Error('Brevo email request timed out.');
      timeoutError.code = 'BREVO_TIMEOUT';
      throw timeoutError;
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function sendEnquiryNotification(enquiry) {
  return sendTransactionalEmail({
    subject: '[NEURAVIA] New website enquiry',
    content: buildEnquiryEmail(enquiry),
    tag: 'website-enquiry-notification'
  });
}

async function sendBookingNotification(booking) {
  return sendTransactionalEmail({
    subject: '[NEURAVIA] New booking received',
    content: buildBookingEmail(booking),
    tag: 'website-booking-notification'
  });
}

module.exports = { sendEnquiryNotification, sendBookingNotification, buildEnquiryEmail, buildBookingEmail };
