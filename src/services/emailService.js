const BREVO_EMAIL_API = 'https://api.brevo.com/v3/smtp/email';
const REQUEST_TIMEOUT_MS = 8000;

async function sendEnquiryNotification() {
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
        subject: 'A new Neuravia website enquiry was received',
        textContent: [
          'Hello Neuravia Support,',
          '',
          'A new enquiry has been submitted through the Neuravia website.',
          'Please sign in to the admin panel to review and respond.',
          '',
          'This notification does not include the enquiry details to help protect the submitter’s privacy.',
          '',
          'Neuravia Support'
        ].join('\n'),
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

module.exports = { sendEnquiryNotification };
