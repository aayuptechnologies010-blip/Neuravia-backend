const WHATSAPP_REQUEST_TIMEOUT_MS = 8000;
const REQUIRED_WHATSAPP_SETTINGS = [
  'META_WHATSAPP_ACCESS_TOKEN',
  'META_WHATSAPP_PHONE_NUMBER_ID',
  'META_WHATSAPP_TEMPLATE_NAME',
  'META_WHATSAPP_RECIPIENT'
];

function getRecipientNumber(value) {
  return String(value || '').replace(/\D/g, '');
}

async function sendEnquiryWhatsAppNotification(enquiry) {
  const missing = REQUIRED_WHATSAPP_SETTINGS.filter((key) => !process.env[key]);
  if (missing.length) {
    const error = new Error('WhatsApp notification is not configured.');
    error.code = 'WHATSAPP_NOT_CONFIGURED';
    throw error;
  }

  const recipient = getRecipientNumber(process.env.META_WHATSAPP_RECIPIENT);
  if (!recipient) {
    const error = new Error('WhatsApp support recipient is not configured.');
    error.code = 'WHATSAPP_RECIPIENT_NOT_CONFIGURED';
    throw error;
  }

  const apiVersion = process.env.META_WHATSAPP_API_VERSION || 'v27.0';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), WHATSAPP_REQUEST_TIMEOUT_MS);
  timeout.unref?.();

  try {
    const response = await fetch(
      `https://graph.facebook.com/${apiVersion}/${process.env.META_WHATSAPP_PHONE_NUMBER_ID}/messages`,
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${process.env.META_WHATSAPP_ACCESS_TOKEN}`,
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: recipient,
          type: 'template',
          template: {
            name: process.env.META_WHATSAPP_TEMPLATE_NAME,
            language: { code: process.env.META_WHATSAPP_TEMPLATE_LANGUAGE || 'en' },
            components: [{
              type: 'body',
              parameters: [
                { type: 'text', text: String(enquiry.name || 'Not provided').slice(0, 120) },
                { type: 'text', text: String(enquiry.email || 'Not provided').slice(0, 120) },
                { type: 'text', text: String(enquiry.phone || 'Not provided').slice(0, 40) },
                { type: 'text', text: String(enquiry.location || 'Not provided').slice(0, 120) }
              ]
            }]
          }
        }),
        signal: controller.signal
      }
    );

    if (!response.ok) {
      const error = new Error('WhatsApp provider rejected the notification.');
      error.code = 'WHATSAPP_API_ERROR';
      error.status = response.status;
      throw error;
    }
  } catch (error) {
    if (error.name === 'AbortError') {
      const timeoutError = new Error('WhatsApp request timed out.');
      timeoutError.code = 'WHATSAPP_TIMEOUT';
      throw timeoutError;
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function isWhatsAppNotificationConfigured() {
  return REQUIRED_WHATSAPP_SETTINGS.every((key) => Boolean(process.env[key]));
}

module.exports = { sendEnquiryWhatsAppNotification, isWhatsAppNotificationConfigured };
