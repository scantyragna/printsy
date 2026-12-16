const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const must = ({ data, error }) => { if (error) { alert(error.message); throw error; } return data; };

const startupSplash = document.getElementById('startup-splash');
if (startupSplash) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  setTimeout(() => {
    startupSplash.classList.add('splash-exit');
    setTimeout(() => startupSplash.remove(), reducedMotion ? 80 : 420);
  }, reducedMotion ? 500 : 3000);
}

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(error => {
      console.error('PrintDesk service worker registration failed:', error);
    });
  });
}
