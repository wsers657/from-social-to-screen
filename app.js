// Navigation ; l’authentification est isolée dans account.js.
import { initializeAccount } from "./account.js";
import { initializeRadar } from "./radar.js";
const labels = { tendances: 'Tendances', fictions: 'Original Fiction', radar: 'Radar', saved: 'Ma veille', connections: 'Connexions', account: 'Compte' };
const aliases = { home: 'tendances', sources: 'connections' };
const accountMenu = document.getElementById('account-menu');
const accountTrigger = document.getElementById('header-account');
const main = document.getElementById('main-content');
const connectionsLink = document.querySelector('[data-view="connections"]');
let canManageConnections = false;

function navigate(focus = false) {
  const hash = location.hash.slice(1);
  // Le lien d'évitement déplace le focus sans quitter la vue courante.
  if (hash === 'main-content') return;
  const route=hash.split('/')[0];
  const requested = aliases[route] || (Object.hasOwn(labels, route) ? route : 'tendances');
  const view = requested === 'connections' && !canManageConnections ? 'tendances' : requested;
  // Garder le lien direct pendant la vérification du compte.
  if (route !== view && requested !== 'connections') history.replaceState(null, '', `#${view}`);
  document.querySelectorAll('.view').forEach(section => { section.hidden = section.id !== `view-${view}`; });
  document.querySelectorAll('[data-view]').forEach(link => {
    if (link.dataset.view === view || view === 'fictions' && link.dataset.view === 'tendances') link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  document.title = `${labels[view]} · From Social to Screen`;
  accountMenu.open = false;
  if (focus) { window.scrollTo(0, 0); main.focus(); }
}

document.addEventListener('click', event => { if (!accountMenu.contains(event.target)) accountMenu.open = false; });
window.addEventListener('hashchange', () => navigate(true));
document.addEventListener('connectionsaccess', event => {
  canManageConnections = event.detail === true;
  connectionsLink.hidden = !canManageConnections;
  if (!canManageConnections && !document.getElementById('view-connections').hidden && location.hash === '#main-content') {
    history.replaceState(null, '', '#tendances');
    navigate();
  } else if (location.hash === '#connections' || location.hash === '#sources') navigate();
});
document.querySelectorAll('[data-view]').forEach(link => link.addEventListener('click', () => {
  accountMenu.open = false;
  if (link.hash === location.hash) main.focus();
}));
document.addEventListener('keydown', event => {
  if (!accountMenu.open || event.key !== 'Escape') return;
  event.preventDefault();
  accountMenu.open = false;
  accountTrigger.focus();
});
navigate();

initializeAccount();

initializeRadar();
