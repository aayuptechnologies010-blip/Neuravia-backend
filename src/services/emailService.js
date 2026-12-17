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

function buildEnquiryEmail(enquiry) {
  const name = escapeHtml(enquiry.name || 'Not provided');
  const email = escapeHtml(enquiry.email || 'Not provided');
  const phone = escapeHtml(enquiry.phone || 'Not provided');
  const location = escapeHtml(enquiry.location || 'Not provided');
  const encodedEmail = encodeURIComponent(enquiry.email || '');
  const phoneDigits = String(enquiry.phone || '').replace(/\D/g, '');
  const whatsappNumber = getWhatsAppNumber(enquiry.phone);

  const detailRows = [
    ['Customer name', name],
    ['Email address', `<a href="mailto:${encodedEmail}" style="color:#087f8c;text-decoration:none">${email}</a>`],
    ['Phone number', phone],
    ['Location', location],
    ['Enquiry source', 'Neuravia website']
  ].map(([label, value], index) => `
    <tr>
      <td style="padding:13px 16px;border-bottom:1px solid #e8eef2;color:#64748b;font-size:13px;width:36%;${index % 2 ? 'background:#fbfdfe;' : ''}">${label}</td>
      <td style="padding:13px 16px;border-bottom:1px solid #e8eef2;color:#17324d;font-size:14px;font-weight:600;word-break:break-word;${index % 2 ? 'background:#fbfdfe;' : ''}">${value}</td>
    </tr>`).join('');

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

  const html = `<!doctype html>
<html><body style="margin:0;padding:24px 12px;background:#f2f6f8;font-family:Arial,Helvetica,sans-serif;color:#17324d">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e4ebef;border-radius:16px;overflow:hidden">
    <tr><td style="padding:25px 30px;background:#083058;color:#ffffff">
      <div style="font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:#a6e1e4;font-weight:700">NEURAVIA · WEBSITE ENQUIRY</div>
      <h1 style="margin:10px 0 0;font-size:23px;line-height:1.3;color:#ffffff">New customer enquiry</h1>
    </td></tr>
    <tr><td style="padding:25px 30px 12px">
      <p style="margin:0 0 7px;font-size:16px;font-weight:700;color:#17324d">Customer details</p>
      <p style="margin:0 0 17px;font-size:13px;line-height:1.6;color:#64748b">A new request was submitted through the Neuravia website.</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e8eef2;border-radius:10px;overflow:hidden">${detailRows}</table>
    </td></tr>
    <tr><td style="padding:18px 25px 25px">
      <p style="margin:0 0 12px;text-align:center;font-size:13px;font-weight:700;color:#17324d">Contact the customer</p>
      <table role="presentation" align="center" cellspacing="0" cellpadding="0"><tr>${actions}</tr></table>
    </td></tr>
    <tr><td style="padding:15px 25px;background:#f7fafb;border-top:1px solid #e8eef2;text-align:center;font-size:11px;line-height:1.6;color:#718096">
      For privacy, the enquiry message is not included in this email. Sign in to the Neuravia admin panel to review it.<br>Neuravia Mental Health · Confidential customer communication
    </td></tr>
  </table>
</body></html>`;

  const text = [
    'NEURAVIA — NEW WEBSITE ENQUIRY',
    '',
    `Customer name: ${enquiry.name || 'Not provided'}`,
    `Email address: ${enquiry.email || 'Not provided'}`,
    `Phone number: ${enquiry.phone || 'Not provided'}`,
    `Location: ${enquiry.location || 'Not provided'}`,
    `Enquiry type: ${enquiry.category || 'General'}`,
    `Service / subject: ${enquiry.subject || 'General Query'}`,
    '',
    `Call: ${phoneDigits ? `tel:${phoneDigits}` : 'Unavailable'}`,
    `WhatsApp: ${whatsappNumber ? `https://wa.me/${whatsappNumber}` : 'Unavailable'}`,
    `Email: mailto:${enquiry.email || ''}`,
    '',
    'The enquiry message is kept out of this email for privacy. Please review it in the admin panel.'
  ].join('\n');

  return { html, text };
}

async function sendEnquiryNotification(enquiry) {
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
    const emailContent = buildEnquiryEmail(enquiry);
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
        subject: 'New Neuravia website enquiry',
        htmlContent: emailContent.html,
        textContent: emailContent.text,
        tags: ['website-enquiry-notification']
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

module.exports = { sendEnquiryNotification, buildEnquiryEmail };
