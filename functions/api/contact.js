export async function onRequestPost({ request, env }) {
  if (request.headers.get('Origin') !== new URL(request.url).origin) {
    return Response.json({ sent: false }, { status: 403 });
  }
  if (!env.CF_EMAIL_API_TOKEN || !env.CF_EMAIL_ACCOUNT_ID || !env.CONTACT_FROM_EMAIL) {
    return Response.json({ sent: false }, { status: 503 });
  }

  const fields = await request.formData().catch(() => null);
  const email = fields?.get('email') ?? '';
  const phone = fields?.get('phone') ?? '';
  const brief = fields?.get('message') ?? '';
  const message = typeof brief === 'string' ? brief.replace(/\r\n?/g, '\n') : null;
  if ((!email && !phone) || typeof email !== 'string' || email.length > 254 || (email && !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email))
      || typeof phone !== 'string' || phone.length > 30 || (phone && !/^\+?(?=(?:\D*\d){7,15}\D*$)[0-9 ().-]+$/.test(phone))
      || message === null || message.length > 500) {
    return Response.json({ sent: false }, { status: 400 });
  }

  const text = message.trim() || 'Hi Swarnali, let’s grab a coffee!';
  const recipient = 'Travelwithswarnali@gmail.com';
  const endpoint = 'https://api.cloudflare.com/client/v4/accounts/' + env.CF_EMAIL_ACCOUNT_ID + '/email/sending/send';
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + env.CF_EMAIL_API_TOKEN,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: env.CONTACT_FROM_EMAIL,
      to: [recipient],
      ...(email ? { reply_to: email } : {}),
      subject: 'Let’s work together | Travel with Swarnali',
      text: phone ? text + '\n\nPhone: ' + phone : text,
    }),
  }).catch(() => null);

  const delivery = response?.ok ? await response.json().catch(() => null) : null;
  const delivered = delivery?.result?.delivered?.some(address => address.toLowerCase() === recipient.toLowerCase());
  const queued = delivery?.result?.queued?.some(address => address.toLowerCase() === recipient.toLowerCase());
  const sent = delivery?.success === true && Boolean(delivered || queued);

  if (sent) {
    console.info('Contact email accepted', { messageId: delivery.result.message_id, status: delivered ? 'delivered' : 'queued' });
  }
  return Response.json({ sent }, { status: sent ? 200 : 502 });
}
