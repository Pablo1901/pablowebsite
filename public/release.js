/* PABLO — release linktree page */

const PLATFORM_COLORS = {
  Spotify: '#1db954',
  'Apple Music': '#fc3c44',
  'YouTube Music': '#ff2d2d',
  Beatport: '#01ff95',
  SoundCloud: '#ff5500',
  Deezer: '#a238ff',
  Tidal: '#00ffff',
  'Amazon Music': '#00a8e1',
  Traxsource: '#8bc34a',
  Bandcamp: '#629aa9',
  Other: '#b45cff',
};

const PLATFORM_ICONS = {
  Spotify: '#i-spotify',
  'Apple Music': '#i-applemusic',
  'YouTube Music': '#i-youtubemusic',
  SoundCloud: '#i-soundcloud',
  Beatport: '#i-beatport',
  Deezer: '#i-deezer',
  Tidal: '#i-tidal',
  'Amazon Music': '#i-amazonmusic',
  Traxsource: '#i-traxsource',
  Bandcamp: '#i-bandcamp',
};

const titleEl = document.getElementById('release-title');
const metaEl = document.getElementById('release-meta');
const dateEl = document.getElementById('release-date');
const labelEl = document.getElementById('release-label');
const coverEl = document.getElementById('release-cover');
const linksEl = document.getElementById('release-links');
const statusEl = document.getElementById('release-status');

const slug = window.location.pathname.split('/').filter(Boolean).pop() || '';

init();

async function init() {
  try {
    const response = await fetch(`/api/releases/slug/${encodeURIComponent(slug)}`, {
      headers: { accept: 'application/json' },
    });
    if (response.status === 404) {
      notFound();
      return;
    }
    if (!response.ok) throw new Error('bad response');

    const { release } = await response.json();
    render(release);
  } catch {
    statusEl.innerHTML =
      'This release page could not be loaded right now. Try again shortly or visit the ' +
      '<a href="/#releases">releases on the main page</a>.';
    document.getElementById('release-hero').setAttribute('aria-busy', 'false');
  }
}

function render(release) {
  document.title = `${release.title} — PABLO`;

  titleEl.textContent = release.title;

  dateEl.textContent = release.releaseDate ? formatDate(release.releaseDate) : '';
  labelEl.textContent = release.label || '';
  if (dateEl.textContent || labelEl.textContent) metaEl.hidden = false;

  if (release.coverUrl) {
    const img = document.createElement('img');
    img.src = release.coverUrl;
    img.alt = `${release.title} cover art`;
    img.width = 600;
    img.height = 600;
    coverEl.replaceChildren(img);
  }

  const links = Array.isArray(release.links) ? release.links : [];
  if (links.length) {
    linksEl.innerHTML = links.map(linkCard).join('');
  } else {
    statusEl.textContent = 'No streaming links added yet.';
  }

  document.getElementById('release-hero').setAttribute('aria-busy', 'false');
}

function linkCard(link) {
  const platform = String(link.platform || 'Link');
  const color = PLATFORM_COLORS[platform] || PLATFORM_COLORS.Other;

  // Amazon Music: full-bleed brand tile (teal square with the wordmark).
  const icon =
    platform === 'Amazon Music'
      ? `<img class="social__img" src="/images/amazon-music.png" alt="" />`
      : `<svg viewBox="0 0 24 24"><use href="${PLATFORM_ICONS[platform] || '#i-link'}" /></svg>`;
  const handle = ['Spotify', 'Apple Music', 'Beatport', 'Bandcamp'].includes(platform)
    ? 'Listen now'
    : platform;

  return `
    <a
      class="social reveal"
      style="--c: ${color}; --d: 0"
      href="${escapeAttribute(link.url)}"
      target="_blank"
      rel="noopener noreferrer"
    >
      <span class="social__icon" aria-hidden="true">
        ${icon}
      </span>
      <span class="social__copy">
        <span class="social__name">${escapeHtml(platform)}</span>
        <span class="social__handle">${escapeHtml(handle)}</span>
      </span>
      <svg class="social__arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <path d="M7 17 17 7M9 7h8v8" />
      </svg>
    </a>`;
}

function notFound() {
  titleEl.textContent = 'Release not found';
  document.querySelector('.release-hero__disc svg').style.animation = 'none';
  statusEl.innerHTML =
    'This release does not exist (or the address changed). Head back to the ' +
    '<a href="/#releases">releases on the main page</a>.';
  document.getElementById('release-hero').setAttribute('aria-busy', 'false');
}

function formatDate(value) {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (character) => {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character];
  });
}

const escapeAttribute = escapeHtml;
