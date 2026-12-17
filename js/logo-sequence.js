// Главная версии 2: новогодний логотип-гирлянда. Кадры сменяются без
// переходов — обычная секвенция logo01 → logo02 → logo03 раз в секунду.
(() => {
  if (document.documentElement.dataset.app === '3') return;

  const logo = document.getElementById('v2Logo');
  if (!logo) return;

  const frames = ['assets/logo01.png', 'assets/logo02.png', 'assets/logo03.png'];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let index = 0;
  let timer = null;

  // Загружаем все кадры заранее, чтобы при смене не было пустых миганий.
  frames.forEach((src) => {
    const image = new Image();
    image.src = src;
  });

  function stop() {
    if (timer === null) return;
    window.clearInterval(timer);
    timer = null;
  }

  function start() {
    if (timer !== null || document.hidden || reducedMotion.matches) return;
    timer = window.setInterval(() => {
      index = (index + 1) % frames.length;
      logo.src = frames[index];
    }, 1000);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else start();
  });

  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) {
      stop();
      index = 0;
      logo.src = frames[0];
    } else {
      start();
    }
  });

  start();
})();
