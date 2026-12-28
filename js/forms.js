// Lógica compartida de envío de los formularios de Asistencia y Alergias
// al webhook de n8n. Mismo patrón que js/upload.js.

const RSVP_WEBHOOK_URL = 'https://n8n.ivangonzalez.cloud/webhook/boda-rsvp';
const ALERGENOS_WEBHOOK_URL = 'https://n8n.ivangonzalez.cloud/webhook/boda-alergenos';

function submitJsonForm({ form, webhookUrl, statusEl, submitBtn, buildPayload, validate, successMessage, afterReset }) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    statusEl.textContent = '';
    statusEl.className = 'form-status';

    const validationError = validate();
    if (validationError) {
      statusEl.textContent = validationError;
      statusEl.classList.add('form-status--error');
      return;
    }

    const payload = buildPayload();
    submitBtn.disabled = true;
    const originalLabel = submitBtn.textContent;
    submitBtn.textContent = 'Enviando…';

    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(20000)
      });
      if (!res.ok) throw new Error('respuesta no ok');
      statusEl.textContent = typeof successMessage === 'function' ? successMessage(payload) : successMessage;
      statusEl.classList.add('form-status--success');
      form.reset();
      if (afterReset) afterReset();
    } catch (err) {
      statusEl.textContent = 'Hubo un problema, inténtalo de nuevo o escríbenos por WhatsApp.';
      statusEl.classList.add('form-status--error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = originalLabel;
    }
  });
}

function initRsvpForm({ formId, statusId, submitBtnId, companionsInputId, companionsContainerId }) {
  const form = document.getElementById(formId);
  if (!form) return;
  const statusEl = document.getElementById(statusId);
  const submitBtn = document.getElementById(submitBtnId);
  const companionsInput = document.getElementById(companionsInputId);
  const companionsContainer = document.getElementById(companionsContainerId);
  const cancionInput = form.querySelector('[name="cancion"]');
  const cancionField = cancionInput ? cancionInput.closest('.form-field') : null;

  function renderCompanionFields() {
    const asisteRadio = form.querySelector('input[name="asiste"]:checked');
    const asiste = asisteRadio ? asisteRadio.value === 'si' : false;
    companionsInput.closest('.form-field').style.display = asiste ? '' : 'none';
    if (cancionField) cancionField.style.display = asiste ? '' : 'none';
    const prevValues = Array.from(companionsContainer.querySelectorAll('.companion-name-input')).map(i => i.value);
    companionsContainer.innerHTML = '';
    if (!asiste) {
      companionsInput.value = '0';
      if (cancionInput) cancionInput.value = '';
      return;
    }

    const count = Math.max(0, Math.min(10, parseInt(companionsInput.value, 10) || 0));
    for (let i = 0; i < count; i++) {
      const wrap = document.createElement('div');
      wrap.className = 'form-field';
      const label = document.createElement('label');
      label.className = 'form-label';
      label.textContent = `Nombre del acompañante ${i + 1}`;
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'form-input companion-name-input';
      input.required = true;
      input.value = prevValues[i] || '';
      wrap.appendChild(label);
      wrap.appendChild(input);
      companionsContainer.appendChild(wrap);
    }
  }

  form.querySelectorAll('input[name="asiste"]').forEach(r => r.addEventListener('change', renderCompanionFields));
  companionsInput.addEventListener('input', renderCompanionFields);
  renderCompanionFields();

  submitJsonForm({
    form,
    webhookUrl: RSVP_WEBHOOK_URL,
    statusEl,
    submitBtn,
    validate: () => {
      const nombre = form.querySelector('[name="nombre"]').value.trim();
      if (!nombre) return 'Por favor, indica tu nombre.';
      const asisteRadio = form.querySelector('input[name="asiste"]:checked');
      const asiste = asisteRadio ? asisteRadio.value === 'si' : false;
      if (asiste) {
        const blanks = Array.from(companionsContainer.querySelectorAll('.companion-name-input'))
          .some(i => !i.value.trim());
        if (blanks) return 'Indica el nombre de cada acompañante.';
      }
      return '';
    },
    buildPayload: () => {
      const nombre = form.querySelector('[name="nombre"]').value.trim();
      const asiste = form.querySelector('input[name="asiste"]:checked').value === 'si';
      const acompanantes = asiste ? Math.max(0, Math.min(10, parseInt(companionsInput.value, 10) || 0)) : 0;
      const nombresAcompanantes = Array.from(companionsContainer.querySelectorAll('.companion-name-input'))
        .map(i => i.value.trim())
        .filter(Boolean);
      const cancion = asiste && cancionInput ? cancionInput.value.trim() : '';
      return { nombre, asiste, acompanantes, nombres_acompanantes: nombresAcompanantes, cancion };
    },
    successMessage: (payload) => payload.asiste
      ? '¡Gracias por confirmar! Qué ilusión contar contigo.'
      : '¡Gracias por avisarnos! Te llevaremos muy presente.',
    afterReset: renderCompanionFields
  });
}

function initAlergenosForm({ formId, statusId, submitBtnId, otrosCheckboxId, detalleFieldId }) {
  const form = document.getElementById(formId);
  if (!form) return;
  const statusEl = document.getElementById(statusId);
  const submitBtn = document.getElementById(submitBtnId);
  const otrosCheckbox = document.getElementById(otrosCheckboxId);
  const detalleField = document.getElementById(detalleFieldId);

  function toggleDetalle() {
    detalleField.closest('.form-field').style.display = otrosCheckbox.checked ? '' : 'none';
  }
  otrosCheckbox.addEventListener('change', toggleDetalle);
  toggleDetalle();

  submitJsonForm({
    form,
    webhookUrl: ALERGENOS_WEBHOOK_URL,
    statusEl,
    submitBtn,
    validate: () => {
      const nombre = form.querySelector('[name="nombre_persona"]').value.trim();
      if (!nombre) return 'Por favor, indica el nombre.';
      const tipos = Array.from(form.querySelectorAll('input[name="tipos"]:checked'));
      if (tipos.length === 0) return 'Selecciona al menos un tipo de alergia o intolerancia.';
      if (otrosCheckbox.checked && !detalleField.value.trim()) return 'Describe brevemente la alergia en "Otros".';
      return '';
    },
    buildPayload: () => {
      const nombre_persona = form.querySelector('[name="nombre_persona"]').value.trim();
      const tipos = Array.from(form.querySelectorAll('input[name="tipos"]:checked')).map(c => c.value);
      const detalle = detalleField.value.trim();
      return { nombre_persona, tipos, detalle };
    },
    successMessage: '¡Gracias por avisarnos!',
    afterReset: toggleDetalle
  });
}
