// Версии прототипа v2: переключатель в профиле. Версия хранится в
// localStorage и ставится на <html data-version="…"> до отрисовки страницы,
// чтобы ветки фич можно было разводить и в CSS ([data-version="2.2"] …),
// и в JS (isAppVersion('2.2')).
// пока в работе только 2.3 — остальные ветки скрыты (код сохранён:
// 2.1 — задания со снежинками без превью, 2.2 — задания внутри события).
// Отдельная 2.1 december — не переключатель заданий, а изолированная фича
// осколков: открывается параметром ?app=december и обрабатывается ниже.
const APP_VERSIONS = [
  { id: '2.3', title: 'Текущая версия' },
];
const APP_VERSION_KEY = 'v2.appVersion';
const APP_VERSION_DEFAULT = '2.3';

function getAppVersion() {
  try {
    const v = localStorage.getItem(APP_VERSION_KEY);
    return APP_VERSIONS.some((x) => x.id === v) ? v : APP_VERSION_DEFAULT;
  } catch (e) {
    return APP_VERSION_DEFAULT;
  }
}

function setAppVersion(v) {
  try {
    localStorage.setItem(APP_VERSION_KEY, v);
  } catch (e) {
    /* без хранилища переключение не запомнится */
  }
}

function isAppVersion(v) {
  return getAppVersion() === v;
}

document.documentElement.dataset.version = getAppVersion();

// Версия 3 — отдельная ветка прототипа поверх всего, что есть в версии 2.
// Открывается с главной по ссылке v2.html?app=3; параметр живёт в адресе,
// поэтому версия 2 (v2.html без параметра) не меняется. Правки третьей
// версии разводим через isApp3() в JS и [data-app="3"] в CSS.
const APP_QUERY = new URLSearchParams(location.search);
const APP_MAJOR = APP_QUERY.get('app') === '3' ? '3' : '2';
const APP_EDITION = APP_QUERY.get('app') === 'december' ? 'december' : 'base';

function isApp3() {
  return APP_MAJOR === '3';
}

function isDecember() {
  return APP_EDITION === 'december';
}

function appHomeUrl() {
  if (isApp3()) return 'v2.html?app=3';
  return isDecember() ? 'v2.html?app=december' : 'v2.html';
}

function appMatchUrl() {
  if (isApp3()) return 'match.html?app=3';
  return isDecember() ? 'match.html?app=december' : 'match.html';
}

document.documentElement.dataset.app = APP_MAJOR;
document.documentElement.dataset.edition = APP_EDITION;
