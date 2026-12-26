// Работы, списки и плеер. 3D-сцены лежат в toys.js и общаются со страницей через window.SPEL.
{
  // id = имя файлов в media/: <id>.mp4 (целиком, со звуком), <id>-loop.mp4 (фрагменты без звука), <id>.jpg
  const WORKS = {
    toon: [
      { id: 'rabbits', t: 'Кролики против Наполеона', d: '1:08, сценарий, 3D, озвучка, звук' },
      { id: 'pisa', t: 'Почему не падает Пизанская башня', d: '1:06, сценарий, 3D, озвучка, звук' },
      { id: 'molasses', t: 'Как патока затопила Бостон', d: '1:13, сценарий, 3D, озвучка, звук' },
      { id: 'vasa', t: 'Корабль, который утонул в первый день', d: '1:09, сценарий, 3D, озвучка, звук' },
    ],
    series: [
      { id: 'telefon', t: 'Семь дней не трогать телефон', d: '1:01, сценарий, герои, голос, звук' },
      { id: 'baboon', t: 'Семь дней с бабуином', d: '0:56, сценарий, герои, голос, звук' },
      { id: 'batya', t: 'Поменялся жизнями с батей', d: '0:56, сценарий, герои, голос, звук' },
    ],
    maps: [
      { id: 'baarle', t: 'Дом в двух странах', d: '0:20, коллаж, карта, голос' },
      { id: 'zanzibar', t: 'Самая короткая война', d: '1:13, сценарий, 3D-герои, карта, голос' },
    ],
    motion: [{ id: 'collage', t: 'Бизнес-идея за 20 секунд', d: '0:20, коллаж, текст и движение под голос' }],
    interior: [{ id: 'interior', t: 'Пролёт по квартире', d: '0:10, 3D-модель, мебель, свет, камера', wide: true }],
    games: [
      { id: 'rust', t: 'Rust: хайлайты под бит', d: '0:40, нарезка, зумы, цвет', wide: true },
      { id: 'pubg', t: 'PUBG Mobile: эдит в 4K', d: '0:17, синхрон с музыкой, цвет', wide: true },
    ],
  };
  const ALL = Object.values(WORKS).flat();
  const $ = s => document.querySelector(s);
  const S = window.SPEL = { WORKS, ALL, current: {}, onPick: null, open };

  for (const [key, list] of Object.entries(WORKS)) {
    const box = $(`[data-list=${key}]`);
    box.innerHTML = list.map(w => `<button type="button" class="work" data-id="${w.id}" aria-pressed="false">
      <img src="media/${w.id}.jpg" alt="" loading="lazy" width="62" height="88">
      <span><b>${w.t}</b><small>${w.d}</small></span>
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 0l13 8-13 8z"/></svg></button>`).join('');
    const pick = id => {
      if (S.current[key] === id) return;
      S.current[key] = id;
      box.querySelectorAll('.work').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === id));
      S.onPick?.(key, id);
    };
    pick(list[0].id);
    box.addEventListener('pointerover', e => { const b = e.target.closest('.work'); if (b && e.pointerType === 'mouse') pick(b.dataset.id); });
    box.addEventListener('focusin', e => { const b = e.target.closest('.work'); if (b) pick(b.dataset.id); });
    box.addEventListener('click', e => { const b = e.target.closest('.work'); if (b) { pick(b.dataset.id); open(b.dataset.id); } });
  }

  // плеер
  const dlg = $('#player'), vid = $('#pVideo');
  let at = 0;
  function show(i) {
    at = (i + ALL.length) % ALL.length;
    const w = ALL[at];
    $('#pTitle').textContent = w.t;
    $('#pWant').href = 'https://t.me/Spel_17?text=' + encodeURIComponent(`Привет! Хочу ролик как «${w.t}» с твоего сайта.\nМоя тема: `);
    vid.poster = `media/${w.id}.jpg`; vid.src = `media/${w.id}.mp4`;
    vid.volume = .35;
    vid.play().catch(() => {});
  }
  function open(id) {
    if (!dlg.open) dlg.showModal();
    document.documentElement.style.overflow = 'hidden';
    show(ALL.findIndex(w => w.id === id));
  }
  dlg.addEventListener('close', () => { vid.pause(); vid.removeAttribute('src'); vid.load(); document.documentElement.style.overflow = ''; });
  document.querySelectorAll('[data-open]').forEach(b => b.onclick = () => open(b.dataset.open));
  $('#pClose').onclick = () => dlg.close();
  $('#pPrev').onclick = () => show(at - 1);
  $('#pNext').onclick = () => show(at + 1);
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('keydown', e => {
    if (e.target === vid) return;
    if (e.key === 'ArrowRight') show(at + 1);
    if (e.key === 'ArrowLeft') show(at - 1);
  });

  // какой раздел на экране
  const links = [...document.querySelectorAll('.nav nav a')];
  const spy = new IntersectionObserver(es => es.forEach(e => {
    const a = links.find(l => l.hash === '#' + e.target.id);
    if (e.isIntersecting) document.documentElement.dataset.at = e.target.id;
    if (a) e.isIntersecting ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
  }), { rootMargin: '-50% 0px -49% 0px' });
  document.querySelectorAll('section[id]').forEach(s => spy.observe(s));

  // если 3D не завелось, в сцене играет обычное видео
  S.flat = () => document.querySelectorAll('section[data-scene]').forEach(s => {
    const list = WORKS[s.dataset.scene] || (s.dataset.scene === 'hero' ? WORKS.toon : null);
    if (!list) return;
    const v = Object.assign(document.createElement('video'), { className: 'flat', muted: true, loop: true, playsInline: true, autoplay: true, src: `media/${list[0].id}-loop.mp4`, poster: `media/${list[0].id}.jpg` });
    s.querySelector('.stage').append(v);
    const old = S.onPick; S.onPick = (k, id) => { old?.(k, id); if (k === s.dataset.scene) { v.src = `media/${id}-loop.mp4`; v.play().catch(() => {}); } };
  });
}
