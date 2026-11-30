const recipient = 'travelwithswarnali@gmail.com';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'GET' && (url.pathname === '/contact' || url.pathname === '/contact.html')) return renderContact();
    if (url.pathname !== '/api/contact' || request.method !== 'POST') {
      return Response.json({ sent: false }, { status: 405, headers: { Allow: 'POST' } });
    }
    if (request.headers.get('Origin') !== url.origin) {
      return Response.json({ sent: false }, { status: 403 });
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

    const ip = request.headers.get('CF-Connecting-IP');
    if (ip && !(await env.CONTACT_RATE.limit({ key: ip })).success) {
      return Response.json({ sent: false }, { status: 429 });
    }

    const text = message.trim() || 'Hi Swarnali, let’s grab a coffee!';
    try {
      const delivery = await env.CONTACT_EMAIL.send({
        from: 'contact@notify.travelwithswarnali.in',
        to: recipient,
        ...(email ? { replyTo: email } : {}),
        subject: 'Let’s work together | Travel with Swarnali',
        text: phone ? text + '\n\nPhone: ' + phone : text,
      });
      console.info('Contact email accepted', { messageId: delivery.messageId });
      return Response.json({ sent: true });
    } catch (error) {
      console.error('Contact email failed', { code: error.code });
      return Response.json({ sent: false }, { status: 502 });
    }
  },
};

const formMarkup = '<div class="form-group"><label for="email">Your email</label><input id="email" name="email" type="email" autocomplete="email" maxlength="254" placeholder="you@example.com" pattern=".+@.+\\..+" aria-describedby="nudge-privacy"></div>' +
  '<div class="form-group"><label for="phone">Phone number</label><input id="phone" name="phone" type="tel" autocomplete="tel" maxlength="30" placeholder="+91" pattern="\\+?(?=(?:\\D*\\d){7,15}\\D*$)[0-9 \\(\\)\\.\\-]+" title="Use 7 to 15 digits." aria-describedby="nudge-privacy"></div>' +
  '<div class="form-group"><label for="message">What’s on your mind? (optional)</label><textarea id="message" name="message" rows="2" maxlength="500" placeholder="A line about what you’d like to make."></textarea></div>' +
  '<div class="form-submit"><button type="submit" class="submit-btn">Send a nudge <svg width="23" height="18" viewBox="0 0 26 20" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:middle"><path d="M3 8.5h3l3.7-4a2.3 2.3 0 0 1 3.1-.3l3 2.3h6.6a1.6 1.6 0 0 1 0 3.2h-7.2l.8 1.2a1.4 1.4 0 0 1-.8 2.1 1.5 1.5 0 0 1-1.1 2.1 1.4 1.4 0 0 1-1.4 1.5h-3a5.1 5.1 0 0 1-3.9-1.8L5 14H3m0-6.5V15"/></svg></button><span class="form-note" id="nudge-privacy">Enter an email or phone number so I can reply.</span></div>' +
  '<p class="form-note" id="nudge-status" role="status"></p><a id="nudge-draft" target="_blank" rel="noopener noreferrer" hidden>Open Gmail draft →</a>';

function mountNudge() {
  const form = document.getElementById('nudge-form');
  const { email, phone, message } = form.elements;
  const button = form.querySelector('button');
  const status = document.getElementById('nudge-status');
  const draft = document.getElementById('nudge-draft');
  form.addEventListener('input', () => email.setCustomValidity(''));
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!email.value && !phone.value) {
      email.setCustomValidity('Enter an email or phone number so I can reply.');
      email.reportValidity();
      return;
    }
    const body = [email.value && 'Reply to: ' + email.value, phone.value && 'Phone: ' + phone.value]
      .filter(Boolean).join('\r\n') + '\r\n\r\n' + (message.value || 'Hi Swarnali, let’s grab a coffee!');
    draft.href = 'https://mail.google.com/mail/?view=cm&fs=1&to=travelwithswarnali%40gmail.com&su=' + encodeURIComponent('Let’s work together | Travel with Swarnali') + '&body=' + encodeURIComponent(body);
    draft.hidden = true;
    button.disabled = true;
    status.textContent = 'Sending…';
    try {
      const response = await fetch(form.action, { method: 'POST', body: new FormData(form) });
      if (!response.ok || (await response.json()).sent !== true) throw new Error('Delivery failed');
      form.reset();
      form.querySelectorAll('.form-group, .form-submit').forEach(field => { field.hidden = true; });
      status.classList.add('nudge-thanks');
      status.textContent = 'Thank you for reaching out.';
      draft.hidden = false;
    } catch {
      status.textContent = 'Your nudge couldn’t be sent here. You can send it from Gmail.';
      draft.hidden = false;
    } finally {
      button.disabled = false;
    }
  });
}

async function renderContact() {
  const upstream = await fetch('https://swarnali-portfolio-website.pages.dev/contact');
  if (!upstream.ok) return new Response('Contact page temporarily unavailable', { status: 502 });
  // The current Pages build already includes the complete nudge form.
  if ((await upstream.clone().text()).includes('action="/api/contact"')) return upstream;
  return new HTMLRewriter()
    .on('.contact-heading', { element(el) { el.setInnerContent('Let’s grab a <em>coffee.</em>', { html: true }); } })
    .on('.contact-lede', { element(el) { el.setInnerContent('Or a chai. We don’t judge.'); } })
    .on('form.contact-form', { element(el) {
      el.setAttribute('id', 'nudge-form');
      el.setAttribute('method', 'post');
      el.setAttribute('action', '/api/contact');
      el.removeAttribute('onsubmit');
      el.setInnerContent(formMarkup, { html: true });
    } })
    .on('head', { element(el) { el.append("<style>    .contact-form .nudge-thanks {       margin: 0 0 .65rem;       color: var(--fg);       font: 400 clamp(2rem, 4vw, 3.25rem)/1.05 var(--font-display, Georgia, serif);       animation: nudge-thanks-in 420ms ease-out both;     }     @keyframes nudge-thanks-in {       from { opacity: 0; transform: translateY(8px); }       to { opacity: 1; transform: translateY(0); }     }     @media (prefers-reduced-motion: reduce) {       .contact-form .nudge-thanks { animation: none; }     } .contact-form [hidden] { display: none !important; } #nudge-draft { font-size: .78rem; text-decoration: underline; }</style>", { html: true }); } })
    .on('body', { element(el) { el.append('<script>(' + mountNudge.toString() + ')();</script>', { html: true }); } })
    .transform(upstream);
}
