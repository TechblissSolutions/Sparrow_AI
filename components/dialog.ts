// In-app pop-ups, used instead of the browser's own confirm, alert and prompt boxes.
type Options = { title?: string; ok?: string; cancel?: string | false; danger?: boolean; input?: { value: string; type?: string; rows?: number } };

function open(message: string, o: Options): Promise<string | null> {
  return new Promise((done) => {
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', cls = '') => Object.assign(document.createElement(tag), { textContent: text, className: cls });
    const box = el('dialog', '', 'popup');
    const form = el('form');
    form.method = 'dialog';
    const text = el('p', message);
    form.append(el('h3', o.title ?? 'Please confirm'), text);
    let field: HTMLInputElement | HTMLTextAreaElement | undefined;
    if (o.input) {
      field = o.input.rows ? Object.assign(el('textarea'), { rows: o.input.rows }) : Object.assign(el('input'), { type: o.input.type ?? 'text' });
      field.value = o.input.value;
      field.setAttribute('aria-label', message);
      form.append(field);
    }
    const row = el('div', '', 'popup-actions');
    if (o.cancel !== false) {
      const no = el('button', o.cancel || 'Cancel');
      no.type = 'button';
      no.onclick = () => box.close('');
      row.append(no);
    }
    const yes = el('button', o.ok ?? 'OK', o.danger ? 'primary danger' : 'primary');
    yes.value = 'ok';
    row.append(yes);
    form.append(row);
    box.append(form);
    // Escape and Cancel both leave returnValue empty.
    box.addEventListener('cancel', () => { box.returnValue = ''; });
    box.addEventListener('close', () => { done(box.returnValue === 'ok' ? field?.value ?? '' : null); box.remove(); });
    document.body.append(box);
    box.showModal();
  });
}

export const ask = async (message: string, o: Options = {}) => (await open(message, o)) !== null;
export const notify = async (message: string, title = 'Just so you know') => { await open(message, { title, cancel: false }); };
export const askText = (message: string, value: string, o: Omit<Options, 'input'> & { type?: string; rows?: number } = {}) => open(message, { ...o, input: { value, type: o.type, rows: o.rows } });
