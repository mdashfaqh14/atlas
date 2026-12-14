import { person } from './content';

/** Footer and contact details shared by every page. */
export function fillShared(): void {
  const l = person.links;
  const email = l.email.includes('@') ? `<li><a href="mailto:${l.email}" data-cursor>${l.email}</a></li>` : '';
  document.querySelectorAll('[data-contact]').forEach((el) => {
    el.innerHTML = `
      ${email}
      <li><a href="${l.github}" rel="me" data-cursor>GitHub</a></li>
      <li><a href="${l.x}" rel="me" data-cursor>X</a></li>`;
  });
  document.querySelectorAll('[data-colophon]').forEach((el) => { el.textContent = `${person.colophon} Build ${__BUILD__}.`; });
  document.querySelectorAll('[data-year]').forEach((el) => { el.textContent = String(new Date().getFullYear()); });
}
